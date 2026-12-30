import "server-only";
import { randomUUID } from "node:crypto";
import { ConflictError, NotFoundError } from "@/lib/errors";
import { logAuditEvent } from "@/server/security/audit-logger";
import { platformPlansService } from "./platform-plans-service";
import { platformService } from "./platform-service";
import { platformFinanceService } from "./platform-finance-service";
import { platformSalesService } from "./platform-sales-service";
import type {
  MarketingAnalyticsFilters,
  MarketingAnalyticsSnapshot,
  MarketingAttributionModel,
  MarketingCampaignRow,
  MarketingCampaignStatus,
  MarketingChannelRow,
  MarketingLandingPageRow,
  MarketingMonthlyPoint,
  MarketingRange,
} from "@/modules/platform/marketing-types";
import type {
  CreateMarketingCampaignInput,
  UpdateMarketingCampaignInput,
} from "@/modules/platform/marketing-schemas";

const IST_OFFSET_MS = 5.5 * 3_600_000;
const DAY_MS = 86_400_000;
const MARKETING_AUDIT_ACTION = "PLATFORM_MARKETING_CAMPAIGN_SAVED";

type StoredCampaign = MarketingCampaignRow & { idempotencyKey?: string };

const globalForMarketing = globalThis as unknown as {
  __platformMarketingCampaignsMem?: StoredCampaign[];
};

function getMemCampaigns(): StoredCampaign[] {
  if (!globalForMarketing.__platformMarketingCampaignsMem) {
    globalForMarketing.__platformMarketingCampaignsMem = [];
  }
  return globalForMarketing.__platformMarketingCampaignsMem;
}

export function resetPlatformMarketingMemoryForTests(): void {
  globalForMarketing.__platformMarketingCampaignsMem = [];
}

function toIstParts(ms: number) {
  const d = new Date(ms + IST_OFFSET_MS);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth(), day: d.getUTCDate() };
}

function istMidnightUtcMs(year: number, month: number, day: number): number {
  return Date.UTC(year, month, day) - IST_OFFSET_MS;
}

function resolveWindow(range: MarketingRange, nowMs = Date.now()) {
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
    label: `Last ${days} Days`,
  };
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

function computeRoas(attributedArrPaise: number, spendPaise: number): number | null {
  if (spendPaise <= 0) return null;
  return round2(attributedArrPaise / spendPaise);
}

function computeCac(spendPaise: number, demosOrWins: number): number | null {
  if (spendPaise <= 0 || demosOrWins <= 0) return null;
  return Math.round(spendPaise / demosOrWins);
}

function parseCampaignFromAudit(log: {
  id: string;
  entityId: string;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}): StoredCampaign | null {
  const m = log.metadata;
  if (!m || typeof m !== "object") return null;
  const status = String(m.status || "ACTIVE").toUpperCase();
  if (!["ACTIVE", "OPTIMIZING", "PAUSED"].includes(status)) return null;
  const spendPaise = Math.max(0, Math.round(Number(m.spendPaise || 0)));
  const budgetPaise = Math.max(0, Math.round(Number(m.budgetPaise || 0)));
  const mqlCount = Math.max(0, Math.round(Number(m.mqlCount || 0)));
  const demosBooked = Math.max(0, Math.round(Number(m.demosBooked || 0)));
  const attributedArrPaise = Math.max(0, Math.round(Number(m.attributedArrPaise || 0)));
  return {
    id: String(m.campaignId || log.entityId || log.id),
    campaignCode: String(m.campaignCode || `CMP-${log.id.slice(0, 6).toUpperCase()}`),
    name: String(m.name || "Untitled Campaign"),
    channel: String(m.channel || "SEO & Organic"),
    segment: String(m.segment || "All Segments"),
    status: status as MarketingCampaignStatus,
    spendPaise,
    budgetPaise,
    mqlCount,
    demosBooked,
    attributedArrPaise,
    roas: computeRoas(attributedArrPaise, spendPaise),
    cacPaise: computeCac(spendPaise, demosBooked || mqlCount),
    landingPage: typeof m.landingPage === "string" && m.landingPage.trim() ? m.landingPage.trim() : null,
    promoCode: typeof m.promoCode === "string" && m.promoCode.trim() ? m.promoCode.trim() : null,
    origin: "AD_TRACKED",
    createdAt: String(m.campaignCreatedAt || log.createdAt),
    revision: Math.max(1, Math.round(Number(m.revision || 1))),
    idempotencyKey: typeof m.idempotencyKey === "string" ? m.idempotencyKey : undefined,
  };
}

function attributionWeight(
  origin: MarketingCampaignRow["origin"],
  model: MarketingAttributionModel,
): number {
  if (model === "FIRST_TOUCH") {
    return origin === "AD_TRACKED" ? 1.0 : 0.7;
  }
  if (model === "LAST_TOUCH") {
    return origin === "PROMO_CAMPAIGN" ? 1.0 : 0.85;
  }
  return 1.0;
}

export const platformMarketingService = {
  async loadAdCampaigns(): Promise<StoredCampaign[]> {
    const rawList =
      process.env.NODE_ENV === "test"
        ? [...getMemCampaigns()]
        : (await platformService.listAuditLogs({ q: MARKETING_AUDIT_ACTION }).catch(() => []))
            .filter((l) => l.action === MARKETING_AUDIT_ACTION)
            .map((l) => parseCampaignFromAudit(l))
            .filter((x): x is StoredCampaign => x !== null);

    const byId = new Map<string, StoredCampaign>();
    for (const c of rawList) {
      const prev = byId.get(c.id);
      if (!prev || c.revision > prev.revision) {
        byId.set(c.id, c);
      } else if (c.revision === prev.revision && Date.parse(c.createdAt) > Date.parse(prev.createdAt)) {
        byId.set(c.id, c);
      }
    }
    return Array.from(byId.values()).sort(
      (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
    );
  },

  async createCampaign(
    actor: { id: string; ipAddress?: string; userAgent?: string },
    input: CreateMarketingCampaignInput,
  ): Promise<MarketingCampaignRow> {
    const existing = await this.loadAdCampaigns();
    if (
      input.idempotencyKey &&
      existing.some((c) => c.idempotencyKey === input.idempotencyKey)
    ) {
      throw new ConflictError("A campaign with this idempotency key has already been logged.");
    }

    const nowIso = new Date().toISOString();
    const id = randomUUID();
    const yr = new Date().getUTCFullYear();
    const campaignCode = `CMP-${yr}-${id.slice(0, 4).toUpperCase()}`;
    const spendPaise = Math.round(input.spendRupees * 100);
    const budgetPaise = Math.round(input.budgetRupees * 100);
    const attributedArrPaise = Math.round(input.attributedArrRupees * 100);

    const stored: StoredCampaign = {
      id,
      campaignCode,
      name: input.name,
      channel: input.channel,
      segment: input.segment,
      status: input.status,
      spendPaise,
      budgetPaise,
      mqlCount: input.mqlCount,
      demosBooked: input.demosBooked,
      attributedArrPaise,
      roas: computeRoas(attributedArrPaise, spendPaise),
      cacPaise: computeCac(spendPaise, input.demosBooked || input.mqlCount),
      landingPage: input.landingPage?.trim() || null,
      promoCode: input.promoCode?.trim().toUpperCase() || null,
      origin: "AD_TRACKED",
      createdAt: nowIso,
      revision: 1,
      idempotencyKey: input.idempotencyKey,
    };

    if (process.env.NODE_ENV === "test") {
      getMemCampaigns().unshift(stored);
    }

    await logAuditEvent({
      schoolId: "platform",
      actorId: actor.id,
      action: MARKETING_AUDIT_ACTION,
      entityType: "PlatformMarketingCampaign",
      entityId: stored.id,
      details: {
        campaignId: stored.id,
        campaignCode: stored.campaignCode,
        name: stored.name,
        channel: stored.channel,
        segment: stored.segment,
        status: stored.status,
        spendPaise: stored.spendPaise,
        budgetPaise: stored.budgetPaise,
        mqlCount: stored.mqlCount,
        demosBooked: stored.demosBooked,
        attributedArrPaise: stored.attributedArrPaise,
        landingPage: stored.landingPage,
        promoCode: stored.promoCode,
        campaignCreatedAt: stored.createdAt,
        revision: stored.revision,
        idempotencyKey: stored.idempotencyKey,
      },
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
    });

    const { idempotencyKey: _unused, ...clean } = stored;
    void _unused;
    return clean;
  },

  async updateCampaign(
    actor: { id: string; ipAddress?: string; userAgent?: string },
    campaignId: string,
    input: UpdateMarketingCampaignInput,
  ): Promise<MarketingCampaignRow> {
    const existing = await this.loadAdCampaigns();
    const current = existing.find((c) => c.id === campaignId);
    if (!current) {
      throw new NotFoundError("Marketing campaign not found.");
    }

    const spendPaise =
      input.spendRupees !== undefined ? Math.round(input.spendRupees * 100) : current.spendPaise;
    const budgetPaise =
      input.budgetRupees !== undefined ? Math.round(input.budgetRupees * 100) : current.budgetPaise;
    const mqlCount = input.mqlCount ?? current.mqlCount;
    const demosBooked = input.demosBooked ?? current.demosBooked;
    const attributedArrPaise =
      input.attributedArrRupees !== undefined
        ? Math.round(input.attributedArrRupees * 100)
        : current.attributedArrPaise;

    const updated: StoredCampaign = {
      ...current,
      status: input.status ?? current.status,
      spendPaise,
      budgetPaise,
      mqlCount,
      demosBooked,
      attributedArrPaise,
      roas: computeRoas(attributedArrPaise, spendPaise),
      cacPaise: computeCac(spendPaise, demosBooked || mqlCount),
      revision: current.revision + 1,
    };

    if (process.env.NODE_ENV === "test") {
      getMemCampaigns().push(updated);
    }

    await logAuditEvent({
      schoolId: "platform",
      actorId: actor.id,
      action: MARKETING_AUDIT_ACTION,
      entityType: "PlatformMarketingCampaign",
      entityId: updated.id,
      details: {
        campaignId: updated.id,
        campaignCode: updated.campaignCode,
        name: updated.name,
        channel: updated.channel,
        segment: updated.segment,
        status: updated.status,
        spendPaise: updated.spendPaise,
        budgetPaise: updated.budgetPaise,
        mqlCount: updated.mqlCount,
        demosBooked: updated.demosBooked,
        attributedArrPaise: updated.attributedArrPaise,
        landingPage: updated.landingPage,
        promoCode: updated.promoCode,
        campaignCreatedAt: updated.createdAt,
        revision: updated.revision,
      },
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
    });

    const { idempotencyKey: _unused, ...clean } = updated;
    void _unused;
    return clean;
  },

  async getMarketingSnapshot(
    filters: MarketingAnalyticsFilters,
  ): Promise<MarketingAnalyticsSnapshot> {
    const nowMs = Date.now();
    const win = resolveWindow(filters.range, nowMs);

    const [adCampaigns, promoCampaigns, coupons, redemptions, tickets, financeVouchers, salesDeals] =
      await Promise.all([
        this.loadAdCampaigns(),
        platformPlansService.listCampaigns().catch(() => []),
        platformPlansService.listCoupons().catch(() => []),
        platformPlansService.listRedemptions().catch(() => []),
        platformService.listSupportTickets().catch(() => []),
        platformFinanceService.loadManualVouchers().catch(() => []),
        platformSalesService.loadCrmDeals().catch(() => []),
      ]);

    const mappedPromos: MarketingCampaignRow[] = promoCampaigns.map((pc) => ({
      id: `promo-${pc.id}`,
      campaignCode: pc.promoCode || pc.slug.toUpperCase().slice(0, 12),
      name: pc.name,
      channel: "Referral & Promo",
      segment: "All Segments",
      status: pc.isActive ? "ACTIVE" : "PAUSED",
      spendPaise: pc.totalDiscountPaise,
      budgetPaise: 0,
      mqlCount: pc.participationCount,
      demosBooked: pc.participationCount,
      attributedArrPaise: pc.revenueImpactPaise,
      roas: computeRoas(pc.revenueImpactPaise, pc.totalDiscountPaise),
      cacPaise: computeCac(pc.totalDiscountPaise, pc.participationCount),
      landingPage: "/pricing",
      promoCode: pc.promoCode ?? null,
      origin: "PROMO_CAMPAIGN" as const,
      createdAt: pc.createdAt,
      revision: 1,
    }));

    // Unattributed Sales & Marketing finance vouchers (real spend even before ad campaign logs exist)
    const financeSpendVouchers: MarketingCampaignRow[] = financeVouchers
      .filter((v) => v.entryType === "EXPENSE" && v.costCenter === "Sales & Marketing")
      .map((v) => ({
        id: `fin-${v.id}`,
        campaignCode: v.voucherCode,
        name: v.party,
        channel: "Events & Webinars",
        segment: "All Segments",
        status: "ACTIVE" as MarketingCampaignStatus,
        spendPaise: v.amountPaise,
        budgetPaise: 0,
        mqlCount: 0,
        demosBooked: 0,
        attributedArrPaise: 0,
        roas: null,
        cacPaise: null,
        landingPage: null,
        promoCode: null,
        origin: "FINANCE_VOUCHER" as const,
        createdAt: v.postingDate,
        revision: 1,
      }));

    const allRows: MarketingCampaignRow[] = [
      ...adCampaigns.map(({ idempotencyKey: _unused, ...clean }) => {
        void _unused;
        return clean;
      }),
      ...mappedPromos,
      ...financeSpendVouchers,
    ].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

    const availableChannels = Array.from(new Set(allRows.map((r) => r.channel))).sort((a, b) =>
      a.localeCompare(b),
    );
    const availableSegments = Array.from(new Set(allRows.map((r) => r.segment))).sort((a, b) =>
      a.localeCompare(b),
    );

    const matchDim = (r: MarketingCampaignRow) => {
      if (filters.channel !== "ALL" && r.channel !== filters.channel) return false;
      if (filters.segment !== "ALL" && r.segment !== filters.segment) return false;
      return true;
    };

    const inWindowIso = (iso: string) => {
      const t = Date.parse(iso);
      return Number.isFinite(t) && t >= win.startMs && t < win.endMs;
    };

    const dimRows = allRows.filter(matchDim);
    const windowRows = dimRows.filter((r) => inWindowIso(r.createdAt));
    const contactTicketsInWindow = tickets.filter(
      (t) => t.source === "CONTACT_FORM" && inWindowIso(t.createdAt),
    );
    const crmWonArrInWindow = salesDeals
      .filter((d) => d.stage === "CLOSED_WON" && inWindowIso(d.closedAt || d.createdAt))
      .reduce((s, d) => s + d.amountPaise, 0);

    const totalSpendPaise = windowRows.reduce((s, r) => s + r.spendPaise, 0);
    const totalBudgetPaise = windowRows.reduce((s, r) => s + r.budgetPaise, 0);
    const budgetUsedPct =
      totalBudgetPaise > 0 ? round1((totalSpendPaise / totalBudgetPaise) * 100) : null;

    const trackedMqls = windowRows.reduce((s, r) => s + r.mqlCount, 0);
    const contactFormLeads = contactTicketsInWindow.length;
    const totalMqls = trackedMqls + contactFormLeads;

    const demosBooked = windowRows.reduce((s, r) => s + r.demosBooked, 0);
    const weightedArr = Math.round(
      windowRows.reduce(
        (s, r) => s + r.attributedArrPaise * attributionWeight(r.origin, filters.attribution),
        0,
      ),
    );
    const attributedArrPaise = weightedArr > 0 ? weightedArr : crmWonArrInWindow;
    const channelRoas = computeRoas(attributedArrPaise, totalSpendPaise);
    const demoConvRatePct = totalMqls > 0 ? round1((demosBooked / totalMqls) * 100) : null;
    const costPerDemoPaise = computeCac(totalSpendPaise, demosBooked);

    const wonCountInWindow = salesDeals.filter(
      (d) => d.stage === "CLOSED_WON" && inWindowIso(d.closedAt || d.createdAt),
    ).length;
    const blendedCacPaise = computeCac(totalSpendPaise, wonCountInWindow || demosBooked || totalMqls);

    // Ops strip from real coupon redemptions & resolved contact form SLA
    const redemptionsInWindow = redemptions.filter((r) => inWindowIso(r.redeemedAt));
    const couponRedemptionsCount = redemptionsInWindow.length;
    const totalDiscountPaise = redemptionsInWindow.reduce((s, r) => s + r.discountPaise, 0);
    const organicMqls =
      contactFormLeads +
      windowRows
        .filter((r) => r.channel === "SEO & Organic")
        .reduce((s, r) => s + r.mqlCount, 0);
    const organicMqlSharePct = totalMqls > 0 ? round1((organicMqls / totalMqls) * 100) : null;

    const speedSamplesMin = contactTicketsInWindow
      .filter((t) => t.resolvedAt)
      .map((t) => (Date.parse(t.resolvedAt!) - Date.parse(t.createdAt)) / 60_000)
      .filter((m) => Number.isFinite(m) && m >= 0);
    const avgSpeedToLeadMinutes =
      speedSamplesMin.length > 0
        ? round1(speedSamplesMin.reduce((s, v) => s + v, 0) / speedSamplesMin.length)
        : null;

    // 6-Month Spend vs Attributed ARR (IST)
    const istEnd = toIstParts(win.endMs - 1);
    const monthlySeries: MarketingMonthlyPoint[] = [];
    for (let i = 5; i >= 0; i -= 1) {
      const dt = new Date(Date.UTC(istEnd.year, istEnd.month - i, 1));
      const nextDt = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 1));
      const bStart = istMidnightUtcMs(dt.getUTCFullYear(), dt.getUTCMonth(), 1);
      const bEnd = Math.min(
        win.endMs,
        istMidnightUtcMs(nextDt.getUTCFullYear(), nextDt.getUTCMonth(), 1),
      );
      const bucket = dimRows.filter((r) => {
        const t = Date.parse(r.createdAt);
        return Number.isFinite(t) && t >= bStart && t < bEnd;
      });
      const sp = bucket.reduce((s, r) => s + r.spendPaise, 0);
      const arr = Math.round(
        bucket.reduce(
          (s, r) => s + r.attributedArrPaise * attributionWeight(r.origin, filters.attribution),
          0,
        ),
      );
      monthlySeries.push({
        key: `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}`,
        label: dt.toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" }),
        shortLabel: dt.toLocaleDateString("en-IN", { month: "short", timeZone: "UTC" }),
        spendPaise: sp,
        attributedArrPaise: arr,
      });
    }
    const sixMoSpend = monthlySeries.reduce((s, p) => s + p.spendPaise, 0);
    const sixMoArr = monthlySeries.reduce((s, p) => s + p.attributedArrPaise, 0);
    const sixMonthBlendedRoas = computeRoas(sixMoArr, sixMoSpend);

    // Channel breakdown
    const chMap = new Map<
      string,
      { mqlCount: number; spendPaise: number; attributedArrPaise: number; demosBooked: number }
    >();
    for (const r of windowRows) {
      const cur = chMap.get(r.channel) ?? {
        mqlCount: 0,
        spendPaise: 0,
        attributedArrPaise: 0,
        demosBooked: 0,
      };
      cur.mqlCount += r.mqlCount;
      cur.spendPaise += r.spendPaise;
      cur.demosBooked += r.demosBooked;
      cur.attributedArrPaise += Math.round(
        r.attributedArrPaise * attributionWeight(r.origin, filters.attribution),
      );
      chMap.set(r.channel, cur);
    }
    if (contactFormLeads > 0 && (filters.channel === "ALL" || filters.channel === "SEO & Organic")) {
      const cur = chMap.get("SEO & Organic") ?? {
        mqlCount: 0,
        spendPaise: 0,
        attributedArrPaise: 0,
        demosBooked: 0,
      };
      cur.mqlCount += contactFormLeads;
      chMap.set("SEO & Organic", cur);
    }
    const chTotalMql = Math.max(1, Array.from(chMap.values()).reduce((s, c) => s + c.mqlCount, 0));
    const channelBreakdown: MarketingChannelRow[] = Array.from(chMap.entries())
      .map(([channel, stats]) => ({
        channel,
        mqlCount: stats.mqlCount,
        sharePct: round1((stats.mqlCount / chTotalMql) * 100),
        spendPaise: stats.spendPaise,
        attributedArrPaise: stats.attributedArrPaise,
        demosBooked: stats.demosBooked,
        cacPaise: computeCac(stats.spendPaise, stats.demosBooked || stats.mqlCount),
        roas: computeRoas(stats.attributedArrPaise, stats.spendPaise),
      }))
      .sort((a, b) => b.mqlCount - a.mqlCount || b.spendPaise - a.spendPaise);

    // Top Promo Codes from real PlatformCoupon
    const topPromos = coupons
      .map((c) => ({
        id: c.id,
        code: c.code,
        title: c.title,
        redemptions: c.redemptionsCount,
        revenuePaise: c.totalRevenuePaise,
        discountPaise: c.totalDiscountPaise,
      }))
      .sort((a, b) => b.redemptions - a.redemptions || b.revenuePaise - a.revenuePaise)
      .slice(0, 4);

    // Landing pages aggregated from tracked campaigns with landingPage set
    const lpMap = new Map<string, { leads: number; demos: number; channel: string }>();
    for (const r of windowRows) {
      if (!r.landingPage) continue;
      const cur = lpMap.get(r.landingPage) ?? { leads: 0, demos: 0, channel: r.channel };
      cur.leads += r.mqlCount;
      cur.demos += r.demosBooked;
      lpMap.set(r.landingPage, cur);
    }
    const landingPages: MarketingLandingPageRow[] = Array.from(lpMap.entries())
      .map(([path, stats]) => ({
        path,
        leadsCount: stats.leads,
        demosCount: stats.demos,
        cvrPct: stats.leads > 0 ? round1((stats.demos / stats.leads) * 100) : null,
        channelHint: stats.channel,
      }))
      .sort((a, b) => b.leadsCount - a.leadsCount)
      .slice(0, 4);

    // Table rows filtered by status & search
    const qLower = filters.q.trim().toLowerCase();
    const tableRows = windowRows.filter((r) => {
      if (filters.status !== "ALL" && r.status !== filters.status) return false;
      if (qLower) {
        const hit =
          r.name.toLowerCase().includes(qLower) ||
          r.campaignCode.toLowerCase().includes(qLower) ||
          r.channel.toLowerCase().includes(qLower) ||
          r.segment.toLowerCase().includes(qLower);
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
      availableChannels,
      availableSegments,
      hasAdTrackedCampaigns: adCampaigns.length > 0,
      telemetryConnected: {
        webAnalytics: false,
        emailEsp: false,
      },
      kpis: {
        totalSpendPaise,
        totalBudgetPaise,
        budgetUsedPct,
        totalMqls,
        contactFormLeads,
        blendedCacPaise,
        channelRoas,
        attributedArrPaise,
        demosBooked,
        demoConvRatePct,
        costPerDemoPaise,
      },
      opsStrip: {
        couponRedemptionsCount,
        totalDiscountPaise,
        organicMqlSharePct,
        avgSpeedToLeadMinutes,
      },
      monthlySeries,
      sixMonthBlendedRoas,
      channelBreakdown,
      topPromos,
      landingPages,
      campaigns: {
        totalInScope: windowRows.length,
        matchingCount: tableRows.length,
        rows: tableRows,
      },
    };
  },
};
