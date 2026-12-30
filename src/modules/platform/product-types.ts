export type ProductRange = "30" | "q3" | "90" | "fy";
export type ProductPersonaFilter = "ALL" | "ADMINS" | "TEACHERS" | "PARENTS_STUDENTS" | "ACCOUNTANTS_STAFF";
export type ProductPlanFilter = "ALL" | "ENTERPRISE" | "PROFESSIONAL" | "ESSENTIAL" | "CUSTOM";
export type ProductPlatformFilter = "ALL" | "WEB" | "MOBILE";
export type ProductCategoryFilter = "ALL" | "CORE" | "ACADEMIC" | "OPERATIONS" | "PORTALS";

export interface ProductAnalyticsFilters {
  range: ProductRange;
  persona: ProductPersonaFilter;
  plan: ProductPlanFilter;
  platform: ProductPlatformFilter;
  category: ProductCategoryFilter;
  q: string;
}

export interface ProductMonthlyPoint {
  key: string;
  label: string;
  shortLabel: string;
  dauEstimate: number;
  mau: number;
}

export interface ProductPersonaRow {
  key: Exclude<ProductPersonaFilter, "ALL">;
  label: string;
  count: number;
  sharePct: number;
}

export interface ProductModuleRow {
  id: string;
  code: string;
  key: string;
  name: string;
  primaryPersona: string;
  personaKey: Exclude<ProductPersonaFilter, "ALL">;
  planTierLabel: string;
  platformLabel: string;
  platformKey: Exclude<ProductPlatformFilter, "ALL">;
  category: Exclude<ProductCategoryFilter, "ALL">;
  categoryLabel: string;
  enabledSchools: number;
  totalSchools: number;
  adoptionPct: number;
  usageNotes: string;
}

export interface ProductOnboardingMilestone {
  key: string;
  label: string;
  pct: number;
  completedCount: number;
  totalSchools: number;
}

export interface ProductAnalyticsSnapshot {
  generatedAtIso: string;
  timezone: "Asia/Kolkata";
  window: {
    label: string;
    startIso: string;
    endIso: string;
  };
  filters: ProductAnalyticsFilters;
  telemetryConnected: {
    sessionsDb: boolean;
    pushTokensDb: boolean;
    usageCountersDb: boolean;
    clientSdkCrashTracking: boolean;
  };
  kpis: {
    dau: number;
    mau: number;
    totalRegisteredUsers: number;
    stickinessPct: number | null;
    avgSessionDurationLabel: string;
    featureAdoptionPct: number;
    coreModuleCount: number;
    onboardingCompletionPct: number;
    onboardingCompletedCount: number;
    scopedSchoolCount: number;
  };
  telemetryStrip: {
    mobileSharePct: number | null;
    androidDevices: number;
    iosDevices: number;
    webDevices: number;
    dbLatencyMs: number | null;
    avgApiResponseMs: number | null;
    npsScore: number | null;
    avgRating: number | null;
    ratedTicketsCount: number;
    trackedUsageEvents: number;
    usageReportingSchools: number;
  };
  monthlySeries: ProductMonthlyPoint[];
  sixMonthDauGrowthPct: number | null;
  personaMix: ProductPersonaRow[];
  coreModules: ProductModuleRow[];
  onboardingMilestones: ProductOnboardingMilestone[];
  modules: {
    totalInScope: number;
    matchingCount: number;
    rows: ProductModuleRow[];
  };
}
