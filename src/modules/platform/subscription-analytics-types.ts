import type { SaaSBillingCycleValue, SaaSPlanValue } from "./types";

export type SubscriptionRange = "30" | "fy" | "q3" | "90" | "365";
export type SubscriptionPlanFilter = "ALL" | SaaSPlanValue;
export type SubscriptionCycleFilter = "ALL" | SaaSBillingCycleValue;
export type SubscriptionRenewalModeFilter = "ALL" | "AUTO_RENEW" | "MANUAL";
export type SubscriptionStatusFilter =
  | "ALL"
  | "ACTIVE"
  | "TRIAL"
  | "RENEWAL_DUE"
  | "CANCELLED";

export interface SubscriptionAnalyticsFilters {
  range: SubscriptionRange;
  plan: SubscriptionPlanFilter;
  cycle: SubscriptionCycleFilter;
  renewal: SubscriptionRenewalModeFilter;
  status: SubscriptionStatusFilter;
  q: string;
}

export interface SubscriptionVelocityPoint {
  key: string;
  label: string;
  shortLabel: string;
  newPaying: number;
  trialSignups: number;
  cancelled: number;
  trialConversionPct: number;
}

export interface SubscriptionPlanCardRow {
  plan: SaaSPlanValue;
  label: string;
  schools: number;
  mrrPaise: number;
  churnPct: number;
}

export interface SubscriptionCouponRow {
  id: string;
  code: string;
  title: string;
  redemptions: number;
  discountPaise: number;
}

export interface SubscriptionAddonAttachRow {
  addonId: string;
  name: string;
  schoolsCount: number;
  attachPct: number;
}

export interface SubscriptionLedgerRow {
  id: string;
  subId: string;
  schoolId: string;
  schoolName: string;
  plan: SaaSPlanValue;
  planLabel: string;
  billingCycle: SaaSBillingCycleValue;
  renewalMode: "AUTO_RENEW" | "MANUAL";
  addonsLabel: string;
  mrrPaise: number;
  lifecycleStatus: Exclude<SubscriptionStatusFilter, "ALL">;
  nextBillingOrEndIso: string | null;
  note: string;
  renewalLinkSentAt: string | null;
}

export interface SubscriptionAnalyticsSnapshot {
  generatedAtIso: string;
  timezone: "Asia/Kolkata";
  window: {
    label: string;
    startIso: string;
    endIso: string;
  };
  filters: SubscriptionAnalyticsFilters;
  kpis: {
    activeSubscriptions: number;
    newPayingInWindow: number;
    cancelledCount: number;
    netDelta: number;
    activeTrials: number;
    trialConversionPct: number;
    renewalRatePct: number;
    renewalsDue7d: number;
    planUpgradeEvents: number;
    planDowngradeEvents: number;
    hasPlanMigrationLedger: boolean;
    churnedMrrPaise: number;
    churnRatePct: number;
    annualBillingSharePct: number;
    annualSchoolsCount: number;
    monthlySchoolsCount: number;
    addonAttachRatePct: number;
    addonAttachedSchools: number;
    couponDiscountPaise: number;
    discountPctOfMrr: number;
    avgTenureMonths: number;
    autoRenewCount: number;
    autoRenewPct: number;
    manualRenewCount: number;
    manualRenewPct: number;
    totalMrrPaise: number;
  };
  velocitySeries: SubscriptionVelocityPoint[];
  planCards: SubscriptionPlanCardRow[];
  topCoupons: SubscriptionCouponRow[];
  addonAttach: SubscriptionAddonAttachRow[];
  hasAddonData: boolean;
  ledger: {
    totalInScope: number;
    matchingCount: number;
    rows: SubscriptionLedgerRow[];
  };
}
