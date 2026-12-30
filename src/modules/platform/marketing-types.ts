export type MarketingRange = "30" | "q3" | "90" | "fy";
export type MarketingAttributionModel = "MULTI_TOUCH" | "FIRST_TOUCH" | "LAST_TOUCH";

export const MARKETING_CHANNELS = [
  "Google Ads",
  "Meta Ads",
  "LinkedIn B2B",
  "SEO & Organic",
  "Events & Webinars",
  "Referral & Promo",
] as const;

export type MarketingChannel = (typeof MARKETING_CHANNELS)[number];

export const MARKETING_SEGMENTS = [
  "All Segments",
  "K-12 Private",
  "Multi-Campus Trusts",
  "CBSE / ICSE",
  "State Board",
] as const;

export type MarketingSegment = (typeof MARKETING_SEGMENTS)[number];

export const MARKETING_STATUSES = ["ACTIVE", "OPTIMIZING", "PAUSED"] as const;
export type MarketingCampaignStatus = (typeof MARKETING_STATUSES)[number];
export type MarketingStatusFilter = "ALL" | MarketingCampaignStatus;

export type MarketingCampaignOrigin = "AD_TRACKED" | "PROMO_CAMPAIGN" | "FINANCE_VOUCHER";

export interface MarketingAnalyticsFilters {
  range: MarketingRange;
  channel: string; // "ALL" or channel name
  attribution: MarketingAttributionModel;
  segment: string; // "ALL" or segment name
  status: MarketingStatusFilter;
  q: string;
}

export interface MarketingCampaignRow {
  id: string;
  campaignCode: string;
  name: string;
  channel: string;
  segment: string;
  status: MarketingCampaignStatus;
  spendPaise: number;
  budgetPaise: number;
  mqlCount: number;
  demosBooked: number;
  attributedArrPaise: number;
  roas: number | null;
  cacPaise: number | null;
  landingPage: string | null;
  promoCode: string | null;
  origin: MarketingCampaignOrigin;
  createdAt: string;
  revision: number;
}

export interface MarketingMonthlyPoint {
  key: string;
  label: string;
  shortLabel: string;
  spendPaise: number;
  attributedArrPaise: number;
}

export interface MarketingChannelRow {
  channel: string;
  mqlCount: number;
  sharePct: number;
  spendPaise: number;
  attributedArrPaise: number;
  demosBooked: number;
  cacPaise: number | null;
  roas: number | null;
}

export interface MarketingPromoRow {
  id: string;
  code: string;
  title: string;
  redemptions: number;
  revenuePaise: number;
  discountPaise: number;
}

export interface MarketingLandingPageRow {
  path: string;
  leadsCount: number;
  demosCount: number;
  cvrPct: number | null;
  channelHint: string;
}

export interface MarketingAnalyticsSnapshot {
  generatedAtIso: string;
  timezone: "Asia/Kolkata";
  window: {
    label: string;
    startIso: string;
    endIso: string;
  };
  filters: MarketingAnalyticsFilters;
  availableChannels: string[];
  availableSegments: string[];
  hasAdTrackedCampaigns: boolean;
  telemetryConnected: {
    webAnalytics: boolean;
    emailEsp: boolean;
  };
  kpis: {
    totalSpendPaise: number;
    totalBudgetPaise: number;
    budgetUsedPct: number | null;
    totalMqls: number;
    contactFormLeads: number;
    blendedCacPaise: number | null;
    channelRoas: number | null;
    attributedArrPaise: number;
    demosBooked: number;
    demoConvRatePct: number | null;
    costPerDemoPaise: number | null;
  };
  opsStrip: {
    couponRedemptionsCount: number;
    totalDiscountPaise: number;
    organicMqlSharePct: number | null;
    avgSpeedToLeadMinutes: number | null;
  };
  monthlySeries: MarketingMonthlyPoint[];
  sixMonthBlendedRoas: number | null;
  channelBreakdown: MarketingChannelRow[];
  topPromos: MarketingPromoRow[];
  landingPages: MarketingLandingPageRow[];
  campaigns: {
    totalInScope: number;
    matchingCount: number;
    rows: MarketingCampaignRow[];
  };
}
