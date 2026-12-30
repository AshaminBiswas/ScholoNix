export type RetentionRange = "30" | "q3" | "90" | "fy";
export type RetentionPlanFilter = "ALL" | "ENTERPRISE" | "PROFESSIONAL" | "ESSENTIAL" | "CUSTOM";

export const RETENTION_STATUSES = [
  "CRITICAL_RISK",
  "WATCHLIST",
  "SAVED",
  "CHURNED",
] as const;

export type RetentionStatus = (typeof RETENTION_STATUSES)[number];
export type RetentionStatusFilter = "ALL" | RetentionStatus;

export const RETENTION_RISK_DRIVERS = [
  "Low Adoption",
  "Budget",
  "Competitor",
  "Dunning",
  "Onboarding Incomplete",
  "Support Escalations",
] as const;

export type RetentionRiskDriver = (typeof RETENTION_RISK_DRIVERS)[number];

export const RETENTION_SAVE_PLAYS = [
  "Teacher Re-Training",
  "Quarterly Billing Flex",
  "Executive QBR Reset",
  "Auto-Dunning Retry",
] as const;

export type RetentionSavePlay = (typeof RETENTION_SAVE_PLAYS)[number];

export interface RetentionAnalyticsFilters {
  range: RetentionRange;
  plan: RetentionPlanFilter;
  csm: string; // "ALL" or CSM owner name
  reason: string; // "ALL" or risk driver
  status: RetentionStatusFilter;
  q: string;
}

export interface RetentionAccountRow {
  id: string;
  schoolId: string;
  schoolCode: string;
  schoolName: string;
  plan: string;
  planLabel: string;
  csmOwner: string;
  riskDriver: string;
  status: RetentionStatus;
  healthScore: number;
  arrAtStakePaise: number;
  mrrAtStakePaise: number;
  savePlay: string | null;
  actionNotes: string;
  updatedAt: string;
}

export interface RetentionMonthlyPoint {
  key: string;
  label: string;
  shortLabel: string;
  grrPct: number;
  nrrPct: number;
}

export interface RetentionCohortRow {
  key: string;
  label: string;
  totalSchools: number;
  retainedSchools: number;
  retainedPct: number;
}

export interface RetentionDriverRow {
  driver: string;
  count: number;
  arrAtStakePaise: number;
  sharePct: number;
}

export interface RetentionSavePlayRow {
  play: string;
  totalCount: number;
  savedCount: number;
  savedArrPaise: number;
  successPct: number | null;
}

export interface ChurnRetentionSnapshot {
  generatedAtIso: string;
  timezone: "Asia/Kolkata";
  window: {
    label: string;
    startIso: string;
    endIso: string;
  };
  filters: RetentionAnalyticsFilters;
  availableCsms: string[];
  availableDrivers: string[];
  kpis: {
    nrrPct: number | null;
    grrPct: number | null;
    logoChurnPct: number | null;
    churnedSchoolsCount: number;
    churnedMrrPaise: number;
    expansionMrrPaise: number;
    hasExpansionLedger: boolean;
    atRiskArrPaise: number;
    atRiskSchoolsCount: number;
  };
  opsStrip: {
    avgTenantLifespanMonths: number | null;
    renewalRatePct: number | null;
    savePlaySuccessPct: number | null;
    savedCount: number;
    totalSavePlaysCount: number;
    involuntaryChurnPct: number | null;
    savedArrTotalPaise: number;
  };
  monthlySeries: RetentionMonthlyPoint[];
  sixMonthAvgGrrPct: number | null;
  cohorts: RetentionCohortRow[];
  riskDrivers: RetentionDriverRow[];
  savePlays: RetentionSavePlayRow[];
  earlyWarnings: {
    totalAlerts: number;
    incompleteOnboardingCount: number;
    openEscalationsCount: number;
    overdueInvoicesCount: number;
  };
  accounts: {
    totalInScope: number;
    matchingCount: number;
    rows: RetentionAccountRow[];
  };
}
