import "server-only";
import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import type {
  PlatformCouponDiscountType,
  PlatformCouponRecord,
  PlatformPlanRecord,
  PlatformPlanSettingsRecord,
  SaaSBillingCycleValue,
  SaaSPlanValue,
} from "@/modules/platform/types";

const PLAN_TX_OPTIONS = {
  maxWait: 10_000,
  timeout: 20_000,
};

function defaultSeedPlans(nowIso = new Date().toISOString()): PlatformPlanRecord[] {
  return [
    {
      id: "10000000-0000-4000-8000-000000000001",
      code: "starter",
      name: "Starter",
      tagline: "Ideal for small schools getting started with digital school management.",
      basePlanTier: "STARTER",
      monthlyPaise: 199_900,
      yearlyPaise: 1_918_800,
      isCustomPricing: false,
      customPriceLabel: null,
      maxStudents: 500,
      maxStaff: 50,
      badgeText: null,
      isMostPopular: false,
      isActive: true,
      showOnWebsite: true,
      sortOrder: 1,
      features: [
        "Up to 500 Students",
        "Core School Modules",
        "Online Fee Collection",
        "Reports & Analytics",
        "Email Support",
      ],
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: "10000000-0000-4000-8000-000000000002",
      code: "professional",
      name: "Professional",
      tagline: "Perfect for growing schools with advanced needs and more users.",
      basePlanTier: "PROFESSIONAL",
      monthlyPaise: 399_900,
      yearlyPaise: 3_838_800,
      isCustomPricing: false,
      customPriceLabel: null,
      maxStudents: 2500,
      maxStaff: 250,
      badgeText: "Most Popular",
      isMostPopular: true,
      isActive: true,
      showOnWebsite: true,
      sortOrder: 2,
      features: [
        "Up to 2,500 Students",
        "All Starter Features",
        "Advanced Academics & Exams",
        "Parent & Student Portal",
        "Priority Support",
      ],
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: "10000000-0000-4000-8000-000000000003",
      code: "enterprise",
      name: "Enterprise",
      tagline: "Best for large schools or school groups with multi-branch requirements.",
      basePlanTier: "ENTERPRISE",
      monthlyPaise: 799_900,
      yearlyPaise: 7_678_800,
      isCustomPricing: false,
      customPriceLabel: null,
      maxStudents: 25000,
      maxStaff: 2500,
      badgeText: null,
      isMostPopular: false,
      isActive: true,
      showOnWebsite: true,
      sortOrder: 3,
      features: [
        "Unlimited Students",
        "All Professional Features",
        "Multi-Branch / Multi-School",
        "Advanced Reports & Integrations",
        "Dedicated Account Manager",
      ],
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];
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
    updatedAt: nowIso,
  };
}

const globalForPlans = globalThis as unknown as {
  __platformPlansMem?: PlatformPlanRecord[];
  __platformCouponsMem?: PlatformCouponRecord[];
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

function getMemSettings(): PlatformPlanSettingsRecord {
  if (!globalForPlans.__platformPlanSettingsMem) {
    globalForPlans.__platformPlanSettingsMem = defaultSeedSettings();
  }
  return globalForPlans.__platformPlanSettingsMem;
}

export function resetPlatformPlansMemoryForTests(): void {
  globalForPlans.__platformPlansMem = defaultSeedPlans();
  globalForPlans.__platformCouponsMem = [];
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
  basePlanTier: SaaSPlanValue;
  monthlyPaise: number;
  yearlyPaise: number;
  isCustomPricing: boolean;
  customPriceLabel: string | null;
  maxStudents: number;
  maxStaff: number;
  badgeText: string | null;
  isMostPopular: boolean;
  isActive: boolean;
  showOnWebsite: boolean;
  sortOrder: number;
  features: Prisma.JsonValue;
  createdAt: Date;
  updatedAt: Date;
}): PlatformPlanRecord {
  const feats = Array.isArray(row.features)
    ? row.features.map((item) => String(item)).filter(Boolean)
    : [];
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    tagline: row.tagline,
    basePlanTier: row.basePlanTier,
    monthlyPaise: row.monthlyPaise,
    yearlyPaise: row.yearlyPaise,
    isCustomPricing: row.isCustomPricing,
    customPriceLabel: row.customPriceLabel ?? null,
    maxStudents: row.maxStudents,
    maxStaff: row.maxStaff,
    badgeText: row.badgeText ?? null,
    isMostPopular: row.isMostPopular,
    isActive: row.isActive,
    showOnWebsite: row.showOnWebsite,
    sortOrder: row.sortOrder,
    features: feats,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapCouponRow(row: {
  id: string;
  code: string;
  title: string;
  discountType: string;
  discountValue: number;
  applicablePlanCodes: Prisma.JsonValue;
  maxRedemptions: number | null;
  redemptionsCount: number;
  expiresAt: Date | null;
  isActive: boolean;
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
    discountType: (row.discountType === "FLAT_PAISE"
      ? "FLAT_PAISE"
      : "PERCENT") as PlatformCouponDiscountType,
    discountValue: row.discountValue,
    applicablePlanCodes: codes,
    maxRedemptions: row.maxRedemptions ?? null,
    redemptionsCount: row.redemptionsCount,
    expiresAt: row.expiresAt ? row.expiresAt.toISOString().slice(0, 10) : null,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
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
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function ensureSeededPlansInDb(): Promise<void> {
  await runPlanTx("admin", async (tx) => {
    const count = await tx.platformPlan.count();
    if (count === 0) {
      const seeds = defaultSeedPlans();
      await tx.platformPlan.createMany({
        data: seeds.map((p) => ({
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
          badgeText: p.badgeText,
          isMostPopular: p.isMostPopular,
          isActive: p.isActive,
          showOnWebsite: p.showOnWebsite,
          sortOrder: p.sortOrder,
          features: p.features,
        })),
        skipDuplicates: true,
      });
    }

    await tx.platformPlanSettings.upsert({
      where: { id: "default" },
      update: {},
      create: {
        id: "default",
        defaultTrialDays: 14,
        yearlyDiscountPercent: 20,
        currencyCode: "INR",
        currencySymbol: "₹",
        gstTaxPercent: 18,
        showPricingOnWebsite: true,
        allowTrialWithoutCard: true,
      },
    });
  });
}

export const platformPlansService = {
  async listPlans(options?: { includeInactive?: boolean }): Promise<PlatformPlanRecord[]> {
    const includeInactive = options?.includeInactive ?? true;
    if (!canUsePrismaForPlans()) {
      const list = [...getMemPlans()].sort((a, b) => a.sortOrder - b.sortOrder);
      return includeInactive ? list : list.filter((p) => p.isActive);
    }

    try {
      await ensureSeededPlansInDb();
      const rows = await runPlanTx("admin", (tx) =>
        tx.platformPlan.findMany({
          where: includeInactive ? undefined : { isActive: true },
          orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        }),
      );
      return rows.map(mapPlanRow);
    } catch {
      const list = [...getMemPlans()].sort((a, b) => a.sortOrder - b.sortOrder);
      return includeInactive ? list : list.filter((p) => p.isActive);
    }
  },

  async listPublicPlansAndSettings(): Promise<{
    plans: PlatformPlanRecord[];
    settings: PlatformPlanSettingsRecord;
  }> {
    if (!canUsePrismaForPlans()) {
      const settings = getMemSettings();
      const plans = [...getMemPlans()]
        .filter((p) => p.isActive && p.showOnWebsite)
        .sort((a, b) => a.sortOrder - b.sortOrder);
      return { plans, settings };
    }

    try {
      await ensureSeededPlansInDb();
      const [rows, settingsRow] = await runPlanTx("public", (tx) =>
        Promise.all([
          tx.platformPlan.findMany({
            where: { isActive: true, showOnWebsite: true },
            orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
          }),
          tx.platformPlanSettings.findUnique({ where: { id: "default" } }),
        ]),
      );
      return {
        plans: rows.map(mapPlanRow),
        settings: settingsRow ? mapSettingsRow(settingsRow) : defaultSeedSettings(),
      };
    } catch {
      return {
        plans: defaultSeedPlans(),
        settings: defaultSeedSettings(),
      };
    }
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
    badgeText?: string | null;
    isMostPopular: boolean;
    isActive: boolean;
    showOnWebsite: boolean;
    sortOrder: number;
    features: string[];
  }): Promise<PlatformPlanRecord> {
    const code = input.code.trim().toLowerCase();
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
        basePlanTier: input.basePlanTier,
        monthlyPaise,
        yearlyPaise,
        isCustomPricing: input.isCustomPricing,
        customPriceLabel: input.customPriceLabel?.trim() || null,
        maxStudents: input.maxStudents,
        maxStaff: input.maxStaff,
        badgeText: input.badgeText?.trim() || (input.isMostPopular ? "Most Popular" : null),
        isMostPopular: input.isMostPopular,
        isActive: input.isActive,
        showOnWebsite: input.showOnWebsite,
        sortOrder: input.sortOrder,
        features: input.features,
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
          basePlanTier: input.basePlanTier,
          monthlyPaise,
          yearlyPaise,
          isCustomPricing: input.isCustomPricing,
          customPriceLabel: input.customPriceLabel?.trim() || null,
          maxStudents: input.maxStudents,
          maxStaff: input.maxStaff,
          badgeText: input.badgeText?.trim() || (input.isMostPopular ? "Most Popular" : null),
          isMostPopular: input.isMostPopular,
          isActive: input.isActive,
          showOnWebsite: input.showOnWebsite,
          sortOrder: input.sortOrder,
          features: input.features,
        },
      });
    });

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
    badgeText?: string | null;
    isMostPopular?: boolean;
    isActive?: boolean;
    showOnWebsite?: boolean;
    sortOrder?: number;
    features?: string[];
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
      const nextCustom = input.isCustomPricing ?? current.isCustomPricing;
      const updated: PlatformPlanRecord = {
        ...current,
        name: input.name ? input.name.trim() : current.name,
        tagline: input.tagline ? input.tagline.trim() : current.tagline,
        basePlanTier: input.basePlanTier ?? current.basePlanTier,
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
        badgeText:
          input.badgeText === undefined ? current.badgeText : input.badgeText?.trim() || null,
        isMostPopular: input.isMostPopular ?? current.isMostPopular,
        isActive: input.isActive ?? current.isActive,
        showOnWebsite: input.showOnWebsite ?? current.showOnWebsite,
        sortOrder: input.sortOrder ?? current.sortOrder,
        features: input.features ?? current.features,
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
      const nextCustom = input.isCustomPricing ?? existing.isCustomPricing;
      const data: Prisma.PlatformPlanUpdateInput = {};
      if (input.name !== undefined) data.name = input.name.trim();
      if (input.tagline !== undefined) data.tagline = input.tagline.trim();
      if (input.basePlanTier !== undefined) data.basePlanTier = input.basePlanTier;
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
      if (input.badgeText !== undefined) data.badgeText = input.badgeText?.trim() || null;
      if (input.isMostPopular !== undefined) data.isMostPopular = input.isMostPopular;
      if (input.isActive !== undefined) data.isActive = input.isActive;
      if (input.showOnWebsite !== undefined) data.showOnWebsite = input.showOnWebsite;
      if (input.sortOrder !== undefined) data.sortOrder = input.sortOrder;
      if (input.features !== undefined) data.features = input.features;

      return tx.platformPlan.update({ where: { id: input.id }, data });
    });

    return mapPlanRow(row);
  },

  async deletePlan(id: string): Promise<void> {
    if (!canUsePrismaForPlans()) {
      const list = getMemPlans();
      const idx = list.findIndex((p) => p.id === id);
      if (idx === -1) throw new NotFoundError("Subscription Plan");
      if (["starter", "professional", "enterprise"].includes(list[idx]!.code)) {
        throw new ValidationError(
          "Core Starter, Professional, and Enterprise tiers cannot be deleted; mark inactive instead.",
        );
      }
      list.splice(idx, 1);
      return;
    }

    await runPlanTx("admin", async (tx) => {
      const existing = await tx.platformPlan.findUnique({ where: { id } });
      if (!existing) throw new NotFoundError("Subscription Plan");
      if (["starter", "professional", "enterprise"].includes(existing.code)) {
        throw new ValidationError(
          "Core Starter, Professional, and Enterprise tiers cannot be deleted; mark inactive instead.",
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
    discountType: PlatformCouponDiscountType;
    discountValue: number;
    applicablePlanCodes: string[];
    maxRedemptions?: number | null;
    expiresAt?: string | null;
    isActive: boolean;
  }): Promise<PlatformCouponRecord> {
    const code = input.code.trim().toUpperCase();
    if (input.discountType === "PERCENT" && input.discountValue > 90) {
      throw new ValidationError("Percentage discount cannot exceed 90%.");
    }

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
        discountType: input.discountType,
        discountValue: input.discountValue,
        applicablePlanCodes: input.applicablePlanCodes,
        maxRedemptions: input.maxRedemptions ?? null,
        redemptionsCount: 0,
        expiresAt: input.expiresAt?.trim() || null,
        isActive: input.isActive,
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
          discountType: input.discountType,
          discountValue: input.discountValue,
          applicablePlanCodes: input.applicablePlanCodes,
          maxRedemptions: input.maxRedemptions ?? null,
          expiresAt: input.expiresAt?.trim() ? new Date(input.expiresAt.trim()) : null,
          isActive: input.isActive,
        },
      });
    });

    return mapCouponRow(row);
  },

  async updateCoupon(input: {
    id: string;
    title?: string;
    discountType?: PlatformCouponDiscountType;
    discountValue?: number;
    applicablePlanCodes?: string[];
    maxRedemptions?: number | null;
    expiresAt?: string | null;
    isActive?: boolean;
  }): Promise<PlatformCouponRecord> {
    if (!canUsePrismaForPlans()) {
      const list = getMemCoupons();
      const idx = list.findIndex((c) => c.id === input.id);
      if (idx === -1) throw new NotFoundError("Coupon");
      const current = list[idx]!;
      const updated: PlatformCouponRecord = {
        ...current,
        title: input.title ? input.title.trim() : current.title,
        discountType: input.discountType ?? current.discountType,
        discountValue: input.discountValue ?? current.discountValue,
        applicablePlanCodes: input.applicablePlanCodes ?? current.applicablePlanCodes,
        maxRedemptions:
          input.maxRedemptions === undefined ? current.maxRedemptions : input.maxRedemptions,
        expiresAt:
          input.expiresAt === undefined ? current.expiresAt : input.expiresAt?.trim() || null,
        isActive: input.isActive ?? current.isActive,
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
      if (input.discountType !== undefined) data.discountType = input.discountType;
      if (input.discountValue !== undefined) data.discountValue = input.discountValue;
      if (input.applicablePlanCodes !== undefined) {
        data.applicablePlanCodes = input.applicablePlanCodes;
      }
      if (input.maxRedemptions !== undefined) data.maxRedemptions = input.maxRedemptions;
      if (input.expiresAt !== undefined) {
        data.expiresAt = input.expiresAt?.trim() ? new Date(input.expiresAt.trim()) : null;
      }
      if (input.isActive !== undefined) data.isActive = input.isActive;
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
    couponCode: string;
    title: string;
    discountType: PlatformCouponDiscountType;
    discountValue: number;
    baseAmountPaise: number;
    discountPaise: number;
    finalAmountPaise: number;
  }> {
    const cleanCode = params.code.trim().toUpperCase();
    const cleanPlan = params.planCode.trim().toLowerCase();
    if (!cleanCode) throw new ValidationError("Enter a coupon code.");

    const { plans } = await this.listPublicPlansAndSettings();
    const targetPlan = plans.find((p) => p.code.toLowerCase() === cleanPlan);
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
    if (coupon.expiresAt && new Date(coupon.expiresAt).getTime() < Date.now() - 86_400_000) {
      throw new ValidationError("This coupon code has expired.");
    }
    if (coupon.maxRedemptions !== null && coupon.redemptionsCount >= coupon.maxRedemptions) {
      throw new ValidationError("Coupon redemption limit reached.");
    }
    if (
      coupon.applicablePlanCodes.length > 0 &&
      !coupon.applicablePlanCodes.some((p) => p.toLowerCase() === cleanPlan)
    ) {
      throw new ValidationError("This coupon does not apply to the selected plan.");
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
      couponCode: coupon.code,
      title: coupon.title,
      discountType: coupon.discountType,
      discountValue: coupon.discountValue,
      baseAmountPaise,
      discountPaise,
      finalAmountPaise,
    };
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
        updatedAt: new Date().toISOString(),
      };
      globalForPlans.__platformPlanSettingsMem = updated;
      return updated;
    }

    await ensureSeededPlansInDb();
    const row = await runPlanTx("admin", (tx) =>
      tx.platformPlanSettings.update({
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
        },
      }),
    );

    return mapSettingsRow(row);
  },
};
