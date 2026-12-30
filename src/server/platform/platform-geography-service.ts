import "server-only";
import { platformPlansService } from "./platform-plans-service";
import { platformSalesService } from "./platform-sales-service";
import { platformService } from "./platform-service";
import {
  SAAS_PLAN_CATALOG,
  type PlatformPlanRecord,
  type PlatformSchoolEntry,
} from "@/modules/platform/types";
import type {
  GeographicAnalyticsSnapshot,
  GeographyAnalyticsFilters,
  GeographyCityTier,
  GeographyHotspotRow,
  GeographyMarketRow,
  GeographyRange,
  GeographyTierRow,
  GeographyZone,
  GeographyZoneRow,
} from "@/modules/platform/geography-types";

const IST_OFFSET_MS = 5.5 * 3_600_000;
const DAY_MS = 86_400_000;

function toIstParts(ms: number) {
  const d = new Date(ms + IST_OFFSET_MS);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth(), day: d.getUTCDate() };
}

function istMidnightUtcMs(year: number, month: number, day: number): number {
  return Date.UTC(year, month, day) - IST_OFFSET_MS;
}

function resolveWindow(range: GeographyRange, nowMs = Date.now()) {
  const ist = toIstParts(nowMs);
  const endMs = istMidnightUtcMs(ist.year, ist.month, ist.day + 1);
  if (range === "all") {
    return {
      startMs: 0,
      endMs,
      label: "All Active Footprint",
    };
  }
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

const NORTH_STATES = new Set([
  "delhi",
  "haryana",
  "punjab",
  "rajasthan",
  "uttar pradesh",
  "uttarakhand",
  "himachal pradesh",
  "jammu and kashmir",
  "chandigarh",
  "madhya pradesh",
  "ladakh",
]);
const WEST_STATES = new Set([
  "maharashtra",
  "gujarat",
  "goa",
  "dadra and nagar haveli and daman and diu",
]);
const SOUTH_STATES = new Set([
  "karnataka",
  "tamil nadu",
  "kerala",
  "telangana",
  "andhra pradesh",
  "puducherry",
]);
const EAST_STATES = new Set([
  "west bengal",
  "odisha",
  "bihar",
  "jharkhand",
  "assam",
  "sikkim",
  "meghalaya",
  "tripura",
  "manipur",
  "mizoram",
  "nagaland",
  "arunachal pradesh",
  "chhattisgarh",
]);

const TIER_1_CITIES = new Set([
  "mumbai",
  "navi mumbai",
  "thane",
  "pune",
  "delhi",
  "new delhi",
  "noida",
  "gurugram",
  "gurgaon",
  "ghaziabad",
  "faridabad",
  "bengaluru",
  "bangalore",
  "hyderabad",
  "chennai",
  "kolkata",
  "ahmedabad",
  "dubai",
  "abu dhabi",
  "singapore",
]);

const TIER_2_CITIES = new Set([
  "jaipur",
  "udaipur",
  "jodhpur",
  "indore",
  "bhopal",
  "lucknow",
  "kanpur",
  "agra",
  "varanasi",
  "surat",
  "vadodara",
  "rajkot",
  "nagpur",
  "nashik",
  "kochi",
  "cochin",
  "thiruvananthapuram",
  "trivandrum",
  "coimbatore",
  "madurai",
  "mysuru",
  "mysore",
  "mangaluru",
  "visakhapatnam",
  "vijayawada",
  "patna",
  "ranchi",
  "bhubaneswar",
  "guwahati",
  "chandigarh",
  "ludhiana",
  "amritsar",
  "dehradun",
  "siliguri",
  "raipur",
]);

function mapToZone(country: string | null | undefined, state: string | null | undefined): GeographyZone {
  const cNorm = (country || "India").trim().toLowerCase();
  if (cNorm && cNorm !== "india" && cNorm !== "in") {
    return "International";
  }
  const sNorm = (state || "").trim().toLowerCase();
  if (!sNorm) return "Unspecified";
  if (WEST_STATES.has(sNorm)) return "West India";
  if (SOUTH_STATES.has(sNorm)) return "South India";
  if (NORTH_STATES.has(sNorm)) return "North India";
  if (EAST_STATES.has(sNorm)) return "East & NE";
  return "Unspecified";
}

function mapCityTier(city: string | null | undefined): GeographyCityTier {
  const norm = (city || "").trim().toLowerCase();
  if (!norm) return "TIER_3";
  if (TIER_1_CITIES.has(norm)) return "TIER_1";
  if (TIER_2_CITIES.has(norm)) return "TIER_2";
  return "TIER_3";
}

function tierLabel(tier: GeographyCityTier): string {
  if (tier === "TIER_1") return "Tier-1 Metro";
  if (tier === "TIER_2") return "Tier-2 Hub";
  return "Tier-3 & Semi-Urban";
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

function stateAbbrev(state: string): string {
  const clean = state.replace(/[^a-zA-Z]/g, "").toUpperCase();
  return clean.slice(0, 2) || "UN";
}

export const platformGeographyService = {
  async getGeographicSnapshot(
    filters: GeographyAnalyticsFilters,
  ): Promise<GeographicAnalyticsSnapshot> {
    const nowMs = Date.now();
    const win = resolveWindow(filters.range, nowMs);

    const [schools, plans, crmDeals, planSettings, invoices] = await Promise.all([
      platformService.listSchools().catch(() => []),
      platformPlansService.listPlans().catch(() => []),
      platformSalesService.loadCrmDeals().catch(() => []),
      platformPlansService.getPlanSettings().catch(() => null),
      platformService.listInvoices().catch(() => []),
    ]);

    const priceMap = buildPlanPriceMap(plans);
    const currencies = Array.from(
      new Set([
        planSettings?.currencyCode || "INR",
        ...invoices.map((i) => i.currency).filter(Boolean),
      ]),
    );

    const scopedSchools = schools.filter((e) => {
      if (filters.plan !== "ALL" && e.school.plan !== filters.plan) return false;
      const zone = mapToZone(e.school.country, e.school.state);
      if (filters.zone !== "ALL" && zone !== filters.zone) return false;
      const tier = mapCityTier(e.school.city);
      if (filters.tier !== "ALL" && tier !== filters.tier) return false;
      if (filters.range !== "all") {
        const created = Date.parse(e.school.createdAt);
        if (!Number.isFinite(created) || created < win.startMs || created >= win.endMs) {
          return false;
        }
      }
      return true;
    });

    const totalCitiesSet = new Set<string>();
    const statesSet = new Set<string>();
    let intlSchools = 0;

    // Aggregate per state market
    const marketMap = new Map<
      string,
      {
        state: string;
        zone: GeographyZone;
        cities: Set<string>;
        tierCounts: Map<GeographyCityTier, number>;
        planCounts: Map<string, number>;
        schoolsCount: number;
        activePayingCount: number;
        trialCount: number;
        studentCount: number;
        mrrPaise: number;
        collectedPaise: number;
        sampleSchoolNames: string[];
      }
    >();

    for (const e of scopedSchools) {
      const stateName = e.school.state?.trim() || "Unspecified";
      const zone = mapToZone(e.school.country, e.school.state);
      if (zone === "International") intlSchools += 1;
      else if (stateName !== "Unspecified") statesSet.add(stateName);

      const cityName = e.school.city?.trim();
      if (cityName) totalCitiesSet.add(`${stateName}:${cityName.toLowerCase()}`);

      const tier = mapCityTier(cityName);
      const paying = isActivePaying(e);
      const trial = e.school.subscriptionStatus === "TRIALING" || e.school.status === "TRIAL";
      const mrr = paying ? schoolMrrPaise(e, priceMap) : 0;

      const cur = marketMap.get(stateName) ?? {
        state: stateName,
        zone,
        cities: new Set<string>(),
        tierCounts: new Map<GeographyCityTier, number>(),
        planCounts: new Map<string, number>(),
        schoolsCount: 0,
        activePayingCount: 0,
        trialCount: 0,
        studentCount: 0,
        mrrPaise: 0,
        collectedPaise: 0,
        sampleSchoolNames: [],
      };
      if (cityName) cur.cities.add(cityName);
      cur.tierCounts.set(tier, (cur.tierCounts.get(tier) ?? 0) + 1);
      cur.planCounts.set(e.school.plan, (cur.planCounts.get(e.school.plan) ?? 0) + 1);
      cur.schoolsCount += 1;
      if (paying) cur.activePayingCount += 1;
      if (trial) cur.trialCount += 1;
      cur.studentCount += e.counts.studentCount ?? 0;
      cur.mrrPaise += mrr;
      cur.collectedPaise += e.counts.saasBilledPaise;
      if (cur.sampleSchoolNames.length < 3) cur.sampleSchoolNames.push(e.school.name);
      marketMap.set(stateName, cur);
    }

    const totalMrrPaise = Array.from(marketMap.values()).reduce((s, m) => s + m.mrrPaise, 0);
    const totalArrPaise = totalMrrPaise * 12;

    const allMarkets: GeographyMarketRow[] = Array.from(marketMap.values())
      .map((m, idx) => {
        const dominantTier =
          Array.from(m.tierCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "TIER_3";
        const dominantPlan =
          Array.from(m.planCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "ESSENTIAL";
        const citiesArr = Array.from(m.cities).slice(0, 2);
        const arrPaise = m.mrrPaise * 12;
        return {
          id: `mkt-${m.state.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
          marketCode: `GEO-${stateAbbrev(m.state)}-${String(idx + 1).padStart(2, "0")}`,
          state: m.state,
          citiesLabel: citiesArr.length > 0 ? citiesArr.join(" & ") : "Districts",
          cityCount: m.cities.size,
          zone: m.zone,
          tier: dominantTier,
          tierLabel: tierLabel(dominantTier),
          dominantPlan,
          schoolsCount: m.schoolsCount,
          activePayingCount: m.activePayingCount,
          trialCount: m.trialCount,
          studentCount: m.studentCount,
          mrrPaise: m.mrrPaise,
          arrPaise,
          sharePct: totalArrPaise > 0 ? round1((arrPaise / totalArrPaise) * 100) : 0,
          collectedPaise: m.collectedPaise,
          sampleSchoolNames: m.sampleSchoolNames,
          notes: `${m.activePayingCount} paying • ${m.trialCount} trial • ${dominantPlan} dominant`,
        };
      })
      .sort((a, b) => b.arrPaise - a.arrPaise || b.schoolsCount - a.schoolsCount);

    // Zone breakdown
    const zoneOrder: GeographyZone[] = [
      "West India",
      "South India",
      "North India",
      "East & NE",
      "International",
      "Unspecified",
    ];
    const zones: GeographyZoneRow[] = zoneOrder
      .map((z) => {
        const subset = allMarkets.filter((m) => m.zone === z);
        const arrPaise = subset.reduce((s, m) => s + m.arrPaise, 0);
        const mrrPaise = subset.reduce((s, m) => s + m.mrrPaise, 0);
        const schoolsCount = subset.reduce((s, m) => s + m.schoolsCount, 0);
        const activePayingCount = subset.reduce((s, m) => s + m.activePayingCount, 0);
        const trialCount = subset.reduce((s, m) => s + m.trialCount, 0);
        const studentCount = subset.reduce((s, m) => s + m.studentCount, 0);
        return {
          zone: z,
          arrPaise,
          mrrPaise,
          schoolsCount,
          activePayingCount,
          trialCount,
          studentCount,
          sharePct: totalArrPaise > 0 ? round1((arrPaise / totalArrPaise) * 100) : 0,
          avgArpaPaise: activePayingCount > 0 ? Math.round(arrPaise / activePayingCount) : 0,
        };
      })
      .filter((z) => z.schoolsCount > 0 || z.zone !== "Unspecified");

    // City Tier mix
    const tierBuckets: GeographyCityTier[] = ["TIER_1", "TIER_2", "TIER_3"];
    const totalSchoolsCount = scopedSchools.length;
    const tiers: GeographyTierRow[] = tierBuckets.map((t) => {
      const subset = scopedSchools.filter((e) => mapCityTier(e.school.city) === t);
      const arrPaise = subset.reduce(
        (s, e) => s + (isActivePaying(e) ? schoolMrrPaise(e, priceMap) * 12 : 0),
        0,
      );
      return {
        tier: t,
        label: tierLabel(t),
        schoolsCount: subset.length,
        arrPaise,
        sharePct: totalSchoolsCount > 0 ? round1((subset.length / totalSchoolsCount) * 100) : 0,
      };
    });

    const tier23SchoolsCount =
      (tiers.find((t) => t.tier === "TIER_2")?.schoolsCount ?? 0) +
      (tiers.find((t) => t.tier === "TIER_3")?.schoolsCount ?? 0);
    const tier23SharePct =
      totalSchoolsCount > 0 ? round1((tier23SchoolsCount / totalSchoolsCount) * 100) : 0;

    // KPIs
    const topState = allMarkets[0] ?? null;
    const totalPayingAll = scopedSchools.filter(isActivePaying).length;
    const avgRegionalArpaPaise =
      totalPayingAll > 0 ? Math.round(totalArrPaise / totalPayingAll) : 0;

    // Fastest growing zone (most new schools created in last 90 days)
    const ninetyDaysAgo = nowMs - 90 * DAY_MS;
    const newByZone = new Map<GeographyZone, number>();
    for (const e of scopedSchools) {
      if (Date.parse(e.school.createdAt) >= ninetyDaysAgo) {
        const z = mapToZone(e.school.country, e.school.state);
        newByZone.set(z, (newByZone.get(z) ?? 0) + 1);
      }
    }
    const fastestEntry = Array.from(newByZone.entries()).sort((a, b) => b[1] - a[1])[0] ?? null;

    // Expansion Hotspots from REAL open CRM deals + real trial schools
    const hotspotMap = new Map<string, GeographyHotspotRow>();
    for (const d of crmDeals) {
      if (d.stage === "CLOSED_WON" || d.stage === "CLOSED_LOST") continue;
      const z = (["West India", "South India", "North India", "East & NE"].includes(d.region)
        ? d.region
        : "Unspecified") as GeographyZone;
      const cur = hotspotMap.get(z) ?? {
        key: `hs-${z.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
        label: z,
        zone: z,
        pipelinePaise: 0,
        trialsCount: 0,
        openDealsCount: 0,
      };
      cur.pipelinePaise += d.amountPaise;
      cur.openDealsCount += 1;
      hotspotMap.set(z, cur);
    }
    for (const m of allMarkets) {
      if (m.trialCount <= 0) continue;
      const cur = hotspotMap.get(m.zone) ?? {
        key: `hs-${m.zone.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
        label: m.zone,
        zone: m.zone,
        pipelinePaise: 0,
        trialsCount: 0,
        openDealsCount: 0,
      };
      cur.trialsCount += m.trialCount;
      hotspotMap.set(m.zone, cur);
    }
    const hotspots = Array.from(hotspotMap.values())
      .sort((a, b) => b.pipelinePaise - a.pipelinePaise || b.trialsCount - a.trialsCount)
      .slice(0, 4);

    // Regional Economics
    const activeZones = zones.filter((z) => z.schoolsCount > 0);
    const retentionCandidate = [...activeZones]
      .map((z) => ({
        zone: z.zone,
        pct: round1((z.activePayingCount / z.schoolsCount) * 100),
      }))
      .sort((a, b) => b.pct - a.pct)[0] ?? null;

    const topArpaCandidate =
      [...activeZones].filter((z) => z.avgArpaPaise > 0).sort((a, b) => b.avgArpaPaise - a.avgArpaPaise)[0] ??
      null;

    // Filter markets table by search
    const qLower = filters.q.trim().toLowerCase();
    const filteredMarkets = allMarkets.filter((m) => {
      if (!qLower) return true;
      return (
        m.state.toLowerCase().includes(qLower) ||
        m.citiesLabel.toLowerCase().includes(qLower) ||
        m.zone.toLowerCase().includes(qLower) ||
        m.marketCode.toLowerCase().includes(qLower)
      );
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
      kpis: {
        statesCount: statesSet.size,
        internationalCount: intlSchools,
        citiesCount: totalCitiesSet.size,
        topStateName: topState?.state ?? null,
        topStateArrPaise: topState?.arrPaise ?? 0,
        topStateSharePct: topState?.sharePct ?? 0,
        fastestZoneName: fastestEntry?.[0] ?? null,
        fastestZoneNewSchools: fastestEntry?.[1] ?? 0,
        tier23SharePct,
        tier23SchoolsCount,
        avgRegionalArpaPaise,
        totalArrPaise,
        totalSchoolsCount,
      },
      zones,
      tiers,
      hotspots,
      economics: {
        bestRetentionZone: retentionCandidate?.zone ?? null,
        bestRetentionPct: retentionCandidate?.pct ?? null,
        topArpaZone: topArpaCandidate?.zone ?? null,
        topArpaPaise: topArpaCandidate?.avgArpaPaise ?? 0,
        supportedCurrencies: currencies,
      },
      markets: {
        totalInScope: allMarkets.length,
        matchingCount: filteredMarkets.length,
        rows: filteredMarkets,
      },
    };
  },
};
