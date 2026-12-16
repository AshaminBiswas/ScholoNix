import "server-only";
import { randomUUID } from "crypto";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import { authRepository } from "@/server/auth/auth-repository";
import {
  singleFlightCache,
  tenantCache,
  withCacheTtlJitter,
} from "@/server/integrations/redis";
import type {
  AddonCatalogRecord,
  AddonType,
  BillingWebhookEventRecord,
  SchoolAddonRecord,
  TenantUsageCounterRecord,
} from "@/modules/platform/billing-lifecycle-types";

interface InMemoryBillingLifecycleStore {
  addons: Record<string, AddonCatalogRecord>;
  schoolAddons: Record<string, SchoolAddonRecord[]>;
  usageCounters: Record<string, TenantUsageCounterRecord[]>;
  webhookEvents: Record<string, BillingWebhookEventRecord>;
}

const SEEDED_ADDONS: AddonCatalogRecord[] = [
  {
    id: "addon-extra-students-250",
    code: "EXTRA_STUDENTS_250",
    name: "+250 Student Capacity",
    description: "Increases tenant student capacity by 250 students per unit.",
    addonType: "QUOTA",
    targetKey: "maxStudents",
    quotaDelta: 250,
    monthlyPricePaise: 99900,
    annualPricePaise: 999000,
    currency: "INR",
    isActive: true,
  },
  {
    id: "addon-extra-storage-10gb",
    code: "EXTRA_STORAGE_10GB",
    name: "+10 GB Document Storage",
    description: "Adds 10,240 MB of tenant document & report storage per unit.",
    addonType: "QUOTA",
    targetKey: "maxStorageMb",
    quotaDelta: 10240,
    monthlyPricePaise: 49900,
    annualPricePaise: 499000,
    currency: "INR",
    isActive: true,
  },
  {
    id: "addon-live-gps",
    code: "LIVE_GPS_ADDON",
    name: "Live Bus GPS Add-on",
    description: "Unlocks real-time driver GPS streaming & parent live map on lower plans.",
    addonType: "FEATURE",
    targetKey: "transportLiveGps",
    quotaDelta: 0,
    monthlyPricePaise: 149900,
    annualPricePaise: 1499000,
    currency: "INR",
    isActive: true,
  },
  {
    id: "addon-extra-sms-pack",
    code: "EXTRA_SMS_PACK",
    name: "5,000 SMS & WhatsApp Pack",
    description: "Adds 5,000 monthly transactional SMS/WhatsApp message credits.",
    addonType: "QUOTA",
    targetKey: "smsCredits",
    quotaDelta: 5000,
    monthlyPricePaise: 75000,
    annualPricePaise: 750000,
    currency: "INR",
    isActive: true,
  },
];

const globalForBilling = globalThis as unknown as {
  __scholonixBillingLifecycleStore?: InMemoryBillingLifecycleStore;
  __scholonixBillingTablesReady?: { ready: boolean; checkedAtMs: number };
};

const SCHOOL_ADDONS_CACHE_KEY = "billing:school_addons:v1";

function getMemoryStore(): InMemoryBillingLifecycleStore {
  if (!globalForBilling.__scholonixBillingLifecycleStore) {
    const addons: Record<string, AddonCatalogRecord> = {};
    for (const item of SEEDED_ADDONS) {
      addons[item.code] = { ...item };
    }
    globalForBilling.__scholonixBillingLifecycleStore = {
      addons,
      schoolAddons: {},
      usageCounters: {},
      webhookEvents: {},
    };
  }
  return globalForBilling.__scholonixBillingLifecycleStore;
}

async function canUseBillingTables(): Promise<boolean> {
  if (process.env.NODE_ENV === "test" || !hasConfiguredDatabaseUrl()) {
    return false;
  }
  const cached = globalForBilling.__scholonixBillingTablesReady;
  if (cached && Date.now() - cached.checkedAtMs < 60_000) {
    return cached.ready;
  }
  try {
    const rows = await db.$queryRaw<Array<{ exists: boolean }>>`
      SELECT (to_regclass('public.addons') IS NOT NULL
        AND to_regclass('public.school_addons') IS NOT NULL
        AND to_regclass('public.tenant_usage_counters') IS NOT NULL
        AND to_regclass('public.billing_webhook_events') IS NOT NULL) AS exists
    `;
    const ready = Boolean(rows[0]?.exists);
    globalForBilling.__scholonixBillingTablesReady = { ready, checkedAtMs: Date.now() };
    return ready;
  } catch {
    return false;
  }
}

export const billingLifecycleRepository = {
  async listAddons(): Promise<AddonCatalogRecord[]> {
    if (await canUseBillingTables()) {
      const rows = await db.addon.findMany({
        where: { isActive: true },
        orderBy: { code: "asc" },
      });
      if (rows.length > 0) {
        return rows.map((r) => ({
          id: r.id,
          code: r.code,
          name: r.name,
          description: r.description,
          addonType: r.addonType as AddonType,
          targetKey: r.targetKey,
          quotaDelta: r.quotaDelta,
          monthlyPricePaise: r.monthlyPricePaise,
          annualPricePaise: r.annualPricePaise,
          currency: r.currency,
          isActive: r.isActive,
        }));
      }
    }
    return Object.values(getMemoryStore().addons).filter((a) => a.isActive);
  },

  async findAddonByCode(code: string): Promise<AddonCatalogRecord | null> {
    const cleanCode = code.trim().toUpperCase();
    if (await canUseBillingTables()) {
      const row = await db.addon.findUnique({ where: { code: cleanCode } });
      if (row) {
        return {
          id: row.id,
          code: row.code,
          name: row.name,
          description: row.description,
          addonType: row.addonType as AddonType,
          targetKey: row.targetKey,
          quotaDelta: row.quotaDelta,
          monthlyPricePaise: row.monthlyPricePaise,
          annualPricePaise: row.annualPricePaise,
          currency: row.currency,
          isActive: row.isActive,
        };
      }
    }
    return getMemoryStore().addons[cleanCode] ?? null;
  },

  async upsertAddon(input: Omit<AddonCatalogRecord, "id">): Promise<AddonCatalogRecord> {
    const cleanCode = input.code.trim().toUpperCase();
    if (await canUseBillingTables()) {
      const row = await db.addon.upsert({
        where: { code: cleanCode },
        create: {
          code: cleanCode,
          name: input.name,
          description: input.description,
          addonType: input.addonType,
          targetKey: input.targetKey,
          quotaDelta: input.quotaDelta,
          monthlyPricePaise: input.monthlyPricePaise,
          annualPricePaise: input.annualPricePaise,
          currency: input.currency,
          isActive: input.isActive,
        },
        update: {
          name: input.name,
          description: input.description,
          addonType: input.addonType,
          targetKey: input.targetKey,
          quotaDelta: input.quotaDelta,
          monthlyPricePaise: input.monthlyPricePaise,
          annualPricePaise: input.annualPricePaise,
          currency: input.currency,
          isActive: input.isActive,
        },
      });
      return {
        id: row.id,
        code: row.code,
        name: row.name,
        description: row.description,
        addonType: row.addonType as AddonType,
        targetKey: row.targetKey,
        quotaDelta: row.quotaDelta,
        monthlyPricePaise: row.monthlyPricePaise,
        annualPricePaise: row.annualPricePaise,
        currency: row.currency,
        isActive: row.isActive,
      };
    }

    const store = getMemoryStore();
    const existing = store.addons[cleanCode];
    const record: AddonCatalogRecord = {
      id: existing?.id ?? randomUUID(),
      ...input,
      code: cleanCode,
    };
    store.addons[cleanCode] = record;
    return record;
  },

  async listSchoolAddons(schoolId: string): Promise<SchoolAddonRecord[]> {
    if (await canUseBillingTables()) {
      const cached = await tenantCache.get<SchoolAddonRecord[]>(schoolId, SCHOOL_ADDONS_CACHE_KEY);
      if (Array.isArray(cached)) {
        return cached;
      }
      return singleFlightCache(`school_addons:${schoolId}`, async () => {
        const rows = await db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
          return tx.schoolAddon.findMany({
            where: { schoolId },
            include: { addon: true },
            orderBy: { activatedAt: "desc" },
          });
        });
        const mapped = rows.map((r) => ({
          id: r.id,
          schoolId: r.schoolId,
          addonId: r.addonId,
          addonCode: r.addon.code,
          addonName: r.addon.name,
          addonType: r.addon.addonType as AddonType,
          targetKey: r.addon.targetKey,
          quotaDelta: r.addon.quotaDelta,
          quantity: r.quantity,
          status: r.status as SchoolAddonRecord["status"],
          activatedAt: r.activatedAt.toISOString(),
          expiresAt: r.expiresAt ? r.expiresAt.toISOString() : null,
          invoiceId: r.invoiceId,
        }));
        await tenantCache
          .set(schoolId, SCHOOL_ADDONS_CACHE_KEY, mapped, withCacheTtlJitter(60))
          .catch(() => {});
        return mapped;
      });
    }

    return [...(getMemoryStore().schoolAddons[schoolId] ?? [])];
  },

  async assignSchoolAddon(
    schoolId: string,
    addon: AddonCatalogRecord,
    params: { quantity: number; expiresAt?: string | null; invoiceId?: string | null },
  ): Promise<SchoolAddonRecord> {
    const nowIso = new Date().toISOString();
    if (await canUseBillingTables()) {
      const row = await db.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
        return tx.schoolAddon.upsert({
          where: { schoolId_addonId: { schoolId, addonId: addon.id } },
          create: {
            schoolId,
            addonId: addon.id,
            quantity: params.quantity,
            status: "ACTIVE",
            expiresAt: params.expiresAt ? new Date(params.expiresAt) : null,
            invoiceId: params.invoiceId ?? null,
          },
          update: {
            quantity: params.quantity,
            status: "ACTIVE",
            expiresAt: params.expiresAt ? new Date(params.expiresAt) : null,
            invoiceId: params.invoiceId ?? null,
          },
          include: { addon: true },
        });
      });
      await tenantCache.del(schoolId, SCHOOL_ADDONS_CACHE_KEY).catch(() => {});
      return {
        id: row.id,
        schoolId: row.schoolId,
        addonId: row.addonId,
        addonCode: row.addon.code,
        addonName: row.addon.name,
        addonType: row.addon.addonType as AddonType,
        targetKey: row.addon.targetKey,
        quotaDelta: row.addon.quotaDelta,
        quantity: row.quantity,
        status: row.status as SchoolAddonRecord["status"],
        activatedAt: row.activatedAt.toISOString(),
        expiresAt: row.expiresAt ? row.expiresAt.toISOString() : null,
        invoiceId: row.invoiceId,
      };
    }

    const store = getMemoryStore();
    const list = store.schoolAddons[schoolId] ?? [];
    const existingIdx = list.findIndex((item) => item.addonCode === addon.code);
    const record: SchoolAddonRecord = {
      id: existingIdx >= 0 ? list[existingIdx]!.id : randomUUID(),
      schoolId,
      addonId: addon.id,
      addonCode: addon.code,
      addonName: addon.name,
      addonType: addon.addonType,
      targetKey: addon.targetKey,
      quotaDelta: addon.quotaDelta,
      quantity: params.quantity,
      status: "ACTIVE",
      activatedAt: existingIdx >= 0 ? list[existingIdx]!.activatedAt : nowIso,
      expiresAt: params.expiresAt ?? null,
      invoiceId: params.invoiceId ?? null,
    };
    if (existingIdx >= 0) {
      list[existingIdx] = record;
    } else {
      list.unshift(record);
    }
    store.schoolAddons[schoolId] = list;
    return record;
  },

  async listUsageCounters(schoolId: string): Promise<TenantUsageCounterRecord[]> {
    if (await canUseBillingTables()) {
      const rows = await db.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
        return tx.tenantUsageCounter.findMany({
          where: { schoolId },
          orderBy: [{ metricKey: "asc" }, { periodKey: "desc" }],
        });
      });
      return rows.map((r) => ({
        id: r.id,
        schoolId: r.schoolId,
        metricKey: r.metricKey,
        periodKey: r.periodKey,
        currentValue: r.currentValue,
        softLimit: r.softLimit,
        hardLimit: r.hardLimit,
        lastSyncedAt: r.lastSyncedAt.toISOString(),
      }));
    }
    return [...(getMemoryStore().usageCounters[schoolId] ?? [])];
  },

  async upsertUsageCounter(
    schoolId: string,
    input: {
      metricKey: string;
      periodKey: string;
      currentValue: number;
      softLimit?: number | null;
      hardLimit?: number | null;
    },
  ): Promise<TenantUsageCounterRecord> {
    const now = new Date();
    if (await canUseBillingTables()) {
      const row = await db.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
        return tx.tenantUsageCounter.upsert({
          where: {
            schoolId_metricKey_periodKey: {
              schoolId,
              metricKey: input.metricKey,
              periodKey: input.periodKey,
            },
          },
          create: {
            schoolId,
            metricKey: input.metricKey,
            periodKey: input.periodKey,
            currentValue: input.currentValue,
            softLimit: input.softLimit ?? null,
            hardLimit: input.hardLimit ?? null,
            lastSyncedAt: now,
          },
          update: {
            currentValue: input.currentValue,
            ...(input.softLimit !== undefined ? { softLimit: input.softLimit } : {}),
            ...(input.hardLimit !== undefined ? { hardLimit: input.hardLimit } : {}),
            lastSyncedAt: now,
          },
        });
      });
      return {
        id: row.id,
        schoolId: row.schoolId,
        metricKey: row.metricKey,
        periodKey: row.periodKey,
        currentValue: row.currentValue,
        softLimit: row.softLimit,
        hardLimit: row.hardLimit,
        lastSyncedAt: row.lastSyncedAt.toISOString(),
      };
    }

    const store = getMemoryStore();
    const list = store.usageCounters[schoolId] ?? [];
    const idx = list.findIndex(
      (c) => c.metricKey === input.metricKey && c.periodKey === input.periodKey,
    );
    const record: TenantUsageCounterRecord = {
      id: idx >= 0 ? list[idx]!.id : randomUUID(),
      schoolId,
      metricKey: input.metricKey,
      periodKey: input.periodKey,
      currentValue: input.currentValue,
      softLimit: input.softLimit ?? (idx >= 0 ? list[idx]!.softLimit : null),
      hardLimit: input.hardLimit ?? (idx >= 0 ? list[idx]!.hardLimit : null),
      lastSyncedAt: now.toISOString(),
    };
    if (idx >= 0) list[idx] = record;
    else list.push(record);
    store.usageCounters[schoolId] = list;
    return record;
  },

  async findWebhookEvent(
    provider: "RAZORPAY" | "STRIPE" | "UPIPAY",
    providerEventId: string,
  ): Promise<BillingWebhookEventRecord | null> {
    if (await canUseBillingTables()) {
      const row = await db.billingWebhookEvent.findUnique({
        where: { provider_providerEventId: { provider, providerEventId } },
      });
      if (!row) return null;
      return {
        id: row.id,
        provider: row.provider as "RAZORPAY" | "STRIPE",
        providerEventId: row.providerEventId,
        eventType: row.eventType,
        schoolId: row.schoolId,
        invoiceId: row.invoiceId,
        signatureValid: row.signatureValid,
        processingStatus: row.processingStatus as BillingWebhookEventRecord["processingStatus"],
        amountPaise: row.amountPaise,
        currency: row.currency,
        errorMessage: row.errorMessage,
        processedAt: row.processedAt.toISOString(),
      };
    }

    return getMemoryStore().webhookEvents[`${provider}:${providerEventId}`] ?? null;
  },

  async recordWebhookEvent(
    input: Omit<BillingWebhookEventRecord, "id" | "processedAt"> & {
      payloadJson?: Record<string, unknown>;
    },
  ): Promise<BillingWebhookEventRecord> {
    const now = new Date();
    if (await canUseBillingTables()) {
      const row = await db.billingWebhookEvent.upsert({
        where: {
          provider_providerEventId: {
            provider: input.provider,
            providerEventId: input.providerEventId,
          },
        },
        create: {
          provider: input.provider,
          providerEventId: input.providerEventId,
          eventType: input.eventType,
          schoolId: input.schoolId,
          invoiceId: input.invoiceId,
          signatureValid: input.signatureValid,
          processingStatus: input.processingStatus,
          amountPaise: input.amountPaise,
          currency: input.currency,
          payloadJson: (input.payloadJson ?? {}) as never,
          errorMessage: input.errorMessage,
          processedAt: now,
        },
        update: {
          processingStatus: input.processingStatus,
          errorMessage: input.errorMessage,
        },
      });
      return {
        id: row.id,
        provider: row.provider as "RAZORPAY" | "STRIPE",
        providerEventId: row.providerEventId,
        eventType: row.eventType,
        schoolId: row.schoolId,
        invoiceId: row.invoiceId,
        signatureValid: row.signatureValid,
        processingStatus: row.processingStatus as BillingWebhookEventRecord["processingStatus"],
        amountPaise: row.amountPaise,
        currency: row.currency,
        errorMessage: row.errorMessage,
        processedAt: row.processedAt.toISOString(),
      };
    }

    const key = `${input.provider}:${input.providerEventId}`;
    const store = getMemoryStore();
    const record: BillingWebhookEventRecord = {
      id: store.webhookEvents[key]?.id ?? randomUUID(),
      provider: input.provider,
      providerEventId: input.providerEventId,
      eventType: input.eventType,
      schoolId: input.schoolId,
      invoiceId: input.invoiceId,
      signatureValid: input.signatureValid,
      processingStatus: input.processingStatus,
      amountPaise: input.amountPaise,
      currency: input.currency,
      errorMessage: input.errorMessage,
      processedAt: now.toISOString(),
    };
    store.webhookEvents[key] = record;
    return record;
  },

  async listSchoolsForLifecycleSweep() {
    return authRepository.listSchoolsForLifecycle();
  },

  async updateSchoolLifecycleState(
    schoolId: string,
    patch: {
      status?: string;
      subscriptionStatus?: string;
      gracePeriodEndsAt?: Date | string | null;
      trialEndsAt?: Date | string | null;
      suspendedReason?: string | null;
    },
  ) {
    return authRepository.updateSchoolLifecycle(schoolId, patch);
  },
};
