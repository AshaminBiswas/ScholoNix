export type InfraRange = "30" | "q3" | "90" | "fy";
export type InfraCategory =
  | "Compute & Hosting"
  | "Database & Cache"
  | "Messaging Gateways"
  | "Storage & CDN"
  | "Other Cloud";
export type InfraBudgetStatus = "OPTIMAL" | "NEAR_BUDGET" | "OVER_BUDGET" | "NO_BUDGET";
export type InfraStatusFilter = "ALL" | "OPTIMAL" | "NEAR_BUDGET" | "OVER_BUDGET";

export const INFRA_CATEGORIES: readonly InfraCategory[] = [
  "Compute & Hosting",
  "Database & Cache",
  "Messaging Gateways",
  "Storage & CDN",
  "Other Cloud",
] as const;

export interface InfraAnalyticsFilters {
  range: InfraRange;
  category: string; // "ALL" or InfraCategory
  status: InfraStatusFilter;
  q: string;
}

export interface InfraMonthlyPoint {
  key: string;
  label: string;
  shortLabel: string;
  spendPaise: number;
  costPerSchoolPaise: number | null;
}

export interface InfraLayerRow {
  category: InfraCategory;
  spendPaise: number;
  sharePct: number;
  voucherCount: number;
}

export interface InfraServiceLedgerRow {
  id: string;
  voucherCode: string;
  name: string;
  category: InfraCategory;
  postingDate: string;
  costPaise: number;
  shareOfTotalPct: number;
  status: InfraBudgetStatus;
  note: string;
}

export interface FinOpsActionItem {
  id: string;
  actionKey: string;
  title: string;
  description: string;
  status: "AVAILABLE" | "QUEUED" | "APPLIED";
  updatedAt: string | null;
}

export interface InfraTelemetryStrip {
  databaseConnected: boolean;
  dbLatencyMs: number | null;
  redisConfigured: boolean;
  redisLatencyMs: number | null;
  commsCallsTotal: number;
  commsCallDurationMinutes: number;
  commsMessagesTotal: number;
  usageCounters: Array<{ metricKey: string; totalValue: number; schoolsReporting: number }>;
  outboxCount: number;
  webhooksCount: number;
}

export interface InfrastructureCostsSnapshot {
  generatedAtIso: string;
  timezone: "Asia/Kolkata";
  window: {
    label: string;
    startIso: string;
    endIso: string;
  };
  filters: InfraAnalyticsFilters;
  dataFlags: {
    hasInfraVouchers: boolean;
    hasMonthlyBudget: boolean;
    hasExternalCloudApi: boolean;
  };
  kpis: {
    totalCloudSpendPaise: number;
    monthlyBudgetPaise: number | null;
    costPerSchoolPaise: number | null;
    activeSchoolsCount: number;
    infraPctOfRevenue: number | null;
    computeSpendPaise: number;
    messagingSpendPaise: number;
    finopsSavingsAppliedCount: number;
  };
  telemetry: InfraTelemetryStrip;
  monthlySeries: InfraMonthlyPoint[];
  layers: InfraLayerRow[];
  finopsQueue: FinOpsActionItem[];
  services: {
    totalInScope: number;
    matchingCount: number;
    rows: InfraServiceLedgerRow[];
  };
}
