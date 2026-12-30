import type { SaaSPlanValue } from "./types";

export type CustomerRange = "30" | "fy" | "q3" | "90" | "365";
export type CustomerSegmentKey = "ALL" | "CBSE_ICSE" | "MULTI_BRANCH" | "STATE_BOARD" | "PRE_SCHOOL";
export type CustomerPlanFilter = "ALL" | SaaSPlanValue;
export type CustomerHealthFilter = "ALL" | "HEALTHY" | "WATCH" | "AT_RISK";
export type CustomerHealthTier = "HEALTHY" | "WATCH" | "AT_RISK";

export interface CustomerAnalyticsFilters {
  range: CustomerRange;
  segment: CustomerSegmentKey;
  plan: CustomerPlanFilter;
  state: string;
  health: CustomerHealthFilter;
  q: string;
}

export interface CustomerGrowthPoint {
  key: string;
  label: string;
  shortLabel: string;
  newSignups: number;
  paidConversions: number;
  churned: number;
}

export interface CustomerFunnelStage {
  key: string;
  label: string;
  count: number;
  pct: number;
}

export interface CustomerHealthTierSummary {
  tier: CustomerHealthTier;
  label: string;
  rangeLabel: string;
  count: number;
  sharePct: number;
  mrrPaise: number;
  description: string;
}

export interface CustomerSegmentRow {
  key: Exclude<CustomerSegmentKey, "ALL">;
  label: string;
  schools: number;
  mrrPaise: number;
  sharePct: number;
}

export interface CustomerModuleAdoptionRow {
  key: string;
  label: string;
  schools: number;
  adoptionPct: number;
}

export interface CustomerSchoolDirectoryRow {
  id: string;
  name: string;
  uniqueId: string | null;
  city: string | null;
  state: string;
  segment: Exclude<CustomerSegmentKey, "ALL">;
  segmentLabel: string;
  affiliationBoard: string | null;
  plan: SaaSPlanValue;
  planLabel: string;
  status: string;
  subscriptionStatus: string;
  studentCount: number;
  branchCount: number;
  mrrPaise: number;
  healthScore: number;
  healthTier: CustomerHealthTier;
  openTicketCount: number;
  overdueInvoiceCount: number;
  onboardingDone: boolean;
  notes: string;
  checkinScheduledAt: string | null;
}

export interface CustomerAnalyticsSnapshot {
  generatedAtIso: string;
  timezone: "Asia/Kolkata";
  window: {
    label: string;
    startIso: string;
    endIso: string;
  };
  filters: CustomerAnalyticsFilters;
  availableStates: string[];
  kpis: {
    registeredSchools: number;
    newInWindow: number;
    stateCount: number;
    activePayingSchools: number;
    netPayingDelta: number;
    payingSharePct: number;
    activeTrials: number;
    trialConversionPct: number;
    activeStudents: number;
    avgStudentsPerSchool: number;
    avgHealthScore: number;
    healthySharePct: number;
    atRiskCount: number;
    atRiskMrrPaise: number;
    onboardingCompletionPct: number;
    onboardingCompletedCount: number;
    multiBranchGroups: number;
    totalBranches: number;
    npsScore: number | null;
    promoterPct: number | null;
    ratedFeedbackCount: number;
  };
  growthSeries: CustomerGrowthPoint[];
  growthTotals: {
    signupsInWindow: number;
    conversionsInWindow: number;
    churnedTotal: number;
    netPayingDelta: number;
  };
  funnel: CustomerFunnelStage[];
  healthDistribution: CustomerHealthTierSummary[];
  segments: CustomerSegmentRow[];
  moduleAdoption: CustomerModuleAdoptionRow[];
  directory: {
    totalInScope: number;
    matchingCount: number;
    rows: CustomerSchoolDirectoryRow[];
  };
}
