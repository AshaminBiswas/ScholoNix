import "server-only";
import { NotFoundError } from "@/lib/errors";
import { db } from "@/server/database/client";
import { authRepository } from "@/server/auth/auth-repository";
import { logAuditEvent } from "@/server/security/audit-logger";
import { platformPlansService } from "./platform-plans-service";
import { platformService } from "./platform-service";
import {
  SAAS_PLAN_CATALOG,
  type PlatformPlanRecord,
  type PlatformSchoolEntry,
  type SaaSPlanValue,
} from "@/modules/platform/types";
import type {
  SubscriptionAddonAttachRow,
  SubscriptionAnalyticsFilters,
  SubscriptionAnalyticsSnapshot,
  SubscriptionLedgerRow,
  SubscriptionRange,
  SubscriptionStatusFilter,
  SubscriptionVelocityPoint,
} from "@/modules/platform/subscription-analytics-types";

const IST_OFFSET_MS = 5.5 * 3_600_000;
const DAY_MS = 86_400_000;

function toIstParts(ms: number) {
  const d = new Date(ms + IST_OFFSET_MS);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth(), day: d.getUTCDate() };
}

function istMidnightUtcMs(year: number, month: number, day: number): number {
  return Date.UTC(year, month, day) - IST_OFFSET_MS;
}

function resolveWindow(range: SubscriptionRange, nowMs = Date.now()) {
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

function isTrial(e: PlatformSchoolEntry): boolean {
  return e.school.status === "TRIAL" || e.school.subscriptionStatus === "TRIALING";
}

function isCancelled(e: PlatformSchoolEntry): boolean {
  return (
    e.school.subscriptionStatus === "CANCELED" ||
    e.school.status === "SUSPENDED" ||
    e.school.status === "INACTIVE"
  );
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

interface SchoolAddonInfo {
  names: string[];
}

async function fetchSchoolAddonsMap(): Promise<{
  hasAddonData: boolean;
  bySchool: Map<string, SchoolAddonInfo>;
  byAddon: Map<string, { addonId: string; name: string; schoolsCount: number }>;
}> {
  const empty = {
    hasAddonData: false,
    bySchool: new Map<string, SchoolAddonInfo>(),
    byAddon: new Map<string, { addonId: string; name: string; schoolsCount: number }>(),
  };
  if (!(await authRepository.canUsePrismaForPlatform())) return empty;

  try {
    return await db.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT set_config('app.platform_admin', 'true', true)`;
        const rows = await tx.schoolAddon.findMany({
          where: { status: "ACTIVE" },
          include: { addon: { select: { id: true, name: true } } },
        });
        const bySchool = new Map<string, SchoolAddonInfo>();
        const byAddon = new Map<string, { addonId: string; name: string; schoolsCount: number }>();
        for (const r of rows) {
          const curSchool = bySchool.get(r.schoolId) ?? { names: [] };
          curSchool.names.push(r.addon.name);
          bySchool.set(r.schoolId, curSchool);

          const curAddon = byAddon.get(r.addonId) ?? {
            addonId: r.addonId,
            name: r.addon.name,
            schoolsCount: 0,
          };
          curAddon.schoolsCount += 1;
          byAddon.set(r.addonId, curAddon);
        }
        return { hasAddonData: true, bySchool, byAddon };
      },
      { maxWait: 8_000, timeout: 15_000 },
    );
  } catch {
    return empty;
  }
}

export const platformSubscriptionAnalyticsService = {
  async getSubscriptionSnapshot(
    filters: SubscriptionAnalyticsFilters,
  ): Promise<SubscriptionAnalyticsSnapshot> {
    const nowMs = Date.now();
    const win = resolveWindow(filters.range, nowMs);

    const [
      allSchools,
      allInvoices,
      plans,
      coupons,
      redemptions,
      renewalLogs,
      addonData,
    ] = await Promise.all([
      platformService.listSchools(),
      platformService.listInvoices(),
      platformPlansService.listPlans({ includeInactive: true }).catch(() => [] as PlatformPlanRecord[]),
      platformPlansService.listCoupons().catch(() => []),
      platformPlansService.listRedemptions().catch(() => []),
      platformService.listAuditLogs({ q: "PLATFORM_RENEWAL_LINK_SENT" }).catch(() => []),
      fetchSchoolAddonsMap(),
    ]);

    const priceMap = buildPlanPriceMap(plans);
    const renewalSentMap = new Map<string, string>();
    for (const log of renewalLogs) {
      if (log.action === "PLATFORM_RENEWAL_LINK_SENT" && !renewalSentMap.has(log.entityId)) {
        renewalSentMap.set(log.entityId, log.createdAt);
      }
    }

    // Latest paid invoice per school to infer auto-renew vs manual honestly
    const latestPaidBySchool = new Map<string, { mode: string; periodEnd: string }>();
    for (const inv of allInvoices) {
      if (inv.status !== "PAID") continue;
      const existing = latestPaidBySchool.get(inv.schoolId);
      if (!existing || Date.parse(inv.createdAt) > Date.parse(existing.periodEnd)) {
        latestPaidBySchool.set(inv.schoolId, {
          mode: (inv.paymentMode || "").toUpperCase(),
          periodEnd: inv.periodEnd,
        });
      }
    }

    const resolveRenewalMode = (schoolId: string): "AUTO_RENEW" | "MANUAL" => {
      const latest = latestPaidBySchool.get(schoolId);
      if (!latest) return "MANUAL";
      if (
        latest.mode.includes("AUTO") ||
        latest.mode.includes("MANDATE") ||
        latest.mode.includes("STRIPE")
      ) {
        return "AUTO_RENEW";
      }
      return "MANUAL";
    };

    // Apply primary dimension filters (plan, cycle, renewal)
    const scopedSchools = allSchools.filter((e) => {
      if (filters.plan !== "ALL" && e.school.plan !== filters.plan) return false;
      if (filters.cycle !== "ALL" && e.school.billingCycle !== filters.cycle) return false;
      if (filters.renewal !== "ALL" && resolveRenewalMode(e.school.id) !== filters.renewal) {
        return false;
      }
      return true;
    });

    const paying = scopedSchools.filter(isActivePaying);
    const trials = scopedSchools.filter(isTrial);
    const cancelled = scopedSchools.filter(isCancelled);

    const newPayingInWindow = paying.filter((e) => {
      const t = Date.parse(e.school.createdAt);
      return Number.isFinite(t) && t >= win.startMs && t < win.endMs;
    }).length;

    const totalMrrPaise = paying.reduce((s, e) => s + schoolMrrPaise(e, priceMap), 0);
    const churnedMrrPaise = cancelled.reduce((s, e) => s + schoolMrrPaise(e, priceMap), 0);
    const churnDenom = Math.max(1, paying.length + cancelled.length);
    const churnRatePct = round1((cancelled.length / churnDenom) * 100);
    const renewalRatePct = round1(100 - churnRatePct);
    const trialConversionPct = round1(
      (paying.length / Math.max(1, paying.length + trials.length)) * 100,
    );

    const annualSchools = paying.filter((e) => e.school.billingCycle === "YEARLY");
    const monthlySchools = paying.filter((e) => e.school.billingCycle === "MONTHLY");
    const payingDenom = Math.max(1, paying.length);
    const annualBillingSharePct = round1((annualSchools.length / payingDenom) * 100);

    const autoRenewCount = paying.filter((e) => resolveRenewalMode(e.school.id) === "AUTO_RENEW").length;
    const manualRenewCount = paying.length - autoRenewCount;
    const autoRenewPct = paying.length > 0 ? Math.round((autoRenewCount / paying.length) * 100) : 0;
    const manualRenewPct = paying.length > 0 ? 100 - autoRenewPct : 0;

    const addonAttachedSchools = paying.filter((e) => addonData.bySchool.has(e.school.id)).length;
    const addonAttachRatePct = round1((addonAttachedSchools / payingDenom) * 100);

    const couponDiscountPaise = redemptions.reduce((s, r) => s + r.discountPaise, 0);
    const discountPctOfMrr =
      totalMrrPaise > 0 ? round1((couponDiscountPaise / totalMrrPaise) * 100) : 0;

    const avgTenureMonths =
      paying.length > 0
        ? round1(
            paying.reduce((s, e) => {
              const months = Math.max(0, (nowMs - Date.parse(e.school.createdAt)) / (30.44 * DAY_MS));
              return s + months;
            }, 0) / paying.length,
          )
        : 0;

    // Lifecycle classification + ledger enrichment
    const enrichRow = (e: PlatformSchoolEntry): SubscriptionLedgerRow => {
      const renewalMode = resolveRenewalMode(e.school.id);
      const latestPaid = latestPaidBySchool.get(e.school.id);
      const addonInfo = addonData.bySchool.get(e.school.id);
      const nextBillingOrEndIso = isTrial(e)
        ? e.school.trialEndsAt
        : latestPaid?.periodEnd ?? e.school.trialEndsAt;

      let lifecycleStatus: Exclude<SubscriptionStatusFilter, "ALL"> = "ACTIVE";
      let note = "Subscription active";

      if (isCancelled(e)) {
        lifecycleStatus = "CANCELLED";
        note = e.school.suspendedReason || "Subscription canceled or inactive";
      } else if (e.school.subscriptionStatus === "PAST_DUE") {
        lifecycleStatus = "RENEWAL_DUE";
        note = "Payment past due — renewal link recommended";
      } else if (isTrial(e)) {
        if (e.school.trialEndsAt) {
          const msLeft = Date.parse(e.school.trialEndsAt) - nowMs;
          if (Number.isFinite(msLeft) && msLeft <= 7 * DAY_MS) {
            lifecycleStatus = "RENEWAL_DUE";
            note = msLeft < 0 ? "Trial expired — conversion follow-up" : "Trial ending within 7 days";
          } else {
            lifecycleStatus = "TRIAL";
            note = "Active onboarding trial";
          }
        } else {
          lifecycleStatus = "TRIAL";
          note = "Active onboarding trial";
        }
      } else if (latestPaid?.periodEnd) {
        const msLeft = Date.parse(latestPaid.periodEnd) - nowMs;
        if (Number.isFinite(msLeft) && msLeft >= 0 && msLeft <= 7 * DAY_MS) {
          lifecycleStatus = "RENEWAL_DUE";
          note = "Paid term renewing within 7 days";
        }
      }

      return {
        id: e.school.id,
        subId: e.school.uniqueId || e.school.code || e.school.id.slice(0, 8).toUpperCase(),
        schoolId: e.school.id,
        schoolName: e.school.name,
        plan: e.school.plan,
        planLabel: SAAS_PLAN_CATALOG[e.school.plan]?.name ?? e.school.plan,
        billingCycle: e.school.billingCycle,
        renewalMode,
        addonsLabel:
          addonInfo && addonInfo.names.length > 0
            ? addonInfo.names.slice(0, 2).join(", ")
            : isTrial(e)
              ? "None (Trial)"
              : "None",
        mrrPaise: isActivePaying(e) ? schoolMrrPaise(e, priceMap) : 0,
        lifecycleStatus,
        nextBillingOrEndIso,
        note,
        renewalLinkSentAt: renewalSentMap.get(e.school.id) ?? null,
      };
    };

    const allLedgerRows = scopedSchools.map(enrichRow);
    const renewalsDue7d = allLedgerRows.filter((r) => r.lifecycleStatus === "RENEWAL_DUE").length;

    const qLower = filters.q.trim().toLowerCase();
    const filteredRows = allLedgerRows.filter((r) => {
      if (filters.status !== "ALL" && r.lifecycleStatus !== filters.status) return false;
      if (qLower) {
        const hit =
          r.schoolName.toLowerCase().includes(qLower) ||
          r.subId.toLowerCase().includes(qLower) ||
          r.planLabel.toLowerCase().includes(qLower);
        if (!hit) return false;
      }
      return true;
    });

    // 6-Month velocity series
    const istNow = toIstParts(win.endMs - 1);
    const velocitySeries: SubscriptionVelocityPoint[] = [];
    for (let i = 5; i >= 0; i -= 1) {
      const dt = new Date(Date.UTC(istNow.year, istNow.month - i, 1));
      const nextDt = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 1));
      const bStart = istMidnightUtcMs(dt.getUTCFullYear(), dt.getUTCMonth(), 1);
      const bEnd = Math.min(win.endMs, istMidnightUtcMs(nextDt.getUTCFullYear(), nextDt.getUTCMonth(), 1));
      const bucket = scopedSchools.filter((e) => {
        const t = Date.parse(e.school.createdAt);
        return Number.isFinite(t) && t >= bStart && t < bEnd;
      });
      const bPaying = bucket.filter(isActivePaying).length;
      const bTrial = bucket.filter(isTrial).length;
      velocitySeries.push({
        key: `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}`,
        label: dt.toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" }),
        shortLabel: dt.toLocaleDateString("en-IN", { month: "short", timeZone: "UTC" }),
        newPaying: bPaying,
        trialSignups: bTrial,
        cancelled: bucket.filter(isCancelled).length,
        trialConversionPct: round1((bPaying / Math.max(1, bPaying + bTrial)) * 100),
      });
    }

    // Plan cards
    const tiers: SaaSPlanValue[] = ["ENTERPRISE", "PROFESSIONAL", "ESSENTIAL", "CUSTOM"];
    const planCards = tiers.map((tier) => {
      const matches = scopedSchools.filter((e) => e.school.plan === tier);
      const tierPaying = matches.filter(isActivePaying);
      const tierCancelled = matches.filter(isCancelled);
      return {
        plan: tier,
        label: SAAS_PLAN_CATALOG[tier].name,
        schools: matches.length,
        mrrPaise: tierPaying.reduce((s, e) => s + schoolMrrPaise(e, priceMap), 0),
        churnPct:
          matches.length > 0
            ? round1((tierCancelled.length / Math.max(1, tierPaying.length + tierCancelled.length)) * 100)
            : 0,
      };
    });

    const topCoupons = [...coupons]
      .sort((a, b) => b.redemptionsCount - a.redemptionsCount)
      .slice(0, 3)
      .map((c) => ({
        id: c.id,
        code: c.code,
        title: c.title,
        redemptions: c.redemptionsCount,
        discountPaise: c.totalDiscountPaise,
      }));

    const addonAttach: SubscriptionAddonAttachRow[] = Array.from(addonData.byAddon.values())
      .map((a) => ({
        addonId: a.addonId,
        name: a.name,
        schoolsCount: a.schoolsCount,
        attachPct: round1((a.schoolsCount / payingDenom) * 100),
      }))
      .sort((a, b) => b.schoolsCount - a.schoolsCount)
      .slice(0, 4);

    return {
      generatedAtIso: new Date(nowMs).toISOString(),
      timezone: "Asia/Kolkata",
      window: {
        label: win.label,
        startIso: new Date(win.startMs).toISOString(),
        endIso: new Date(win.endMs).toISOString(),
      },
      filters,
      kpis: {
        activeSubscriptions: paying.length,
        newPayingInWindow,
        cancelledCount: cancelled.length,
        netDelta: newPayingInWindow - cancelled.length,
        activeTrials: trials.length,
        trialConversionPct,
        renewalRatePct,
        renewalsDue7d,
        planUpgradeEvents: 0,
        planDowngradeEvents: 0,
        hasPlanMigrationLedger: false,
        churnedMrrPaise,
        churnRatePct,
        annualBillingSharePct,
        annualSchoolsCount: annualSchools.length,
        monthlySchoolsCount: monthlySchools.length,
        addonAttachRatePct,
        addonAttachedSchools,
        couponDiscountPaise,
        discountPctOfMrr,
        avgTenureMonths,
        autoRenewCount,
        autoRenewPct,
        manualRenewCount,
        manualRenewPct,
        totalMrrPaise,
      },
      velocitySeries,
      planCards,
      topCoupons,
      addonAttach,
      hasAddonData: addonData.hasAddonData,
      ledger: {
        totalInScope: allLedgerRows.length,
        matchingCount: filteredRows.length,
        rows: filteredRows,
      },
    };
  },

  async sendRenewalLink(
    actor: { id: string; name: string; role: string; ipAddress?: string; userAgent?: string },
    input: { schoolId: string; note?: string },
  ) {
    const schools = await platformService.listSchools();
    const match = schools.find((e) => e.school.id === input.schoolId);
    if (!match) {
      throw new NotFoundError("School");
    }

    const sentAt = new Date().toISOString();
    const msg =
      input.note?.trim() ||
      `Your ScholoNix ${match.school.plan} subscription renewal is ready. Please review and complete renewal under Settings → Billing to keep all modules active.`;

    await platformService
      .createAnnouncement(actor, {
        title: `Subscription Renewal Link: ${match.school.name}`,
        message: msg,
        severity: "WARNING",
        targetSchoolId: match.school.id,
        isActive: true,
      })
      .catch(() => {
        // Best-effort announcement
      });

    await logAuditEvent({
      schoolId: match.school.id,
      actorId: actor.id,
      action: "PLATFORM_RENEWAL_LINK_SENT",
      entityType: "School",
      entityId: match.school.id,
      details: { plan: match.school.plan, billingCycle: match.school.billingCycle },
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
    });

    return {
      schoolId: match.school.id,
      schoolName: match.school.name,
      sentAt,
    };
  },
};
