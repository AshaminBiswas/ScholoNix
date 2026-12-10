export type AddonType = "QUOTA" | "FEATURE";

export interface AddonCatalogRecord {
  id: string;
  code: string;
  name: string;
  description: string | null;
  addonType: AddonType;
  targetKey: string;
  quotaDelta: number;
  monthlyPricePaise: number;
  annualPricePaise: number;
  currency: string;
  isActive: boolean;
}

export interface SchoolAddonRecord {
  id: string;
  schoolId: string;
  addonId: string;
  addonCode: string;
  addonName: string;
  addonType: AddonType;
  targetKey: string;
  quotaDelta: number;
  quantity: number;
  status: "ACTIVE" | "CANCELLED" | "EXPIRED";
  activatedAt: string;
  expiresAt: string | null;
  invoiceId: string | null;
}

export interface TenantUsageCounterRecord {
  id: string;
  schoolId: string;
  metricKey: string;
  periodKey: string;
  currentValue: number;
  softLimit: number | null;
  hardLimit: number | null;
  lastSyncedAt: string;
}

export interface BillingWebhookEventRecord {
  id: string;
  provider: "RAZORPAY" | "STRIPE" | "UPIPAY";
  providerEventId: string;
  eventType: string;
  schoolId: string | null;
  invoiceId: string | null;
  signatureValid: boolean;
  processingStatus: "PROCESSED" | "DUPLICATE" | "FAILED" | "IGNORED";
  amountPaise: number | null;
  currency: string | null;
  errorMessage: string | null;
  processedAt: string;
}

export interface LifecycleTransitionItem {
  schoolId: string;
  schoolName: string;
  fromSubscriptionStatus: string;
  toSubscriptionStatus: string;
  reason: string;
}

export interface LifecycleSweepResult {
  evaluatedCount: number;
  transitionedToGrace: number;
  transitionedToSuspended: number;
  transitions: LifecycleTransitionItem[];
}
