import "server-only";
import { platformFinanceService } from "./platform-finance-service";
import { platformPlansService } from "./platform-plans-service";
import { platformSalesService } from "./platform-sales-service";
import { platformService } from "./platform-service";
import {
  SAAS_PLAN_CATALOG,
  type PlatformPlanRecord,
  type PlatformSchoolEntry,
} from "@/modules/platform/types";
import type {
  ForecastConfidence,
  ForecastHorizon,
  ForecastPoint,
  ForecastQuarterRow,
  ForecastScenario,
  ForecastScenarioSummary,
  ForecastingFilters,
  ForecastingSnapshot,
} from "@/modules/platform/forecasting-types";

const IST_OFFSET_MS = 5.5 * 3_600_000;
const DAY_MS = 86_400_000;

const HORIZON_MONTHS: Record<ForecastHorizon, { months: number; label: string }> = {
  q4: { months: 3, label: "Next Quarter (3M)" },
  "6m": { months: 6, label: "Next 6 Months" },
  "12m": { months: 12, label: "Next 12 Months" },
  "24m": { months: 24, label: "24-Month Horizon" },
};

const STAGE_PROBABILITY: Record<string, number> = {
  LEAD: 0.15,
  DEMO: 0.35,
  NEGOTIATION: 0.65,
};

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

function toIstParts(ms: number) {
  const d = new Date(ms + IST_OFFSET_MS);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth(), day: d.getUTCDate() };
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

function projectScenario(params: {
  startArrPaise: number;
  startSchools: number;
  avgAcvPaise: number;
  newPerMonth: number;
  monthlyChurnPct: number;
  months: number;
  scenario: ForecastScenario;
  nowMs: number;
}) {
  const mult =
    params.scenario === "bull"
      ? { newMult: 1.25, churnMult: 0.85, expPct: 0.5 }
      : params.scenario === "bear"
        ? { newMult: 0.75, churnMult: 1.25, expPct: 0 }
        : { newMult: 1, churnMult: 1, expPct: 0 };

  const effNew = params.newPerMonth * mult.newMult;
  const effChurn = Math.min(20, params.monthlyChurnPct * mult.churnMult) / 100;
  const effExp = mult.expPct / 100;

  let arr = params.startArrPaise;
  let schools = params.startSchools;
  const monthlyLog: Array<{
    monthIdx: number;
    date: Date;
    startArr: number;
    newExpArr: number;
    churnArr: number;
    endArr: number;
    schools: number;
  }> = [];

  const ist = toIstParts(params.nowMs);
  for (let m = 1; m <= params.months; m += 1) {
    const dt = new Date(Date.UTC(ist.year, ist.month + m, 1));
    const startArr = arr;
    const churnArr = Math.round(startArr * effChurn);
    const expArr = Math.round(startArr * effExp);
    const newArr = Math.round(effNew * params.avgAcvPaise);
    const endArr = Math.max(0, startArr + newArr + expArr - churnArr);
    schools = Math.max(0, schools * (1 - effChurn) + effNew);

    monthlyLog.push({
      monthIdx: m,
      date: dt,
      startArr,
      newExpArr: newArr + expArr,
      churnArr,
      endArr,
      schools: Math.round(schools),
    });
    arr = endArr;
  }

  const netRetentionPct = round1(100 + (effExp - effChurn) * 100 * 12);
  return {
    endingArrPaise: Math.round(arr),
    endingSchools: Math.round(schools),
    projectedNrrPct: Math.max(0, netRetentionPct),
    effNewPerMonth: round1(effNew),
    effChurnPct: round1(effChurn * 100),
    monthlyLog,
  };
}

export const platformForecastingService = {
  async getForecastingSnapshot(
    filters: ForecastingFilters,
  ): Promise<ForecastingSnapshot> {
    const nowMs = Date.now();
    const horizonCfg = HORIZON_MONTHS[filters.horizon];
    const ninetyDaysAgo = nowMs - 90 * DAY_MS;

    const [schools, plans, invoices, crmDeals, vouchers] = await Promise.all([
      platformService.listSchools().catch(() => []),
      platformPlansService.listPlans().catch(() => []),
      platformService.listInvoices().catch(() => []),
      platformSalesService.loadCrmDeals().catch(() => []),
      platformFinanceService.loadManualVouchers().catch(() => []),
    ]);

    const priceMap = buildPlanPriceMap(plans);
    const scopedSchools = schools.filter((e) => {
      if (filters.plan !== "ALL" && e.school.plan !== filters.plan) return false;
      return true;
    });

    const payingSchools = scopedSchools.filter(isActivePaying);
    const canceledSchools = scopedSchools.filter(
      (e) => e.school.subscriptionStatus === "CANCELED" || e.school.status === "SUSPENDED",
    );
    const currentMrrPaise = payingSchools.reduce((s, e) => s + schoolMrrPaise(e, priceMap), 0);
    const currentArrPaise = currentMrrPaise * 12;
    const avgAcvPaise =
      payingSchools.length > 0 ? Math.round(currentArrPaise / payingSchools.length) : 0;

    // Observed monthly new paying rate over last 90 days (3 months)
    const newIn90d = payingSchools.filter((e) => {
      const t = Date.parse(e.school.createdAt);
      return Number.isFinite(t) && t >= ninetyDaysAgo && t <= nowMs;
    }).length;
    const observedNewPerMonth = round1(newIn90d / 3);

    // Observed monthly logo churn proxy (canceled / logoBase / 3 months)
    const logoBase = payingSchools.length + canceledSchools.length;
    const observedMonthlyChurnPct =
      logoBase > 0 && canceledSchools.length > 0
        ? round1((canceledSchools.length / logoBase) * 100 / 3)
        : 0;

    // Open weighted CRM pipeline
    const openDeals = crmDeals.filter(
      (d) => d.stage !== "CLOSED_WON" && d.stage !== "CLOSED_LOST",
    );
    const weightedPipelinePaise = openDeals.reduce((sum, d) => {
      const prob = STAGE_PROBABILITY[d.stage] ?? 0.25;
      return sum + Math.round(d.amountPaise * prob);
    }, 0);

    // Gross margin & monthly expense burn from real invoices + vouchers (last 30d)
    const thirtyDaysAgo = nowMs - 30 * DAY_MS;
    const paid30d = invoices
      .filter((i) => i.status === "PAID")
      .filter((i) => {
        const t = Date.parse(i.paidAt || i.createdAt);
        return Number.isFinite(t) && t >= thirtyDaysAgo && t <= nowMs;
      })
      .reduce((s, i) => s + i.amountPaise, 0);
    const cogs30d = vouchers
      .filter((v) => v.entryType === "EXPENSE" && v.costCenter === "Cloud & Infra")
      .filter((v) => {
        const t = Date.parse(v.postingDate);
        return Number.isFinite(t) && t >= thirtyDaysAgo && t <= nowMs;
      })
      .reduce((s, v) => s + v.amountPaise, 0);
    const totalExp30d = vouchers
      .filter((v) => v.entryType === "EXPENSE")
      .filter((v) => {
        const t = Date.parse(v.postingDate);
        return Number.isFinite(t) && t >= thirtyDaysAgo && t <= nowMs;
      })
      .reduce((s, v) => s + v.amountPaise, 0);

    const grossMarginPct =
      paid30d > 0 && cogs30d > 0
        ? round1(Math.max(0, Math.min(100, ((paid30d - cogs30d) / paid30d) * 100)))
        : null;
    const monthlyBurnPaise = totalExp30d > 0 ? totalExp30d : null;

    // Build all 3 scenarios
    const scenarioList: ForecastScenario[] = ["bull", "base", "bear"];
    const scenarioResults = new Map<ForecastScenario, ReturnType<typeof projectScenario>>();
    const scenarios: ForecastScenarioSummary[] = scenarioList.map((sc) => {
      const res = projectScenario({
        startArrPaise: currentArrPaise,
        startSchools: payingSchools.length,
        avgAcvPaise,
        newPerMonth: observedNewPerMonth,
        monthlyChurnPct: observedMonthlyChurnPct,
        months: horizonCfg.months,
        scenario: sc,
        nowMs,
      });
      scenarioResults.set(sc, res);
      const yoyGrowthPct =
        currentArrPaise > 0
          ? round1(((res.endingArrPaise - currentArrPaise) / currentArrPaise) * 100)
          : null;
      const multLabel =
        sc === "bull"
          ? "+25% new rate, -15% churn, +0.5%/mo expansion"
          : sc === "bear"
            ? "-25% new rate, +25% churn stress test"
            : "Observed 90d acquisition & churn pace";
      const bookingsMult = sc === "bull" ? 1.2 : sc === "bear" ? 0.8 : 1;

      return {
        scenario: sc,
        label: sc === "bull" ? "Bull Case" : sc === "bear" ? "Bear Case" : "Base Case",
        projectedArrPaise: res.endingArrPaise,
        projectedSchools: res.endingSchools,
        yoyGrowthPct,
        assumptionsLabel: multLabel,
        expectedBookingsPaise: Math.round(weightedPipelinePaise * bookingsMult),
      };
    });

    const activeRes = scenarioResults.get(filters.scenario)!;
    const activeSummary = scenarios.find((s) => s.scenario === filters.scenario)!;

    // Sample up to 6 chart points (Actual + 5 evenly spaced horizon milestones)
    const istNow = toIstParts(nowMs);
    const actualDt = new Date(Date.UTC(istNow.year, istNow.month, 1));
    const projectionSeries: ForecastPoint[] = [
      {
        key: "actual",
        label: `${actualDt.toLocaleDateString("en-IN", { month: "short", year: "2-digit", timeZone: "UTC" })} Actual`,
        shortLabel: `${actualDt.toLocaleDateString("en-IN", { month: "short", timeZone: "UTC" })}`,
        arrPaise: currentArrPaise,
        schools: payingSchools.length,
        isActual: true,
      },
    ];
    const log = activeRes.monthlyLog;
    const step = Math.max(1, Math.ceil(log.length / 5));
    for (let i = step - 1; i < log.length; i += step) {
      const m = log[i]!;
      projectionSeries.push({
        key: `m-${m.monthIdx}`,
        label: m.date.toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" }),
        shortLabel: m.date.toLocaleDateString("en-IN", { month: "short", year: "2-digit", timeZone: "UTC" }),
        arrPaise: m.endArr,
        schools: m.schools,
        isActual: false,
      });
    }
    const last = log[log.length - 1];
    if (last && projectionSeries[projectionSeries.length - 1]?.key !== `m-${last.monthIdx}`) {
      projectionSeries.push({
        key: `m-${last.monthIdx}`,
        label: last.date.toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" }),
        shortLabel: last.date.toLocaleDateString("en-IN", { month: "short", year: "2-digit", timeZone: "UTC" }),
        arrPaise: last.endArr,
        schools: last.schools,
        isActual: false,
      });
    }

    // Build Quarterly Breakdown Table
    const quarterRows: ForecastQuarterRow[] = [];
    for (let q = 0; q < Math.ceil(log.length / 3); q += 1) {
      const slice = log.slice(q * 3, q * 3 + 3);
      if (slice.length === 0) continue;
      const startArr = slice[0]!.startArr;
      const endArr = slice[slice.length - 1]!.endArr;
      const newExp = slice.reduce((s, x) => s + x.newExpArr, 0);
      const churn = slice.reduce((s, x) => s + x.churnArr, 0);
      const qNum = Math.floor(slice[0]!.date.getUTCMonth() / 3) + 1;
      const qYear = slice[0]!.date.getUTCFullYear();
      const status: ForecastConfidence =
        q === 0 && filters.scenario !== "bull" ? "HIGH_CONFIDENCE" : q <= 1 && filters.scenario === "base" ? "HIGH_CONFIDENCE" : "STRETCH";

      quarterRows.push({
        id: `q-${qYear}-${qNum}`,
        quarter: `Q${qNum} ${qYear} (${slice[0]!.date.toLocaleDateString("en-IN", { month: "short", timeZone: "UTC" })}–${slice[slice.length - 1]!.date.toLocaleDateString("en-IN", { month: "short", timeZone: "UTC" })})`,
        planFocus: filters.plan === "ALL" ? "All Plans" : SAAS_PLAN_CATALOG[filters.plan]?.name ?? filters.plan,
        startingArrPaise: startArr,
        newAndExpansionPaise: newExp,
        churnedArrPaise: churn,
        endingArrPaise: endArr,
        status,
        note:
          q === 0
            ? `Near-term projection using ${activeRes.effNewPerMonth} new schools/mo and ${activeRes.effChurnPct}% monthly churn.`
            : `Extrapolated ${filters.scenario.toUpperCase()} scenario milestone (+${q * 3} months out).`,
      });
    }

    const qLower = filters.q.trim().toLowerCase();
    const filteredQuarters = quarterRows.filter((row) => {
      if (filters.status !== "ALL" && row.status !== filters.status) return false;
      if (qLower) {
        const hit =
          row.quarter.toLowerCase().includes(qLower) ||
          row.planFocus.toLowerCase().includes(qLower) ||
          row.status.toLowerCase().includes(qLower);
        if (!hit) return false;
      }
      return true;
    });

    const confidenceLabel =
      payingSchools.length >= 10 && newIn90d >= 3
        ? "Model Baseline Ready"
        : "Low Sample Size";

    return {
      generatedAtIso: new Date(nowMs).toISOString(),
      timezone: "Asia/Kolkata",
      filters,
      horizonMonths: horizonCfg.months,
      horizonLabel: horizonCfg.label,
      dataFlags: {
        hasPayingSchools: payingSchools.length > 0,
        hasObservedNewRate: newIn90d > 0,
        hasObservedChurn: canceledSchools.length > 0,
        hasOpenPipeline: openDeals.length > 0,
        hasCashBalance: false,
        hasGrossMargin: grossMarginPct !== null,
      },
      currentBaseline: {
        currentArrPaise,
        currentMrrPaise,
        currentSchools: payingSchools.length,
        avgAcvPaise,
        observedNewPerMonth,
        observedMonthlyChurnPct,
        weightedPipelinePaise,
        openPipelineDealsCount: openDeals.length,
        grossMarginPct,
      },
      kpis: {
        projectedArrPaise: activeRes.endingArrPaise,
        projectedGrowthPct: activeSummary.yoyGrowthPct,
        projectedSchools: activeRes.endingSchools,
        netNewSchools: activeRes.endingSchools - payingSchools.length,
        expectedBookingsPaise: activeSummary.expectedBookingsPaise,
        runwayMonths: null,
        confidenceLabel,
        projectedNrrPct: activeRes.projectedNrrPct,
      },
      assumptionsStrip: {
        weightedPipelinePaise,
        openDealsCount: openDeals.length,
        grossMarginPct,
        monthlyBurnPaise,
      },
      projectionSeries,
      scenarios,
      quarters: {
        totalInScope: quarterRows.length,
        matchingCount: filteredQuarters.length,
        rows: filteredQuarters,
      },
    };
  },
};
