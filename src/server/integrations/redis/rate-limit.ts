import "server-only";
import {
  getUpstashRedis,
  isServerlessWithoutTcpRedis,
  redis,
} from "./client";

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetInSeconds: number;
}

const MEMORY_WINDOWS_MAX_KEYS = 25_000;
const MEMORY_FLAGS_MAX_KEYS = 10_000;
const RATE_LIMIT_LUA = `
local current = redis.call('INCR', KEYS[1])
if current == 1 then
  redis.call('EXPIRE', KEYS[1], ARGV[1])
end
local ttl = redis.call('TTL', KEYS[1])
if ttl < 0 then
  redis.call('EXPIRE', KEYS[1], ARGV[1])
  ttl = tonumber(ARGV[1])
end
return { current, ttl }
`;

const memoryWindows = new Map<string, { count: number; expiresAt: number }>();
const memoryFlags = new Map<string, { value: string; expiresAt: number }>();
const globalForRateLimit = globalThis as unknown as {
  __scholonixRateLimitRedisDisabledUntil?: number;
};

function pruneMemoryFlags(now: number): void {
  if (memoryFlags.size <= MEMORY_FLAGS_MAX_KEYS) return;
  for (const [k, entry] of memoryFlags) {
    if (entry.expiresAt <= now) memoryFlags.delete(k);
  }
  while (memoryFlags.size > MEMORY_FLAGS_MAX_KEYS) {
    const oldestKey = memoryFlags.keys().next().value;
    if (oldestKey === undefined) break;
    memoryFlags.delete(oldestKey);
  }
}

export function resetRateLimitMemoryForTests(): void {
  memoryWindows.clear();
  memoryFlags.clear();
}

function pruneMemoryWindows(now: number): void {
  if (memoryWindows.size <= MEMORY_WINDOWS_MAX_KEYS) {
    return;
  }
  for (const [k, entry] of memoryWindows) {
    if (entry.expiresAt <= now) {
      memoryWindows.delete(k);
    }
  }
  while (memoryWindows.size > MEMORY_WINDOWS_MAX_KEYS) {
    const oldestKey = memoryWindows.keys().next().value;
    if (oldestKey === undefined) break;
    memoryWindows.delete(oldestKey);
  }
}

async function withTimeout<T>(promise: Promise<T>, ms = 1000): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("Redis rate-limit timeout")), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function checkMemoryRateLimit(
  key: string,
  limit: number,
  windowSeconds: number,
): RateLimitResult {
  const now = Date.now();
  pruneMemoryWindows(now);
  const existing = memoryWindows.get(key);
  if (!existing || existing.expiresAt <= now) {
    memoryWindows.set(key, { count: 1, expiresAt: now + windowSeconds * 1000 });
    return {
      allowed: true,
      limit,
      remaining: Math.max(0, limit - 1),
      resetInSeconds: windowSeconds,
    };
  }
  existing.count += 1;
  return {
    allowed: existing.count <= limit,
    limit,
    remaining: Math.max(0, limit - existing.count),
    resetInSeconds: Math.max(1, Math.ceil((existing.expiresAt - now) / 1000)),
  };
}

function normalizeEvalPair(
  raw: unknown,
  fallbackWindowSeconds: number,
): [number, number] {
  if (!Array.isArray(raw) || raw.length < 2) {
    throw new Error("Unexpected Redis rate-limit Lua response");
  }
  const current = Number(raw[0]);
  const ttl = Number(raw[1]);
  if (!Number.isFinite(current)) {
    throw new Error("Invalid Redis rate-limit counter");
  }
  return [current, Number.isFinite(ttl) && ttl > 0 ? ttl : fallbackWindowSeconds];
}

/**
 * Fixed-window rate limiter backed by a single atomic Redis Lua script (1 round-trip
 * for both Upstash REST and TCP ioredis) with fast fail-over to bounded per-worker
 * in-memory tracking when Redis is unconfigured or unavailable.
 */
export async function checkRateLimit(
  key: string,
  limit: number = 60,
  windowSeconds: number = 60,
): Promise<RateLimitResult> {
  const redisKey = `ratelimit:${key}`;
  const safeWindow = Math.max(1, Math.floor(windowSeconds));

  if (process.env.NODE_ENV === "test") {
    return checkMemoryRateLimit(redisKey, limit, safeWindow);
  }

  const upstash = getUpstashRedis();
  if (
    !upstash &&
    (isServerlessWithoutTcpRedis() ||
      redis.status === "end" ||
      (globalForRateLimit.__scholonixRateLimitRedisDisabledUntil ?? 0) > Date.now())
  ) {
    return checkMemoryRateLimit(redisKey, limit, safeWindow);
  }

  try {
    const raw = upstash
      ? await withTimeout(
          upstash.eval<[number], [number, number]>(
            RATE_LIMIT_LUA,
            [redisKey],
            [safeWindow],
          ),
        )
      : await withTimeout(
          redis.eval(RATE_LIMIT_LUA, 1, redisKey, String(safeWindow)),
        );

    const [current, ttl] = normalizeEvalPair(raw, safeWindow);

    return {
      allowed: current <= limit,
      limit,
      remaining: Math.max(0, limit - current),
      resetInSeconds: ttl,
    };
  } catch {
    if (!upstash) {
      globalForRateLimit.__scholonixRateLimitRedisDisabledUntil = Date.now() + 60_000;
    }
    return checkMemoryRateLimit(redisKey, limit, safeWindow);
  }
}

/**
 * Increments an atomic fixed-window counter and returns the new count + remaining TTL.
 * Reuses the exact same Lua script and Redis circuit-breaker as `checkRateLimit`.
 */
export async function incrementSecurityCounter(
  key: string,
  windowSeconds: number,
): Promise<{ count: number; ttlSeconds: number }> {
  const redisKey = `seccnt:${key}`;
  const safeWindow = Math.max(1, Math.floor(windowSeconds));

  const fallback = () => {
    const res = checkMemoryRateLimit(redisKey, Number.MAX_SAFE_INTEGER, safeWindow);
    return {
      count: Number.MAX_SAFE_INTEGER - res.remaining,
      ttlSeconds: res.resetInSeconds,
    };
  };

  if (process.env.NODE_ENV === "test") {
    return fallback();
  }

  const upstash = getUpstashRedis();
  if (
    !upstash &&
    (isServerlessWithoutTcpRedis() ||
      redis.status === "end" ||
      (globalForRateLimit.__scholonixRateLimitRedisDisabledUntil ?? 0) > Date.now())
  ) {
    return fallback();
  }

  try {
    const raw = upstash
      ? await withTimeout(
          upstash.eval<[number], [number, number]>(
            RATE_LIMIT_LUA,
            [redisKey],
            [safeWindow],
          ),
        )
      : await withTimeout(
          redis.eval(RATE_LIMIT_LUA, 1, redisKey, String(safeWindow)),
        );
    const [current, ttl] = normalizeEvalPair(raw, safeWindow);
    return { count: current, ttlSeconds: ttl };
  } catch {
    if (!upstash) {
      globalForRateLimit.__scholonixRateLimitRedisDisabledUntil = Date.now() + 60_000;
    }
    return fallback();
  }
}

export async function setSecurityValue(
  key: string,
  value: string,
  ttlSeconds: number,
): Promise<void> {
  const redisKey = `secval:${key}`;
  const safeTtl = Math.max(1, Math.floor(ttlSeconds));
  const now = Date.now();
  pruneMemoryFlags(now);
  memoryFlags.set(redisKey, { value, expiresAt: now + safeTtl * 1000 });

  if (process.env.NODE_ENV === "test") return;

  const upstash = getUpstashRedis();
  if (
    !upstash &&
    (isServerlessWithoutTcpRedis() ||
      redis.status === "end" ||
      (globalForRateLimit.__scholonixRateLimitRedisDisabledUntil ?? 0) > now)
  ) {
    return;
  }

  try {
    if (upstash) {
      await withTimeout(upstash.set(redisKey, value, { ex: safeTtl }));
    } else {
      await withTimeout(redis.set(redisKey, value, "EX", safeTtl));
    }
  } catch {
    if (!upstash) {
      globalForRateLimit.__scholonixRateLimitRedisDisabledUntil = Date.now() + 60_000;
    }
  }
}

export async function getSecurityValue(
  key: string,
): Promise<{ value: string; ttlSeconds: number } | null> {
  const redisKey = `secval:${key}`;
  const now = Date.now();

  if (process.env.NODE_ENV === "test") {
    const entry = memoryFlags.get(redisKey);
    if (!entry || entry.expiresAt <= now) {
      memoryFlags.delete(redisKey);
      return null;
    }
    return {
      value: entry.value,
      ttlSeconds: Math.max(1, Math.ceil((entry.expiresAt - now) / 1000)),
    };
  }

  const upstash = getUpstashRedis();
  if (
    !upstash &&
    (isServerlessWithoutTcpRedis() ||
      redis.status === "end" ||
      (globalForRateLimit.__scholonixRateLimitRedisDisabledUntil ?? 0) > now)
  ) {
    const entry = memoryFlags.get(redisKey);
    if (!entry || entry.expiresAt <= now) {
      memoryFlags.delete(redisKey);
      return null;
    }
    return {
      value: entry.value,
      ttlSeconds: Math.max(1, Math.ceil((entry.expiresAt - now) / 1000)),
    };
  }

  try {
    if (upstash) {
      const [val, ttl] = await withTimeout(
        Promise.all([upstash.get<string>(redisKey), upstash.ttl(redisKey)]),
      );
      if (val === null || val === undefined) return null;
      const serialized = typeof val === "string" ? val : JSON.stringify(val);
      return {
        value: serialized,
        ttlSeconds: Number.isFinite(Number(ttl)) && Number(ttl) > 0 ? Number(ttl) : 60,
      };
    }
    const [val, ttl] = await withTimeout(
      Promise.all([redis.get(redisKey), redis.ttl(redisKey)]),
    );
    if (val === null) return null;
    return {
      value: val,
      ttlSeconds: ttl > 0 ? ttl : 60,
    };
  } catch {
    if (!upstash) {
      globalForRateLimit.__scholonixRateLimitRedisDisabledUntil = Date.now() + 60_000;
    }
    const entry = memoryFlags.get(redisKey);
    if (!entry || entry.expiresAt <= now) {
      memoryFlags.delete(redisKey);
      return null;
    }
    return {
      value: entry.value,
      ttlSeconds: Math.max(1, Math.ceil((entry.expiresAt - now) / 1000)),
    };
  }
}

export async function deleteSecurityKey(key: string): Promise<void> {
  const valKey = `secval:${key}`;
  const cntKey = `seccnt:${key}`;
  memoryFlags.delete(valKey);
  memoryWindows.delete(cntKey);

  if (process.env.NODE_ENV === "test") return;

  const upstash = getUpstashRedis();
  if (
    !upstash &&
    (isServerlessWithoutTcpRedis() ||
      redis.status === "end" ||
      (globalForRateLimit.__scholonixRateLimitRedisDisabledUntil ?? 0) > Date.now())
  ) {
    return;
  }

  try {
    if (upstash) {
      await withTimeout(upstash.del(valKey, cntKey));
    } else {
      await withTimeout(redis.del(valKey, cntKey));
    }
  } catch {
    if (!upstash) {
      globalForRateLimit.__scholonixRateLimitRedisDisabledUntil = Date.now() + 60_000;
    }
  }
}
