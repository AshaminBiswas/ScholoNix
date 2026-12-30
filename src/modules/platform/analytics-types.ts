import type { SaaSPlanValue } from "./types";

export const BUSINESS_ANALYTICS_SECTIONS = [
  { id: "overview", label: "Overview", description: "Executive SaaS growth, revenue, churn, and operational pulse." },
  { id: "revenue", label: "Revenue Analytics", description: "MRR, ARR, collected invoices, pending dues, and trend dynamics." },
  { id: "customers", label: "Customer Analytics", description: "Registered schools, active accounts, trials, and onboarding progress." },
  { id: "subscriptions", label: "Subscription Analytics", description: "Plan mix, billing cycles, renewals, and seat utilization." },
  { id: "finance", label: "Financial Analytics", description: "Collections, overdue aging, discounts, net cashflow, and invoice status." },
  { id: "sales", label: "Sales Analytics", description: "School conversion funnel from enquiry to paid subscription." },
  { id: "marketing", label: "Marketing Analytics", description: "Campaign performance, coupon redemptions, and discount impact." },
  { id: "product", label: "Product Analytics", description: "Portal adoption, active students/staff, modules enabled, and usage." },
  { id: "geography", label: "Geographic Analytics", description: "State-wise MRR, active schools, and student footprint across India." },
  { id: "retention", label: "Churn & Retention", description: "Canceled/suspended accounts, trial expiries, and at-risk schools." },
  { id: "unit-economics", label: "Unit Economics", description: "ARPA, student revenue intensity, estimated LTV, and discount drag." },
  { id: "employees", label: "Employee Performance", description: "Internal headcount, department distribution, and active admin roles." },
  { id: "support", label: "Support Analytics", description: "Ticket volume, SLA resolution speed, sentiment, and module hotspots." },
  { id: "infrastructure", label: "Infrastructure Costs", description: "Database/Redis latency, outbox jobs, webhooks, and live comms telemetry." },
  { id: "forecasting", label: "Forecasting", description: "Linear projection of MRR and active schools from observed history." },
  { id: "reports", label: "Custom Reports", description: "Filterable executive datasets ready for formula-safe CSV export." },
] as const;

export type BusinessAnalyticsSection = (typeof BUSINESS_ANALYTICS_SECTIONS)[number]["id"];

export const BUSINESS_ANALYTICS_SECTION_IDS = BUSINESS_ANALYTICS_SECTIONS.map(
  (s) => s.id,
) as BusinessAnalyticsSection[];

export type BusinessAnalyticsRange = "7" | "30" | "90" | "365" | "fy";
export type BusinessAnalyticsGranularity = "daily" | "weekly" | "monthly" | "quarterly";
export type BusinessAnalyticsCompare = "prev_period" | "prev_year" | "prev_quarter";
export type BusinessAnalyticsPlanFilter = "ALL" | SaaSPlanValue;

export interface BusinessAnalyticsFilters {
  range: BusinessAnalyticsRange;
  granularity: BusinessAnalyticsGranularity;
  compare: BusinessAnalyticsCompare;
  state: string; // "ALL" or exact state string
  plan: BusinessAnalyticsPlanFilter;
}

export interface AnalyticsTimePoint {
  key: string;
  label: string;
  revenuePaise: number;
  expensesPaise: number | null;
  netProfitPaise: number | null;
  newRegistrations: number;
  newPaying: number;
  cancelled: number;
  netGrowth: number;
}

export interface AnalyticsPlanRow {
  plan: SaaSPlanValue;
  label: string;
  schools: number;
  activePaying: number;
  trialing: number;
  cancelled: number;
  mrrPaise: number;
  sharePct: number;
  churnPct: number;
  monthlyPricePaise: number;
}

export interface AnalyticsBillingCycleSegment {
  key: string;
  label: string;
  count: number;
  percentage: number;
  mrrPaise: number;
}

export interface AnalyticsFunnelStage {
  key: string;
  label: string;
  count: number;
  pctOfTop: number;
  conversionLabel: string;
}

export interface AnalyticsGeoRow {
  state: string;
  totalSchools: number;
  activePaying: number;
  trialSchools: number;
  studentCount: number;
  mrrPaise: number;
  collectedPaise: number;
  sharePct: number;
}

export interface AnalyticsSchoolRiskRow {
  id: string;
  name: string;
  uniqueId: string | null;
  city: string | null;
  state: string | null;
  plan: SaaSPlanValue;
  status: string;
  subscriptionStatus: string;
  reason: string;
  mrrAtRiskPaise: number;
  trialEndsAt: string | null;
}

export interface AnalyticsAlertItem {
  id: string;
  severity: "info" | "warning" | "error";
  title: string;
  description: string;
  targetSection: BusinessAnalyticsSection;
}

export interface AnalyticsReportDataset {
  id: string;
  title: string;
  description: string;
  rowCount: number;
  headers: string[];
  rows: Array<Array<string | number | boolean | null>>;
}

export interface BusinessAnalyticsSnapshot {
  generatedAtIso: string;
  timezone: "Asia/Kolkata";
  filters: BusinessAnalyticsFilters;
  window: {
    startIso: string;
    endIso: string;
    label: string;
    days: number;
    compareLabel: string;
  };
  availableStates: string[];
  availability: {
    hasExpenseLedger: boolean;
    hasWebsiteTraffic: boolean;
    hasInfraCostBilling: boolean;
    hasUsageCounters: boolean;
    hasWebhookTelemetry: boolean;
    hasOutboxTelemetry: boolean;
    hasCallTelemetry: boolean;
    databaseConnected: boolean;
  };
  executiveKpis: {
    mrrPaise: number;
    mrrGrowthPct: number;
    arrPaise: number;
    potentialTrialMrrPaise: number;
    activePayingSchools: number;
    netPayingDelta: number;
    newRegistrations: number;
    registrationsGrowthPct: number;
    churnRatePct: number;
    churnDeltaPct: number;
    netCashflowPaise: number; // Collected revenue minus recorded expenses (null expenses => gross collected)
    collectedInWindowPaise: number;
    collectedMarginPct: number | null;
    totalRegisteredSchools: number;
    activeTrialSchools: number;
    trialConversionRatePct: number;
    totalActiveStudents: number;
    totalStaffUsers: number;
    arpaPaise: number;
    outstandingPaise: number;
    overdueInvoiceCount: number;
    unpaidInvoiceCount: number;
    overdueOver30DaysCount: number;
    discountGivenPaise: number;
    estimatedLtvPaise: number | null;
  };
  series: AnalyticsTimePoint[];
  sparklines: {
    mrr: number[];
    registrations: number[];
    paying: number[];
    churn: number[];
  };
  planDistribution: AnalyticsPlanRow[];
  billingCycleMix: AnalyticsBillingCycleSegment[];
  subscriptionStatusMix: Array<{
    status: string;
    label: string;
    count: number;
    percentage: number;
  }>;
  funnel: AnalyticsFunnelStage[];
  funnelBasisLabel: string;
  geoBreakdown: AnalyticsGeoRow[];
  upcomingRenewals: {
    count7Days: number;
    count30Days: number;
    potentialRenewalPaise7d: number;
    schools: AnalyticsSchoolRiskRow[];
  };
  atRiskCustomers: {
    count: number;
    mrrAtRiskPaise: number;
    schools: AnalyticsSchoolRiskRow[];
  };
  outstandingPayments: {
    totalPaise: number;
    unpaidCount: number;
    overdueCount: number;
    overdue30PlusCount: number;
    agingBuckets: Array<{ label: string; count: number; amountPaise: number }>;
  };
  alerts: AnalyticsAlertItem[];
  marketing: {
    activeCampaigns: number;
    totalCampaigns: number;
    activeCoupons: number;
    totalCoupons: number;
    totalRedemptions: number;
    totalDiscountPaise: number;
    totalOrderRevenuePaise: number;
    campaigns: Array<{
      id: string;
      name: string;
      type: string;
      isActive: boolean;
      participations: number;
      discountPaise: number;
      revenueImpactPaise: number;
    }>;
    coupons: Array<{
      id: string;
      code: string;
      title: string;
      redemptions: number;
      discountPaise: number;
      revenuePaise: number;
      isActive: boolean;
    }>;
  };
  product: {
    enabledModuleCounts: Array<{ module: string; label: string; enabledSchools: number; adoptionPct: number }>;
    onboardingCompletedCount: number;
    onboardingCompletionPct: number;
    totalEnquiries: number;
    totalApplications: number;
    totalAdmitted: number;
    studentFeeVolumePaise: number;
    avgStudentsPerActiveSchool: number;
    usageCounters: Array<{ metricKey: string; totalValue: number; schoolsReporting: number }>;
  };
  employees: {
    totalEmployees: number;
    activeEmployees: number;
    onLeaveEmployees: number;
    inactiveEmployees: number;
    totalPlatformAdmins: number;
    activePlatformAdmins: number;
    mfaAdoptedAdmins: number;
    departments: Array<{ department: string; count: number; active: number }>;
    adminRoles: Array<{ role: string; count: number }>;
  };
  support: {
    totalTickets: number;
    openTickets: number;
    inProgressTickets: number;
    resolvedTickets: number;
    avgResolutionHours: number | null;
    avgRating: number | null;
    byPriority: Array<{ priority: string; count: number }>;
    byCategory: Array<{ category: string; count: number }>;
    bySentiment: Array<{ sentiment: string; count: number }>;
    byModule: Array<{ module: string; count: number }>;
  };
  infrastructure: {
    databaseConnected: boolean;
    dbLatencyMs: number | null;
    redisConfigured: boolean;
    redisLatencyMs: number | null;
    blockedRequests24h: number;
    outboxByStatus: Array<{ status: string; count: number }>;
    webhooksByStatus: Array<{ status: string; count: number }>;
    commsCallsTotal: number;
    commsCallDurationMinutes: number;
    commsMessagesTotal: number;
  };
  forecast: {
    methodLabel: string;
    mrrSlopePaisePerPeriod: number;
    projectedPoints: Array<{
      label: string;
      projectedMrrPaise: number;
      projectedSchools: number;
      lowerBandPaise: number;
      upperBandPaise: number;
    }>;
  };
  reportDatasets: AnalyticsReportDataset[];
}
