import {
  DEFAULT_EXTENDED_COMMS_QUOTAS,
  PLAN_TIER_ENTITLEMENTS,
  type FeatureModuleKey,
  type ModuleEntitlementMap,
  type SaaSPlanValue,
} from "@/modules/platform/feature-engine";
import type {
  PlatformCouponDiscountType,
  PlatformPlanRecord,
} from "@/modules/platform/types";

export interface DisplayPlanTier {
  id: string;
  baseTier: SaaSPlanValue;
  name: string;
  tagline: string;
  monthlyPaise: number;
  yearlyPaise: number;
  yearlyMonthlyEquivalentPaise: number;
  isCustomPricing: boolean;
  customPriceLabel: string | null;
  popular: boolean;
  badgeText: string | null;
  maxStudents: number;
  maxStaff: number;
  maxTeachers: number;
  maxBranches: number;
  maxStorageMb: number;
  features: string[];
  moduleEntitlements: ModuleEntitlementMap;
}

export interface ValidatedCouponResult {
  couponId: string;
  campaignId: string | null;
  couponCode: string;
  title: string;
  discountType: PlatformCouponDiscountType;
  discountValue: number;
  planName: string;
  baseAmountPaise: number;
  discountPaise: number;
  finalAmountPaise: number;
}

export interface PricingFaqItem {
  id: string;
  question: string;
  answer: string;
}

export interface RecommenderModuleOption {
  key: FeatureModuleKey;
  label: string;
  hint: string;
}

export const RECOMMENDER_MODULES: readonly RecommenderModuleOption[] = [
  { key: "examsResults", label: "Exams & Report Cards", hint: "12 automated PDF themes" },
  { key: "transportLiveGps", label: "Live Bus GPS", hint: "Driver app + route tracking" },
  { key: "commsGroupCalls", label: "Class Video Calls", hint: "P2C group video rooms" },
  { key: "commsWhatsapp", label: "WhatsApp Alerts", hint: "Automated parent templates" },
  { key: "library", label: "Library Circulation", hint: "Catalog & issue register" },
  { key: "leaderboard", label: "Leaderboard", hint: "Streaks & class rankings" },
  { key: "multiBranch", label: "Multi-Branch", hint: "Central trust oversight" },
  { key: "customDomain", label: "Custom Domain", hint: "White-label school portal" },
  { key: "apiAccess", label: "REST API & Webhooks", hint: "Custom system connectors" },
] as const;

const HIDDEN_PLAN_CODES = new Set(["test-1-inr"]);

export function isPublicMarketingPlan(plan: PlatformPlanRecord): boolean {
  if (!plan.isActive || !plan.showOnWebsite) return false;
  if (HIDDEN_PLAN_CODES.has(plan.code.toLowerCase())) return false;
  if (/^test\s*₹?\s*1\s*plan$/i.test(plan.name.trim())) return false;
  return true;
}

export const FALLBACK_TIERS: DisplayPlanTier[] = [
  {
    id: "essential",
    baseTier: "ESSENTIAL",
    name: "Essential",
    tagline: "Core school ERP for growing schools getting digitized cleanly.",
    monthlyPaise: 199_900,
    yearlyPaise: 1_918_800,
    yearlyMonthlyEquivalentPaise: 159_900,
    isCustomPricing: false,
    customPriceLabel: null,
    popular: false,
    badgeText: null,
    maxStudents: 500,
    maxStaff: 50,
    maxTeachers: 35,
    maxBranches: 1,
    maxStorageMb: 2048,
    features: [
      "Up to 500 Students & 50 Staff",
      "All 4 Core Portals (Admin, Teacher, Parent, Student)",
      "Admissions, Attendance & Fee Ledgers",
      "ID Card Studio, Documents & Voice Notes",
      "Email Support",
    ],
    moduleEntitlements: { ...PLAN_TIER_ENTITLEMENTS.ESSENTIAL.modules },
  },
  {
    id: "professional",
    baseTier: "PROFESSIONAL",
    name: "Professional",
    tagline: "Full academic suite with Bus GPS, Class Calls, WhatsApp & Library.",
    monthlyPaise: 399_900,
    yearlyPaise: 3_838_800,
    yearlyMonthlyEquivalentPaise: 319_900,
    isCustomPricing: false,
    customPriceLabel: null,
    popular: true,
    badgeText: "Most Popular",
    maxStudents: 2500,
    maxStaff: 250,
    maxTeachers: 150,
    maxBranches: 3,
    maxStorageMb: 10_240,
    features: [
      "Up to 2,500 Students & 3 Branches",
      "Live Bus GPS & Driver App",
      "Class Group Video Calls & 100 MB Uploads",
      "WhatsApp Alerts, Library & Leaderboard",
      "Priority Support",
    ],
    moduleEntitlements: { ...PLAN_TIER_ENTITLEMENTS.PROFESSIONAL.modules },
  },
  {
    id: "enterprise",
    baseTier: "ENTERPRISE",
    name: "Enterprise",
    tagline: "Multi-branch campus control with Custom Domain, REST API & high scale.",
    monthlyPaise: 799_900,
    yearlyPaise: 7_678_800,
    yearlyMonthlyEquivalentPaise: 639_900,
    isCustomPricing: false,
    customPriceLabel: null,
    popular: false,
    badgeText: null,
    maxStudents: 25_000,
    maxStaff: 2500,
    maxTeachers: 1500,
    maxBranches: 25,
    maxStorageMb: 102_400,
    features: [
      "Up to 25,000 Students & 25 Campuses",
      "All 34 Modules Enabled",
      "Custom Domain & White-Label Portal",
      "REST API, Webhooks & CRM Sync",
      "Dedicated Account Manager",
    ],
    moduleEntitlements: { ...PLAN_TIER_ENTITLEMENTS.ENTERPRISE.modules },
  },
  {
    id: "custom",
    baseTier: "CUSTOM",
    name: "Custom",
    tagline: "Bespoke contracts, module overrides, and custom SLA per trust.",
    monthlyPaise: 0,
    yearlyPaise: 0,
    yearlyMonthlyEquivalentPaise: 0,
    isCustomPricing: true,
    customPriceLabel: "Contact Us",
    popular: false,
    badgeText: "Tailored SLA",
    maxStudents: 50_000,
    maxStaff: 5000,
    maxTeachers: 3000,
    maxBranches: 50,
    maxStorageMb: 204_800,
    features: [
      "Custom Student, Staff & Branch Quotas",
      "Feature Engine Module Overrides",
      "Dedicated Multi-Region Isolation",
      "Custom Integrations & Onboarding SLA",
      "24/7 Solutions Architect",
    ],
    moduleEntitlements: { ...PLAN_TIER_ENTITLEMENTS.CUSTOM.modules },
  },
];

export function mapDbPlanToTier(plan: PlatformPlanRecord, yearlyDiscountPercent = 20): DisplayPlanTier {
  const baseModules = PLAN_TIER_ENTITLEMENTS[plan.basePlanTier]?.modules ?? PLAN_TIER_ENTITLEMENTS.ESSENTIAL.modules;
  const mergedModules = { ...baseModules, ...(plan.moduleEntitlements ?? {}) } as ModuleEntitlementMap;
  const yearlyPaise =
    plan.yearlyPaise > 0
      ? plan.yearlyPaise
      : Math.round((plan.monthlyPaise * 12 * (100 - yearlyDiscountPercent)) / 100);
  const yearlyMonthlyEquivalentPaise = Math.round(yearlyPaise / 12);

  return {
    id: plan.code,
    baseTier: plan.basePlanTier,
    name: plan.name,
    tagline: plan.tagline,
    monthlyPaise: plan.monthlyPaise,
    yearlyPaise,
    yearlyMonthlyEquivalentPaise,
    isCustomPricing: plan.isCustomPricing,
    customPriceLabel: plan.customPriceLabel,
    popular: plan.isMostPopular,
    badgeText: plan.badgeText,
    maxStudents: plan.maxStudents,
    maxStaff: plan.maxStaff,
    maxTeachers: plan.maxTeachers || PLAN_TIER_ENTITLEMENTS[plan.basePlanTier].defaultLimits.maxTeachers,
    maxBranches: plan.maxBranches,
    maxStorageMb: plan.maxStorageMb,
    features: plan.features,
    moduleEntitlements: mergedModules,
  };
}

export function formatLimit(n: number): string {
  if (n >= 900_000) return "Custom";
  return n.toLocaleString("en-IN");
}

export function formatStorage(mb: number): string {
  if (mb >= 1024) {
    const gb = Math.round((mb / 1024) * 10) / 10;
    return `${gb} GB`;
  }
  return `${mb} MB`;
}

export function formatPaiseToCurrency(
  paise: number,
  symbol = "₹",
  showDecimals = false,
): string {
  const safe = Math.max(0, Math.round(paise));
  if (showDecimals) {
    const rupees = safe / 100;
    return `${symbol}${rupees.toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
  return `${symbol}${Math.round(safe / 100).toLocaleString("en-IN")}`;
}

/**
 * Exact integer-paise GST breakdown to eliminate floating-point drift.
 */
export function computePricingBreakdownPaise(params: {
  tier: DisplayPlanTier;
  billingCycle: "monthly" | "yearly";
  coupon?: ValidatedCouponResult | null;
  gstPercent: number;
  includeGst: boolean;
}): {
  originalCyclePaise: number;
  discountedCyclePaise: number;
  discountPaise: number;
  displayMonthlyBasePaise: number;
  displayMonthlyOriginalPaise: number;
  gstOnCyclePaise: number;
  totalCyclePaise: number;
  displayMonthlyFinalPaise: number;
  perCycleLabel: string;
} {
  const { tier, billingCycle, coupon, gstPercent, includeGst } = params;
  const originalCyclePaise =
    billingCycle === "yearly" ? tier.yearlyPaise : tier.monthlyPaise;
  const discountPaise = coupon
    ? Math.max(0, Math.min(originalCyclePaise, Math.round(coupon.discountPaise)))
    : 0;
  const discountedCyclePaise = Math.max(0, originalCyclePaise - discountPaise);

  const gstOnCyclePaise =
    gstPercent > 0 ? Math.round((discountedCyclePaise * gstPercent) / 100) : 0;
  const totalCyclePaise = includeGst
    ? discountedCyclePaise + gstOnCyclePaise
    : discountedCyclePaise;

  const divisor = billingCycle === "yearly" ? 12 : 1;
  const displayMonthlyOriginalPaise = Math.round(originalCyclePaise / divisor);
  const displayMonthlyBasePaise = Math.round(discountedCyclePaise / divisor);
  const displayMonthlyFinalPaise = Math.round(totalCyclePaise / divisor);

  return {
    originalCyclePaise,
    discountedCyclePaise,
    discountPaise,
    displayMonthlyBasePaise,
    displayMonthlyOriginalPaise,
    gstOnCyclePaise,
    totalCyclePaise,
    displayMonthlyFinalPaise,
    perCycleLabel: billingCycle === "yearly" ? "/yr" : "/mo",
  };
}

export function getExtendedQuotas(baseTier: SaaSPlanValue) {
  return DEFAULT_EXTENDED_COMMS_QUOTAS[baseTier] ?? DEFAULT_EXTENDED_COMMS_QUOTAS.ESSENTIAL;
}

export interface PlanRecommendation {
  tier: DisplayPlanTier;
  reasons: string[];
  missingModules: string[];
}

export function recommendPlanForNeeds(params: {
  tiers: DisplayPlanTier[];
  students: number;
  branches: number;
  requiredModules: FeatureModuleKey[];
}): PlanRecommendation | null {
  const { tiers, students, branches, requiredModules } = params;
  if (tiers.length === 0) return null;

  const standardTiers = tiers
    .filter((t) => !t.isCustomPricing)
    .sort((a, b) => a.monthlyPaise - b.monthlyPaise);

  const matched = standardTiers.find((tier) => {
    const fitsStudents = tier.maxStudents >= students;
    const fitsBranches = tier.maxBranches >= branches;
    const fitsModules = requiredModules.every((key) => Boolean(tier.moduleEntitlements[key]));
    return fitsStudents && fitsBranches && fitsModules;
  });

  if (matched) {
    const reasons = [
      `Covers ${students.toLocaleString("en-IN")} students (up to ${formatLimit(matched.maxStudents)})`,
      `Supports ${branches} ${branches === 1 ? "branch" : "branches"} (up to ${formatLimit(matched.maxBranches)})`,
    ];
    if (requiredModules.length > 0) {
      reasons.push(`Includes all ${requiredModules.length} selected edge modules`);
    }
    return { tier: matched, reasons, missingModules: [] };
  }

  const customTier = tiers.find((t) => t.isCustomPricing) ?? tiers[tiers.length - 1]!;
  const reasons = [
    `Tailored quotas beyond standard plans (${students.toLocaleString("en-IN")} students, ${branches} branches)`,
  ];
  if (requiredModules.length > 0) {
    reasons.push("Custom module entitlement overrides included");
  }
  return { tier: customTier, reasons, missingModules: [] };
}

export function buildDefaultPricingFaqs(params: {
  defaultTrialDays: number;
  allowTrialWithoutCard: boolean;
  gstTaxPercent: number;
}): PricingFaqItem[] {
  const { defaultTrialDays, allowTrialWithoutCard, gstTaxPercent } = params;
  return [
    {
      id: "switch-plans",
      question: "Can I switch plans or billing cycles later?",
      answer:
        "Yes. Schools can upgrade, adjust student or branch quotas, or switch between monthly and annual billing at any time as enrollment changes.",
    },
    {
      id: "free-trial",
      question: "Is there a free trial before committing?",
      answer:
        defaultTrialDays > 0
          ? `Yes. Eligible schools can start with a ${defaultTrialDays}-day free trial${allowTrialWithoutCard ? " with no credit card required" : ""} to evaluate core portals with staff.`
          : "Reach out to our onboarding team to schedule a guided sandbox walkthrough tailored to your institution.",
    },
    {
      id: "gst-invoicing",
      question: "How are GST and invoicing handled?",
      answer:
        gstTaxPercent > 0
          ? `Listed base prices exclude ${gstTaxPercent}% GST. Use the Incl. GST toggle above to preview exact tax-inclusive totals, and receive GST-ready invoices on every payment.`
          : "Every payment generates an itemized institutional invoice suitable for school audit and accounting.",
    },
    {
      id: "promo-coupons",
      question: "How do promotional offers and coupon codes work?",
      answer:
        "Enter any active promo code in the validator above or click Apply Code on an active campaign banner. Validated codes calculate exact savings in real time and carry forward automatically to signup.",
    },
    {
      id: "multi-branch-pricing",
      question: "Do multi-branch school trusts get custom quotes?",
      answer:
        "Yes. Educational trusts running multiple campuses can request consolidated custom contracts with custom storage, SMS/WhatsApp quotas, and module overrides.",
    },
    {
      id: "hidden-fees",
      question: "Are there hidden setup or migration charges?",
      answer:
        "No hidden setup charges. CSV/Excel bulk import tools, guided setup checklists, and core onboarding documentation are included across every plan.",
    },
  ];
}
