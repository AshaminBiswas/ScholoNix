import "server-only";
import { platformFinanceService } from "./platform-finance-service";
import { platformMarketingService } from "./platform-marketing-service";
import { platformPlansService } from "./platform-plans-service";
import { platformService } from "./platform-service";
import {
  SAAS_PLAN_CATALOG,
  type PlatformPlanRecord,
  type PlatformSchoolEntry,
} from "@/modules/platform/types";
import type {
  UnitEconomicsCohortRow,
  UnitEconomicsCostDriver,
  UnitEconomicsFilters,
  UnitEconomicsMonthlyPoint,
  UnitEconomicsPlanTierRow,
  UnitEconomicsRange,
  UnitEconomicsSnapshot,
  UnitEfficiencyStatus,
} from "@/modules/platform/unit-economics-types";

const IST_OFFSET_MS = 5.5 * 3_600_000;
const DAY_MS = 86_400_000;

function toIstParts(ms: number) {
  const d = new Date(ms + IST_OFFSET_MS);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth(), day: d.getUTCDate() };
}

function istMidnightUtcMs(year: number, month: number, day: number): number {
  return Date.UTC(year, month, day) - IST_OFFSET_MS;
}

function resolveWindow(range: UnitEconomicsRange, nowMs = Date.now()) {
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

const NORTH_STATES = new Set(["delhi", "haryana", "punjab", "rajasthan", "uttar pradesh", "uttarakhand", "himachal pradesh", "jammu and kashmir", "chandigarh", "madhya pradesh", "ladakh"]);
const WEST_STATES = new Set(["maharashtra", "gujarat", "goa"]);
const SOUTH_STATES = new Set(["karnataka", "tamil nadu", "kerala", "telangana", "andhra pradesh", "puducherry"]);
const EAST_STATES = new Set(["west bengal", "odisha", "bihar", "jharkhand", "assam", "sikkim", "meghalaya", "tripura", "manipur", "mizoram", "nagaland", "arunachal pradesh", "chhattisgarh"]);

function mapStateToRegion(state: string | null | undefined): string {
  if (!state) return "Unspecified";
  const norm = state.trim().toLowerCase();
  if (WEST_STATES.has(norm)) return "West India";
  if (SOUTH_STATES.has(norm)) return "South India";
  if (NORTH_STATES.has(norm)) return "North India";
  if (EAST_STATES.has(norm)) return "East & NE";
  return "Unspecified";
}

function buildPlanPriceMap(plans: PlatformPlanRecord[]) {
  const map = new Map<string, { monthly: number; yearlyEq: number; name: string }>();
  for (const [tier, cat] of Object.entries(SAAS_PLAN_CATALOG)) {
    map.set(tier, { monthly: cat.monthlyPaise, yearlyEq: cat.yearlyMonthlyEquivalentPaise, name: cat.name });
  }
  for (const p of plans) {
    if (!p.isCustomPricing && p.monthlyPaise > 0) {
      const yearlyEq = p.yearlyPaise > 0 ? Math.round(p.yearlyPaise / 12) : p.monthlyPaise;
      map.set(p.code.toUpperCase(), { monthly: p.monthlyPaise, yearlyEq, name: p.name });
      if (!map.has(p.basePlanTier) || p.code.toLowerCase() === p.basePlanTier.toLowerCase()) {
        map.set(p.basePlanTier, { monthly: p.monthlyPaise, yearlyEq, name: p.name });
      }
    }
  }
  return map;
}

function schoolMrrPaise(
  entry: PlatformSchoolEntry,
  priceMap: Map<string, { monthly: number; yearlyEq: number; name: string }>,
): number {
  const codeKey = entry.school.planCode?.toUpperCase();
  const pricing = (codeKey && priceMap.get(codeKey)) || priceMap.get(entry.school.plan) || {
    monthly: 0,
    yearlyEq: 0,
    name: entry.school.plan,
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

function classifyEfficiency(ratio: number | null): UnitEfficiencyStatus {
  if (ratio === null) return "UNAVAILABLE";
  if (ratio >= 6) return "OPTIMAL";
  if (ratio >= 3) return "HEALTHY";
  return "WATCH";
}

export const platformUnitEconomicsService = {
  async getUnitEconomicsSnapshot(
    filters: UnitEconomicsFilters,
  ): Promise<UnitEconomicsSnapshot> {
    const nowMs = Date.now();
    const win = resolveWindow(filters.range, nowMs);

    const [schools, plans, invoices, vouchers, adCampaigns] = await Promise.all([
      platformService.listSchools().catch(() => []),
      platformPlansService.listPlans().catch(() => []),
      platformService.listInvoices().catch(() => []),
      platformFinanceService.loadManualVouchers().catch(() => []),
      platformMarketingService.loadAdCampaigns().catch(() => []),
    ]);

    const priceMap = buildPlanPriceMap(plans);
    const inWindowIso = (iso: string) => {
      const t = Date.parse(iso);
      return Number.isFinite(t) && t >= win.startMs && t < win.endMs;
    };

    const scopedSchools = schools.filter((e) => {
      if (filters.plan !== "ALL" && e.school.plan !== filters.plan) return false;
      if (filters.region !== "ALL" && mapStateToRegion(e.school.state) !== filters.region) return false;
      return true;
    });

    const payingSchools = scopedSchools.filter(isActivePaying);
    const canceledSchools = scopedSchools.filter(
      (e) => e.school.subscriptionStatus === "CANCELED" || e.school.status === "SUSPENDED",
    );
    const newSchoolsInWindow = payingSchools.filter((e) => inWindowIso(e.school.createdAt)).length;

    const totalMrrPaise = payingSchools.reduce((s, e) => s + schoolMrrPaise(e, priceMap), 0);
    const monthlyArpuPaise =
      payingSchools.length > 0 ? Math.round(totalMrrPaise / payingSchools.length) : 0;
    const annualContractValuePaise = monthlyArpuPaise * 12;

    // Real S&M spend from manual finance vouchers + ad campaigns in window
    const voucherSmPaise = vouchers
      .filter((v) => v.entryType === "EXPENSE" && v.costCenter === "Sales & Marketing" && inWindowIso(v.postingDate))
      .reduce((s, v) => s + v.amountPaise, 0);
    const campaignSmPaise = adCampaigns
      .filter((c) => inWindowIso(c.createdAt) && (filters.channel === "ALL" || c.channel === filters.channel))
      .reduce((s, c) => s + c.spendPaise, 0);
    const smSpendPaise = voucherSmPaise + campaignSmPaise;
    const hasMarketingSpend = smSpendPaise > 0;

    // Real COGS & Gross Margin from Cloud & Infra vouchers vs Paid invoices
    const paidIncomePaise = invoices
      .filter((i) => i.status === "PAID" && inWindowIso(i.paidAt || i.createdAt))
      .reduce((s, i) => s + i.amountPaise, 0);
    const cogsPaise = vouchers
      .filter((v) => v.entryType === "EXPENSE" && v.costCenter === "Cloud & Infra" && inWindowIso(v.postingDate))
      .reduce((s, v) => s + v.amountPaise, 0);
    const hasCogsVouchers = cogsPaise > 0;
    const grossMarginPct =
      paidIncomePaise > 0
        ? round1(Math.max(0, Math.min(100, ((paidIncomePaise - cogsPaise) / paidIncomePaise) * 100)))
        : null;
    const cogsSharePct = grossMarginPct !== null ? round1(100 - grossMarginPct) : null;
    const gmFactor = grossMarginPct !== null && grossMarginPct > 0 ? grossMarginPct / 100 : null;

    // Logo churn rate
    const logoBase = payingSchools.length + canceledSchools.length;
    const hasChurnHistory = canceledSchools.length > 0;
    const monthlyLogoChurnPct =
      logoBase > 0 ? round1((canceledSchools.length / logoBase) * 100) : null;
    const churnFactor =
      monthlyLogoChurnPct !== null && monthlyLogoChurnPct > 0 ? monthlyLogoChurnPct / 100 : null;

    // Core Unit Economics Formulas (null when real inputs are missing — never fabricate!)
    const blendedCacPaise =
      hasMarketingSpend && newSchoolsInWindow > 0
        ? Math.round(smSpendPaise / newSchoolsInWindow)
        : null;
    const avgSchoolLtvPaise =
      monthlyArpuPaise > 0 && gmFactor !== null && churnFactor !== null
        ? Math.round((monthlyArpuPaise * gmFactor) / churnFactor)
        : null;
    const ltvToCacRatio =
      avgSchoolLtvPaise !== null && blendedCacPaise !== null && blendedCacPaise > 0
        ? round1(avgSchoolLtvPaise / blendedCacPaise)
        : null;
    const cacPaybackMonths =
      blendedCacPaise !== null && monthlyArpuPaise > 0 && gmFactor !== null
        ? round1(blendedCacPaise / (monthlyArpuPaise * gmFactor))
        : null;
    const netNewArrPaise =
      payingSchools
        .filter((e) => inWindowIso(e.school.createdAt))
        .reduce((s, e) => s + schoolMrrPaise(e, priceMap) * 12, 0) -
      canceledSchools.reduce((s, e) => s + schoolMrrPaise(e, priceMap) * 12, 0);
    const magicNumber =
      smSpendPaise > 0 && netNewArrPaise !== 0 ? round2(netNewArrPaise / smSpendPaise) : null;

    // Cost Composition by channel
    const costMap = new Map<string, number>();
    if (voucherSmPaise > 0) {
      costMap.set("Sales & Marketing Vouchers", voucherSmPaise);
    }
    for (const c of adCampaigns) {
      if (!inWindowIso(c.createdAt) || c.spendPaise <= 0) continue;
      if (filters.channel !== "ALL" && c.channel !== filters.channel) continue;
      costMap.set(c.channel, (costMap.get(c.channel) ?? 0) + c.spendPaise);
    }
    const costComposition: UnitEconomicsCostDriver[] = Array.from(costMap.entries())
      .map(([channel, spend]) => ({
        channel,
        spendPaise: spend,
        sharePct: smSpendPaise > 0 ? round1((spend / smSpendPaise) * 100) : 0,
        avgPerSchoolPaise: newSchoolsInWindow > 0 ? Math.round(spend / newSchoolsInWindow) : null,
      }))
      .sort((a, b) => b.spendPaise - a.spendPaise);

    // 6-Month LTV:CAC & Payback Trajectory (IST cumulative)
    const istEnd = toIstParts(win.endMs - 1);
    const monthlySeries: UnitEconomicsMonthlyPoint[] = [];
    for (let i = 5; i >= 0; i -= 1) {
      const dt = new Date(Date.UTC(istEnd.year, istEnd.month - i, 1));
      const nextDt = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 1));
      const bStart = istMidnightUtcMs(dt.getUTCFullYear(), dt.getUTCMonth(), 1);
      const bEnd = Math.min(win.endMs, istMidnightUtcMs(nextDt.getUTCFullYear(), nextDt.getUTCMonth(), 1));

      const bucketSpend =
        vouchers
          .filter((v) => v.entryType === "EXPENSE" && v.costCenter === "Sales & Marketing")
          .filter((v) => {
            const t = Date.parse(v.postingDate);
            return Number.isFinite(t) && t >= bStart && t < bEnd;
          })
          .reduce((s, v) => s + v.amountPaise, 0) +
        adCampaigns
          .filter((c) => {
            const t = Date.parse(c.createdAt);
            return Number.isFinite(t) && t >= bStart && t < bEnd;
          })
          .reduce((s, c) => s + c.spendPaise, 0);

      const newInBucket = payingSchools.filter((e) => {
        const t = Date.parse(e.school.createdAt);
        return Number.isFinite(t) && t >= bStart && t < bEnd;
      }).length;
      const bucketCac = bucketSpend > 0 && newInBucket > 0 ? bucketSpend / newInBucket : null;
      const bucketPayback =
        bucketCac !== null && monthlyArpuPaise > 0 && gmFactor !== null
          ? round1(bucketCac / (monthlyArpuPaise * gmFactor))
          : null;
      const bucketRatio =
        bucketCac !== null && avgSchoolLtvPaise !== null && bucketCac > 0
          ? round1(avgSchoolLtvPaise / bucketCac)
          : null;

      monthlySeries.push({
        key: `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}`,
        label: dt.toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" }),
        shortLabel: dt.toLocaleDateString("en-IN", { month: "short", timeZone: "UTC" }),
        ltvToCac: bucketRatio,
        paybackMonths: bucketPayback,
      });
    }

    // Plan Tier Matrix
    const tiers = ["ENTERPRISE", "PROFESSIONAL", "ESSENTIAL", "CUSTOM"] as const;
    const planTiers: UnitEconomicsPlanTierRow[] = tiers
      .map((tier) => {
        const subset = scopedSchools.filter((e) => e.school.plan === tier);
        const paying = subset.filter(isActivePaying);
        const tierMrr = paying.reduce((s, e) => s + schoolMrrPaise(e, priceMap), 0);
        const tierArpu = paying.length > 0 ? Math.round(tierMrr / paying.length) : 0;
        const tierLtv =
          tierArpu > 0 && gmFactor !== null && churnFactor !== null
            ? Math.round((tierArpu * gmFactor) / churnFactor)
            : null;
        const tierRatio =
          tierLtv !== null && blendedCacPaise !== null && blendedCacPaise > 0
            ? round1(tierLtv / blendedCacPaise)
            : null;
        const tierPayback =
          blendedCacPaise !== null && tierArpu > 0 && gmFactor !== null
            ? round1(blendedCacPaise / (tierArpu * gmFactor))
            : null;
        return {
          plan: tier,
          label: SAAS_PLAN_CATALOG[tier].name,
          schoolsCount: subset.length,
          payingCount: paying.length,
          arpuPaise: tierArpu,
          cacPaise: blendedCacPaise,
          ltvPaise: tierLtv,
          ltvToCac: tierRatio,
          paybackMonths: tierPayback,
          status: classifyEfficiency(tierRatio),
        };
      })
      .filter((t) => t.schoolsCount > 0 || t.plan !== "CUSTOM");

    // Channel & Region Cohort Table
    const cohortRows: UnitEconomicsCohortRow[] = [];
    for (const c of adCampaigns) {
      if (!inWindowIso(c.createdAt)) continue;
      const denom = c.demosBooked || c.mqlCount;
      const cCac = c.spendPaise > 0 && denom > 0 ? Math.round(c.spendPaise / denom) : null;
      const cLtv = avgSchoolLtvPaise;
      const cRatio = cLtv !== null && cCac !== null && cCac > 0 ? round1(cLtv / cCac) : null;
      const cPayback =
        cCac !== null && monthlyArpuPaise > 0 && gmFactor !== null
          ? round1(cCac / (monthlyArpuPaise * gmFactor))
          : null;
      cohortRows.push({
        id: `cmp-${c.id}`,
        channel: c.channel,
        plan: "ALL",
        planLabel: c.segment,
        region: "All Regions",
        schoolsCount: denom,
        cacPaise: cCac,
        ltvPaise: cLtv,
        ltvToCac: cRatio,
        paybackMonths: cPayback,
        status: classifyEfficiency(cRatio),
        note: `Tracked campaign ${c.campaignCode}: ${c.name}`,
      });
    }

    // Add real plan-region cohorts from paying schools
    const regPlanMap = new Map<string, { plan: string; region: string; count: number; mrr: number }>();
    for (const e of payingSchools) {
      const reg = mapStateToRegion(e.school.state);
      const key = `${e.school.plan}::${reg}`;
      const cur = regPlanMap.get(key) ?? { plan: e.school.plan, region: reg, count: 0, mrr: 0 };
      cur.count += 1;
      cur.mrr += schoolMrrPaise(e, priceMap);
      regPlanMap.set(key, cur);
    }
    for (const [key, grp] of regPlanMap.entries()) {
      const grpArpu = grp.count > 0 ? Math.round(grp.mrr / grp.count) : 0;
      const grpLtv =
        grpArpu > 0 && gmFactor !== null && churnFactor !== null
          ? Math.round((grpArpu * gmFactor) / churnFactor)
          : null;
      const grpRatio =
        grpLtv !== null && blendedCacPaise !== null && blendedCacPaise > 0
          ? round1(grpLtv / blendedCacPaise)
          : null;
      const grpPayback =
        blendedCacPaise !== null && grpArpu > 0 && gmFactor !== null
          ? round1(blendedCacPaise / (grpArpu * gmFactor))
          : null;
      cohortRows.push({
        id: `rp-${key}`,
        channel: "Blended Portfolio",
        plan: grp.plan,
        planLabel: SAAS_PLAN_CATALOG[grp.plan as keyof typeof SAAS_PLAN_CATALOG]?.name ?? grp.plan,
        region: grp.region,
        schoolsCount: grp.count,
        cacPaise: blendedCacPaise,
        ltvPaise: grpLtv,
        ltvToCac: grpRatio,
        paybackMonths: grpPayback,
        status: classifyEfficiency(grpRatio),
        note: `${grp.count} active paying schools on ${grp.plan} in ${grp.region}`,
      });
    }

    const availableChannels = Array.from(new Set(cohortRows.map((c) => c.channel))).sort((a, b) => a.localeCompare(b));
    const availableRegions = Array.from(new Set(cohortRows.map((c) => c.region))).sort((a, b) => a.localeCompare(b));

    const qLower = filters.q.trim().toLowerCase();
    const filteredCohorts = cohortRows.filter((row) => {
      if (filters.channel !== "ALL" && row.channel !== filters.channel) return false;
      if (filters.status !== "ALL" && row.status !== filters.status) return false;
      if (qLower) {
        const hit =
          row.channel.toLowerCase().includes(qLower) ||
          row.planLabel.toLowerCase().includes(qLower) ||
          row.region.toLowerCase().includes(qLower);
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
      availableRegions,
      dataFlags: {
        hasMarketingSpend,
        hasCogsVouchers,
        hasChurnHistory,
      },
      kpis: {
        blendedCacPaise,
        avgSchoolLtvPaise,
        ltvToCacRatio,
        cacPaybackMonths,
        magicNumber,
        monthlyArpuPaise,
        activePayingSchools: payingSchools.length,
      },
      efficiencyStrip: {
        smSpendPaise,
        newSchoolsInWindow,
        grossMarginPct,
        cogsSharePct,
        monthlyLogoChurnPct,
        annualContractValuePaise,
      },
      monthlySeries,
      costComposition,
      planTiers,
      cohorts: {
        totalInScope: cohortRows.length,
        matchingCount: filteredCohorts.length,
        rows: filteredCohorts,
      },
    };
  },
};
