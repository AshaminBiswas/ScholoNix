import "server-only";
import { gunzipSync, gzipSync } from "node:zlib";
import {
  getUpstashRedis,
  isServerlessWithoutTcpRedis,
  redis,
} from "./client";

const GZIP_ENVELOPE_PREFIX = "__gz1:";
const COMPRESS_THRESHOLD_BYTES = 1024;
const parsedMaxRemoteBytes = Number.parseInt(process.env.REDIS_MAX_VALUE_BYTES || "", 10);
/**
 * Hard cap on remote Upstash/TCP Redis value size (bytes after optional gzip).
 * Oversized workspace snapshots stay in warm per-instance L1 RAM only instead of
 * exhausting Upstash's 10 GB/month bandwidth quota on repeated HTTP GET/SET calls.
 */
export const MAX_REMOTE_REDIS_VALUE_BYTES =
  Number.isFinite(parsedMaxRemoteBytes) && parsedMaxRemoteBytes >= 4096
    ? Math.min(parsedMaxRemoteBytes, 262_144)
    : 32 * 1024;

/**
 * Tenant-safe Redis cache key namespace generator.
 * Enforces strict isolation: non-system keys MUST include the verified schoolId.
 */
export function buildTenantCacheKey(schoolId: string, resourceKey: string): string {
  if (!schoolId || typeof schoolId !== "string" || schoolId.trim() === "") {
    throw new Error(
      "Invalid tenant cache key: schoolId is required to prevent cross-tenant contamination.",
    );
  }
  return `tenant:${schoolId}:${resourceKey}`;
}

export function buildSystemCacheKey(resourceKey: string): string {
  return `system:${resourceKey}`;
}

/**
 * Tenant-scoped cache helper.
 * Provides safe get/set/del primitives enforcing tenant isolation.
 */
function parseUpstashValue<T>(data: unknown): T | null {
  if (data === null || data === undefined) {
    return null;
  }
  if (typeof data === "string") {
    if (data.startsWith(GZIP_ENVELOPE_PREFIX)) {
      try {
        const inflated = gunzipSync(
          Buffer.from(data.slice(GZIP_ENVELOPE_PREFIX.length), "base64"),
        ).toString("utf8");
        return JSON.parse(inflated) as T;
      } catch {
        return null;
      }
    }
    if (data.startsWith("{") || data.startsWith("[")) {
      try {
        return JSON.parse(data) as T;
      } catch {
        return data as T;
      }
    }
  }
  return data as T;
}

/**
 * Serializes, optionally gzip-compresses (`>= 1 KB`), and size-guards a value before
 * sending it to remote Upstash/TCP Redis. Small values (`< 1 KB`) pass through untouched.
 */
export function prepareRemoteCacheValue<T>(
  value: T,
  maxBytes: number = MAX_REMOTE_REDIS_VALUE_BYTES,
): { skip: true; rawBytes: number; encodedBytes: number } | { skip: false; payload: T | string; compressed: boolean } {
  let serialized: string;
  try {
    const maybe = JSON.stringify(value);
    if (maybe === undefined) {
      return { skip: false, payload: value, compressed: false };
    }
    serialized = maybe;
  } catch {
    return { skip: true, rawBytes: maxBytes + 1, encodedBytes: maxBytes + 1 };
  }

  const rawBytes = Buffer.byteLength(serialized, "utf8");
  if (rawBytes < COMPRESS_THRESHOLD_BYTES) {
    return { skip: false, payload: value, compressed: false };
  }

  try {
    const compressed = gzipSync(Buffer.from(serialized, "utf8"), { level: 6 });
    const envelope = `${GZIP_ENVELOPE_PREFIX}${compressed.toString("base64")}`;
    const envelopeBytes = Buffer.byteLength(envelope, "utf8");
    const useCompressed = envelopeBytes < rawBytes;
    const effectiveBytes = useCompressed ? envelopeBytes : rawBytes;
    if (effectiveBytes > maxBytes) {
      return { skip: true, rawBytes, encodedBytes: effectiveBytes };
    }
    return useCompressed
      ? { skip: false, payload: envelope, compressed: true }
      : { skip: false, payload: value, compressed: false };
  } catch {
    if (rawBytes > maxBytes) {
      return { skip: true, rawBytes, encodedBytes: rawBytes };
    }
    return { skip: false, payload: value, compressed: false };
  }
}

const REDIS_OP_TIMEOUT_MS = 1200;
const parsedL1Max = Number.parseInt(process.env.L1_CACHE_MAX_ENTRIES || "", 10);
const L1_CACHE_MAX_ENTRIES =
  Number.isFinite(parsedL1Max) && parsedL1Max >= 500
    ? Math.min(parsedL1Max, 100_000)
    : 10_000;
const L1_CACHE_MAX_TTL_SECONDS = 90;
const REDIS_CIRCUIT_COOLDOWN_MS = 60_000;
const inFlightTenantLoads = new Map<string, Promise<unknown>>();

export function withCacheTtlJitter(baseSeconds: number, ratio: number = 0.15): number {
  if (baseSeconds <= 1) return Math.max(1, baseSeconds);
  const jitter = Math.max(1, Math.round(baseSeconds * ratio * Math.random()));
  return baseSeconds + jitter;
}

export async function singleFlightCache<T>(
  flightKey: string,
  loader: () => Promise<T>,
): Promise<T> {
  const existing = inFlightTenantLoads.get(flightKey) as Promise<T> | undefined;
  if (existing) {
    return existing;
  }
  const promise = loader().finally(() => {
    inFlightTenantLoads.delete(flightKey);
  });
  inFlightTenantLoads.set(flightKey, promise);
  return promise;
}

interface L1Entry {
  value: unknown;
  expiresAtMs: number;
}

const globalForCache = globalThis as unknown as {
  __scholonixL1Cache?: Map<string, L1Entry>;
  __scholonixRedisDisabledUntilMs?: number;
};

function isTestRuntime(): boolean {
  return process.env.NODE_ENV === "test" || Boolean(process.env.VITEST);
}

function getL1Store(): Map<string, L1Entry> | null {
  if (isTestRuntime()) return null;
  if (!globalForCache.__scholonixL1Cache) {
    globalForCache.__scholonixL1Cache = new Map();
  }
  return globalForCache.__scholonixL1Cache;
}

function getL1Cached<T>(fullKey: string): T | null {
  const store = getL1Store();
  if (!store) return null;
  const entry = store.get(fullKey);
  if (!entry) return null;
  if (entry.expiresAtMs <= Date.now()) {
    store.delete(fullKey);
    return null;
  }
  return entry.value as T;
}

function setL1Cached<T>(fullKey: string, value: T, ttlSeconds: number): void {
  const store = getL1Store();
  if (!store || ttlSeconds <= 0) return;
  const now = Date.now();
  const effectiveTtlSec = Math.min(ttlSeconds, L1_CACHE_MAX_TTL_SECONDS);
  if (store.size >= L1_CACHE_MAX_ENTRIES && !store.has(fullKey)) {
    for (const [k, entry] of store) {
      if (entry.expiresAtMs <= now) {
        store.delete(k);
      }
    }
    if (store.size >= L1_CACHE_MAX_ENTRIES) {
      const oldestKey = store.keys().next().value;
      if (oldestKey) store.delete(oldestKey);
    }
  }
  store.set(fullKey, {
    value,
    expiresAtMs: now + effectiveTtlSec * 1000,
  });
}

function delL1Cached(fullKey: string): void {
  const store = getL1Store();
  store?.delete(fullKey);
}

function isLocalRedisCircuitOpen(): boolean {
  if (isTestRuntime() || getUpstashRedis() || isServerlessWithoutTcpRedis()) return false;
  return (globalForCache.__scholonixRedisDisabledUntilMs ?? 0) > Date.now();
}

function tripLocalRedisCircuit(): void {
  if (isTestRuntime() || getUpstashRedis()) return;
  globalForCache.__scholonixRedisDisabledUntilMs = Date.now() + REDIS_CIRCUIT_COOLDOWN_MS;
}

async function withFastRedisTimeout<T>(promise: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("Redis operation timeout")), REDIS_OP_TIMEOUT_MS);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function getCachedByFullKey<T>(
  fullKey: string,
  options?: { skipL1?: boolean },
): Promise<T | null> {
  if (!options?.skipL1) {
    const l1Hit = getL1Cached<T>(fullKey);
    if (l1Hit !== null) {
      return l1Hit;
    }
  }

  try {
    const upstash = getUpstashRedis();
    if (upstash) {
      const data = await withFastRedisTimeout(upstash.get<T>(fullKey));
      const parsed = parseUpstashValue<T>(data);
      if (parsed !== null && !options?.skipL1) {
        setL1Cached(fullKey, parsed, L1_CACHE_MAX_TTL_SECONDS);
      }
      return parsed;
    }

    if (
      process.env.NODE_ENV === "test" ||
      isServerlessWithoutTcpRedis() ||
      isLocalRedisCircuitOpen()
    ) {
      return null;
    }

    const data = await withFastRedisTimeout(redis.get(fullKey));
    if (data === null) return null;
    const parsed = parseUpstashValue<T>(data);
    if (parsed !== null && !options?.skipL1) {
      setL1Cached(fullKey, parsed, L1_CACHE_MAX_TTL_SECONDS);
    }
    return parsed;
  } catch {
    tripLocalRedisCircuit();
    return null;
  }
}

async function setCachedByFullKey<T>(
  fullKey: string,
  value: T,
  ttlSeconds: number,
  options?: { skipL1?: boolean },
): Promise<void> {
  if (!options?.skipL1) {
    setL1Cached(fullKey, value, ttlSeconds);
  }

  const prepared = prepareRemoteCacheValue(value);
  if (prepared.skip) {
    // Keep oversized snapshots in warm L1 memory only to protect Upstash bandwidth quota
    return;
  }

  try {
    const upstash = getUpstashRedis();
    if (upstash) {
      await withFastRedisTimeout(
        upstash.set(fullKey, prepared.payload, { ex: ttlSeconds }),
      );
      return;
    }

    if (
      process.env.NODE_ENV === "test" ||
      isServerlessWithoutTcpRedis() ||
      isLocalRedisCircuitOpen()
    ) {
      return;
    }

    const wire =
      typeof prepared.payload === "string" && prepared.compressed
        ? prepared.payload
        : JSON.stringify(prepared.payload);
    await withFastRedisTimeout(redis.set(fullKey, wire, "EX", ttlSeconds));
  } catch {
    tripLocalRedisCircuit();
    // Graceful degradation when cache fails
  }
}

async function delCachedByFullKey(fullKey: string): Promise<void> {
  delL1Cached(fullKey);

  try {
    const upstash = getUpstashRedis();
    if (upstash) {
      await withFastRedisTimeout(upstash.del(fullKey));
      return;
    }

    if (
      process.env.NODE_ENV === "test" ||
      isServerlessWithoutTcpRedis() ||
      isLocalRedisCircuitOpen()
    ) {
      return;
    }

    await withFastRedisTimeout(redis.del(fullKey));
  } catch {
    tripLocalRedisCircuit();
    // Graceful degradation
  }
}

export const tenantCache = {
  async get<T>(schoolId: string, key: string): Promise<T | null> {
    const fullKey = buildTenantCacheKey(schoolId, key);
    return getCachedByFullKey<T>(fullKey);
  },

  async set<T>(
    schoolId: string,
    key: string,
    value: T,
    ttlSeconds: number = 300,
  ): Promise<void> {
    const fullKey = buildTenantCacheKey(schoolId, key);
    await setCachedByFullKey(fullKey, value, ttlSeconds);
  },

  async del(schoolId: string, key: string): Promise<void> {
    const fullKey = buildTenantCacheKey(schoolId, key);
    await delCachedByFullKey(fullKey);
  },

  async getVersion(schoolId: string, namespace: string): Promise<number> {
    const fullKey = buildTenantCacheKey(schoolId, `ver:${namespace}`);
    const val = await getCachedByFullKey<number>(fullKey);
    return typeof val === "number" && Number.isFinite(val) && val > 0 ? val : 1;
  },

  async bumpVersion(
    schoolId: string,
    namespace: string,
    ttlSeconds: number = 86_400,
  ): Promise<number> {
    const fullKey = buildTenantCacheKey(schoolId, `ver:${namespace}`);
    const cachedPrev = getL1Cached<number>(fullKey);
    const prev =
      typeof cachedPrev === "number" && Number.isFinite(cachedPrev) && cachedPrev > 0
        ? cachedPrev
        : 1;
    delL1Cached(fullKey);

    try {
      const upstash = getUpstashRedis();
      if (upstash) {
        const nextVal = await withFastRedisTimeout(upstash.incr(fullKey));
        await withFastRedisTimeout(upstash.expire(fullKey, ttlSeconds));
        const normalized = Math.max(prev + 1, Number(nextVal) || 2);
        setL1Cached(fullKey, normalized, Math.min(ttlSeconds, L1_CACHE_MAX_TTL_SECONDS));
        return normalized;
      }

      if (
        process.env.NODE_ENV !== "test" &&
        !isServerlessWithoutTcpRedis() &&
        !isLocalRedisCircuitOpen()
      ) {
        const nextVal = await withFastRedisTimeout(redis.incr(fullKey));
        await withFastRedisTimeout(redis.expire(fullKey, ttlSeconds));
        const normalized = Math.max(prev + 1, Number(nextVal) || 2);
        setL1Cached(fullKey, normalized, Math.min(ttlSeconds, L1_CACHE_MAX_TTL_SECONDS));
        return normalized;
      }
    } catch {
      tripLocalRedisCircuit();
    }

    const fallbackNext = prev + 1;
    setL1Cached(fullKey, fallbackNext, Math.min(ttlSeconds, L1_CACHE_MAX_TTL_SECONDS));
    return fallbackNext;
  },
};

/**
 * System-scoped cache helper (for verified session tokens and non-tenant lookup indexes).
 */
export const systemCache = {
  async get<T>(key: string, options?: { skipL1?: boolean }): Promise<T | null> {
    return getCachedByFullKey<T>(buildSystemCacheKey(key), options);
  },

  async set<T>(
    key: string,
    value: T,
    ttlSeconds: number = 120,
    options?: { skipL1?: boolean },
  ): Promise<void> {
    await setCachedByFullKey(buildSystemCacheKey(key), value, ttlSeconds, options);
  },

  async del(key: string): Promise<void> {
    await delCachedByFullKey(buildSystemCacheKey(key));
  },

  /**
   * Atomically increments a numeric counter in Redis (or L1 store fallback) and ensures TTL.
   * Used for O(1) cache-namespace version bumping without SCAN/KEYS.
   */
  async incrVersion(key: string, ttlSeconds: number = 86_400): Promise<number> {
    const fullKey = buildSystemCacheKey(key);
    delL1Cached(fullKey);
    try {
      const upstash = getUpstashRedis();
      if (upstash) {
        const nextVal = await withFastRedisTimeout(upstash.incr(fullKey));
        await withFastRedisTimeout(upstash.expire(fullKey, ttlSeconds));
        setL1Cached(fullKey, nextVal, Math.min(ttlSeconds, L1_CACHE_MAX_TTL_SECONDS));
        return Number(nextVal) || 1;
      }

      if (
        process.env.NODE_ENV !== "test" &&
        !isServerlessWithoutTcpRedis() &&
        !isLocalRedisCircuitOpen()
      ) {
        const nextVal = await withFastRedisTimeout(redis.incr(fullKey));
        await withFastRedisTimeout(redis.expire(fullKey, ttlSeconds));
        setL1Cached(fullKey, nextVal, Math.min(ttlSeconds, L1_CACHE_MAX_TTL_SECONDS));
        return Number(nextVal) || 1;
      }
    } catch {
      tripLocalRedisCircuit();
    }

    const fallbackNext = Math.max(2, Math.floor(Date.now() % 1_000_000));
    setL1Cached(fullKey, fallbackNext, Math.min(ttlSeconds, L1_CACHE_MAX_TTL_SECONDS));
    return fallbackNext;
  },
};
