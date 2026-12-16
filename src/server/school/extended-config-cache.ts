/* eslint-disable @typescript-eslint/no-explicit-any */
import "server-only";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import { singleFlightCache, tenantCache, withCacheTtlJitter } from "@/server/integrations/redis";

const EXTENDED_CONFIG_CACHE_KEY = "admission:extended_config:v1";
const EXTENDED_CONFIG_TTL_SECONDS = 15;

/**
 * Coalesces concurrent reads of a tenant's `admission_settings.extended_config` JSON row
 * across sub-module stores (transport, notices, resources, fees, exams, library, documents,
 * leaderboard, portal feed) into a single short-lived cached query.
 */
export async function readTenantExtendedConfig(
  schoolId: string,
): Promise<Record<string, unknown> | null> {
  if (process.env.NODE_ENV === "test" || !hasConfiguredDatabaseUrl()) {
    return null;
  }

  const cached = await tenantCache
    .get<Record<string, unknown>>(schoolId, EXTENDED_CONFIG_CACHE_KEY)
    .catch(() => null);
  if (cached && typeof cached === "object") {
    return cached;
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

    await tenantCache
      .set(
        schoolId,
        EXTENDED_CONFIG_CACHE_KEY,
        ext,
        withCacheTtlJitter(EXTENDED_CONFIG_TTL_SECONDS),
      )
      .catch(() => {});

    return ext;
  });
}

/**
 * Invalidates the cached extendedConfig snapshot for a school immediately after a mutation.
 */
export async function invalidateTenantExtendedConfig(schoolId: string): Promise<void> {
  await tenantCache.del(schoolId, EXTENDED_CONFIG_CACHE_KEY).catch(() => {});
}
