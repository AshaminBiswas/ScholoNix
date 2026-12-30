import type { SaaSBillingCycleValue, SaaSPlanValue } from "./types";

export type RevenueRange = "30" | "fy" | "q3" | "90" | "365";
export type RevenueGranularity = "monthly" | "weekly" | "quarterly";
export type RevenueCycleFilter = "ALL" | SaaSBillingCycleValue;
export type RevenuePlanFilter = "ALL" | SaaSPlanValue;
export type RevenueInvoiceStatusFilter = "ALL" | "PAID" | "PENDING" | "OVERDUE";
export type RevenueAgingBucketKey = "ALL" | "0_15" | "16_30" | "31_60" | "60_PLUS";

export interface RevenueAnalyticsFilters {
  range: RevenueRange;
  granularity: RevenueGranularity;
  plan: RevenuePlanFilter;
  cycle: RevenueCycleFilter;
  state: string;
  status: RevenueInvoiceStatusFilter;
  aging: RevenueAgingBucketKey;
  q: string;
}

export interface RevenueWaterfallData {
  startMrrPaise: number;
  newBizMrrPaise: number;
  expansionMrrPaise: number;
  reactivationMrrPaise: number;
  contractionMrrPaise: number;
  churnMrrPaise: number;
  endMrrPaise: number;
  netNewMrrPaise: number;
  logoChurnPct: number;
  hasUpgradeEventLedger: boolean;
}

export interface RevenueTrendPoint {
  key: string;
  label: string;
  recognizedMrrPaise: number;
  cashCollectedPaise: number;
}

export interface RevenuePlanMixRow {
  plan: SaaSPlanValue;
  label: string;
  schools: number;
  mrrPaise: number;
  sharePct: number;
}

export interface RevenuePaymentRailItem {
  key: string;
  label: string;
  count: number;
  amountPaise: number;
  sharePct: number;
}

export interface RevenueAgingBucket {
  key: Exclude<RevenueAgingBucketKey, "ALL">;
  label: string;
  filterStatus: "PENDING" | "OVERDUE";
  count: number;
  amountPaise: number;
}

export interface RevenueAddonItem {
  addonId: string;
  code: string;
  name: string;
  schoolsCount: number;
  totalQuantity: number;
  monthlyMrrPaise: number;
}

export interface RevenueInvoiceLedgerRow {
  id: string;
  schoolId: string;
  invoiceNumber: string;
  schoolName: string;
  plan: SaaSPlanValue;
  planLabel: string;
  billingCycle: SaaSBillingCycleValue;
  state: string;
  subtotalPaise: number;
  gstPaise: number;
  totalPaise: number;
  status: string;
  paymentMode: string | null;
  paymentReference: string | null;
  paidAt: string | null;
  periodStart: string;
  periodEnd: string;
  createdAt: string;
  agingBucketKey: Exclude<RevenueAgingBucketKey, "ALL"> | null;
  remindedAt: string | null;
}

export interface RevenueAnalyticsSnapshot {
  generatedAtIso: string;
  timezone: "Asia/Kolkata";
  window: {
    label: string;
    startIso: string;
    endIso: string;
  };
  filters: RevenueAnalyticsFilters;
  availableStates: string[];
  gstTaxPercent: number;
  kpis: {
    mrrPaise: number;
    mrrGrowthPct: number;
    activePayingSchools: number;
    arrPaise: number;
    arrGrowthPct: number;
    netNewMrrPaise: number;
    netNewGrowthPct: number | null;
    nrrPct: number | null;
    grossCollectedPaise: number;
    collectionRatePct: number;
    overduePaise: number;
    overdueCount: number;
    overdue30PlusCount: number;
    arpaPaise: number;
    ltvPaise: number | null;
    ltvToCacAvailable: false;
    deferredRevenuePaise: number;
    gstCollectedPaise: number;
  };
  waterfall: RevenueWaterfallData;
  trend: RevenueTrendPoint[];
  planMix: RevenuePlanMixRow[];
  paymentRails: RevenuePaymentRailItem[];
  aging: {
    dunningRecoveryPct: number | null;
    buckets: RevenueAgingBucket[];
  };
  addons: {
    hasAddonData: boolean;
    totalMonthlyPaise: number;
    pctOfMrr: number;
    items: RevenueAddonItem[];
  };
  ledger: {
    totalInvoicesInScope: number;
    matchingCount: number;
    rows: RevenueInvoiceLedgerRow[];
  };
}
