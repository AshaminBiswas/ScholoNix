import "server-only";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { db } from "@/server/database/client";
import { authRepository } from "@/server/auth/auth-repository";
import { logAuditEvent } from "@/server/security/audit-logger";
import { platformPlansService } from "./platform-plans-service";
import { platformService } from "./platform-service";
import {
  SAAS_PLAN_CATALOG,
  type PlatformInvoiceRecord,
  type PlatformPlanRecord,
  type PlatformSchoolEntry,
  type SaaSPlanValue,
} from "@/modules/platform/types";
import type {
  RevenueAddonItem,
  RevenueAgingBucket,
  RevenueAgingBucketKey,
  RevenueAnalyticsFilters,
  RevenueAnalyticsSnapshot,
  RevenueGranularity,
  RevenueInvoiceLedgerRow,
  RevenueRange,
  RevenueTrendPoint,
} from "@/modules/platform/revenue-types";

const IST_OFFSET_MS = 5.5 * 3_600_000;
const DAY_MS = 86_400_000;

function toIstParts(ms: number) {
  const d = new Date(ms + IST_OFFSET_MS);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth(), day: d.getUTCDate() };
}

function istMidnightUtcMs(year: number, month: number, day: number): number {
  return Date.UTC(year, month, day) - IST_OFFSET_MS;
}

function resolveRevenueWindow(range: RevenueRange, nowMs = Date.now()) {
  const ist = toIstParts(nowMs);
  const endMs = istMidnightUtcMs(ist.year, ist.month, ist.day + 1);
  if (range === "fy") {
    const fyStartYear = ist.month >= 3 ? ist.year : ist.year - 1;
    return {
      startMs: istMidnightUtcMs(fyStartYear, 3, 1),
      endMs,
      label: `FY ${fyStartYear}–${String((fyStartYear + 1) % 100).padStart(2, "0")}`,
    };
  }
  if (range === "q3") {
    const qStartMonth = Math.floor(ist.month / 3) * 3;
    return {
      startMs: istMidnightUtcMs(ist.year, qStartMonth, 1),
      endMs,
      label: `Q${Math.floor(qStartMonth / 3) + 1} ${ist.year}`,
    };
  }
  const days = Number(range);
  return {
    startMs: endMs - days * DAY_MS,
    endMs,
    label: days === 365 ? "Last 12 Months" : `Last ${days} Days`,
  };
}

function buildPlanPriceMap(plans: PlatformPlanRecord[]) {
  const map = new Map<string, { monthly: number; yearlyEq: number }>();
  for (const [tier, cat] of Object.entries(SAAS_PLAN_CATALOG)) {
    map.set(tier, { monthly: cat.monthlyPaise, yearlyEq: cat.yearlyMonthlyEquivalentPaise });
  }
  for (const p of plans) {
    if (!p.isCustomPricing && p.monthlyPaise > 0) {
      const yearlyEq = p.yearlyPaise > 0 ? Math.round(p.yearlyPaise / 12) : p.monthlyPaise;
      map.set(p.code.toUpperCase(), { monthly: p.monthlyPaise, yearlyEq });
      if (!map.has(p.basePlanTier) || p.code.toLowerCase() === p.basePlanTier.toLowerCase()) {
        map.set(p.basePlanTier, { monthly: p.monthlyPaise, yearlyEq });
      }
    }
  }
  return map;
}

function schoolMrrPaise(
  entry: PlatformSchoolEntry,
  priceMap: Map<string, { monthly: number; yearlyEq: number }>,
): number {
  const codeKey = entry.school.planCode?.toUpperCase();
  const pricing = (codeKey && priceMap.get(codeKey)) || priceMap.get(entry.school.plan) || {
    monthly: 0,
    yearlyEq: 0,
  };
  return entry.school.billingCycle === "YEARLY" ? pricing.yearlyEq : pricing.monthly;
}

function isActivePaying(e: PlatformSchoolEntry): boolean {
  return (
    e.school.status === "ACTIVE" &&
    e.school.subscriptionStatus !== "CANCELED" &&
    e.school.subscriptionStatus !== "TRIALING"
  );
}

function isChurned(e: PlatformSchoolEntry): boolean {
  return (
    e.school.subscriptionStatus === "CANCELED" ||
    e.school.status === "SUSPENDED" ||
    e.school.status === "INACTIVE"
  );
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function extractInclusiveGst(totalPaise: number, gstPercent: number): { subtotalPaise: number; gstPaise: number } {
  const rate = Math.max(0, gstPercent);
  if (rate === 0 || totalPaise <= 0) {
    return { subtotalPaise: totalPaise, gstPaise: 0 };
  }
  const gstPaise = Math.round((totalPaise * rate) / (100 + rate));
  return { subtotalPaise: totalPaise - gstPaise, gstPaise };
}

function resolveAgingBucket(
  inv: PlatformInvoiceRecord,
  nowMs: number,
): Exclude<RevenueAgingBucketKey, "ALL"> | null {
  if (inv.status !== "PENDING" && inv.status !== "OVERDUE") return null;
  const refMs = Date.parse(inv.periodEnd || inv.createdAt);
  const ageDays = Number.isFinite(refMs) ? Math.max(0, (nowMs - refMs) / DAY_MS) : 0;
  if (ageDays <= 15) return "0_15";
  if (ageDays <= 30) return "16_30";
  if (ageDays <= 60) return "31_60";
  return "60_PLUS";
}

function normalizePaymentRailLabel(mode: string | null): { key: string; label: string } {
  const upper = (mode || "").trim().toUpperCase();
  if (!upper) return { key: "UNSPECIFIED", label: "Direct / Unspecified" };
  if (upper.includes("UPI") || upper.includes("RAZORPAY")) {
    return { key: "UPI_RAZORPAY", label: "UPI / Razorpay" };
  }
  if (upper.includes("NEFT") || upper.includes("RTGS") || upper.includes("BANK")) {
    return { key: "NEFT_RTGS", label: "NEFT / RTGS" };
  }
  if (upper.includes("AUTO") || upper.includes("MANDATE") || upper.includes("STRIPE")) {
    return { key: "AUTO_DEBIT", label: "Auto-Debit / Card" };
  }
  return { key: upper, label: mode!.trim() };
}

function buildTrendBuckets(
  granularity: RevenueGranularity,
  endMs: number,
): Array<{ key: string; label: string; startMs: number; endMs: number }> {
  const ist = toIstParts(endMs - 1);
  const buckets: Array<{ key: string; label: string; startMs: number; endMs: number }> = [];

  if (granularity === "weekly") {
    for (let i = 5; i >= 0; i -= 1) {
      const bEnd = endMs - i * 7 * DAY_MS;
      const bStart = bEnd - 7 * DAY_MS;
      const d = new Date(bStart + IST_OFFSET_MS);
      buckets.push({
        key: `w-${d.toISOString().slice(0, 10)}`,
        label: d.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" }),
        startMs: bStart,
        endMs: bEnd,
      });
    }
    return buckets;
  }

  if (granularity === "quarterly") {
    let qMonth = Math.floor(ist.month / 3) * 3 - 9;
    let qYear = ist.year;
    while (qMonth < 0) {
      qMonth += 12;
      qYear -= 1;
    }
    for (let i = 0; i < 4; i += 1) {
      const bStart = istMidnightUtcMs(qYear, qMonth, 1);
      let nMonth = qMonth + 3;
      let nYear = qYear;
      if (nMonth >= 12) {
        nMonth -= 12;
        nYear += 1;
      }
      const bEnd = Math.min(endMs, istMidnightUtcMs(nYear, nMonth, 1));
      buckets.push({
        key: `${qYear}-Q${Math.floor(qMonth / 3) + 1}`,
        label: `Q${Math.floor(qMonth / 3) + 1} ${qYear}`,
        startMs: bStart,
        endMs: bEnd,
      });
      qMonth = nMonth;
      qYear = nYear;
    }
    return buckets;
  }

  // Monthly (6 months)
  for (let i = 5; i >= 0; i -= 1) {
    const dt = new Date(Date.UTC(ist.year, ist.month - i, 1));
    const nextDt = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 1));
    buckets.push({
      key: `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}`,
      label: dt.toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" }),
      startMs: istMidnightUtcMs(dt.getUTCFullYear(), dt.getUTCMonth(), 1),
      endMs: Math.min(endMs, istMidnightUtcMs(nextDt.getUTCFullYear(), nextDt.getUTCMonth(), 1)),
    });
  }
  return buckets;
}

async function fetchActiveAddonRevenue(
  schoolIds: string[] | null,
): Promise<{ hasAddonData: boolean; items: RevenueAddonItem[] }> {
  if (!(await authRepository.canUsePrismaForPlatform())) {
    return { hasAddonData: false, items: [] };
  }
  try {
    return await db.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT set_config('app.platform_admin', 'true', true)`;
        const rows = await tx.schoolAddon.findMany({
          where: {
            status: "ACTIVE",
            ...(schoolIds ? { schoolId: { in: schoolIds } } : {}),
          },
          include: {
            addon: {
              select: {
                id: true,
                code: true,
                name: true,
                monthlyPricePaise: true,
              },
            },
          },
        });
        const grouped = new Map<string, RevenueAddonItem>();
        for (const r of rows) {
          const cur = grouped.get(r.addonId) ?? {
            addonId: r.addonId,
            code: r.addon.code,
            name: r.addon.name,
            schoolsCount: 0,
            totalQuantity: 0,
            monthlyMrrPaise: 0,
          };
          cur.schoolsCount += 1;
          cur.totalQuantity += r.quantity;
          cur.monthlyMrrPaise += r.quantity * r.addon.monthlyPricePaise;
          grouped.set(r.addonId, cur);
        }
        const items = Array.from(grouped.values()).sort(
          (a, b) => b.monthlyMrrPaise - a.monthlyMrrPaise,
        );
        return { hasAddonData: true, items };
      },
      { maxWait: 8_000, timeout: 15_000 },
    );
  } catch {
    return { hasAddonData: false, items: [] };
  }
}

export const platformRevenueService = {
  async getRevenueSnapshot(
    filters: RevenueAnalyticsFilters,
  ): Promise<RevenueAnalyticsSnapshot> {
    const nowMs = Date.now();
    const win = resolveRevenueWindow(filters.range, nowMs);

    const [allSchools, allInvoices, plans, planSettings, auditLogs] = await Promise.all([
      platformService.listSchools(),
      platformService.listInvoices(),
      platformPlansService.listPlans({ includeInactive: true }).catch(() => [] as PlatformPlanRecord[]),
      platformPlansService.getPlanSettings().catch(() => null),
      platformService.listAuditLogs({ q: "PLATFORM_INVOICE_REMINDER_SENT" }).catch(() => []),
    ]);

    const gstTaxPercent =
      typeof planSettings?.gstTaxPercent === "number" && planSettings.gstTaxPercent >= 0
        ? planSettings.gstTaxPercent
        : 18;
    const priceMap = buildPlanPriceMap(plans);

    const reminderMap = new Map<string, string>();
    for (const log of auditLogs) {
      if (log.action === "PLATFORM_INVOICE_REMINDER_SENT" && !reminderMap.has(log.entityId)) {
        reminderMap.set(log.entityId, log.createdAt);
      }
    }

    const availableStates = Array.from(
      new Set(allSchools.map((e) => (e.school.state || "").trim()).filter(Boolean)),
    ).sort((a, b) => a.localeCompare(b));

    const schoolById = new Map(allSchools.map((e) => [e.school.id, e]));

    const filteredSchools = allSchools.filter((e) => {
      if (filters.plan !== "ALL" && e.school.plan !== filters.plan) return false;
      if (filters.cycle !== "ALL" && e.school.billingCycle !== filters.cycle) return false;
      if (
        filters.state !== "ALL" &&
        (e.school.state || "").trim().toLowerCase() !== filters.state.trim().toLowerCase()
      ) {
        return false;
      }
      return true;
    });
    const allowedSchoolIds = new Set(filteredSchools.map((e) => e.school.id));
    const hasDimensionFilter =
      filters.plan !== "ALL" || filters.cycle !== "ALL" || filters.state !== "ALL";

    const scopedInvoices = allInvoices.filter((inv) => {
      if (hasDimensionFilter && !allowedSchoolIds.has(inv.schoolId)) return false;
      if (filters.plan !== "ALL" && inv.plan !== filters.plan) return false;
      if (filters.cycle !== "ALL" && inv.billingCycle !== filters.cycle) return false;
      return true;
    });

    const addonsRes = await fetchActiveAddonRevenue(
      hasDimensionFilter ? Array.from(allowedSchoolIds) : null,
    );
    const addonTotalMrrPaise = addonsRes.items.reduce((s, a) => s + a.monthlyMrrPaise, 0);

    const payingSchools = filteredSchools.filter(isActivePaying);
    const churnedSchools = filteredSchools.filter(isChurned);

    const basePlanMrrPaise = payingSchools.reduce((s, e) => s + schoolMrrPaise(e, priceMap), 0);
    const mrrPaise = basePlanMrrPaise;
    const arrPaise = mrrPaise * 12;

    const newBizPaying = payingSchools.filter((e) => {
      const t = Date.parse(e.school.createdAt);
      return Number.isFinite(t) && t >= win.startMs && t < win.endMs;
    });
    const newBizMrrPaise = newBizPaying.reduce((s, e) => s + schoolMrrPaise(e, priceMap), 0);
    const churnMrrPaise = churnedSchools.reduce((s, e) => s + schoolMrrPaise(e, priceMap), 0);
    const expansionMrrPaise = addonTotalMrrPaise;
    const netNewMrrPaise = newBizMrrPaise + expansionMrrPaise - churnMrrPaise;
    const startMrrPaise = Math.max(0, mrrPaise - netNewMrrPaise);
    const mrrGrowthPct =
      startMrrPaise > 0
        ? round1((netNewMrrPaise / startMrrPaise) * 100)
        : mrrPaise > 0
          ? 100
          : 0;
    const nrrPct =
      startMrrPaise > 0
        ? round1(((startMrrPaise + expansionMrrPaise - churnMrrPaise) / startMrrPaise) * 100)
        : null;

    const logoChurnDenom = Math.max(1, payingSchools.length + churnedSchools.length);
    const logoChurnPct = round1((churnedSchools.length / logoChurnDenom) * 100);

    // Cash collected & invoice totals in window
    const paidInWindow = scopedInvoices.filter((inv) => {
      if (inv.status !== "PAID") return false;
      const t = Date.parse(inv.paidAt || inv.createdAt);
      return Number.isFinite(t) && t >= win.startMs && t < win.endMs;
    });
    const grossCollectedPaise = paidInWindow.reduce((s, i) => s + i.amountPaise, 0);
    const { gstPaise: gstCollectedPaise } = extractInclusiveGst(grossCollectedPaise, gstTaxPercent);

    const unpaidInvoices = scopedInvoices.filter(
      (inv) => inv.status === "PENDING" || inv.status === "OVERDUE",
    );
    const overdueInvoices = scopedInvoices.filter((inv) => inv.status === "OVERDUE");
    const overduePaise = overdueInvoices.reduce((s, i) => s + i.amountPaise, 0);
    const overdue30PlusCount = overdueInvoices.filter((inv) => {
      const refMs = Date.parse(inv.periodEnd || inv.createdAt);
      return Number.isFinite(refMs) && nowMs - refMs > 30 * DAY_MS;
    }).length;

    const invoicedTotalForRate = grossCollectedPaise + unpaidInvoices.reduce((s, i) => s + i.amountPaise, 0);
    const collectionRatePct =
      invoicedTotalForRate > 0 ? round1((grossCollectedPaise / invoicedTotalForRate) * 100) : 0;

    // Deferred revenue: unearned pro-rata portion of active YEARLY paid invoices
    const deferredRevenuePaise = scopedInvoices
      .filter((inv) => inv.status === "PAID" && inv.billingCycle === "YEARLY")
      .reduce((sum, inv) => {
        const sMs = Date.parse(inv.periodStart);
        const eMs = Date.parse(inv.periodEnd);
        if (!Number.isFinite(sMs) || !Number.isFinite(eMs) || eMs <= nowMs || eMs <= sMs) {
          return sum;
        }
        const ratio = Math.min(1, Math.max(0, (eMs - nowMs) / (eMs - sMs)));
        return sum + Math.round(inv.amountPaise * ratio);
      }, 0);

    const arpaPaise = payingSchools.length > 0 ? Math.round(mrrPaise / payingSchools.length) : 0;
    const ltvPaise =
      logoChurnPct > 0 && arpaPaise > 0
        ? Math.round(arpaPaise / (logoChurnPct / 100))
        : null;

    // Trend chart buckets (Recognized MRR vs Gross Cash Collected)
    const buckets = buildTrendBuckets(filters.granularity, win.endMs);
    const trend: RevenueTrendPoint[] = buckets.map((b) => {
      const recognizedMrrPaise = payingSchools
        .filter((e) => Date.parse(e.school.createdAt) < b.endMs)
        .reduce((s, e) => s + schoolMrrPaise(e, priceMap), 0);
      const cashCollectedPaise = scopedInvoices
        .filter((inv) => {
          if (inv.status !== "PAID") return false;
          const t = Date.parse(inv.paidAt || inv.createdAt);
          return Number.isFinite(t) && t >= b.startMs && t < b.endMs;
        })
        .reduce((s, i) => s + i.amountPaise, 0);
      return {
        key: b.key,
        label: b.label,
        recognizedMrrPaise,
        cashCollectedPaise,
      };
    });

    // Plan mix bars
    const tiers: SaaSPlanValue[] = ["ENTERPRISE", "PROFESSIONAL", "ESSENTIAL", "CUSTOM"];
    const planMix = tiers.map((tier) => {
      const tierSchools = payingSchools.filter((e) => e.school.plan === tier);
      const tierMrr = tierSchools.reduce((s, e) => s + schoolMrrPaise(e, priceMap), 0);
      return {
        plan: tier,
        label: SAAS_PLAN_CATALOG[tier].name,
        schools: tierSchools.length,
        mrrPaise: tierMrr,
        sharePct: mrrPaise > 0 ? round1((tierMrr / mrrPaise) * 100) : 0,
      };
    });

    // Payment rail split from paid invoices
    const railMap = new Map<string, { key: string; label: string; count: number; amountPaise: number }>();
    for (const inv of paidInWindow) {
      const norm = normalizePaymentRailLabel(inv.paymentMode);
      const cur = railMap.get(norm.key) ?? { key: norm.key, label: norm.label, count: 0, amountPaise: 0 };
      cur.count += 1;
      cur.amountPaise += inv.amountPaise;
      railMap.set(norm.key, cur);
    }
    const paymentRails = Array.from(railMap.values())
      .map((r) => ({
        ...r,
        sharePct: grossCollectedPaise > 0 ? Math.round((r.amountPaise / grossCollectedPaise) * 100) : 0,
      }))
      .sort((a, b) => b.amountPaise - a.amountPaise);

    // Aging buckets
    const bucketDefs: Array<{
      key: Exclude<RevenueAgingBucketKey, "ALL">;
      label: string;
      filterStatus: "PENDING" | "OVERDUE";
    }> = [
      { key: "0_15", label: "0–15 Days", filterStatus: "PENDING" },
      { key: "16_30", label: "16–30 Days", filterStatus: "PENDING" },
      { key: "31_60", label: "31–60 Days", filterStatus: "OVERDUE" },
      { key: "60_PLUS", label: "60+ Days", filterStatus: "OVERDUE" },
    ];
    const agingBuckets: RevenueAgingBucket[] = bucketDefs.map((def) => {
      const hits = unpaidInvoices.filter((inv) => resolveAgingBucket(inv, nowMs) === def.key);
      return {
        ...def,
        count: hits.length,
        amountPaise: hits.reduce((s, i) => s + i.amountPaise, 0),
      };
    });

    // Invoice ledger enrichment & filtering
    const enrichedRows: RevenueInvoiceLedgerRow[] = scopedInvoices.map((inv) => {
      const schoolEntry = schoolById.get(inv.schoolId);
      const { subtotalPaise, gstPaise } = extractInclusiveGst(inv.amountPaise, gstTaxPercent);
      return {
        id: inv.id,
        schoolId: inv.schoolId,
        invoiceNumber: inv.invoiceNumber,
        schoolName: inv.schoolName,
        plan: inv.plan,
        planLabel: SAAS_PLAN_CATALOG[inv.plan]?.name ?? inv.plan,
        billingCycle: inv.billingCycle,
        state: (schoolEntry?.school.state || "").trim() || "Unspecified",
        subtotalPaise,
        gstPaise,
        totalPaise: inv.amountPaise,
        status: inv.status,
        paymentMode: inv.paymentMode,
        paymentReference: inv.paymentReference,
        paidAt: inv.paidAt,
        periodStart: inv.periodStart,
        periodEnd: inv.periodEnd,
        createdAt: inv.createdAt,
        agingBucketKey: resolveAgingBucket(inv, nowMs),
        remindedAt: reminderMap.get(inv.id) ?? null,
      };
    });

    const qLower = filters.q.trim().toLowerCase();
    const filteredLedgerRows = enrichedRows.filter((row) => {
      if (filters.status !== "ALL" && row.status !== filters.status) return false;
      if (filters.aging !== "ALL" && row.agingBucketKey !== filters.aging) return false;
      if (qLower) {
        const hit =
          row.schoolName.toLowerCase().includes(qLower) ||
          row.invoiceNumber.toLowerCase().includes(qLower) ||
          row.state.toLowerCase().includes(qLower);
        if (!hit) return false;
      }
      return true;
    });

    return {
      generatedAtIso: new Date(nowMs).toISOString(),
      timezone: "Asia/Kolkata",
      window: {
        label: win.label,
        startIso: new Date(win.startMs).toISOString(),
        endIso: new Date(win.endMs).toISOString(),
      },
      filters,
      availableStates,
      gstTaxPercent,
      kpis: {
        mrrPaise,
        mrrGrowthPct,
        activePayingSchools: payingSchools.length,
        arrPaise,
        arrGrowthPct: mrrGrowthPct,
        netNewMrrPaise,
        netNewGrowthPct: startMrrPaise > 0 ? mrrGrowthPct : null,
        nrrPct,
        grossCollectedPaise,
        collectionRatePct,
        overduePaise,
        overdueCount: overdueInvoices.length,
        overdue30PlusCount,
        arpaPaise,
        ltvPaise,
        ltvToCacAvailable: false,
        deferredRevenuePaise,
        gstCollectedPaise,
      },
      waterfall: {
        startMrrPaise,
        newBizMrrPaise,
        expansionMrrPaise,
        reactivationMrrPaise: 0,
        contractionMrrPaise: 0,
        churnMrrPaise,
        endMrrPaise: mrrPaise,
        netNewMrrPaise,
        logoChurnPct,
        hasUpgradeEventLedger: false,
      },
      trend,
      planMix,
      paymentRails,
      aging: {
        dunningRecoveryPct: invoicedTotalForRate > 0 ? collectionRatePct : null,
        buckets: agingBuckets,
      },
      addons: {
        hasAddonData: addonsRes.hasAddonData,
        totalMonthlyPaise: addonTotalMrrPaise,
        pctOfMrr: mrrPaise > 0 ? round1((addonTotalMrrPaise / mrrPaise) * 100) : 0,
        items: addonsRes.items,
      },
      ledger: {
        totalInvoicesInScope: enrichedRows.length,
        matchingCount: filteredLedgerRows.length,
        rows: filteredLedgerRows,
      },
    };
  },

  async sendInvoiceReminder(
    actor: { id: string; name: string; role: string; ipAddress?: string; userAgent?: string },
    invoiceId: string,
  ) {
    const invoices = await platformService.listInvoices();
    const invoice = invoices.find((i) => i.id === invoiceId);
    if (!invoice) {
      throw new NotFoundError("SaaS invoice");
    }
    if (invoice.status !== "PENDING" && invoice.status !== "OVERDUE") {
      throw new ValidationError("Reminders can only be sent for PENDING or OVERDUE invoices.");
    }

    const rupees = (invoice.amountPaise / 100).toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    const remindedAt = new Date().toISOString();

    await platformService
      .createAnnouncement(actor, {
        title: `Payment Reminder: ${invoice.invoiceNumber}`,
        message: `Your ScholoNix subscription invoice ${invoice.invoiceNumber} for ₹${rupees} is currently ${invoice.status}. Please complete settlement to avoid service interruption.`,
        severity: "WARNING",
        targetSchoolId: invoice.schoolId,
        isActive: true,
      })
      .catch(() => {
        // Announcement notice is best-effort if optional table isn't provisioned
      });

    await logAuditEvent({
      schoolId: invoice.schoolId,
      actorId: actor.id,
      action: "PLATFORM_INVOICE_REMINDER_SENT",
      entityType: "PlatformSubscriptionInvoice",
      entityId: invoice.id,
      details: {
        invoiceNumber: invoice.invoiceNumber,
        amountPaise: invoice.amountPaise,
        status: invoice.status,
      },
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
    });

    return {
      invoiceId: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      schoolId: invoice.schoolId,
      remindedAt,
    };
  },
};
