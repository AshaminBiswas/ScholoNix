import "server-only";
import { createHash } from "crypto";
import type { Prisma, PrismaClient } from "@prisma/client";
import {
  createConfiguredPrismaClient,
  db,
  dbRead,
  hasDedicatedReadReplica,
} from "@/server/database/client";
import { isCloudflareWorkersRuntime } from "@/lib/runtime/cloudflare";
import { logger } from "@/lib/logger";
import { TenantNotFoundError } from "@/lib/errors";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TX_OPTIONS = { maxWait: 10_000, timeout: 25_000 } as const;

export interface ShardTopologySummary {
  sharded: boolean;
  shardCount: number;
  shardKeys: string[];
  dedicatedReadReplica: boolean;
}

const globalForShards = globalThis as unknown as {
  __scholonixShardClients?: Map<string, PrismaClient>;
};

function getShardClientPool(): Map<string, PrismaClient> {
  if (!globalForShards.__scholonixShardClients) {
    globalForShards.__scholonixShardClients = new Map<string, PrismaClient>();
  }
  return globalForShards.__scholonixShardClients;
}

export function parseShardUrlMap(raw?: string): Record<string, string> {
  const input = raw?.trim();
  if (!input) return {};

  if (input.startsWith("{")) {
    try {
      const parsed = JSON.parse(input) as Record<string, unknown>;
      const clean: Record<string, string> = {};
      for (const [key, val] of Object.entries(parsed)) {
        if (typeof val === "string" && val.trim().length > 0 && key.trim().length > 0) {
          clean[key.trim()] = val.trim();
        }
      }
      return clean;
    } catch {
      return {};
    }
  }

  const out: Record<string, string> = {};
  for (const part of input.split(",")) {
    const eqIdx = part.indexOf("=");
    if (eqIdx <= 0) continue;
    const key = part.slice(0, eqIdx).trim();
    const val = part.slice(eqIdx + 1).trim();
    if (key && val) out[key] = val;
  }
  return out;
}

export function parseShardOverrides(raw?: string): Record<string, string> {
  const input = raw?.trim();
  if (!input || !input.startsWith("{")) return {};
  try {
    const parsed = JSON.parse(input) as Record<string, unknown>;
    const clean: Record<string, string> = {};
    for (const [schoolId, shardKey] of Object.entries(parsed)) {
      if (typeof shardKey === "string" && shardKey.trim().length > 0) {
        clean[schoolId.trim().toLowerCase()] = shardKey.trim();
      }
    }
    return clean;
  } catch {
    return {};
  }
}

/**
 * Deterministic consistent-hashing shard resolver for 20,000+ school tenant pods.
 * Returns "primary" when single-cluster mode is active.
 */
export function resolveShardKeyForSchool(
  schoolId: string,
  shardUrlsRaw: string | undefined = process.env.DATABASE_SHARD_URLS,
  overridesRaw: string | undefined = process.env.DATABASE_SHARD_OVERRIDES,
): string {
  const shardMap = parseShardUrlMap(shardUrlsRaw);
  const shardKeys = Object.keys(shardMap).sort();
  if (shardKeys.length === 0) {
    return "primary";
  }

  const normalizedSchoolId = schoolId.trim().toLowerCase();
  const overrides = parseShardOverrides(overridesRaw);
  const pinned = overrides[normalizedSchoolId];
  if (pinned && shardMap[pinned]) {
    return pinned;
  }

  const digest = createHash("sha256").update(normalizedSchoolId).digest();
  const bucketVal = digest.readUInt32BE(0);
  return shardKeys[bucketVal % shardKeys.length] ?? "primary";
}

function getOrCreateShardClient(shardKey: string): PrismaClient {
  if (shardKey === "primary") {
    return db;
  }
  const shardMap = parseShardUrlMap(process.env.DATABASE_SHARD_URLS);
  const targetUrl = shardMap[shardKey];
  if (!targetUrl) {
    return db;
  }
  if (isCloudflareWorkersRuntime()) {
    return createConfiguredPrismaClient(targetUrl);
  }
  const pool = getShardClientPool();
  const existing = pool.get(shardKey);
  if (existing) {
    return existing;
  }
  const created = createConfiguredPrismaClient(targetUrl);
  pool.set(shardKey, created);
  return created;
}

export const tenantShardRouter = {
  resolveShardKey(schoolId: string): string {
    return resolveShardKeyForSchool(schoolId);
  },

  getClientForSchool(
    schoolId: string,
    options?: { access?: "read" | "write" },
  ): PrismaClient {
    const shardKey = this.resolveShardKey(schoolId);
    if (shardKey !== "primary") {
      return getOrCreateShardClient(shardKey);
    }
    return options?.access === "read" ? dbRead : db;
  },

  /**
   * Executes a tenant-scoped transaction on the resolved shard / read-replica.
   * For read-only operations using a separate read replica, automatically falls back
   * cleanly to the primary `db` if the replica encounters a transient error.
   */
  async runTenantTx<T>(
    schoolId: string,
    fn: (tx: Prisma.TransactionClient) => Promise<T>,
    options?: { access?: "read" | "write"; asPlatformAdmin?: boolean },
  ): Promise<T> {
    if (!UUID_REGEX.test(schoolId)) {
      throw new TenantNotFoundError("Invalid tenant school identifier.");
    }

    const access = options?.access ?? "write";
    const client = this.getClientForSchool(schoolId, { access });

    const runOn = (target: PrismaClient) =>
      target.$transaction(async (tx) => {
        if (options?.asPlatformAdmin) {
          await tx.$queryRaw`SELECT set_config('app.platform_admin', 'true', true)`;
        }
        await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
        return fn(tx);
      }, TX_OPTIONS);

    if (access === "read" && client !== db) {
      try {
        return await runOn(client);
      } catch (err) {
        logger.warn(
          { schoolId, error: err instanceof Error ? err.message : String(err) },
          "[ShardRouter] Read replica query failed; falling back cleanly to primary DB",
        );
        return runOn(db);
      }
    }

    return runOn(client);
  },

  getTopologySummary(
    shardUrlsRaw: string | undefined = process.env.DATABASE_SHARD_URLS,
  ): ShardTopologySummary {
    const shardKeys = Object.keys(parseShardUrlMap(shardUrlsRaw)).sort();
    return {
      sharded: shardKeys.length > 0,
      shardCount: Math.max(1, shardKeys.length),
      shardKeys: shardKeys.length > 0 ? shardKeys : ["primary"],
      dedicatedReadReplica: hasDedicatedReadReplica,
    };
  },
};
