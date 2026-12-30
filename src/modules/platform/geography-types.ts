export type GeographyRange = "30" | "q3" | "90" | "fy" | "all";
export type GeographyZone =
  | "West India"
  | "South India"
  | "North India"
  | "East & NE"
  | "International"
  | "Unspecified";
export type GeographyZoneFilter = "ALL" | GeographyZone;
export type GeographyCityTier = "TIER_1" | "TIER_2" | "TIER_3";
export type GeographyTierFilter = "ALL" | GeographyCityTier;
export type GeographyPlanFilter = "ALL" | "ENTERPRISE" | "PROFESSIONAL" | "ESSENTIAL" | "CUSTOM";

export interface GeographyAnalyticsFilters {
  range: GeographyRange;
  zone: GeographyZoneFilter;
  tier: GeographyTierFilter;
  plan: GeographyPlanFilter;
  q: string;
}

export interface GeographyZoneRow {
  zone: GeographyZone;
  arrPaise: number;
  mrrPaise: number;
  schoolsCount: number;
  activePayingCount: number;
  trialCount: number;
  studentCount: number;
  sharePct: number;
  avgArpaPaise: number;
}

export interface GeographyTierRow {
  tier: GeographyCityTier;
  label: string;
  schoolsCount: number;
  arrPaise: number;
  sharePct: number;
}

export interface GeographyHotspotRow {
  key: string;
  label: string;
  zone: GeographyZone;
  pipelinePaise: number;
  trialsCount: number;
  openDealsCount: number;
}

export interface GeographyMarketRow {
  id: string;
  marketCode: string;
  state: string;
  citiesLabel: string;
  cityCount: number;
  zone: GeographyZone;
  tier: GeographyCityTier;
  tierLabel: string;
  dominantPlan: string;
  schoolsCount: number;
  activePayingCount: number;
  trialCount: number;
  studentCount: number;
  mrrPaise: number;
  arrPaise: number;
  sharePct: number;
  collectedPaise: number;
  sampleSchoolNames: string[];
  notes: string;
}

export interface GeographicAnalyticsSnapshot {
  generatedAtIso: string;
  timezone: "Asia/Kolkata";
  window: {
    label: string;
    startIso: string;
    endIso: string;
  };
  filters: GeographyAnalyticsFilters;
  kpis: {
    statesCount: number;
    internationalCount: number;
    citiesCount: number;
    topStateName: string | null;
    topStateArrPaise: number;
    topStateSharePct: number;
    fastestZoneName: string | null;
    fastestZoneNewSchools: number;
    tier23SharePct: number;
    tier23SchoolsCount: number;
    avgRegionalArpaPaise: number;
    totalArrPaise: number;
    totalSchoolsCount: number;
  };
  zones: GeographyZoneRow[];
  tiers: GeographyTierRow[];
  hotspots: GeographyHotspotRow[];
  economics: {
    bestRetentionZone: string | null;
    bestRetentionPct: number | null;
    topArpaZone: string | null;
    topArpaPaise: number;
    supportedCurrencies: string[];
  };
  markets: {
    totalInScope: number;
    matchingCount: number;
    rows: GeographyMarketRow[];
  };
}
