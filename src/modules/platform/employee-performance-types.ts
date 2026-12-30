export type EmployeePerfRange = "30" | "q3" | "90" | "fy";
export type EmployeePerfTier = "TOP_PERFORMER" | "ON_TRACK" | "COACHING";
export type EmployeePerfTierFilter = "ALL" | EmployeePerfTier;
export type CoachingStatus = "SCHEDULED" | "COMPLETED" | "CANCELLED";

export interface EmployeePerfFilters {
  range: EmployeePerfRange;
  department: string; // "ALL" or exact department
  region: string; // "ALL" or exact region
  tier: EmployeePerfTierFilter;
  q: string;
}

export interface EmployeePerfMonthlyPoint {
  key: string;
  label: string;
  shortLabel: string;
  quotaAttainmentPct: number | null;
  revenuePerFtePaise: number | null;
}

export interface EmployeePerfDepartmentRow {
  department: string;
  totalCount: number;
  activeCount: number;
  onLeaveCount: number;
  sharePct: number;
  goalLabel: string;
  barPct: number;
}

export interface EmployeeCoachingItem {
  id: string;
  employeeId: string;
  employeeName: string;
  topic: string;
  reason: string;
  status: CoachingStatus | "RECOMMENDED";
  notes: string;
  updatedAt: string | null;
}

export interface EmployeeLeaderboardRow {
  id: string;
  employeeCode: string;
  name: string;
  initials: string;
  role: string;
  department: string;
  region: string;
  status: "ACTIVE" | "ON_LEAVE" | "INACTIVE" | "INVITED" | "SUSPENDED";
  source: "EMPLOYEE" | "ADMIN_ONLY";
  primaryOutputLabel: string;
  attainmentLabel: string;
  attainmentPct: number | null;
  qualityLabel: string;
  tier: EmployeePerfTier;
  wonArrPaise: number;
  wonDealsCount: number;
  managedSchoolsCount: number;
  savedSchoolsCount: number;
  mfaEnabled: boolean | null;
  reviewNote: string;
  coachingStatus: CoachingStatus | null;
}

export interface EmployeePerformanceSnapshot {
  generatedAtIso: string;
  timezone: "Asia/Kolkata";
  window: {
    label: string;
    startIso: string;
    endIso: string;
  };
  filters: EmployeePerfFilters;
  availableDepartments: string[];
  availableRegions: string[];
  dataFlags: {
    hasHrEmployees: boolean;
    hasMonthlyQuota: boolean;
    hasCrmDeals: boolean;
    hasTicketRatings: boolean;
    hasEnpsSurvey: boolean;
  };
  kpis: {
    revenuePerFtePaise: number | null;
    totalArrPaise: number;
    activeFteCount: number;
    teamQuotaAttainmentPct: number | null;
    repsAtTargetCount: number;
    salesRepsTotal: number;
    avgCsmRetentionPct: number | null;
    managedSchoolsTotal: number;
    supportSlaPct: number | null;
    avgResolutionHours: number | null;
    onboardingCompletionPct: number;
    totalSchoolsCount: number;
    employeeEnps: number | null;
  };
  efficiencyStrip: {
    totalHeadcount: number;
    onLeaveCount: number;
    mfaAdoptedAdmins: number;
    totalAdmins: number;
    avgDealCycleDays: number | null;
    ticketsInWindow: number;
    ticketsResolvedInWindow: number;
    avgTicketRating: number | null;
  };
  monthlySeries: EmployeePerfMonthlyPoint[];
  departments: EmployeePerfDepartmentRow[];
  topPerformers: EmployeeLeaderboardRow[];
  coachingQueue: EmployeeCoachingItem[];
  employees: {
    totalInScope: number;
    matchingCount: number;
    rows: EmployeeLeaderboardRow[];
  };
}
