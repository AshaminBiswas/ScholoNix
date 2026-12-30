import "server-only";
import { db } from "@/server/database/client";
import { authRepository } from "@/server/auth/auth-repository";
import { platformAdminAuthService } from "./platform-admin-auth";
import { platformEmployeesService } from "./platform-employees-service";
import { platformPlansService } from "./platform-plans-service";
import { platformService } from "./platform-service";
import {
  SAAS_PLAN_CATALOG,
  type PlatformInvoiceRecord,
  type PlatformPlanRecord,
  type PlatformSchoolEntry,
  type PlatformSupportTicketRecord,
  type SaaSPlanValue,
} from "@/modules/platform/types";
import type {
  AnalyticsAlertItem,
  AnalyticsFunnelStage,
  AnalyticsGeoRow,
  AnalyticsPlanRow,
  AnalyticsReportDataset,
  AnalyticsSchoolRiskRow,
  AnalyticsTimePoint,
  BusinessAnalyticsCompare,
  BusinessAnalyticsFilters,
  BusinessAnalyticsGranularity,
  BusinessAnalyticsRange,
  BusinessAnalyticsSnapshot,
} from "@/modules/platform/analytics-types";

const IST_OFFSET_MS = 5.5 * 3_600_000;
const DAY_MS = 86_400_000;

function toIstDateParts(ms: number): { year: number; month: number; day: number } {
  const d = new Date(ms + IST_OFFSET_MS);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth(), day: d.getUTCDate() };
}

function istMidnightUtcMs(year: number, month: number, day: number): number {
  return Date.UTC(year, month, day) - IST_OFFSET_MS;
}

function resolveWindow(
  range: BusinessAnalyticsRange,
  compare: BusinessAnalyticsCompare,
  nowMs = Date.now(),
): {
  startMs: number;
  endMs: number;
  prevStartMs: number;
  prevEndMs: number;
  days: number;
  label: string;
  compareLabel: string;
} {
  const istNow = toIstDateParts(nowMs);
  const endMs = istMidnightUtcMs(istNow.year, istNow.month, istNow.day + 1);
  let startMs: number;
  let label: string;

  if (range === "fy") {
    const fyStartYear = istNow.month >= 3 ? istNow.year : istNow.year - 1;
    startMs = istMidnightUtcMs(fyStartYear, 3, 1);
    label = `FY ${fyStartYear}–${String((fyStartYear + 1) % 100).padStart(2, "0")}`;
  } else {
    const numDays = Number(range);
    startMs = endMs - numDays * DAY_MS;
    label = numDays === 365 ? "Last 12 Months" : `Last ${numDays} Days`;
  }

  const days = Math.max(1, Math.round((endMs - startMs) / DAY_MS));
  let prevStartMs: number;
  let prevEndMs: number;
  let compareLabel: string;

  if (compare === "prev_year") {
    prevStartMs = startMs - 365 * DAY_MS;
    prevEndMs = endMs - 365 * DAY_MS;
    compareLabel = "vs same period last year";
  } else if (compare === "prev_quarter") {
    prevStartMs = startMs - 90 * DAY_MS;
    prevEndMs = endMs - 90 * DAY_MS;
    compareLabel = "vs previous quarter";
  } else {
    prevStartMs = startMs - (endMs - startMs);
    prevEndMs = startMs;
    compareLabel = "vs previous period";
  }

  return { startMs, endMs, prevStartMs, prevEndMs, days, label, compareLabel };
}

function isActivePaying(entry: PlatformSchoolEntry): boolean {
  const { status, subscriptionStatus } = entry.school;
  return (
    status === "ACTIVE" &&
    subscriptionStatus !== "CANCELED" &&
    subscriptionStatus !== "TRIALING"
  );
}

function isTrialSchool(entry: PlatformSchoolEntry): boolean {
  const { status, subscriptionStatus } = entry.school;
  return status === "TRIAL" || subscriptionStatus === "TRIALING";
}

function isChurnedSchool(entry: PlatformSchoolEntry): boolean {
  const { status, subscriptionStatus } = entry.school;
  return (
    subscriptionStatus === "CANCELED" ||
    status === "SUSPENDED" ||
    status === "INACTIVE"
  );
}

function buildPlanPriceMap(plans: PlatformPlanRecord[]): Map<string, { monthly: number; yearlyEq: number }> {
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

function schoolMonthlyMrrPaise(
  entry: PlatformSchoolEntry,
  priceMap: Map<string, { monthly: number; yearlyEq: number }>,
): number {
  const codeKey = entry.school.planCode?.toUpperCase();
  const tierKey = entry.school.plan;
  const pricing = (codeKey && priceMap.get(codeKey)) || priceMap.get(tierKey) || { monthly: 0, yearlyEq: 0 };
  return entry.school.billingCycle === "YEARLY" ? pricing.yearlyEq : pricing.monthly;
}

function growthPct(current: number, previous: number): number {
  if (previous > 0) return Math.round(((current - previous) / previous) * 1000) / 10;
  return current > 0 ? 100 : 0;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function buildBuckets(
  granularity: BusinessAnalyticsGranularity,
  startMs: number,
  endMs: number,
): Array<{ key: string; label: string; startMs: number; endMs: number }> {
  const buckets: Array<{ key: string; label: string; startMs: number; endMs: number }> = [];
  const startParts = toIstDateParts(startMs);
  const endParts = toIstDateParts(endMs - 1);

  if (granularity === "daily") {
    const maxDays = 30;
    const effectiveStart = Math.max(startMs, endMs - maxDays * DAY_MS);
    let cursor = effectiveStart;
    while (cursor < endMs) {
      const next = Math.min(endMs, cursor + DAY_MS);
      const d = new Date(cursor + IST_OFFSET_MS);
      buckets.push({
        key: d.toISOString().slice(0, 10),
        label: d.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" }),
        startMs: cursor,
        endMs: next,
      });
      cursor = next;
    }
    return buckets;
  }

  if (granularity === "weekly") {
    const maxWeeks = 16;
    const effectiveStart = Math.max(startMs, endMs - maxWeeks * 7 * DAY_MS);
    let cursor = effectiveStart;
    while (cursor < endMs) {
      const next = Math.min(endMs, cursor + 7 * DAY_MS);
      const d = new Date(cursor + IST_OFFSET_MS);
      buckets.push({
        key: `w-${d.toISOString().slice(0, 10)}`,
        label: d.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" }),
        startMs: cursor,
        endMs: next,
      });
      cursor = next;
    }
    return buckets;
  }

  if (granularity === "quarterly") {
    const totalMonths = (endParts.year - startParts.year) * 12 + (endParts.month - startParts.month) + 1;
    const qStartOffset = Math.max(0, totalMonths - 24);
    let curYear = startParts.year;
    let curMonth = Math.floor((startParts.month + qStartOffset) / 3) * 3;
    while (curMonth >= 12) {
      curMonth -= 12;
      curYear += 1;
    }
    // Ensure at least 4 quarters for readable trend
    if (curYear === endParts.year && Math.floor(curMonth / 3) === Math.floor(endParts.month / 3)) {
      curMonth -= 9;
      while (curMonth < 0) {
        curMonth += 12;
        curYear -= 1;
      }
    }
    for (let i = 0; i < 8; i += 1) {
      const bStart = istMidnightUtcMs(curYear, curMonth, 1);
      if (bStart >= endMs) break;
      let nYear = curYear;
      let nMonth = curMonth + 3;
      if (nMonth >= 12) {
        nMonth -= 12;
        nYear += 1;
      }
      const bEnd = istMidnightUtcMs(nYear, nMonth, 1);
      const qNum = Math.floor(curMonth / 3) + 1;
      buckets.push({
        key: `${curYear}-Q${qNum}`,
        label: `Q${qNum} '${String(curYear).slice(-2)}`,
        startMs: bStart,
        endMs: Math.min(bEnd, endMs),
      });
      curYear = nYear;
      curMonth = nMonth;
    }
    return buckets;
  }

  // Monthly: show up to 12 months ending at window end (minimum 6 for readable chart)
  const monthCount = Math.min(
    12,
    Math.max(
      6,
      (endParts.year - startParts.year) * 12 + (endParts.month - startParts.month) + 1,
    ),
  );
  for (let i = monthCount - 1; i >= 0; i -= 1) {
    const dt = new Date(Date.UTC(endParts.year, endParts.month - i, 1));
    const yr = dt.getUTCFullYear();
    const mo = dt.getUTCMonth();
    const nextDt = new Date(Date.UTC(yr, mo + 1, 1));
    buckets.push({
      key: `${yr}-${String(mo + 1).padStart(2, "0")}`,
      label: dt.toLocaleDateString("en-IN", { month: "short", year: "2-digit", timeZone: "UTC" }),
      startMs: istMidnightUtcMs(yr, mo, 1),
      endMs: istMidnightUtcMs(nextDt.getUTCFullYear(), nextDt.getUTCMonth(), 1),
    });
  }
  return buckets;
}

function buildLinearForecast(series: AnalyticsTimePoint[]) {
  const n = series.length;
  if (n < 2) {
    return {
      methodLabel: "Insufficient history (requires at least 2 periods)",
      mrrSlopePaisePerPeriod: 0,
      projectedPoints: [],
    };
  }
  const revVals = series.map((p) => p.revenuePaise);
  const netGrowthVals = series.map((p) => p.netGrowth);
  const sumX = (n * (n - 1)) / 2;
  const sumX2 = ((n - 1) * n * (2 * n - 1)) / 6;
  const denom = n * sumX2 - sumX * sumX || 1;

  const sumY = revVals.reduce((a, b) => a + b, 0);
  const sumXY = revVals.reduce((acc, y, x) => acc + x * y, 0);
  const slope = (n * sumXY - sumX * sumY) / denom;
  const intercept = (sumY - slope * sumX) / n;

  const avgNetGrowth = Math.round(netGrowthVals.reduce((a, b) => a + b, 0) / n);
  const residuals = revVals.map((y, x) => Math.abs(y - (intercept + slope * x)));
  const mae = residuals.reduce((a, b) => a + b, 0) / n;

  let runningSchools = series.reduce((acc, p) => acc + p.newPaying - p.cancelled, 0);
  if (runningSchools < 0) runningSchools = 0;

  const projectedPoints = [1, 2, 3].map((step) => {
    const x = n - 1 + step;
    const est = Math.max(0, Math.round(intercept + slope * x));
    const band = Math.round(mae * (1 + step * 0.15));
    runningSchools = Math.max(0, runningSchools + avgNetGrowth);
    return {
      label: `Next +${step}`,
      projectedMrrPaise: est,
      projectedSchools: runningSchools,
      lowerBandPaise: Math.max(0, est - band),
      upperBandPaise: est + band,
    };
  });

  return {
    methodLabel: "Ordinary least-squares linear projection from observed revenue series",
    mrrSlopePaisePerPeriod: Math.round(slope),
    projectedPoints,
  };
}

interface InfraTelemetry {
  hasUsageCounters: boolean;
  hasWebhookTelemetry: boolean;
  hasOutboxTelemetry: boolean;
  hasCallTelemetry: boolean;
  usageCounters: Array<{ metricKey: string; totalValue: number; schoolsReporting: number }>;
  outboxByStatus: Array<{ status: string; count: number }>;
  webhooksByStatus: Array<{ status: string; count: number }>;
  commsCallsTotal: number;
  commsCallDurationMinutes: number;
  commsMessagesTotal: number;
}

async function fetchOptionalInfraTelemetry(schoolIds: string[] | null): Promise<InfraTelemetry> {
  const empty: InfraTelemetry = {
    hasUsageCounters: false,
    hasWebhookTelemetry: false,
    hasOutboxTelemetry: false,
    hasCallTelemetry: false,
    usageCounters: [],
    outboxByStatus: [],
    webhooksByStatus: [],
    commsCallsTotal: 0,
    commsCallDurationMinutes: 0,
    commsMessagesTotal: 0,
  };

  if (!(await authRepository.canUsePrismaForPlatform())) return empty;

  try {
    return await db.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT set_config('app.platform_admin', 'true', true)`;
        const schoolWhere = schoolIds ? { schoolId: { in: schoolIds } } : {};

        let hasUsageCounters = false;
        let usageCounters: InfraTelemetry["usageCounters"] = [];
        try {
          const rows = await tx.tenantUsageCounter.groupBy({
            by: ["metricKey"],
            where: schoolWhere,
            _sum: { currentValue: true },
            _count: { schoolId: true },
          });
          hasUsageCounters = true;
          usageCounters = rows.map((r) => ({
            metricKey: r.metricKey,
            totalValue: Number(r._sum.currentValue || 0),
            schoolsReporting: r._count.schoolId,
          }));
        } catch {
          // table unprovisioned
        }

        let hasOutboxTelemetry = false;
        let outboxByStatus: InfraTelemetry["outboxByStatus"] = [];
        try {
          const rows = await tx.schoolOutboxJob.groupBy({
            by: ["status"],
            where: schoolWhere,
            _count: { _all: true },
          });
          hasOutboxTelemetry = true;
          outboxByStatus = rows.map((r) => ({ status: r.status, count: r._count._all }));
        } catch {
          // table unprovisioned
        }

        let hasWebhookTelemetry = false;
        let webhooksByStatus: InfraTelemetry["webhooksByStatus"] = [];
        try {
          const rows = await tx.billingWebhookEvent.groupBy({
            by: ["processingStatus"],
            where: schoolIds ? { schoolId: { in: schoolIds } } : {},
            _count: { _all: true },
          });
          hasWebhookTelemetry = true;
          webhooksByStatus = rows.map((r) => ({ status: r.processingStatus, count: r._count._all }));
        } catch {
          // table unprovisioned
        }

        let hasCallTelemetry = false;
        let commsCallsTotal = 0;
        let commsCallDurationMinutes = 0;
        let commsMessagesTotal = 0;
        try {
          const [calls, msgCount] = await Promise.all([
            tx.platformCallLog.aggregate({
              _count: { _all: true },
              _sum: { durationSeconds: true },
            }),
            tx.platformCommsMessage.count(),
          ]);
          hasCallTelemetry = true;
          commsCallsTotal = calls._count._all;
          commsCallDurationMinutes = Math.round(((calls._sum.durationSeconds || 0) / 60) * 10) / 10;
          commsMessagesTotal = msgCount;
        } catch {
          // table unprovisioned
        }

        return {
          hasUsageCounters,
          hasWebhookTelemetry,
          hasOutboxTelemetry,
          hasCallTelemetry,
          usageCounters,
          outboxByStatus,
          webhooksByStatus,
          commsCallsTotal,
          commsCallDurationMinutes,
          commsMessagesTotal,
        };
      },
      { maxWait: 8_000, timeout: 15_000 },
    );
  } catch {
    return empty;
  }
}

export const platformAnalyticsService = {
  async getSnapshot(filters: BusinessAnalyticsFilters): Promise<BusinessAnalyticsSnapshot> {
    const nowMs = Date.now();
    const win = resolveWindow(filters.range, filters.compare, nowMs);

    const [
      allSchools,
      allInvoices,
      allTickets,
      health,
      plans,
      campaigns,
      coupons,
      redemptions,
      employees,
      admins,
    ] = await Promise.all([
      platformService.listSchools(),
      platformService.listInvoices(),
      platformService.listSupportTickets(),
      platformService.getHealthSnapshot(),
      platformPlansService.listPlans({ includeInactive: true }).catch(() => [] as PlatformPlanRecord[]),
      platformPlansService.listCampaigns().catch(() => []),
      platformPlansService.listCoupons().catch(() => []),
      platformPlansService.listRedemptions().catch(() => []),
      platformEmployeesService.listEmployees().catch(() => []),
      platformAdminAuthService.listAdmins().catch(() => []),
    ]);

    const priceMap = buildPlanPriceMap(plans);

    // Distinct states across all schools (before state filter)
    const availableStates = Array.from(
      new Set(
        allSchools
          .map((e) => (e.school.state || "").trim())
          .filter(Boolean),
      ),
    ).sort((a, b) => a.localeCompare(b));

    const isFiltered = filters.state !== "ALL" || filters.plan !== "ALL";
    const filteredSchools = allSchools.filter((e) => {
      if (filters.state !== "ALL") {
        const s = (e.school.state || "").trim().toLowerCase();
        if (s !== filters.state.trim().toLowerCase()) return false;
      }
      if (filters.plan !== "ALL" && e.school.plan !== filters.plan) return false;
      return true;
    });
    const allowedSchoolIds = new Set(filteredSchools.map((e) => e.school.id));

    const filteredInvoices: PlatformInvoiceRecord[] = isFiltered
      ? allInvoices.filter((inv) => allowedSchoolIds.has(inv.schoolId))
      : allInvoices;

    const filteredTickets: PlatformSupportTicketRecord[] = isFiltered
      ? allTickets.filter((t) => (t.schoolId ? allowedSchoolIds.has(t.schoolId) : false))
      : allTickets;

    const filteredRedemptions = isFiltered
      ? redemptions.filter((r) => (r.schoolId ? allowedSchoolIds.has(r.schoolId) : false))
      : redemptions;

    const infra = await fetchOptionalInfraTelemetry(
      isFiltered ? Array.from(allowedSchoolIds) : null,
    );

    // Executive KPI calculations (exact paise)
    const payingSchools = filteredSchools.filter(isActivePaying);
    const trialSchools = filteredSchools.filter(isTrialSchool);
    const churnedSchools = filteredSchools.filter(isChurnedSchool);

    const mrrPaise = payingSchools.reduce(
      (sum, e) => sum + schoolMonthlyMrrPaise(e, priceMap),
      0,
    );
    const arrPaise = mrrPaise * 12;
    const potentialTrialMrrPaise = trialSchools.reduce(
      (sum, e) => sum + schoolMonthlyMrrPaise(e, priceMap),
      0,
    );

    const newRegsInWindow = filteredSchools.filter((e) => {
      const t = Date.parse(e.school.createdAt);
      return Number.isFinite(t) && t >= win.startMs && t < win.endMs;
    });
    const newRegsPrevWindow = filteredSchools.filter((e) => {
      const t = Date.parse(e.school.createdAt);
      return Number.isFinite(t) && t >= win.prevStartMs && t < win.prevEndMs;
    });

    const newPayingInWindow = newRegsInWindow.filter(isActivePaying);
    const newMrrInWindow = newPayingInWindow.reduce(
      (sum, e) => sum + schoolMonthlyMrrPaise(e, priceMap),
      0,
    );
    const mrrGrowthPct = round1(
      mrrPaise - newMrrInWindow > 0
        ? (newMrrInWindow / (mrrPaise - newMrrInWindow)) * 100
        : newMrrInWindow > 0
          ? 100
          : 0,
    );

    const churnDenom = Math.max(1, payingSchools.length + churnedSchools.length);
    const churnRatePct = round1((churnedSchools.length / churnDenom) * 100);
    const netPayingDelta = newPayingInWindow.length - churnedSchools.length;

    const paidInWindowInvoices = filteredInvoices.filter((inv) => {
      if (inv.status !== "PAID") return false;
      const t = Date.parse(inv.paidAt || inv.createdAt);
      return Number.isFinite(t) && t >= win.startMs && t < win.endMs;
    });
    const collectedInWindowPaise = paidInWindowInvoices.reduce((s, i) => s + i.amountPaise, 0);

    const unpaidInvoices = filteredInvoices.filter(
      (inv) => inv.status === "PENDING" || inv.status === "OVERDUE",
    );
    const overdueInvoices = filteredInvoices.filter((inv) => inv.status === "OVERDUE");
    const overdue30Plus = overdueInvoices.filter((inv) => {
      const dueMs = Date.parse(inv.periodEnd || inv.createdAt);
      return Number.isFinite(dueMs) && nowMs - dueMs > 30 * DAY_MS;
    });
    const outstandingPaise = unpaidInvoices.reduce((s, i) => s + i.amountPaise, 0);

    const totalActiveStudents = filteredSchools.reduce(
      (sum, e) => sum + (e.counts.studentCount ?? e.counts.admitted),
      0,
    );
    const totalStaffUsers = filteredSchools.reduce(
      (sum, e) => sum + (e.counts.staffCount ?? e.counts.users),
      0,
    );
    const arpaPaise =
      payingSchools.length > 0 ? Math.round(mrrPaise / payingSchools.length) : 0;
    const trialConversionRatePct = round1(
      (payingSchools.length / Math.max(1, payingSchools.length + trialSchools.length)) * 100,
    );
    const discountGivenPaise = filteredRedemptions.reduce((s, r) => s + r.discountPaise, 0);
    const estimatedLtvPaise =
      churnRatePct > 0 && arpaPaise > 0
        ? Math.round(arpaPaise / (churnRatePct / 100))
        : null;

    // Time-series buckets
    const buckets = buildBuckets(filters.granularity, win.startMs, win.endMs);
    const series: AnalyticsTimePoint[] = buckets.map((b) => {
      const bucketInvPaid = filteredInvoices
        .filter((inv) => {
          if (inv.status !== "PAID") return false;
          const t = Date.parse(inv.paidAt || inv.createdAt);
          return Number.isFinite(t) && t >= b.startMs && t < b.endMs;
        })
        .reduce((s, inv) => s + inv.amountPaise, 0);

      const bucketSchools = filteredSchools.filter((e) => {
        const t = Date.parse(e.school.createdAt);
        return Number.isFinite(t) && t >= b.startMs && t < b.endMs;
      });
      const bucketPaying = bucketSchools.filter(isActivePaying).length;
      const bucketCancelled = bucketSchools.filter(isChurnedSchool).length;

      return {
        key: b.key,
        label: b.label,
        revenuePaise: bucketInvPaid,
        expensesPaise: null,
        netProfitPaise: null,
        newRegistrations: bucketSchools.length,
        newPaying: bucketPaying,
        cancelled: bucketCancelled,
        netGrowth: bucketPaying - bucketCancelled,
      };
    });

    const sparkSlice = series.slice(-6);

    // Plan distribution & churn per plan
    const planTiers: SaaSPlanValue[] = ["ENTERPRISE", "PROFESSIONAL", "ESSENTIAL", "CUSTOM"];
    const planDistribution: AnalyticsPlanRow[] = planTiers.map((tier) => {
      const matches = filteredSchools.filter((e) => e.school.plan === tier);
      const paying = matches.filter(isActivePaying);
      const trialing = matches.filter(isTrialSchool);
      const cancelled = matches.filter(isChurnedSchool);
      const planMrr = paying.reduce((sum, e) => sum + schoolMonthlyMrrPaise(e, priceMap), 0);
      const denom = Math.max(1, paying.length + cancelled.length);
      return {
        plan: tier,
        label: SAAS_PLAN_CATALOG[tier].name,
        schools: matches.length,
        activePaying: paying.length,
        trialing: trialing.length,
        cancelled: cancelled.length,
        mrrPaise: planMrr,
        sharePct: mrrPaise > 0 ? round1((planMrr / mrrPaise) * 100) : 0,
        churnPct: matches.length > 0 ? round1((cancelled.length / denom) * 100) : 0,
        monthlyPricePaise: priceMap.get(tier)?.monthly ?? 0,
      };
    });

    // Billing cycle mix (active paying schools)
    const monthlyPaying = payingSchools.filter((e) => e.school.billingCycle === "MONTHLY");
    const yearlyPaying = payingSchools.filter((e) => e.school.billingCycle === "YEARLY");
    const billingDenom = Math.max(1, payingSchools.length);
    const billingCycleMix = [
      {
        key: "YEARLY",
        label: "Annual Billing",
        count: yearlyPaying.length,
        percentage: Math.round((yearlyPaying.length / billingDenom) * 100),
        mrrPaise: yearlyPaying.reduce((s, e) => s + schoolMonthlyMrrPaise(e, priceMap), 0),
      },
      {
        key: "MONTHLY",
        label: "Monthly Billing",
        count: monthlyPaying.length,
        percentage: Math.round((monthlyPaying.length / billingDenom) * 100),
        mrrPaise: monthlyPaying.reduce((s, e) => s + schoolMonthlyMrrPaise(e, priceMap), 0),
      },
    ];

    // Subscription status mix
    const subStatuses = [
      { status: "ACTIVE", label: "Active" },
      { status: "TRIALING", label: "Trialing" },
      { status: "PAST_DUE", label: "Past Due" },
      { status: "CANCELED", label: "Canceled" },
    ];
    const totalSchoolsDenom = Math.max(1, filteredSchools.length);
    const subscriptionStatusMix = subStatuses.map((item) => {
      const count = filteredSchools.filter(
        (e) => e.school.subscriptionStatus === item.status,
      ).length;
      return {
        ...item,
        count,
        percentage: Math.round((count / totalSchoolsDenom) * 100),
      };
    });

    // Honest, monotonic School Lifecycle Acquisition Funnel
    const regCount = filteredSchools.length;
    const verifiedCount = filteredSchools.filter((e) =>
      e.users.some((u) => u.emailVerified),
    ).length;
    const onboardedCount = filteredSchools.filter((e) => e.school.onboardingDone).length;
    const activeUsageCount = filteredSchools.filter(
      (e) =>
        e.counts.users >= 2 ||
        (e.counts.studentCount ?? 0) > 0 ||
        e.counts.applications > 0,
    ).length;
    const funnelTop = Math.max(1, regCount);
    const funnel: AnalyticsFunnelStage[] = [
      {
        key: "registered",
        label: "Registered Schools",
        count: regCount,
        pctOfTop: regCount > 0 ? 100 : 0,
        conversionLabel: regCount > 0 ? "100% baseline" : "0%",
      },
      {
        key: "verified",
        label: "Admin Verified",
        count: verifiedCount,
        pctOfTop: Math.round((verifiedCount / funnelTop) * 100),
        conversionLabel: `${round1((verifiedCount / funnelTop) * 100)}% of registered`,
      },
      {
        key: "onboarded",
        label: "Onboarding Completed",
        count: onboardedCount,
        pctOfTop: Math.round((onboardedCount / funnelTop) * 100),
        conversionLabel: `${round1((onboardedCount / Math.max(1, verifiedCount)) * 100)}% of verified`,
      },
      {
        key: "using",
        label: "Active Usage Detected",
        count: activeUsageCount,
        pctOfTop: Math.round((activeUsageCount / funnelTop) * 100),
        conversionLabel: `${round1((activeUsageCount / Math.max(1, onboardedCount)) * 100)}% of onboarded`,
      },
      {
        key: "paid",
        label: "Paid Customers",
        count: payingSchools.length,
        pctOfTop: Math.round((payingSchools.length / funnelTop) * 100),
        conversionLabel: `${trialConversionRatePct}% active conversion`,
      },
    ];

    // Geographic breakdown by real school.state
    const geoMap = new Map<string, AnalyticsGeoRow>();
    for (const e of filteredSchools) {
      const stateName = (e.school.state || "").trim() || "Unspecified";
      const cur = geoMap.get(stateName) ?? {
        state: stateName,
        totalSchools: 0,
        activePaying: 0,
        trialSchools: 0,
        studentCount: 0,
        mrrPaise: 0,
        collectedPaise: 0,
        sharePct: 0,
      };
      cur.totalSchools += 1;
      if (isActivePaying(e)) {
        cur.activePaying += 1;
        cur.mrrPaise += schoolMonthlyMrrPaise(e, priceMap);
      } else if (isTrialSchool(e)) {
        cur.trialSchools += 1;
      }
      cur.studentCount += e.counts.studentCount ?? e.counts.admitted;
      cur.collectedPaise += e.counts.saasBilledPaise;
      geoMap.set(stateName, cur);
    }
    const geoBreakdown = Array.from(geoMap.values())
      .map((row) => ({
        ...row,
        sharePct: mrrPaise > 0 ? round1((row.mrrPaise / mrrPaise) * 100) : 0,
      }))
      .sort((a, b) => b.mrrPaise - a.mrrPaise || b.totalSchools - a.totalSchools);

    // Upcoming renewals (trials expiring in 7d / 30d)
    const mapRiskRow = (e: PlatformSchoolEntry, reason: string): AnalyticsSchoolRiskRow => ({
      id: e.school.id,
      name: e.school.name,
      uniqueId: e.school.uniqueId,
      city: e.school.city,
      state: e.school.state,
      plan: e.school.plan,
      status: String(e.school.status),
      subscriptionStatus: e.school.subscriptionStatus,
      reason,
      mrrAtRiskPaise: schoolMonthlyMrrPaise(e, priceMap),
      trialEndsAt: e.school.trialEndsAt,
    });

    const expiring7d = filteredSchools.filter((e) => {
      if (!e.school.trialEndsAt || !isTrialSchool(e)) return false;
      const t = Date.parse(e.school.trialEndsAt);
      return Number.isFinite(t) && t >= nowMs && t <= nowMs + 7 * DAY_MS;
    });
    const expiring30d = filteredSchools.filter((e) => {
      if (!e.school.trialEndsAt || !isTrialSchool(e)) return false;
      const t = Date.parse(e.school.trialEndsAt);
      return Number.isFinite(t) && t >= nowMs && t <= nowMs + 30 * DAY_MS;
    });
    const potentialRenewalPaise7d = expiring7d.reduce(
      (s, e) => s + schoolMonthlyMrrPaise(e, priceMap),
      0,
    );

    // At-risk customers: PAST_DUE, SUSPENDED, or trial expired without converting
    const atRiskSchools = filteredSchools.filter((e) => {
      if (e.school.subscriptionStatus === "PAST_DUE" || e.school.status === "SUSPENDED") {
        return true;
      }
      if (isTrialSchool(e) && e.school.trialEndsAt) {
        const t = Date.parse(e.school.trialEndsAt);
        if (Number.isFinite(t) && t < nowMs) return true;
      }
      return false;
    });
    const atRiskRows = atRiskSchools.map((e) => {
      const reason =
        e.school.status === "SUSPENDED"
          ? e.school.suspendedReason || "Account suspended"
          : e.school.subscriptionStatus === "PAST_DUE"
            ? "Subscription past due"
            : "Trial expired without conversion";
      return mapRiskRow(e, reason);
    });
    const mrrAtRiskPaise = atRiskRows.reduce((s, r) => s + r.mrrAtRiskPaise, 0);

    // Invoice aging buckets
    const agingCurrent = unpaidInvoices.filter(
      (i) => nowMs - Date.parse(i.periodEnd || i.createdAt) <= 0,
    );
    const aging1To30 = unpaidInvoices.filter((i) => {
      const age = (nowMs - Date.parse(i.periodEnd || i.createdAt)) / DAY_MS;
      return age > 0 && age <= 30;
    });
    const aging31To60 = unpaidInvoices.filter((i) => {
      const age = (nowMs - Date.parse(i.periodEnd || i.createdAt)) / DAY_MS;
      return age > 30 && age <= 60;
    });
    const aging60Plus = unpaidInvoices.filter(
      (i) => (nowMs - Date.parse(i.periodEnd || i.createdAt)) / DAY_MS > 60,
    );

    // Dynamic business alerts derived strictly from real thresholds
    const alerts: AnalyticsAlertItem[] = [];
    const highestChurnPlan = [...planDistribution]
      .filter((p) => p.schools > 0 && p.churnPct >= 4)
      .sort((a, b) => b.churnPct - a.churnPct)[0];
    if (highestChurnPlan) {
      alerts.push({
        id: "plan-churn",
        severity: "warning",
        title: `${highestChurnPlan.label} churn at ${highestChurnPlan.churnPct}%`,
        description: `${highestChurnPlan.cancelled} of ${highestChurnPlan.activePaying + highestChurnPlan.cancelled} tracked accounts inactive or canceled.`,
        targetSection: "retention",
      });
    }
    if (overdueInvoices.length > 0) {
      alerts.push({
        id: "overdue-inv",
        severity: "error",
        title: `${overdueInvoices.length} overdue SaaS invoice${overdueInvoices.length === 1 ? "" : "s"}`,
        description: `${overdue30Plus.length} overdue beyond 30 days. Review aging and follow up.`,
        targetSection: "finance",
      });
    }
    if (expiring7d.length > 0) {
      alerts.push({
        id: "trial-expiry",
        severity: "info",
        title: `${expiring7d.length} trial${expiring7d.length === 1 ? "" : "s"} expiring within 7 days`,
        description: "Coordinate conversion follow-up before trial access lapses.",
        targetSection: "subscriptions",
      });
    }
    const openTicketsCount = filteredTickets.filter(
      (t) => t.status === "OPEN" || t.status === "IN_PROGRESS",
    ).length;
    if (openTicketsCount >= 5) {
      alerts.push({
        id: "support-backlog",
        severity: "warning",
        title: `${openTicketsCount} active support tickets in queue`,
        description: "Check priority breakdown and module hotspots to reduce SLA risk.",
        targetSection: "support",
      });
    }
    if (!health.databaseConnected) {
      alerts.push({
        id: "db-health",
        severity: "error",
        title: "Database connection degraded",
        description: "Showing fallback runtime state. Check PostgreSQL health immediately.",
        targetSection: "infrastructure",
      });
    }

    // Product module adoption
    const moduleLabels: Array<{ key: string; label: string }> = [
      { key: "admissions", label: "Admissions" },
      { key: "enquiries", label: "Enquiries CRM" },
      { key: "admittedStudents", label: "Student Directory" },
      { key: "feeLedgers", label: "Fees & Ledgers" },
      { key: "reportsExport", label: "Reports & Exports" },
      { key: "smsAlerts", label: "SMS Alerts" },
      { key: "customFields", label: "Custom Fields" },
      { key: "crmIntegration", label: "CRM Integration" },
      { key: "examsResults", label: "Exams & Results" },
      { key: "attendance", label: "Attendance" },
      { key: "communications", label: "Comms & Calls" },
      { key: "multiBranch", label: "Multi-Branch" },
    ];
    const enabledModuleCounts = moduleLabels.map((m) => {
      const enabledSchools = filteredSchools.filter(
        (e) => Boolean((e.school.enabledModules as unknown as Record<string, unknown>)[m.key]),
      ).length;
      return {
        module: m.key,
        label: m.label,
        enabledSchools,
        adoptionPct: filteredSchools.length > 0 ? round1((enabledSchools / filteredSchools.length) * 100) : 0,
      };
    });

    // Employees & Admins summary
    const deptMap = new Map<string, { count: number; active: number }>();
    for (const emp of employees) {
      const d = emp.department || "General";
      const cur = deptMap.get(d) ?? { count: 0, active: 0 };
      cur.count += 1;
      if (emp.status === "ACTIVE") cur.active += 1;
      deptMap.set(d, cur);
    }
    const adminRoleMap = new Map<string, number>();
    for (const adm of admins) {
      adminRoleMap.set(adm.role, (adminRoleMap.get(adm.role) ?? 0) + 1);
    }

    // Support analytics
    const resolvedTickets = filteredTickets.filter(
      (t) => t.status === "RESOLVED" || t.status === "CLOSED",
    );
    const resolutionHoursArr = resolvedTickets
      .filter((t) => Boolean(t.resolvedAt))
      .map((t) => (Date.parse(t.resolvedAt!) - Date.parse(t.createdAt)) / 3_600_000)
      .filter((h) => Number.isFinite(h) && h >= 0);
    const avgResolutionHours =
      resolutionHoursArr.length > 0
        ? round1(resolutionHoursArr.reduce((a, b) => a + b, 0) / resolutionHoursArr.length)
        : null;
    const ratingArr = filteredTickets
      .map((t) => t.rating)
      .filter((r): r is number => typeof r === "number" && r >= 1 && r <= 5);
    const avgRating =
      ratingArr.length > 0
        ? round1(ratingArr.reduce((a, b) => a + b, 0) / ratingArr.length)
        : null;

    const countBy = (values: string[]) => {
      const m = new Map<string, number>();
      for (const v of values) m.set(v, (m.get(v) ?? 0) + 1);
      return Array.from(m.entries()).sort((a, b) => b[1] - a[1]);
    };

    const forecast = buildLinearForecast(series);

    const reportDatasets: AnalyticsReportDataset[] = [
      {
        id: "executive-summary",
        title: "Executive KPI Summary",
        description: "Snapshot of top SaaS metrics for the selected date range and filters.",
        rowCount: 10,
        headers: ["Metric", "Value", "Window", "Filter State", "Filter Plan"],
        rows: [
          ["MRR (INR)", (mrrPaise / 100).toFixed(2), win.label, filters.state, filters.plan],
          ["ARR (INR)", (arrPaise / 100).toFixed(2), win.label, filters.state, filters.plan],
          ["Collected Revenue in Window (INR)", (collectedInWindowPaise / 100).toFixed(2), win.label, filters.state, filters.plan],
          ["Outstanding Dues (INR)", (outstandingPaise / 100).toFixed(2), win.label, filters.state, filters.plan],
          ["Active Paying Schools", payingSchools.length, win.label, filters.state, filters.plan],
          ["Total Registered Schools", filteredSchools.length, win.label, filters.state, filters.plan],
          ["Active Trial Schools", trialSchools.length, win.label, filters.state, filters.plan],
          ["New Registrations in Window", newRegsInWindow.length, win.label, filters.state, filters.plan],
          ["Churn Rate (%)", churnRatePct, win.label, filters.state, filters.plan],
          ["ARPA (INR)", (arpaPaise / 100).toFixed(2), win.label, filters.state, filters.plan],
        ],
      },
      {
        id: "plan-performance",
        title: "Subscription Plan Performance",
        description: "Monthly-normalized MRR, school counts, share, and churn by plan.",
        rowCount: planDistribution.length,
        headers: ["Plan", "Total Schools", "Active Paying", "Trialing", "Churned", "MRR (INR)", "Share (%)", "Churn (%)"],
        rows: planDistribution.map((p) => [
          p.label,
          p.schools,
          p.activePaying,
          p.trialing,
          p.cancelled,
          (p.mrrPaise / 100).toFixed(2),
          p.sharePct,
          p.churnPct,
        ]),
      },
      {
        id: "geo-revenue",
        title: "Geographic State Revenue",
        description: "State-wise school footprint, students, MRR, and collected SaaS revenue.",
        rowCount: geoBreakdown.length,
        headers: ["State", "Total Schools", "Active Paying", "Trial Schools", "Students", "MRR (INR)", "Collected (INR)", "Share (%)"],
        rows: geoBreakdown.map((g) => [
          g.state,
          g.totalSchools,
          g.activePaying,
          g.trialSchools,
          g.studentCount,
          (g.mrrPaise / 100).toFixed(2),
          (g.collectedPaise / 100).toFixed(2),
          g.sharePct,
        ]),
      },
      {
        id: "at-risk-accounts",
        title: "At-Risk & Past Due Schools",
        description: "Schools requiring proactive retention, billing, or onboarding follow-up.",
        rowCount: atRiskRows.length,
        headers: ["School Name", "Unique ID", "City", "State", "Plan", "Status", "Subscription", "Reason", "MRR at Risk (INR)"],
        rows: atRiskRows.map((r) => [
          r.name,
          r.uniqueId ?? "",
          r.city ?? "",
          r.state ?? "",
          r.plan,
          r.status,
          r.subscriptionStatus,
          r.reason,
          (r.mrrAtRiskPaise / 100).toFixed(2),
        ]),
      },
    ];

    return {
      generatedAtIso: new Date(nowMs).toISOString(),
      timezone: "Asia/Kolkata",
      filters,
      window: {
        startIso: new Date(win.startMs).toISOString(),
        endIso: new Date(win.endMs).toISOString(),
        label: win.label,
        days: win.days,
        compareLabel: win.compareLabel,
      },
      availableStates,
      availability: {
        hasExpenseLedger: false,
        hasWebsiteTraffic: false,
        hasInfraCostBilling: false,
        hasUsageCounters: infra.hasUsageCounters,
        hasWebhookTelemetry: infra.hasWebhookTelemetry,
        hasOutboxTelemetry: infra.hasOutboxTelemetry,
        hasCallTelemetry: infra.hasCallTelemetry,
        databaseConnected: health.databaseConnected,
      },
      executiveKpis: {
        mrrPaise,
        mrrGrowthPct,
        arrPaise,
        potentialTrialMrrPaise,
        activePayingSchools: payingSchools.length,
        netPayingDelta,
        newRegistrations: newRegsInWindow.length,
        registrationsGrowthPct: growthPct(newRegsInWindow.length, newRegsPrevWindow.length),
        churnRatePct,
        churnDeltaPct: 0,
        netCashflowPaise: collectedInWindowPaise,
        collectedInWindowPaise,
        collectedMarginPct: null,
        totalRegisteredSchools: filteredSchools.length,
        activeTrialSchools: trialSchools.length,
        trialConversionRatePct,
        totalActiveStudents,
        totalStaffUsers,
        arpaPaise,
        outstandingPaise,
        overdueInvoiceCount: overdueInvoices.length,
        unpaidInvoiceCount: unpaidInvoices.length,
        overdueOver30DaysCount: overdue30Plus.length,
        discountGivenPaise,
        estimatedLtvPaise,
      },
      series,
      sparklines: {
        mrr: sparkSlice.map((p) => p.revenuePaise),
        registrations: sparkSlice.map((p) => p.newRegistrations),
        paying: sparkSlice.map((p) => p.newPaying),
        churn: sparkSlice.map((p) => p.cancelled),
      },
      planDistribution,
      billingCycleMix,
      subscriptionStatusMix,
      funnel,
      funnelBasisLabel:
        "Derived from registered school lifecycle (external website visitor analytics not connected).",
      geoBreakdown,
      upcomingRenewals: {
        count7Days: expiring7d.length,
        count30Days: expiring30d.length,
        potentialRenewalPaise7d,
        schools: expiring30d.slice(0, 12).map((e) => mapRiskRow(e, "Trial expiring soon")),
      },
      atRiskCustomers: {
        count: atRiskRows.length,
        mrrAtRiskPaise,
        schools: atRiskRows.slice(0, 20),
      },
      outstandingPayments: {
        totalPaise: outstandingPaise,
        unpaidCount: unpaidInvoices.length,
        overdueCount: overdueInvoices.length,
        overdue30PlusCount: overdue30Plus.length,
        agingBuckets: [
          { label: "Current / Not Due", count: agingCurrent.length, amountPaise: agingCurrent.reduce((s, i) => s + i.amountPaise, 0) },
          { label: "1–30 Days Overdue", count: aging1To30.length, amountPaise: aging1To30.reduce((s, i) => s + i.amountPaise, 0) },
          { label: "31–60 Days Overdue", count: aging31To60.length, amountPaise: aging31To60.reduce((s, i) => s + i.amountPaise, 0) },
          { label: "60+ Days Overdue", count: aging60Plus.length, amountPaise: aging60Plus.reduce((s, i) => s + i.amountPaise, 0) },
        ],
      },
      alerts,
      marketing: {
        activeCampaigns: campaigns.filter((c) => c.isActive).length,
        totalCampaigns: campaigns.length,
        activeCoupons: coupons.filter((c) => c.isActive).length,
        totalCoupons: coupons.length,
        totalRedemptions: filteredRedemptions.length,
        totalDiscountPaise: discountGivenPaise,
        totalOrderRevenuePaise: filteredRedemptions.reduce((s, r) => s + r.finalAmountPaise, 0),
        campaigns: campaigns.slice(0, 12).map((c) => ({
          id: c.id,
          name: c.name,
          type: c.campaignType,
          isActive: c.isActive,
          participations: c.participationCount,
          discountPaise: c.totalDiscountPaise,
          revenueImpactPaise: c.revenueImpactPaise,
        })),
        coupons: coupons.slice(0, 12).map((c) => ({
          id: c.id,
          code: c.code,
          title: c.title,
          redemptions: c.redemptionsCount,
          discountPaise: c.totalDiscountPaise,
          revenuePaise: c.totalRevenuePaise,
          isActive: c.isActive,
        })),
      },
      product: {
        enabledModuleCounts,
        onboardingCompletedCount: onboardedCount,
        onboardingCompletionPct:
          filteredSchools.length > 0
            ? round1((onboardedCount / filteredSchools.length) * 100)
            : 0,
        totalEnquiries: filteredSchools.reduce((s, e) => s + e.counts.enquiries, 0),
        totalApplications: filteredSchools.reduce((s, e) => s + e.counts.applications, 0),
        totalAdmitted: filteredSchools.reduce((s, e) => s + e.counts.admitted, 0),
        studentFeeVolumePaise: filteredSchools.reduce((s, e) => s + e.counts.feeCollectedPaise, 0),
        avgStudentsPerActiveSchool:
          payingSchools.length > 0
            ? Math.round(totalActiveStudents / payingSchools.length)
            : 0,
        usageCounters: infra.usageCounters,
      },
      employees: {
        totalEmployees: employees.length,
        activeEmployees: employees.filter((e) => e.status === "ACTIVE").length,
        onLeaveEmployees: employees.filter((e) => e.status === "ON_LEAVE").length,
        inactiveEmployees: employees.filter((e) => e.status === "INACTIVE").length,
        totalPlatformAdmins: admins.length,
        activePlatformAdmins: admins.filter((a) => a.status === "ACTIVE").length,
        mfaAdoptedAdmins: admins.filter((a) => a.twoFactorEnabled).length,
        departments: Array.from(deptMap.entries())
          .map(([department, v]) => ({ department, count: v.count, active: v.active }))
          .sort((a, b) => b.count - a.count),
        adminRoles: Array.from(adminRoleMap.entries())
          .map(([role, count]) => ({ role, count }))
          .sort((a, b) => b.count - a.count),
      },
      support: {
        totalTickets: filteredTickets.length,
        openTickets: filteredTickets.filter((t) => t.status === "OPEN").length,
        inProgressTickets: filteredTickets.filter((t) => t.status === "IN_PROGRESS").length,
        resolvedTickets: resolvedTickets.length,
        avgResolutionHours,
        avgRating,
        byPriority: countBy(filteredTickets.map((t) => t.priority)).map(([priority, count]) => ({ priority, count })),
        byCategory: countBy(filteredTickets.map((t) => t.category || "General")).map(([category, count]) => ({ category, count })),
        bySentiment: countBy(filteredTickets.map((t) => t.sentiment || "Unspecified")).map(([sentiment, count]) => ({ sentiment, count })),
        byModule: countBy(filteredTickets.map((t) => t.module || "General")).map(([module, count]) => ({ module, count })),
      },
      infrastructure: {
        databaseConnected: health.databaseConnected,
        dbLatencyMs: health.dbLatencyMs,
        redisConfigured: health.redisConfigured,
        redisLatencyMs: health.redisLatencyMs ?? null,
        blockedRequests24h: health.blockedRequests24h ?? 0,
        outboxByStatus: infra.outboxByStatus,
        webhooksByStatus: infra.webhooksByStatus,
        commsCallsTotal: infra.commsCallsTotal,
        commsCallDurationMinutes: infra.commsCallDurationMinutes,
        commsMessagesTotal: infra.commsMessagesTotal,
      },
      forecast,
      reportDatasets,
    };
  },
};
