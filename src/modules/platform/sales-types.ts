export type SalesRange = "30" | "q3" | "90" | "fy";

export const SALES_STAGES = [
  "LEAD",
  "DEMO",
  "NEGOTIATION",
  "CLOSED_WON",
  "CLOSED_LOST",
] as const;

export type SalesStage = (typeof SALES_STAGES)[number];
export type SalesStageFilter = "ALL" | SalesStage;

export const SALES_LEAD_SOURCES = [
  "Inbound Demo",
  "Outbound SDR",
  "Partner Referral",
  "Education Expo",
  "Website Contact",
  "Direct Signup",
] as const;

export type SalesLeadSource = (typeof SALES_LEAD_SOURCES)[number];

export const SALES_REGIONS = [
  "North India",
  "West India",
  "South India",
  "East & NE",
  "Unspecified",
] as const;

export type SalesRegion = (typeof SALES_REGIONS)[number];

export const SALES_WIN_DRIVERS = [
  "Multi-Campus ERP",
  "Fee Auto-Reconcile",
  "14-Day Onboarding",
  "Parent & Driver Apps",
  "Result & Report Builder",
  "Other",
] as const;

export const SALES_LOSS_DRIVERS = [
  "Academic Budget Freeze",
  "Legacy Vendor Lock-in",
  "Custom Tally Sync",
  "Timing / Next Session",
  "Pricing Fit",
  "Other",
] as const;

export type SalesDealOrigin = "CRM_DEAL" | "CONTACT_FORM" | "SCHOOL_SUBSCRIPTION";

export interface SalesAnalyticsFilters {
  range: SalesRange;
  rep: string; // "ALL" or exact rep name
  source: string; // "ALL" or lead source
  region: string; // "ALL" or region
  stage: SalesStageFilter;
  q: string;
}

export interface SalesDealRecord {
  id: string;
  dealCode: string;
  schoolId: string | null;
  linkedTicketId: string | null;
  schoolName: string;
  repName: string;
  leadSource: string;
  region: string;
  stage: SalesStage;
  amountPaise: number;
  targetDate: string;
  statusNote: string;
  driverTag: string | null;
  contactEmail: string | null;
  createdAt: string;
  closedAt: string | null;
  origin: SalesDealOrigin;
  revision: number;
}

export interface SalesMonthlyPoint {
  key: string;
  label: string;
  shortLabel: string;
  wonArrPaise: number;
  quotaPaise: number | null;
  wonCount: number;
}

export interface SalesFunnelStageRow {
  key: string;
  label: string;
  count: number;
  pctOfTop: number;
  conversionLabel: string;
}

export interface SalesStageBreakdownRow {
  stage: SalesStage;
  label: string;
  count: number;
  amountPaise: number;
  sharePct: number;
}

export interface SalesRepLeaderboardRow {
  repName: string;
  primaryRegion: string;
  wonCount: number;
  openCount: number;
  wonArrPaise: number;
  quotaAttainmentPct: number | null;
}

export interface SalesDriverRow {
  label: string;
  count: number;
  sharePct: number;
}

export interface SalesAnalyticsSnapshot {
  generatedAtIso: string;
  timezone: "Asia/Kolkata";
  window: {
    label: string;
    startIso: string;
    endIso: string;
  };
  filters: SalesAnalyticsFilters;
  availableReps: string[];
  availableSources: string[];
  availableRegions: string[];
  monthlyQuotaPaise: number | null;
  hasCrmDeals: boolean;
  kpis: {
    totalPipelinePaise: number;
    activeDealsCount: number;
    closedWonArrPaise: number;
    closedWonCount: number;
    winRatePct: number | null;
    closedDealsCount: number;
    avgDealSizePaise: number | null;
    avgSalesCycleDays: number | null;
    quotaAttainmentPct: number | null;
  };
  opsStrip: {
    inboundLeadsCount: number;
    demoDealsCount: number;
    openProposalsCount: number;
    openProposalsPaise: number;
    trialSchoolsCount: number;
  };
  monthlySeries: SalesMonthlyPoint[];
  sixMonthTotalWonPaise: number;
  funnel: SalesFunnelStageRow[];
  stageBreakdown: SalesStageBreakdownRow[];
  repLeaderboard: SalesRepLeaderboardRow[];
  winDrivers: SalesDriverRow[];
  lossDrivers: SalesDriverRow[];
  deals: {
    totalInScope: number;
    matchingCount: number;
    rows: SalesDealRecord[];
  };
}
