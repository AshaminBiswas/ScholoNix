import "server-only";
import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import { singleFlightCache, systemCache, withCacheTtlJitter } from "@/server/integrations/redis";
import {
  DEFAULT_WEBSITE_CONFIG,
  normalizeWebsiteConfig,
  type WebsitePublicConfig,
} from "@/config/website-themes";
import {
  DEFAULT_LANDING_PRICING_CONFIG,
  type LandingPricingConfig,
  type PlatformCampaignRecord,
  type PlatformCampaignType,
  type PlatformCouponDiscountType,
  type PlatformCouponRecord,
  type PlatformCouponRedemptionRecord,
  type PlatformCouponRedemptionStatus,
  type PlatformFeatureModuleRecord,
  type PlatformPlanRecord,
  type PlatformPlanSettingsRecord,
  type SaaSBillingCycleValue,
  type SaaSPlanValue,
} from "@/modules/platform/types";
import {
  FEATURE_MODULE_DEFINITIONS,
  PLAN_TIER_ENTITLEMENTS,
  extractPortalEntitlements,
  normalizeModuleEntitlementMap,
  normalizePlanCode,
  normalizePlanTier,
} from "@/modules/platform/feature-engine";

const PLAN_TX_OPTIONS = {
  maxWait: 10_000,
  timeout: 20_000,
};

const PUBLIC_PLANS_CACHE_KEY = "platform:public_plans_and_settings:v1";
const ALL_PLANS_CACHE_KEY = "platform:all_plans:v1";
const PUBLIC_PLANS_CACHE_TTL_SECONDS = 120;

const globalForPlanSeed = globalThis as unknown as {
  __scholonixSeededPlansInProcess?: boolean;
  __scholonixSeedPlansPromise?: Promise<void> | null;
};

async function invalidatePublicPlansCache(): Promise<void> {
  await Promise.all([
    systemCache.del(PUBLIC_PLANS_CACHE_KEY).catch(() => {}),
    systemCache.del(ALL_PLANS_CACHE_KEY).catch(() => {}),
  ]);
}

function defaultSeedPlans(nowIso = new Date().toISOString()): PlatformPlanRecord[] {
  const essentialModules = { ...PLAN_TIER_ENTITLEMENTS.ESSENTIAL.modules };
  const professionalModules = { ...PLAN_TIER_ENTITLEMENTS.PROFESSIONAL.modules };
  const enterpriseModules = { ...PLAN_TIER_ENTITLEMENTS.ENTERPRISE.modules };
  const customModules = { ...PLAN_TIER_ENTITLEMENTS.CUSTOM.modules };

  return [
    {
      id: "10000000-0000-4000-8000-000000000001",
      code: "essential",
      name: "Essential",
      tagline: "Ideal for growing schools getting digitized with core operations.",
      basePlanTier: "ESSENTIAL",
      monthlyPaise: 199_900,
      yearlyPaise: 1_918_800,
      isCustomPricing: false,
      customPriceLabel: null,
      maxStudents: 500,
      maxStaff: 50,
      maxTeachers: 35,
      maxBranches: 1,
      maxStorageMb: 2048,
      badgeText: null,
      isMostPopular: false,
      isActive: true,
      showOnWebsite: true,
      sortOrder: 1,
      features: [
        "Up to 500 Students & 50 Staff",
        "School Admin & Teacher Portal",
        "Admissions, Attendance & Fee Ledgers",
        "Reports & CSV Exports",
        "Email Support",
      ],
      moduleEntitlements: essentialModules,
      portalEntitlements: extractPortalEntitlements(essentialModules),
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: "10000000-0000-4000-8000-000000000002",
      code: "professional",
      name: "Professional",
      tagline: "Perfect for modern schools needing Parent & Student Portals + Exams.",
      basePlanTier: "PROFESSIONAL",
      monthlyPaise: 399_900,
      yearlyPaise: 3_838_800,
      isCustomPricing: false,
      customPriceLabel: null,
      maxStudents: 2500,
      maxStaff: 250,
      maxTeachers: 150,
      maxBranches: 3,
      maxStorageMb: 10_240,
      badgeText: "Most Popular",
      isMostPopular: true,
      isActive: true,
      showOnWebsite: true,
      sortOrder: 2,
      features: [
        "Up to 2,500 Students & 3 Branches",
        "All 4 Portals (Admin, Teacher, Parent, Student)",
        "Examinations, Grading & Report Cards",
        "Broadcast Notices & SMS Alerts",
        "Priority Support",
      ],
      moduleEntitlements: professionalModules,
      portalEntitlements: extractPortalEntitlements(professionalModules),
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: "10000000-0000-4000-8000-000000000003",
      code: "enterprise",
      name: "Enterprise",
      tagline: "Best for large institutions & school groups with multi-branch control.",
      basePlanTier: "ENTERPRISE",
      monthlyPaise: 799_900,
      yearlyPaise: 7_678_800,
      isCustomPricing: false,
      customPriceLabel: null,
      maxStudents: 25_000,
      maxStaff: 2500,
      maxTeachers: 1500,
      maxBranches: 25,
      maxStorageMb: 102_400,
      badgeText: null,
      isMostPopular: false,
      isActive: true,
      showOnWebsite: true,
      sortOrder: 3,
      features: [
        "Up to 25,000 Students & 25 Campuses",
        "All Professional Modules & Portals",
        "Multi-Branch Campus Governance",
        "REST API Access & CRM Integrations",
        "Dedicated Account Manager",
      ],
      moduleEntitlements: enterpriseModules,
      portalEntitlements: extractPortalEntitlements(enterpriseModules),
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: "10000000-0000-4000-8000-000000000004",
      code: "custom",
      name: "Custom",
      tagline: "Tailored entitlements, custom limits, and dedicated SLA per institution.",
      basePlanTier: "CUSTOM",
      monthlyPaise: 0,
      yearlyPaise: 0,
      isCustomPricing: true,
      customPriceLabel: "Custom Quote",
      maxStudents: 50_000,
      maxStaff: 5000,
      maxTeachers: 3000,
      maxBranches: 50,
      maxStorageMb: 204_800,
      badgeText: "Tailored SLA",
      isMostPopular: false,
      isActive: true,
      showOnWebsite: true,
      sortOrder: 4,
      features: [
        "Custom Student, Staff & Branch Quotas",
        "Custom Feature Engine Module Overrides",
        "Dedicated Multi-Region Isolation",
        "Custom Integrations & Onboarding SLA",
        "24/7 Solutions Architect",
      ],
      moduleEntitlements: customModules,
      portalEntitlements: extractPortalEntitlements(customModules),
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: "10000000-0000-4000-8000-000000000005",
      code: "test-1-inr",
      name: "Test ₹1 Plan",
      tagline: "₹1 test subscription plan for verifying live UPIPay checkout and zero-MDR settlement.",
      basePlanTier: "ESSENTIAL",
      monthlyPaise: 100,
      yearlyPaise: 100,
      isCustomPricing: false,
      customPriceLabel: null,
      maxStudents: 500,
      maxStaff: 50,
      maxTeachers: 35,
      maxBranches: 1,
      maxStorageMb: 2048,
      badgeText: "₹1 Test",
      isMostPopular: false,
      isActive: process.env.NODE_ENV !== "production",
      showOnWebsite: process.env.NODE_ENV !== "production",
      sortOrder: 5,
      features: [
        "₹1 Live UPIPay Checkout Verification",
        "Zero-Commission Direct UPI QR & Intent",
        "Essential Portal & Core Modules",
      ],
      moduleEntitlements: essentialModules,
      portalEntitlements: extractPortalEntitlements(essentialModules),
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];
}

function normalizeLandingPricingConfig(raw: unknown): LandingPricingConfig {
  const src = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const highlights = Array.isArray(src.highlights)
    ? src.highlights.filter((item): item is string => typeof item === "string" && item.trim().length > 0)
    : [];
  const overrideRaw = src.startingPriceOverrideRupees;
  const startingPriceOverrideRupees =
    typeof overrideRaw === "number" && Number.isFinite(overrideRaw) && overrideRaw >= 0
      ? Math.round(overrideRaw)
      : null;

  return {
    badgeText:
      typeof src.badgeText === "string" && src.badgeText.trim()
        ? src.badgeText.trim()
        : DEFAULT_LANDING_PRICING_CONFIG.badgeText,
    heading:
      typeof src.heading === "string" && src.heading.trim()
        ? src.heading.trim()
        : DEFAULT_LANDING_PRICING_CONFIG.heading,
    subtitle:
      typeof src.subtitle === "string" && src.subtitle.trim()
        ? src.subtitle.trim()
        : DEFAULT_LANDING_PRICING_CONFIG.subtitle,
    pricePrefix:
      typeof src.pricePrefix === "string" && src.pricePrefix.trim()
        ? src.pricePrefix.trim()
        : DEFAULT_LANDING_PRICING_CONFIG.pricePrefix,
    startingPriceOverrideRupees,
    priceSuffix:
      typeof src.priceSuffix === "string" && src.priceSuffix.trim()
        ? src.priceSuffix.trim()
        : DEFAULT_LANDING_PRICING_CONFIG.priceSuffix,
    highlights: highlights.length > 0 ? highlights : [...DEFAULT_LANDING_PRICING_CONFIG.highlights],
    ctaLabel:
      typeof src.ctaLabel === "string" && src.ctaLabel.trim()
        ? src.ctaLabel.trim()
        : DEFAULT_LANDING_PRICING_CONFIG.ctaLabel,
    ctaHref:
      typeof src.ctaHref === "string" && src.ctaHref.trim()
        ? src.ctaHref.trim()
        : DEFAULT_LANDING_PRICING_CONFIG.ctaHref,
  };
}

function defaultSeedSettings(nowIso = new Date().toISOString()): PlatformPlanSettingsRecord {
  return {
    id: "default",
    defaultTrialDays: 14,
    yearlyDiscountPercent: 20,
    currencyCode: "INR",
    currencySymbol: "₹",
    gstTaxPercent: 18,
    showPricingOnWebsite: true,
    allowTrialWithoutCard: true,
    landingPricingConfig: { ...DEFAULT_LANDING_PRICING_CONFIG },
    websiteConfig: { ...DEFAULT_WEBSITE_CONFIG },
    updatedAt: nowIso,
  };
}

const globalForPlans = globalThis as unknown as {
  __platformPlansMem?: PlatformPlanRecord[];
  __platformCouponsMem?: PlatformCouponRecord[];
  __platformCampaignsMem?: PlatformCampaignRecord[];
  __platformRedemptionsMem?: PlatformCouponRedemptionRecord[];
  __platformPlanSettingsMem?: PlatformPlanSettingsRecord;
};

function getMemPlans(): PlatformPlanRecord[] {
  if (!globalForPlans.__platformPlansMem) {
    globalForPlans.__platformPlansMem = defaultSeedPlans();
  }
  return globalForPlans.__platformPlansMem;
}

function getMemCoupons(): PlatformCouponRecord[] {
  if (!globalForPlans.__platformCouponsMem) {
    globalForPlans.__platformCouponsMem = [];
  }
  return globalForPlans.__platformCouponsMem;
}

function getMemCampaigns(): PlatformCampaignRecord[] {
  if (!globalForPlans.__platformCampaignsMem) {
    globalForPlans.__platformCampaignsMem = [];
  }
  return globalForPlans.__platformCampaignsMem;
}

function getMemRedemptions(): PlatformCouponRedemptionRecord[] {
  if (!globalForPlans.__platformRedemptionsMem) {
    globalForPlans.__platformRedemptionsMem = [];
  }
  return globalForPlans.__platformRedemptionsMem;
}

function getMemSettings(): PlatformPlanSettingsRecord {
  if (!globalForPlans.__platformPlanSettingsMem) {
    globalForPlans.__platformPlanSettingsMem = defaultSeedSettings();
  }
  return globalForPlans.__platformPlanSettingsMem;
}

export function resetPlatformPlansMemoryForTests(): void {
  globalForPlans.__platformPlansMem = defaultSeedPlans();
  globalForPlans.__platformCouponsMem = [];
  globalForPlans.__platformCampaignsMem = [];
  globalForPlans.__platformRedemptionsMem = [];
  globalForPlans.__platformPlanSettingsMem = defaultSeedSettings();
}

function canUsePrismaForPlans(): boolean {
  return process.env.NODE_ENV !== "test" && hasConfiguredDatabaseUrl();
}

async function runPlanTx<T>(
  mode: "admin" | "public",
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  return db.$transaction(async (tx) => {
    if (mode === "admin") {
      await tx.$queryRaw`SELECT set_config('app.platform_admin', 'true', true)`;
    } else {
      await tx.$queryRaw`SELECT set_config('app.public_catalog_read', 'true', true)`;
    }
    return fn(tx);
  }, PLAN_TX_OPTIONS);
}

function mapPlanRow(row: {
  id: string;
  code: string;
  name: string;
  tagline: string;
  basePlanTier: string;
  monthlyPaise: number;
  yearlyPaise: number;
  isCustomPricing: boolean;
  customPriceLabel: string | null;
  maxStudents: number;
  maxStaff: number;
  maxTeachers?: number;
  maxBranches?: number;
  maxStorageMb?: number;
  badgeText: string | null;
  isMostPopular: boolean;
  isActive: boolean;
  showOnWebsite: boolean;
  sortOrder: number;
  features: Prisma.JsonValue;
  moduleEntitlements?: Prisma.JsonValue;
  portalEntitlements?: Prisma.JsonValue;
  createdAt: Date;
  updatedAt: Date;
}): PlatformPlanRecord {
  const feats = Array.isArray(row.features)
    ? row.features.map((item) => String(item)).filter(Boolean)
    : [];
  const tier = normalizePlanTier(row.basePlanTier);
  const tierDefaults = PLAN_TIER_ENTITLEMENTS[tier].defaultLimits;
  const modMap = normalizeModuleEntitlementMap(
    tier,
    (row.moduleEntitlements && typeof row.moduleEntitlements === "object"
      ? (row.moduleEntitlements as Record<string, unknown>)
      : null),
    (row.portalEntitlements && typeof row.portalEntitlements === "object"
      ? (row.portalEntitlements as Record<string, unknown>)
      : null),
  );
  return {
    id: row.id,
    code: normalizePlanCode(row.code),
    name: row.name,
    tagline: row.tagline,
    basePlanTier: tier,
    monthlyPaise: row.monthlyPaise,
    yearlyPaise: row.yearlyPaise,
    isCustomPricing: row.isCustomPricing,
    customPriceLabel: row.customPriceLabel ?? null,
    maxStudents: row.maxStudents,
    maxStaff: row.maxStaff,
    maxTeachers: row.maxTeachers ?? tierDefaults.maxTeachers,
    maxBranches: row.maxBranches ?? tierDefaults.maxBranches,
    maxStorageMb: row.maxStorageMb ?? tierDefaults.maxStorageMb,
    badgeText: row.badgeText ?? null,
    isMostPopular: row.isMostPopular,
    isActive: row.isActive,
    showOnWebsite: row.showOnWebsite,
    sortOrder: row.sortOrder,
    features: feats,
    moduleEntitlements: modMap,
    portalEntitlements: extractPortalEntitlements(modMap),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapCouponRow(row: {
  id: string;
  code: string;
  title: string;
  description: string | null;
  discountType: string;
  discountValue: number;
  applicablePlanCodes: Prisma.JsonValue;
  maxRedemptions: number | null;
  redemptionsCount: number;
  totalDiscountPaise: number;
  totalRevenuePaise: number;
  startsAt: Date | null;
  expiresAt: Date | null;
  isActive: boolean;
  campaignId: string | null;
  createdAt: Date;
  updatedAt: Date;
}): PlatformCouponRecord {
  const codes = Array.isArray(row.applicablePlanCodes)
    ? row.applicablePlanCodes.map((c) => String(c)).filter(Boolean)
    : [];
  return {
    id: row.id,
    code: row.code,
    title: row.title,
    description: row.description ?? null,
    discountType: (row.discountType === "FLAT_PAISE"
      ? "FLAT_PAISE"
      : "PERCENT") as PlatformCouponDiscountType,
    discountValue: row.discountValue,
    applicablePlanCodes: codes,
    maxRedemptions: row.maxRedemptions ?? null,
    redemptionsCount: row.redemptionsCount,
    totalDiscountPaise: row.totalDiscountPaise,
    totalRevenuePaise: row.totalRevenuePaise,
    startsAt: row.startsAt ? row.startsAt.toISOString().slice(0, 10) : null,
    expiresAt: row.expiresAt ? row.expiresAt.toISOString().slice(0, 10) : null,
    isActive: row.isActive,
    campaignId: row.campaignId ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapCampaignRow(row: {
  id: string;
  name: string;
  slug: string;
  campaignType: string;
  offerHeadline: string;
  description: string | null;
  discountType: string;
  discountValue: number;
  promoCode: string | null;
  applicablePlanCodes: Prisma.JsonValue;
  startsAt: Date | null;
  endsAt: Date | null;
  showBannerOnWebsite: boolean;
  isActive: boolean;
  participationCount: number;
  revenueImpactPaise: number;
  totalDiscountPaise: number;
  createdAt: Date;
  updatedAt: Date;
}): PlatformCampaignRecord {
  const codes = Array.isArray(row.applicablePlanCodes)
    ? row.applicablePlanCodes.map((c) => String(c)).filter(Boolean)
    : [];
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    campaignType: (
      ["SEASONAL", "PROMOTIONAL", "DISCOUNT", "LIMITED_TIME", "REFERRAL"].includes(
        row.campaignType,
      )
        ? row.campaignType
        : "SEASONAL"
    ) as PlatformCampaignType,
    offerHeadline: row.offerHeadline,
    description: row.description ?? null,
    discountType: (row.discountType === "FLAT_PAISE"
      ? "FLAT_PAISE"
      : "PERCENT") as PlatformCouponDiscountType,
    discountValue: row.discountValue,
    promoCode: row.promoCode ?? null,
    applicablePlanCodes: codes,
    startsAt: row.startsAt ? row.startsAt.toISOString().slice(0, 10) : null,
    endsAt: row.endsAt ? row.endsAt.toISOString().slice(0, 10) : null,
    showBannerOnWebsite: row.showBannerOnWebsite,
    isActive: row.isActive,
    participationCount: row.participationCount,
    revenueImpactPaise: row.revenueImpactPaise,
    totalDiscountPaise: row.totalDiscountPaise,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapRedemptionRow(row: {
  id: string;
  redemptionCode: string;
  schoolId: string | null;
  schoolName: string;
  schoolDomain: string | null;
  couponId: string | null;
  campaignId: string | null;
  codeApplied: string;
  sourceType: string;
  planCode: string;
  planName: string;
  billingCycle: SaaSBillingCycleValue;
  discountLabel: string;
  orderAmountPaise: number;
  discountPaise: number;
  finalAmountPaise: number;
  status: string;
  invoiceId: string | null;
  redeemedAt: Date;
  createdAt: Date;
}): PlatformCouponRedemptionRecord {
  return {
    id: row.id,
    redemptionCode: row.redemptionCode,
    schoolId: row.schoolId ?? null,
    schoolName: row.schoolName,
    schoolDomain: row.schoolDomain ?? null,
    couponId: row.couponId ?? null,
    campaignId: row.campaignId ?? null,
    codeApplied: row.codeApplied,
    sourceType: row.sourceType === "OFFER" ? "OFFER" : "COUPON",
    planCode: row.planCode,
    planName: row.planName,
    billingCycle: row.billingCycle,
    discountLabel: row.discountLabel,
    orderAmountPaise: row.orderAmountPaise,
    discountPaise: row.discountPaise,
    finalAmountPaise: row.finalAmountPaise,
    status: (["REDEEMED", "PENDING", "REVERSED"].includes(row.status)
      ? row.status
      : "REDEEMED") as PlatformCouponRedemptionStatus,
    invoiceId: row.invoiceId ?? null,
    redeemedAt: row.redeemedAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
  };
}

function isWithinCampaignWindow(campaign: {
  isActive: boolean;
  showBannerOnWebsite: boolean;
  startsAt: string | null;
  endsAt: string | null;
}): boolean {
  if (!campaign.isActive || !campaign.showBannerOnWebsite) return false;
  const now = Date.now();
  if (campaign.startsAt) {
    const startMs = new Date(`${campaign.startsAt}T00:00:00.000Z`).getTime();
    if (!Number.isNaN(startMs) && now < startMs) return false;
  }
  if (campaign.endsAt) {
    const endMs = new Date(`${campaign.endsAt}T23:59:59.999Z`).getTime();
    if (!Number.isNaN(endMs) && now > endMs) return false;
  }
  return true;
}

function extractStoredWebsiteConfig(raw: unknown): WebsitePublicConfig {
  const src = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return normalizeWebsiteConfig(src.websiteConfig);
}

function mapSettingsRow(row: {
  id: string;
  defaultTrialDays: number;
  yearlyDiscountPercent: number;
  currencyCode: string;
  currencySymbol: string;
  gstTaxPercent: number;
  showPricingOnWebsite: boolean;
  allowTrialWithoutCard: boolean;
  landingPricingConfig?: unknown;
  updatedAt: Date;
}): PlatformPlanSettingsRecord {
  return {
    id: row.id,
    defaultTrialDays: row.defaultTrialDays,
    yearlyDiscountPercent: row.yearlyDiscountPercent,
    currencyCode: row.currencyCode,
    currencySymbol: row.currencySymbol,
    gstTaxPercent: row.gstTaxPercent,
    showPricingOnWebsite: row.showPricingOnWebsite,
    allowTrialWithoutCard: row.allowTrialWithoutCard,
    landingPricingConfig: normalizeLandingPricingConfig(row.landingPricingConfig),
    websiteConfig: extractStoredWebsiteConfig(row.landingPricingConfig),
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function ensureSeededPlansInDb(): Promise<void> {
  if (globalForPlanSeed.__scholonixSeededPlansInProcess) return;
  if (globalForPlanSeed.__scholonixSeedPlansPromise) {
    return globalForPlanSeed.__scholonixSeedPlansPromise;
  }

  globalForPlanSeed.__scholonixSeedPlansPromise = (async () => {
    try {
      await runPlanTx("admin", async (tx) => {
        const seeds = defaultSeedPlans();
        const [existingPlans, moduleCount, settingsRow] = await Promise.all([
          tx.platformPlan.findMany({ select: { code: true } }),
          tx.platformFeatureModule.count(),
          tx.platformPlanSettings.findUnique({
            where: { id: "default" },
            select: { id: true },
          }),
        ]);

        const existingCodes = new Set(existingPlans.map((p) => p.code.toLowerCase()));
        const missingPlans = seeds.filter((p) => !existingCodes.has(p.code));
        if (missingPlans.length > 0) {
          await tx.platformPlan.createMany({
            data: missingPlans.map((p) => ({
              id: p.id,
              code: p.code,
              name: p.name,
              tagline: p.tagline,
              basePlanTier: p.basePlanTier,
              monthlyPaise: p.monthlyPaise,
              yearlyPaise: p.yearlyPaise,
              isCustomPricing: p.isCustomPricing,
              customPriceLabel: p.customPriceLabel,
              maxStudents: p.maxStudents,
              maxStaff: p.maxStaff,
              maxTeachers: p.maxTeachers,
              maxBranches: p.maxBranches,
              maxStorageMb: p.maxStorageMb,
              badgeText: p.badgeText,
              isMostPopular: p.isMostPopular,
              isActive: p.isActive,
              showOnWebsite: p.showOnWebsite,
              sortOrder: p.sortOrder,
              features: p.features,
              moduleEntitlements: p.moduleEntitlements,
              portalEntitlements: p.portalEntitlements as unknown as Prisma.InputJsonValue,
            })),
            skipDuplicates: true,
          });
        }

        if (moduleCount < FEATURE_MODULE_DEFINITIONS.length) {
          await tx.platformFeatureModule.createMany({
            data: FEATURE_MODULE_DEFINITIONS.map((modDef) => ({
              key: modDef.key,
              name: modDef.name,
              category: modDef.category,
              description: modDef.description,
              isCore: modDef.isCore,
              defaultEnabled: modDef.isCore,
              sortOrder: modDef.sortOrder,
              isActive: true,
            })),
            skipDuplicates: true,
          });
        }

        if (!settingsRow) {
          await tx.platformPlanSettings.createMany({
            data: [
              {
                id: "default",
                defaultTrialDays: 14,
                yearlyDiscountPercent: 20,
                currencyCode: "INR",
                currencySymbol: "₹",
                gstTaxPercent: 18,
                showPricingOnWebsite: true,
                allowTrialWithoutCard: true,
              },
            ],
            skipDuplicates: true,
          });
        }
      });
      globalForPlanSeed.__scholonixSeededPlansInProcess = true;
    } finally {
      globalForPlanSeed.__scholonixSeedPlansPromise = null;
    }
  })();

  return globalForPlanSeed.__scholonixSeedPlansPromise;
}

export const platformPlansService = {
  async listPlans(options?: { includeInactive?: boolean }): Promise<PlatformPlanRecord[]> {
    const includeInactive = options?.includeInactive ?? true;
    if (!canUsePrismaForPlans()) {
      const list = [...getMemPlans()].sort((a, b) => a.sortOrder - b.sortOrder);
      return includeInactive ? list : list.filter((p) => p.isActive);
    }

    const cachedAll = await systemCache
      .get<PlatformPlanRecord[]>(ALL_PLANS_CACHE_KEY)
      .catch(() => null);
    if (cachedAll && Array.isArray(cachedAll) && cachedAll.length > 0) {
      return includeInactive ? cachedAll : cachedAll.filter((p) => p.isActive);
    }

    return singleFlightCache(ALL_PLANS_CACHE_KEY, async () => {
      try {
        await ensureSeededPlansInDb();
        const rows = await runPlanTx("admin", (tx) =>
          tx.platformPlan.findMany({
            orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
          }),
        );
        const mapped = rows.map(mapPlanRow);
        await systemCache
          .set(
            ALL_PLANS_CACHE_KEY,
            mapped,
            withCacheTtlJitter(PUBLIC_PLANS_CACHE_TTL_SECONDS),
          )
          .catch(() => {});
        return includeInactive ? mapped : mapped.filter((p) => p.isActive);
      } catch {
        const list = [...getMemPlans()].sort((a, b) => a.sortOrder - b.sortOrder);
        return includeInactive ? list : list.filter((p) => p.isActive);
      }
    });
  },

  async listPublicPlansAndSettings(): Promise<{
    plans: PlatformPlanRecord[];
    settings: PlatformPlanSettingsRecord;
    activeCampaigns: PlatformCampaignRecord[];
  }> {
    if (!canUsePrismaForPlans()) {
      const settings = getMemSettings();
      const plans = [...getMemPlans()]
        .filter((p) => p.isActive && p.showOnWebsite)
        .sort((a, b) => a.sortOrder - b.sortOrder);
      const activeCampaigns = getMemCampaigns().filter(isWithinCampaignWindow);
      return { plans, settings, activeCampaigns };
    }

    const cached = await systemCache
      .get<{
        plans: PlatformPlanRecord[];
        settings: PlatformPlanSettingsRecord;
        activeCampaigns: PlatformCampaignRecord[];
      }>(PUBLIC_PLANS_CACHE_KEY)
      .catch(() => null);
    if (cached && Array.isArray(cached.plans) && cached.settings) {
      return cached;
    }

    return singleFlightCache(PUBLIC_PLANS_CACHE_KEY, async () => {
      try {
        await ensureSeededPlansInDb();
        const [rows, settingsRow, campaignRows] = await runPlanTx("public", (tx) =>
          Promise.all([
            tx.platformPlan.findMany({
              where: { isActive: true, showOnWebsite: true },
              orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
            }),
            tx.platformPlanSettings.findUnique({ where: { id: "default" } }),
            tx.platformCampaign.findMany({
              where: { isActive: true, showBannerOnWebsite: true },
              orderBy: { createdAt: "desc" },
            }),
          ]),
        );
        const payload = {
          plans: rows.map(mapPlanRow),
          settings: settingsRow ? mapSettingsRow(settingsRow) : defaultSeedSettings(),
          activeCampaigns: campaignRows.map(mapCampaignRow).filter(isWithinCampaignWindow),
        };
        await systemCache
          .set(
            PUBLIC_PLANS_CACHE_KEY,
            payload,
            withCacheTtlJitter(PUBLIC_PLANS_CACHE_TTL_SECONDS),
          )
          .catch(() => {});
        return payload;
      } catch {
        return {
          plans: defaultSeedPlans(),
          settings: defaultSeedSettings(),
          activeCampaigns: [],
        };
      }
    });
  },

  async createPlan(input: {
    code: string;
    name: string;
    tagline: string;
    basePlanTier: SaaSPlanValue;
    monthlyRupees: number;
    yearlyRupees: number;
    isCustomPricing: boolean;
    customPriceLabel?: string | null;
    maxStudents: number;
    maxStaff: number;
    maxTeachers?: number;
    maxBranches?: number;
    maxStorageMb?: number;
    badgeText?: string | null;
    isMostPopular: boolean;
    isActive: boolean;
    showOnWebsite: boolean;
    sortOrder: number;
    features: string[];
    moduleEntitlements?: Record<string, boolean>;
    portalEntitlements?: Record<string, boolean>;
  }): Promise<PlatformPlanRecord> {
    const code = normalizePlanCode(input.code);
    const tier = normalizePlanTier(input.basePlanTier);
    const tierDefaults = PLAN_TIER_ENTITLEMENTS[tier].defaultLimits;
    const maxTeachers = input.maxTeachers ?? tierDefaults.maxTeachers;
    const maxBranches = input.maxBranches ?? tierDefaults.maxBranches;
    const maxStorageMb = input.maxStorageMb ?? tierDefaults.maxStorageMb;
    const modEntitlements = normalizeModuleEntitlementMap(
      tier,
      input.moduleEntitlements ?? null,
      input.portalEntitlements ?? null,
    );
    const portalEntitlements = extractPortalEntitlements(modEntitlements);
    const monthlyPaise = input.isCustomPricing ? 0 : Math.round(input.monthlyRupees * 100);
    const yearlyPaise = input.isCustomPricing ? 0 : Math.round(input.yearlyRupees * 100);

    if (!canUsePrismaForPlans()) {
      const list = getMemPlans();
      if (list.some((p) => p.code.toLowerCase() === code)) {
        throw new ValidationError(`Plan code "${code}" already exists.`);
      }
      if (input.isMostPopular) {
        for (const item of list) item.isMostPopular = false;
      }
      const now = new Date().toISOString();
      const created: PlatformPlanRecord = {
        id: randomUUID(),
        code,
        name: input.name.trim(),
        tagline: input.tagline.trim(),
        basePlanTier: tier,
        monthlyPaise,
        yearlyPaise,
        isCustomPricing: input.isCustomPricing,
        customPriceLabel: input.customPriceLabel?.trim() || null,
        maxStudents: input.maxStudents,
        maxStaff: input.maxStaff,
        maxTeachers,
        maxBranches,
        maxStorageMb,
        badgeText: input.badgeText?.trim() || (input.isMostPopular ? "Most Popular" : null),
        isMostPopular: input.isMostPopular,
        isActive: input.isActive,
        showOnWebsite: input.showOnWebsite,
        sortOrder: input.sortOrder,
        features: input.features,
        moduleEntitlements: modEntitlements,
        portalEntitlements,
        createdAt: now,
        updatedAt: now,
      };
      list.push(created);
      return created;
    }

    await ensureSeededPlansInDb();
    const row = await runPlanTx("admin", async (tx) => {
      const existing = await tx.platformPlan.findUnique({ where: { code } });
      if (existing) {
        throw new ValidationError(`Plan code "${code}" already exists.`);
      }
      if (input.isMostPopular) {
        await tx.platformPlan.updateMany({
          where: { isMostPopular: true },
          data: { isMostPopular: false },
        });
      }
      return tx.platformPlan.create({
        data: {
          code,
          name: input.name.trim(),
          tagline: input.tagline.trim(),
          basePlanTier: tier,
          monthlyPaise,
          yearlyPaise,
          isCustomPricing: input.isCustomPricing,
          customPriceLabel: input.customPriceLabel?.trim() || null,
          maxStudents: input.maxStudents,
          maxStaff: input.maxStaff,
          maxTeachers,
          maxBranches,
          maxStorageMb,
          badgeText: input.badgeText?.trim() || (input.isMostPopular ? "Most Popular" : null),
          isMostPopular: input.isMostPopular,
          isActive: input.isActive,
          showOnWebsite: input.showOnWebsite,
          sortOrder: input.sortOrder,
          features: input.features,
          moduleEntitlements: modEntitlements,
          portalEntitlements: portalEntitlements as unknown as Prisma.InputJsonValue,
        },
      });
    });

    await invalidatePublicPlansCache();
    return mapPlanRow(row);
  },

  async updatePlan(input: {
    id: string;
    name?: string;
    tagline?: string;
    basePlanTier?: SaaSPlanValue;
    monthlyRupees?: number;
    yearlyRupees?: number;
    isCustomPricing?: boolean;
    customPriceLabel?: string | null;
    maxStudents?: number;
    maxStaff?: number;
    maxTeachers?: number;
    maxBranches?: number;
    maxStorageMb?: number;
    badgeText?: string | null;
    isMostPopular?: boolean;
    isActive?: boolean;
    showOnWebsite?: boolean;
    sortOrder?: number;
    features?: string[];
    moduleEntitlements?: Record<string, boolean>;
    portalEntitlements?: Record<string, boolean>;
  }): Promise<PlatformPlanRecord> {
    if (!canUsePrismaForPlans()) {
      const list = getMemPlans();
      const idx = list.findIndex((p) => p.id === input.id);
      if (idx === -1) throw new NotFoundError("Subscription Plan");
      const current = list[idx]!;
      if (input.isMostPopular) {
        for (const item of list) {
          if (item.id !== input.id) item.isMostPopular = false;
        }
      }
      const nextTier = input.basePlanTier ? normalizePlanTier(input.basePlanTier) : current.basePlanTier;
      const nextCustom = input.isCustomPricing ?? current.isCustomPricing;
      const nextMods =
        input.moduleEntitlements || input.portalEntitlements
          ? normalizeModuleEntitlementMap(
              nextTier,
              { ...current.moduleEntitlements, ...(input.moduleEntitlements || {}) },
              { ...current.portalEntitlements, ...(input.portalEntitlements || {}) },
            )
          : current.moduleEntitlements;
      const updated: PlatformPlanRecord = {
        ...current,
        name: input.name ? input.name.trim() : current.name,
        tagline: input.tagline ? input.tagline.trim() : current.tagline,
        basePlanTier: nextTier,
        isCustomPricing: nextCustom,
        monthlyPaise: nextCustom
          ? 0
          : input.monthlyRupees !== undefined
            ? Math.round(input.monthlyRupees * 100)
            : current.monthlyPaise,
        yearlyPaise: nextCustom
          ? 0
          : input.yearlyRupees !== undefined
            ? Math.round(input.yearlyRupees * 100)
            : current.yearlyPaise,
        customPriceLabel:
          input.customPriceLabel === undefined
            ? current.customPriceLabel
            : input.customPriceLabel?.trim() || null,
        maxStudents: input.maxStudents ?? current.maxStudents,
        maxStaff: input.maxStaff ?? current.maxStaff,
        maxTeachers: input.maxTeachers ?? current.maxTeachers,
        maxBranches: input.maxBranches ?? current.maxBranches,
        maxStorageMb: input.maxStorageMb ?? current.maxStorageMb,
        badgeText:
          input.badgeText === undefined ? current.badgeText : input.badgeText?.trim() || null,
        isMostPopular: input.isMostPopular ?? current.isMostPopular,
        isActive: input.isActive ?? current.isActive,
        showOnWebsite: input.showOnWebsite ?? current.showOnWebsite,
        sortOrder: input.sortOrder ?? current.sortOrder,
        features: input.features ?? current.features,
        moduleEntitlements: nextMods,
        portalEntitlements: extractPortalEntitlements(nextMods),
        updatedAt: new Date().toISOString(),
      };
      list[idx] = updated;
      return updated;
    }

    await ensureSeededPlansInDb();
    const row = await runPlanTx("admin", async (tx) => {
      const existing = await tx.platformPlan.findUnique({ where: { id: input.id } });
      if (!existing) throw new NotFoundError("Subscription Plan");
      if (input.isMostPopular) {
        await tx.platformPlan.updateMany({
          where: { id: { not: input.id }, isMostPopular: true },
          data: { isMostPopular: false },
        });
      }
      const nextTier = input.basePlanTier
        ? normalizePlanTier(input.basePlanTier)
        : normalizePlanTier(existing.basePlanTier);
      const nextCustom = input.isCustomPricing ?? existing.isCustomPricing;
      const data: Prisma.PlatformPlanUpdateInput = {};
      if (input.name !== undefined) data.name = input.name.trim();
      if (input.tagline !== undefined) data.tagline = input.tagline.trim();
      if (input.basePlanTier !== undefined) data.basePlanTier = nextTier;
      if (input.isCustomPricing !== undefined) data.isCustomPricing = input.isCustomPricing;
      if (nextCustom) {
        data.monthlyPaise = 0;
        data.yearlyPaise = 0;
      } else {
        if (input.monthlyRupees !== undefined) data.monthlyPaise = Math.round(input.monthlyRupees * 100);
        if (input.yearlyRupees !== undefined) data.yearlyPaise = Math.round(input.yearlyRupees * 100);
      }
      if (input.customPriceLabel !== undefined) {
        data.customPriceLabel = input.customPriceLabel?.trim() || null;
      }
      if (input.maxStudents !== undefined) data.maxStudents = input.maxStudents;
      if (input.maxStaff !== undefined) data.maxStaff = input.maxStaff;
      if (input.maxTeachers !== undefined) data.maxTeachers = input.maxTeachers;
      if (input.maxBranches !== undefined) data.maxBranches = input.maxBranches;
      if (input.maxStorageMb !== undefined) data.maxStorageMb = input.maxStorageMb;
      if (input.badgeText !== undefined) data.badgeText = input.badgeText?.trim() || null;
      if (input.isMostPopular !== undefined) data.isMostPopular = input.isMostPopular;
      if (input.isActive !== undefined) data.isActive = input.isActive;
      if (input.showOnWebsite !== undefined) data.showOnWebsite = input.showOnWebsite;
      if (input.sortOrder !== undefined) data.sortOrder = input.sortOrder;
      if (input.features !== undefined) data.features = input.features;

      if (input.moduleEntitlements || input.portalEntitlements) {
        const currentMapped = mapPlanRow(existing);
        const mergedMods = normalizeModuleEntitlementMap(
          nextTier,
          { ...currentMapped.moduleEntitlements, ...(input.moduleEntitlements || {}) },
          { ...currentMapped.portalEntitlements, ...(input.portalEntitlements || {}) },
        );
        data.moduleEntitlements = mergedMods;
        data.portalEntitlements = extractPortalEntitlements(
          mergedMods,
        ) as unknown as Prisma.InputJsonValue;
      }

      return tx.platformPlan.update({ where: { id: input.id }, data });
    });

    await invalidatePublicPlansCache();
    return mapPlanRow(row);
  },

  async deletePlan(id: string): Promise<void> {
    const protectedCodes = ["starter", "essential", "professional", "enterprise", "custom"];
    if (!canUsePrismaForPlans()) {
      const list = getMemPlans();
      const idx = list.findIndex((p) => p.id === id);
      if (idx === -1) throw new NotFoundError("Subscription Plan");
      if (protectedCodes.includes(list[idx]!.code)) {
        throw new ValidationError(
          "Core Essential, Professional, Enterprise, and Custom tiers cannot be deleted; mark inactive instead.",
        );
      }
      list.splice(idx, 1);
      return;
    }

    await runPlanTx("admin", async (tx) => {
      const existing = await tx.platformPlan.findUnique({ where: { id } });
      if (!existing) throw new NotFoundError("Subscription Plan");
      if (protectedCodes.includes(existing.code.toLowerCase())) {
        throw new ValidationError(
          "Core Essential, Professional, Enterprise, and Custom tiers cannot be deleted; mark inactive instead.",
        );
      }
      await tx.platformPlan.delete({ where: { id } });
    });
  },

  async listCoupons(): Promise<PlatformCouponRecord[]> {
    if (!canUsePrismaForPlans()) {
      return [...getMemCoupons()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }

    try {
      const rows = await runPlanTx("admin", (tx) =>
        tx.platformCoupon.findMany({ orderBy: { createdAt: "desc" } }),
      );
      return rows.map(mapCouponRow);
    } catch {
      return [...getMemCoupons()];
    }
  },

  async createCoupon(input: {
    code: string;
    title: string;
    description?: string | null;
    discountType: PlatformCouponDiscountType;
    discountValue: number;
    applicablePlanCodes: string[];
    maxRedemptions?: number | null;
    startsAt?: string | null;
    expiresAt?: string | null;
    isActive: boolean;
    campaignId?: string | null;
  }): Promise<PlatformCouponRecord> {
    const code = input.code.trim().toUpperCase();
    if (input.discountType === "PERCENT" && input.discountValue > 90) {
      throw new ValidationError("Percentage discount cannot exceed 90%.");
    }

    const normalizedPlans = Array.from(
      new Set(input.applicablePlanCodes.map((p) => p.trim().toLowerCase()).filter(Boolean)),
    );

    if (!canUsePrismaForPlans()) {
      const list = getMemCoupons();
      if (list.some((c) => c.code.toUpperCase() === code)) {
        throw new ValidationError(`Coupon "${code}" already exists.`);
      }
      const now = new Date().toISOString();
      const created: PlatformCouponRecord = {
        id: randomUUID(),
        code,
        title: input.title.trim(),
        description: input.description?.trim() || null,
        discountType: input.discountType,
        discountValue: input.discountValue,
        applicablePlanCodes: normalizedPlans,
        maxRedemptions: input.maxRedemptions ?? null,
        redemptionsCount: 0,
        totalDiscountPaise: 0,
        totalRevenuePaise: 0,
        startsAt: input.startsAt?.trim() || null,
        expiresAt: input.expiresAt?.trim() || null,
        isActive: input.isActive,
        campaignId: input.campaignId?.trim() || null,
        createdAt: now,
        updatedAt: now,
      };
      list.unshift(created);
      return created;
    }

    const row = await runPlanTx("admin", async (tx) => {
      const dup = await tx.platformCoupon.findUnique({ where: { code } });
      if (dup) throw new ValidationError(`Coupon "${code}" already exists.`);
      return tx.platformCoupon.create({
        data: {
          code,
          title: input.title.trim(),
          description: input.description?.trim() || null,
          discountType: input.discountType,
          discountValue: input.discountValue,
          applicablePlanCodes: normalizedPlans,
          maxRedemptions: input.maxRedemptions ?? null,
          startsAt: input.startsAt?.trim() ? new Date(input.startsAt.trim()) : null,
          expiresAt: input.expiresAt?.trim() ? new Date(input.expiresAt.trim()) : null,
          isActive: input.isActive,
          campaignId: input.campaignId?.trim() || null,
        },
      });
    });

    return mapCouponRow(row);
  },

  async updateCoupon(input: {
    id: string;
    title?: string;
    description?: string | null;
    discountType?: PlatformCouponDiscountType;
    discountValue?: number;
    applicablePlanCodes?: string[];
    maxRedemptions?: number | null;
    startsAt?: string | null;
    expiresAt?: string | null;
    isActive?: boolean;
    campaignId?: string | null;
  }): Promise<PlatformCouponRecord> {
    const normalizedPlans =
      input.applicablePlanCodes === undefined
        ? undefined
        : Array.from(
            new Set(input.applicablePlanCodes.map((p) => p.trim().toLowerCase()).filter(Boolean)),
          );

    if (!canUsePrismaForPlans()) {
      const list = getMemCoupons();
      const idx = list.findIndex((c) => c.id === input.id);
      if (idx === -1) throw new NotFoundError("Coupon");
      const current = list[idx]!;
      const updated: PlatformCouponRecord = {
        ...current,
        title: input.title ? input.title.trim() : current.title,
        description:
          input.description === undefined ? current.description : input.description?.trim() || null,
        discountType: input.discountType ?? current.discountType,
        discountValue: input.discountValue ?? current.discountValue,
        applicablePlanCodes: normalizedPlans ?? current.applicablePlanCodes,
        maxRedemptions:
          input.maxRedemptions === undefined ? current.maxRedemptions : input.maxRedemptions,
        startsAt: input.startsAt === undefined ? current.startsAt : input.startsAt?.trim() || null,
        expiresAt:
          input.expiresAt === undefined ? current.expiresAt : input.expiresAt?.trim() || null,
        isActive: input.isActive ?? current.isActive,
        campaignId:
          input.campaignId === undefined ? current.campaignId : input.campaignId?.trim() || null,
        updatedAt: new Date().toISOString(),
      };
      list[idx] = updated;
      return updated;
    }

    const row = await runPlanTx("admin", async (tx) => {
      const existing = await tx.platformCoupon.findUnique({ where: { id: input.id } });
      if (!existing) throw new NotFoundError("Coupon");
      const data: Prisma.PlatformCouponUpdateInput = {};
      if (input.title !== undefined) data.title = input.title.trim();
      if (input.description !== undefined) data.description = input.description?.trim() || null;
      if (input.discountType !== undefined) data.discountType = input.discountType;
      if (input.discountValue !== undefined) data.discountValue = input.discountValue;
      if (normalizedPlans !== undefined) {
        data.applicablePlanCodes = normalizedPlans;
      }
      if (input.maxRedemptions !== undefined) data.maxRedemptions = input.maxRedemptions;
      if (input.startsAt !== undefined) {
        data.startsAt = input.startsAt?.trim() ? new Date(input.startsAt.trim()) : null;
      }
      if (input.expiresAt !== undefined) {
        data.expiresAt = input.expiresAt?.trim() ? new Date(input.expiresAt.trim()) : null;
      }
      if (input.isActive !== undefined) data.isActive = input.isActive;
      if (input.campaignId !== undefined) {
        const cleanCampaignId = input.campaignId?.trim() || null;
        data.campaign = cleanCampaignId ? { connect: { id: cleanCampaignId } } : { disconnect: true };
      }
      return tx.platformCoupon.update({ where: { id: input.id }, data });
    });

    return mapCouponRow(row);
  },

  async deleteCoupon(id: string): Promise<void> {
    if (!canUsePrismaForPlans()) {
      const list = getMemCoupons();
      const idx = list.findIndex((c) => c.id === id);
      if (idx === -1) throw new NotFoundError("Coupon");
      list.splice(idx, 1);
      return;
    }

    await runPlanTx("admin", async (tx) => {
      const existing = await tx.platformCoupon.findUnique({ where: { id } });
      if (!existing) throw new NotFoundError("Coupon");
      await tx.platformCoupon.delete({ where: { id } });
    });
  },

  async validatePublicCoupon(params: {
    code: string;
    planCode: string;
    billingCycle: SaaSBillingCycleValue;
  }): Promise<{
    valid: true;
    couponId: string;
    campaignId: string | null;
    sourceType: "COUPON" | "OFFER";
    couponCode: string;
    title: string;
    discountType: PlatformCouponDiscountType;
    discountValue: number;
    planName: string;
    baseAmountPaise: number;
    discountPaise: number;
    finalAmountPaise: number;
  }> {
    const cleanCode = params.code.trim().toUpperCase();
    const cleanPlan = normalizePlanCode(params.planCode);
    if (!cleanCode) throw new ValidationError("Enter a coupon code.");

    const { plans } = await this.listPublicPlansAndSettings();
    const targetPlan = plans.find((p) => normalizePlanCode(p.code) === cleanPlan);
    if (!targetPlan) {
      throw new ValidationError("Selected plan is unavailable.");
    }
    if (targetPlan.isCustomPricing) {
      throw new ValidationError("Coupons cannot be applied to custom pricing plans.");
    }

    let coupon: PlatformCouponRecord | null = null;
    if (!canUsePrismaForPlans()) {
      coupon = getMemCoupons().find((c) => c.code.toUpperCase() === cleanCode) || null;
    } else {
      const row = await runPlanTx("public", (tx) =>
        tx.platformCoupon.findUnique({ where: { code: cleanCode } }),
      );
      coupon = row ? mapCouponRow(row) : null;
    }

    if (!coupon || !coupon.isActive) {
      throw new ValidationError("Coupon code is invalid or inactive.");
    }
    if (coupon.startsAt && new Date(`${coupon.startsAt}T00:00:00.000Z`).getTime() > Date.now()) {
      throw new ValidationError("This offer has not started yet.");
    }
    if (coupon.expiresAt && new Date(`${coupon.expiresAt}T23:59:59.999Z`).getTime() < Date.now()) {
      throw new ValidationError("This coupon code has expired.");
    }
    if (coupon.maxRedemptions !== null && coupon.redemptionsCount >= coupon.maxRedemptions) {
      throw new ValidationError("Coupon redemption limit reached.");
    }
    if (
      coupon.applicablePlanCodes.length > 0 &&
      !coupon.applicablePlanCodes.some((p) => p.toLowerCase() === cleanPlan)
    ) {
      throw new ValidationError(
        `This coupon applies only to ${coupon.applicablePlanCodes.join(", ")} plan(s).`,
      );
    }

    const baseAmountPaise =
      params.billingCycle === "YEARLY" ? targetPlan.yearlyPaise : targetPlan.monthlyPaise;

    const rawDiscount =
      coupon.discountType === "PERCENT"
        ? Math.round((baseAmountPaise * coupon.discountValue) / 100)
        : coupon.discountValue;
    const discountPaise = Math.max(0, Math.min(baseAmountPaise, rawDiscount));
    const finalAmountPaise = Math.max(0, baseAmountPaise - discountPaise);

    return {
      valid: true,
      couponId: coupon.id,
      campaignId: coupon.campaignId ?? null,
      sourceType: coupon.campaignId ? "OFFER" : "COUPON",
      couponCode: coupon.code,
      title: coupon.title,
      discountType: coupon.discountType,
      discountValue: coupon.discountValue,
      planName: targetPlan.name,
      baseAmountPaise,
      discountPaise,
      finalAmountPaise,
    };
  },

  async listCampaigns(): Promise<PlatformCampaignRecord[]> {
    if (!canUsePrismaForPlans()) {
      return [...getMemCampaigns()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }

    try {
      const rows = await runPlanTx("admin", (tx) =>
        tx.platformCampaign.findMany({ orderBy: { createdAt: "desc" } }),
      );
      return rows.map(mapCampaignRow);
    } catch {
      return [...getMemCampaigns()];
    }
  },

  async createCampaign(input: {
    name: string;
    slug: string;
    campaignType: PlatformCampaignType;
    offerHeadline: string;
    description?: string | null;
    discountType: PlatformCouponDiscountType;
    discountValue: number;
    promoCode?: string | null;
    applicablePlanCodes: string[];
    startsAt?: string | null;
    endsAt?: string | null;
    showBannerOnWebsite: boolean;
    isActive: boolean;
    autoCreateCoupon?: boolean;
  }): Promise<PlatformCampaignRecord> {
    const slug = input.slug.trim().toLowerCase();
    const promoCode = input.promoCode?.trim().toUpperCase() || null;
    if (input.discountType === "PERCENT" && input.discountValue > 90) {
      throw new ValidationError("Percentage discount cannot exceed 90%.");
    }
    const normalizedPlans = Array.from(
      new Set(input.applicablePlanCodes.map((p) => p.trim().toLowerCase()).filter(Boolean)),
    );

    if (!canUsePrismaForPlans()) {
      const list = getMemCampaigns();
      if (list.some((c) => c.slug.toLowerCase() === slug)) {
        throw new ValidationError(`Campaign slug "${slug}" already exists.`);
      }
      const now = new Date().toISOString();
      const created: PlatformCampaignRecord = {
        id: randomUUID(),
        name: input.name.trim(),
        slug,
        campaignType: input.campaignType,
        offerHeadline: input.offerHeadline.trim(),
        description: input.description?.trim() || null,
        discountType: input.discountType,
        discountValue: input.discountValue,
        promoCode,
        applicablePlanCodes: normalizedPlans,
        startsAt: input.startsAt?.trim() || null,
        endsAt: input.endsAt?.trim() || null,
        showBannerOnWebsite: input.showBannerOnWebsite,
        isActive: input.isActive,
        participationCount: 0,
        revenueImpactPaise: 0,
        totalDiscountPaise: 0,
        createdAt: now,
        updatedAt: now,
      };
      list.unshift(created);

      if (promoCode && input.autoCreateCoupon !== false) {
        const coupons = getMemCoupons();
        const existingCoupon = coupons.find((c) => c.code.toUpperCase() === promoCode);
        if (!existingCoupon) {
          coupons.unshift({
            id: randomUUID(),
            code: promoCode,
            title: created.name,
            description: created.offerHeadline,
            discountType: created.discountType,
            discountValue: created.discountValue,
            applicablePlanCodes: normalizedPlans,
            maxRedemptions: null,
            redemptionsCount: 0,
            totalDiscountPaise: 0,
            totalRevenuePaise: 0,
            startsAt: created.startsAt,
            expiresAt: created.endsAt,
            isActive: created.isActive,
            campaignId: created.id,
            createdAt: now,
            updatedAt: now,
          });
        } else if (!existingCoupon.campaignId) {
          existingCoupon.campaignId = created.id;
        }
      }
      return created;
    }

    const row = await runPlanTx("admin", async (tx) => {
      const dup = await tx.platformCampaign.findUnique({ where: { slug } });
      if (dup) throw new ValidationError(`Campaign slug "${slug}" already exists.`);

      const createdRow = await tx.platformCampaign.create({
        data: {
          name: input.name.trim(),
          slug,
          campaignType: input.campaignType,
          offerHeadline: input.offerHeadline.trim(),
          description: input.description?.trim() || null,
          discountType: input.discountType,
          discountValue: input.discountValue,
          promoCode,
          applicablePlanCodes: normalizedPlans,
          startsAt: input.startsAt?.trim() ? new Date(input.startsAt.trim()) : null,
          endsAt: input.endsAt?.trim() ? new Date(input.endsAt.trim()) : null,
          showBannerOnWebsite: input.showBannerOnWebsite,
          isActive: input.isActive,
        },
      });

      if (promoCode && input.autoCreateCoupon !== false) {
        const existingCoupon = await tx.platformCoupon.findUnique({
          where: { code: promoCode },
        });
        if (!existingCoupon) {
          await tx.platformCoupon.create({
            data: {
              code: promoCode,
              title: input.name.trim(),
              description: input.offerHeadline.trim(),
              discountType: input.discountType,
              discountValue: input.discountValue,
              applicablePlanCodes: normalizedPlans,
              startsAt: input.startsAt?.trim() ? new Date(input.startsAt.trim()) : null,
              expiresAt: input.endsAt?.trim() ? new Date(input.endsAt.trim()) : null,
              isActive: input.isActive,
              campaignId: createdRow.id,
            },
          });
        } else if (!existingCoupon.campaignId) {
          await tx.platformCoupon.update({
            where: { id: existingCoupon.id },
            data: { campaignId: createdRow.id },
          });
        }
      }

      return createdRow;
    });

    return mapCampaignRow(row);
  },

  async updateCampaign(input: {
    id: string;
    name?: string;
    campaignType?: PlatformCampaignType;
    offerHeadline?: string;
    description?: string | null;
    discountType?: PlatformCouponDiscountType;
    discountValue?: number;
    promoCode?: string | null;
    applicablePlanCodes?: string[];
    startsAt?: string | null;
    endsAt?: string | null;
    showBannerOnWebsite?: boolean;
    isActive?: boolean;
  }): Promise<PlatformCampaignRecord> {
    const normalizedPlans =
      input.applicablePlanCodes === undefined
        ? undefined
        : Array.from(
            new Set(input.applicablePlanCodes.map((p) => p.trim().toLowerCase()).filter(Boolean)),
          );

    if (!canUsePrismaForPlans()) {
      const list = getMemCampaigns();
      const idx = list.findIndex((c) => c.id === input.id);
      if (idx === -1) throw new NotFoundError("Campaign");
      const current = list[idx]!;
      const updated: PlatformCampaignRecord = {
        ...current,
        name: input.name ? input.name.trim() : current.name,
        campaignType: input.campaignType ?? current.campaignType,
        offerHeadline: input.offerHeadline ? input.offerHeadline.trim() : current.offerHeadline,
        description:
          input.description === undefined ? current.description : input.description?.trim() || null,
        discountType: input.discountType ?? current.discountType,
        discountValue: input.discountValue ?? current.discountValue,
        promoCode:
          input.promoCode === undefined
            ? current.promoCode
            : input.promoCode?.trim().toUpperCase() || null,
        applicablePlanCodes: normalizedPlans ?? current.applicablePlanCodes,
        startsAt: input.startsAt === undefined ? current.startsAt : input.startsAt?.trim() || null,
        endsAt: input.endsAt === undefined ? current.endsAt : input.endsAt?.trim() || null,
        showBannerOnWebsite: input.showBannerOnWebsite ?? current.showBannerOnWebsite,
        isActive: input.isActive ?? current.isActive,
        updatedAt: new Date().toISOString(),
      };
      list[idx] = updated;
      return updated;
    }

    const row = await runPlanTx("admin", async (tx) => {
      const existing = await tx.platformCampaign.findUnique({ where: { id: input.id } });
      if (!existing) throw new NotFoundError("Campaign");
      const data: Prisma.PlatformCampaignUpdateInput = {};
      if (input.name !== undefined) data.name = input.name.trim();
      if (input.campaignType !== undefined) data.campaignType = input.campaignType;
      if (input.offerHeadline !== undefined) data.offerHeadline = input.offerHeadline.trim();
      if (input.description !== undefined) data.description = input.description?.trim() || null;
      if (input.discountType !== undefined) data.discountType = input.discountType;
      if (input.discountValue !== undefined) data.discountValue = input.discountValue;
      if (input.promoCode !== undefined) {
        data.promoCode = input.promoCode?.trim().toUpperCase() || null;
      }
      if (normalizedPlans !== undefined) data.applicablePlanCodes = normalizedPlans;
      if (input.startsAt !== undefined) {
        data.startsAt = input.startsAt?.trim() ? new Date(input.startsAt.trim()) : null;
      }
      if (input.endsAt !== undefined) {
        data.endsAt = input.endsAt?.trim() ? new Date(input.endsAt.trim()) : null;
      }
      if (input.showBannerOnWebsite !== undefined) {
        data.showBannerOnWebsite = input.showBannerOnWebsite;
      }
      if (input.isActive !== undefined) data.isActive = input.isActive;
      return tx.platformCampaign.update({ where: { id: input.id }, data });
    });

    return mapCampaignRow(row);
  },

  async deleteCampaign(id: string): Promise<void> {
    if (!canUsePrismaForPlans()) {
      const list = getMemCampaigns();
      const idx = list.findIndex((c) => c.id === id);
      if (idx === -1) throw new NotFoundError("Campaign");
      list.splice(idx, 1);
      return;
    }

    await runPlanTx("admin", async (tx) => {
      const existing = await tx.platformCampaign.findUnique({ where: { id } });
      if (!existing) throw new NotFoundError("Campaign");
      await tx.platformCampaign.delete({ where: { id } });
    });
  },

  async listRedemptions(): Promise<PlatformCouponRedemptionRecord[]> {
    if (!canUsePrismaForPlans()) {
      return [...getMemRedemptions()].sort((a, b) => b.redeemedAt.localeCompare(a.redeemedAt));
    }

    try {
      const rows = await runPlanTx("admin", (tx) =>
        tx.platformCouponRedemption.findMany({ orderBy: { redeemedAt: "desc" }, take: 500 }),
      );
      return rows.map(mapRedemptionRow);
    } catch {
      return [...getMemRedemptions()];
    }
  },

  async recordCouponRedemption(params: {
    schoolId?: string | null;
    schoolName: string;
    schoolDomain?: string | null;
    code: string;
    planCode: string;
    billingCycle: SaaSBillingCycleValue;
    invoiceId?: string | null;
  }): Promise<PlatformCouponRedemptionRecord> {
    const check = await this.validatePublicCoupon({
      code: params.code,
      planCode: params.planCode,
      billingCycle: params.billingCycle,
    });
    const discountLabel =
      check.discountType === "PERCENT"
        ? `${check.discountValue}%`
        : `₹${Math.round(check.discountPaise / 100).toLocaleString("en-IN")}`;
    const redemptionCode = `RDM-${new Date().getFullYear()}-${randomUUID().slice(0, 6).toUpperCase()}`;

    if (!canUsePrismaForPlans()) {
      const now = new Date().toISOString();
      const rec: PlatformCouponRedemptionRecord = {
        id: randomUUID(),
        redemptionCode,
        schoolId: params.schoolId ?? null,
        schoolName: params.schoolName,
        schoolDomain: params.schoolDomain ?? null,
        couponId: check.couponId,
        campaignId: check.campaignId,
        codeApplied: check.couponCode,
        sourceType: check.sourceType,
        planCode: params.planCode.trim().toLowerCase(),
        planName: check.planName,
        billingCycle: params.billingCycle,
        discountLabel,
        orderAmountPaise: check.baseAmountPaise,
        discountPaise: check.discountPaise,
        finalAmountPaise: check.finalAmountPaise,
        status: "REDEEMED",
        invoiceId: params.invoiceId ?? null,
        redeemedAt: now,
        createdAt: now,
      };
      getMemRedemptions().unshift(rec);

      const coupon = getMemCoupons().find((c) => c.id === check.couponId);
      if (coupon) {
        coupon.redemptionsCount += 1;
        coupon.totalDiscountPaise += check.discountPaise;
        coupon.totalRevenuePaise += check.finalAmountPaise;
      }
      if (check.campaignId) {
        const campaign = getMemCampaigns().find((cm) => cm.id === check.campaignId);
        if (campaign) {
          campaign.participationCount += 1;
          campaign.totalDiscountPaise += check.discountPaise;
          campaign.revenueImpactPaise += check.finalAmountPaise;
        }
      }
      return rec;
    }

    const row = await runPlanTx("admin", async (tx) => {
      const couponRow = await tx.platformCoupon.findUnique({
        where: { id: check.couponId },
        select: { id: true, maxRedemptions: true, redemptionsCount: true, isActive: true },
      });
      if (!couponRow || !couponRow.isActive) {
        throw new ValidationError("Coupon is no longer active.");
      }
      if (couponRow.maxRedemptions !== null) {
        const reserved = await tx.platformCoupon.updateMany({
          where: {
            id: check.couponId,
            redemptionsCount: { lt: couponRow.maxRedemptions },
          },
          data: {
            redemptionsCount: { increment: 1 },
            totalDiscountPaise: { increment: check.discountPaise },
            totalRevenuePaise: { increment: check.finalAmountPaise },
          },
        });
        if (reserved.count === 0) {
          throw new ValidationError("This coupon has reached its maximum redemption limit.");
        }
      } else {
        await tx.platformCoupon.update({
          where: { id: check.couponId },
          data: {
            redemptionsCount: { increment: 1 },
            totalDiscountPaise: { increment: check.discountPaise },
            totalRevenuePaise: { increment: check.finalAmountPaise },
          },
        });
      }

      const created = await tx.platformCouponRedemption.create({
        data: {
          redemptionCode,
          schoolId: params.schoolId ?? null,
          schoolName: params.schoolName,
          schoolDomain: params.schoolDomain ?? null,
          couponId: check.couponId,
          campaignId: check.campaignId,
          codeApplied: check.couponCode,
          sourceType: check.sourceType,
          planCode: params.planCode.trim().toLowerCase(),
          planName: check.planName,
          billingCycle: params.billingCycle,
          discountLabel,
          orderAmountPaise: check.baseAmountPaise,
          discountPaise: check.discountPaise,
          finalAmountPaise: check.finalAmountPaise,
          status: "REDEEMED",
          invoiceId: params.invoiceId ?? null,
        },
      });

      if (check.campaignId) {
        await tx.platformCampaign.update({
          where: { id: check.campaignId },
          data: {
            participationCount: { increment: 1 },
            totalDiscountPaise: { increment: check.discountPaise },
            revenueImpactPaise: { increment: check.finalAmountPaise },
          },
        });
      }

      return created;
    });

    return mapRedemptionRow(row);
  },

  async updateRedemptionStatus(input: {
    id: string;
    status: PlatformCouponRedemptionStatus;
  }): Promise<PlatformCouponRedemptionRecord> {
    if (!canUsePrismaForPlans()) {
      const list = getMemRedemptions();
      const idx = list.findIndex((r) => r.id === input.id);
      if (idx === -1) throw new NotFoundError("Redemption record");
      const current = list[idx]!;
      const updated: PlatformCouponRedemptionRecord = { ...current, status: input.status };
      list[idx] = updated;
      return updated;
    }

    const row = await runPlanTx("admin", async (tx) => {
      const existing = await tx.platformCouponRedemption.findUnique({ where: { id: input.id } });
      if (!existing) throw new NotFoundError("Redemption record");
      return tx.platformCouponRedemption.update({
        where: { id: input.id },
        data: { status: input.status },
      });
    });

    return mapRedemptionRow(row);
  },

  async getPlanSettings(): Promise<PlatformPlanSettingsRecord> {
    if (!canUsePrismaForPlans()) {
      return getMemSettings();
    }

    await ensureSeededPlansInDb();
    const row = await runPlanTx("admin", (tx) =>
      tx.platformPlanSettings.findUnique({ where: { id: "default" } }),
    );
    return row ? mapSettingsRow(row) : defaultSeedSettings();
  },

  async updatePlanSettings(input: {
    defaultTrialDays?: number;
    yearlyDiscountPercent?: number;
    currencyCode?: string;
    currencySymbol?: string;
    gstTaxPercent?: number;
    showPricingOnWebsite?: boolean;
    allowTrialWithoutCard?: boolean;
    landingPricingConfig?: LandingPricingConfig;
    websiteConfig?: WebsitePublicConfig;
  }): Promise<PlatformPlanSettingsRecord> {
    if (!canUsePrismaForPlans()) {
      const current = getMemSettings();
      const updated: PlatformPlanSettingsRecord = {
        ...current,
        defaultTrialDays: input.defaultTrialDays ?? current.defaultTrialDays,
        yearlyDiscountPercent: input.yearlyDiscountPercent ?? current.yearlyDiscountPercent,
        currencyCode: input.currencyCode?.trim().toUpperCase() || current.currencyCode,
        currencySymbol: input.currencySymbol?.trim() || current.currencySymbol,
        gstTaxPercent: input.gstTaxPercent ?? current.gstTaxPercent,
        showPricingOnWebsite: input.showPricingOnWebsite ?? current.showPricingOnWebsite,
        allowTrialWithoutCard: input.allowTrialWithoutCard ?? current.allowTrialWithoutCard,
        landingPricingConfig: input.landingPricingConfig
          ? normalizeLandingPricingConfig(input.landingPricingConfig)
          : current.landingPricingConfig ?? { ...DEFAULT_LANDING_PRICING_CONFIG },
        websiteConfig: input.websiteConfig
          ? normalizeWebsiteConfig(input.websiteConfig)
          : current.websiteConfig ?? { ...DEFAULT_WEBSITE_CONFIG },
        updatedAt: new Date().toISOString(),
      };
      globalForPlans.__platformPlanSettingsMem = updated;
      return updated;
    }

    await ensureSeededPlansInDb();
    const row = await runPlanTx("admin", async (tx) => {
      const existingRow =
        input.landingPricingConfig !== undefined || input.websiteConfig !== undefined
          ? await tx.platformPlanSettings.findUnique({
              where: { id: "default" },
              select: { landingPricingConfig: true },
            })
          : null;
      const existingJson =
        existingRow?.landingPricingConfig &&
        typeof existingRow.landingPricingConfig === "object"
          ? (existingRow.landingPricingConfig as Record<string, unknown>)
          : {};
      const nextLandingJson =
        input.landingPricingConfig !== undefined || input.websiteConfig !== undefined
          ? {
              ...normalizeLandingPricingConfig(
                input.landingPricingConfig ?? existingJson,
              ),
              websiteConfig: normalizeWebsiteConfig(
                input.websiteConfig ?? existingJson.websiteConfig,
              ),
              ...(existingJson.websiteCms !== undefined
                ? { websiteCms: existingJson.websiteCms }
                : {}),
            }
          : undefined;

      return tx.platformPlanSettings.update({
        where: { id: "default" },
        data: {
          ...(input.defaultTrialDays !== undefined ? { defaultTrialDays: input.defaultTrialDays } : {}),
          ...(input.yearlyDiscountPercent !== undefined
            ? { yearlyDiscountPercent: input.yearlyDiscountPercent }
            : {}),
          ...(input.currencyCode !== undefined
            ? { currencyCode: input.currencyCode.trim().toUpperCase() }
            : {}),
          ...(input.currencySymbol !== undefined
            ? { currencySymbol: input.currencySymbol.trim() }
            : {}),
          ...(input.gstTaxPercent !== undefined ? { gstTaxPercent: input.gstTaxPercent } : {}),
          ...(input.showPricingOnWebsite !== undefined
            ? { showPricingOnWebsite: input.showPricingOnWebsite }
            : {}),
          ...(input.allowTrialWithoutCard !== undefined
            ? { allowTrialWithoutCard: input.allowTrialWithoutCard }
            : {}),
          ...(nextLandingJson !== undefined
            ? {
                landingPricingConfig: nextLandingJson as unknown as Prisma.InputJsonValue,
              }
            : {}),
        },
      });
    });

    const mapped = mapSettingsRow(row);
    await invalidatePublicPlansCache();
    return mapped;
  },

  async listFeatureModules(): Promise<PlatformFeatureModuleRecord[]> {
    const fallbackModules: PlatformFeatureModuleRecord[] = FEATURE_MODULE_DEFINITIONS.map((m) => ({
      id: `mod_${m.key}`,
      key: m.key,
      name: m.name,
      category: m.category,
      description: m.description,
      isCore: m.isCore,
      defaultEnabled: m.isCore,
      sortOrder: m.sortOrder,
      isActive: true,
    }));

    if (!canUsePrismaForPlans()) {
      return fallbackModules;
    }

    try {
      await ensureSeededPlansInDb();
      const rows = await runPlanTx("admin", (tx) =>
        tx.platformFeatureModule.findMany({ orderBy: { sortOrder: "asc" } }),
      );
      return rows.map((r) => ({
        id: r.id,
        key: r.key as PlatformFeatureModuleRecord["key"],
        name: r.name,
        category: r.category as PlatformFeatureModuleRecord["category"],
        description: r.description,
        isCore: r.isCore,
        defaultEnabled: r.defaultEnabled,
        sortOrder: r.sortOrder,
        isActive: r.isActive,
      }));
    } catch {
      return fallbackModules;
    }
  },

  async getFeatureEngineSnapshot(): Promise<{
    modules: PlatformFeatureModuleRecord[];
    plans: PlatformPlanRecord[];
  }> {
    const [modules, plans] = await Promise.all([
      this.listFeatureModules(),
      this.listPlans({ includeInactive: true }),
    ]);
    return { modules, plans };
  },

  async updatePlanEntitlements(input: {
    planId: string;
    maxStudents?: number;
    maxStaff?: number;
    maxTeachers?: number;
    maxBranches?: number;
    maxStorageMb?: number;
    moduleEntitlements: Record<string, boolean>;
  }): Promise<PlatformPlanRecord> {
    const updated = await this.updatePlan({
      id: input.planId,
      maxStudents: input.maxStudents,
      maxStaff: input.maxStaff,
      maxTeachers: input.maxTeachers,
      maxBranches: input.maxBranches,
      maxStorageMb: input.maxStorageMb,
      moduleEntitlements: input.moduleEntitlements,
    });

    if (canUsePrismaForPlans()) {
      await runPlanTx("admin", async (tx) => {
        for (const def of FEATURE_MODULE_DEFINITIONS) {
          const enabled = updated.moduleEntitlements[def.key] ?? def.isCore;
          await tx.platformPlanEntitlement.upsert({
            where: {
              planId_moduleKey: {
                planId: updated.id,
                moduleKey: def.key,
              },
            },
            update: { enabled },
            create: {
              planId: updated.id,
              moduleKey: def.key,
              enabled,
            },
          });
        }
      });
    }

    return updated;
  },

  async updateSchoolEntitlements(input: {
    schoolId: string;
    plan?: SaaSPlanValue;
    planCode?: string | null;
    maxStudentsLimit?: number;
    maxStaffLimit?: number;
    maxTeachersLimit?: number;
    maxBranchesLimit?: number;
    maxStorageMb?: number;
    featureOverrides: Record<string, boolean>;
    notes?: string | null;
    adminId?: string;
  }): Promise<void> {
    const normalizedTier = input.plan ? normalizePlanTier(input.plan) : undefined;
    const normalizedOverrides: Record<string, boolean> = {};
    for (const def of FEATURE_MODULE_DEFINITIONS) {
      if (typeof input.featureOverrides[def.key] === "boolean") {
        normalizedOverrides[def.key] =
          def.key === "portalAdmin" ? true : Boolean(input.featureOverrides[def.key]);
      }
    }

    if (!canUsePrismaForPlans()) {
      const { authRepository } = await import("@/server/auth/auth-repository");
      await authRepository.updateSchoolRecord(input.schoolId, {
        ...(normalizedTier ? { plan: normalizedTier } : {}),
        ...(input.planCode !== undefined
          ? { planCode: input.planCode ? normalizePlanCode(input.planCode) : null }
          : {}),
        ...(input.maxStudentsLimit !== undefined ? { maxStudentsLimit: input.maxStudentsLimit } : {}),
        ...(input.maxStaffLimit !== undefined ? { maxStaffLimit: input.maxStaffLimit } : {}),
        ...(input.maxTeachersLimit !== undefined ? { maxTeachersLimit: input.maxTeachersLimit } : {}),
        ...(input.maxBranchesLimit !== undefined ? { maxBranchesLimit: input.maxBranchesLimit } : {}),
        ...(input.maxStorageMb !== undefined ? { maxStorageMb: input.maxStorageMb } : {}),
        featureOverrides: normalizedOverrides,
        enabledModules: normalizedOverrides,
      });
      return;
    }

    await ensureSeededPlansInDb();
    await runPlanTx("admin", async (tx) => {
      const school = await tx.school.findUnique({ where: { id: input.schoolId } });
      if (!school) throw new NotFoundError("School");

      await tx.school.update({
        where: { id: input.schoolId },
        data: {
          ...(normalizedTier ? { plan: normalizedTier } : {}),
          ...(input.planCode !== undefined
            ? { planCode: input.planCode ? normalizePlanCode(input.planCode) : null }
            : {}),
          ...(input.maxStudentsLimit !== undefined ? { maxStudentsLimit: input.maxStudentsLimit } : {}),
          ...(input.maxStaffLimit !== undefined ? { maxStaffLimit: input.maxStaffLimit } : {}),
          ...(input.maxTeachersLimit !== undefined ? { maxTeachersLimit: input.maxTeachersLimit } : {}),
          ...(input.maxBranchesLimit !== undefined ? { maxBranchesLimit: input.maxBranchesLimit } : {}),
          ...(input.maxStorageMb !== undefined ? { maxStorageMb: input.maxStorageMb } : {}),
          featureOverrides: normalizedOverrides,
          enabledModules: normalizedOverrides,
        },
      });

      for (const [moduleKey, enabled] of Object.entries(normalizedOverrides)) {
        await tx.schoolFeatureEntitlement.upsert({
          where: {
            schoolId_moduleKey: {
              schoolId: input.schoolId,
              moduleKey,
            },
          },
          update: {
            enabled,
            notes: input.notes?.trim() || null,
            updatedByAdminId: input.adminId || null,
          },
          create: {
            schoolId: input.schoolId,
            moduleKey,
            enabled,
            notes: input.notes?.trim() || null,
            updatedByAdminId: input.adminId || null,
          },
        });
      }
    });
  },
};
