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

const memoryWindows = new Map<string, { count: number; expiresAt: number }>();
const globalForRateLimit = globalThis as unknown as {
  __scholonixRateLimitRedisDisabledUntil?: number;
};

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

/**
 * Sliding/fixed window rate limiter backed by Redis with fast fail-over
 * to per-worker in-memory tracking when Redis is unconfigured or closed.
 */
export async function checkRateLimit(
  key: string,
  limit: number = 60,
  windowSeconds: number = 60,
): Promise<RateLimitResult> {
  const redisKey = `ratelimit:${key}`;

  if (process.env.NODE_ENV === "test") {
    return checkMemoryRateLimit(redisKey, limit, windowSeconds);
  }

  const upstash = getUpstashRedis();
  if (
    !upstash &&
    (isServerlessWithoutTcpRedis() ||
      redis.status === "end" ||
      (globalForRateLimit.__scholonixRateLimitRedisDisabledUntil ?? 0) > Date.now())
  ) {
    return checkMemoryRateLimit(redisKey, limit, windowSeconds);
  }

  try {
    let current: number;
    let ttl: number;

    if (upstash) {
      const [nextCount, existingTtl] = await withTimeout(
        upstash.pipeline().incr(redisKey).ttl(redisKey).exec<[number, number]>(),
      );

      current = nextCount;
      ttl = existingTtl;
      if (current === 1 || ttl < 0) {
        await withTimeout(upstash.expire(redisKey, windowSeconds));
        ttl = windowSeconds;
      }
    } else {
      current = await withTimeout(redis.incr(redisKey));
      if (current === 1) {
        await withTimeout(redis.expire(redisKey, windowSeconds));
      }
      ttl = await withTimeout(redis.ttl(redisKey));
    }

    return {
      allowed: current <= limit,
      limit,
      remaining: Math.max(0, limit - current),
      resetInSeconds: ttl > 0 ? ttl : windowSeconds,
    };
  } catch {
    if (!upstash) {
      globalForRateLimit.__scholonixRateLimitRedisDisabledUntil = Date.now() + 60_000;
    }
    return checkMemoryRateLimit(redisKey, limit, windowSeconds);
  }
}
