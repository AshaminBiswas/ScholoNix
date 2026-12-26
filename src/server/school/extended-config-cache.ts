/* eslint-disable @typescript-eslint/no-explicit-any */
import "server-only";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import { singleFlightCache } from "@/server/integrations/redis";

const EXTENDED_CONFIG_TTL_MS = 15_000;
const EXTENDED_CONFIG_MAX_ENTRIES = 500;

interface ExtendedConfigCacheEntry {
  value: Record<string, unknown>;
  expiresAtMs: number;
}

const globalForExtCfg = globalThis as unknown as {
  __scholonixExtendedConfigL1?: Map<string, ExtendedConfigCacheEntry>;
};

function getExtCfgStore(): Map<string, ExtendedConfigCacheEntry> {
  if (!globalForExtCfg.__scholonixExtendedConfigL1) {
    globalForExtCfg.__scholonixExtendedConfigL1 = new Map();
  }
  return globalForExtCfg.__scholonixExtendedConfigL1;
}

/**
 * Coalesces concurrent reads of a tenant's `admission_settings.extended_config` JSON row
 * across sub-module stores (transport, notices, resources, fees, exams, library, documents,
 * leaderboard, portal feed) inside a bounded per-instance L1 memory cache.
 *
 * Intentionally does NOT replicate this multi-module JSON blob into Upstash Redis every 15s,
 * preventing excessive HTTP Redis bandwidth consumption.
 */
export async function readTenantExtendedConfig(
  schoolId: string,
): Promise<Record<string, unknown> | null> {
  if (process.env.NODE_ENV === "test" || !hasConfiguredDatabaseUrl()) {
    return null;
  }

  const store = getExtCfgStore();
  const cached = store.get(schoolId);
  if (cached && cached.expiresAtMs > Date.now()) {
    return cached.value;
  }
  if (cached) {
    store.delete(schoolId);
  }

  return singleFlightCache(`extcfg:${schoolId}`, async () => {
    const ext = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
      const setting = await (tx as any).admissionSetting.findUnique({
        where: { schoolId },
        select: { extendedConfig: true },
      });
      return setting?.extendedConfig && typeof setting.extendedConfig === "object"
        ? (setting.extendedConfig as Record<string, unknown>)
        : {};
    });

    const now = Date.now();
    if (store.size >= EXTENDED_CONFIG_MAX_ENTRIES && !store.has(schoolId)) {
      for (const [k, entry] of store) {
        if (entry.expiresAtMs <= now) store.delete(k);
      }
      if (store.size >= EXTENDED_CONFIG_MAX_ENTRIES) {
        const oldest = store.keys().next().value;
        if (oldest) store.delete(oldest);
      }
    }
    store.set(schoolId, {
      value: ext,
      expiresAtMs: now + EXTENDED_CONFIG_TTL_MS,
    });

    return ext;
  });
}

/**
 * Invalidates the cached extendedConfig snapshot for a school immediately after a mutation.
 */
export async function invalidateTenantExtendedConfig(schoolId: string): Promise<void> {
  getExtCfgStore().delete(schoolId);
}
