import "server-only";
import Redis, { type RedisOptions } from "ioredis";
import { Redis as UpstashRedis } from "@upstash/redis";
import {
  getRuntimeEnvVar,
  isCloudflareWorkersRuntime,
  isServerlessRuntime,
} from "@/lib/runtime/cloudflare";

const globalForRedis = globalThis as unknown as {
  redisClient: Redis | undefined;
  upstashRedisClient: UpstashRedis | undefined;
};

export interface UpstashRedisConfig {
  url: string;
  token: string;
}

function sanitizeEnvValue(value: string | undefined): string | undefined {
  if (!value) {
    return undefined;
  }
  const trimmed = value.trim();
  const unquoted = trimmed.replace(/^(['"])(.*)\1$/, "$2").trim();
  return unquoted.length > 0 ? unquoted : undefined;
}

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function hasExplicitTcpRedisUrl(): boolean {
  const redisUrl = sanitizeEnvValue(getRuntimeEnvVar("REDIS_URL"));
  return Boolean(
    redisUrl && !redisUrl.includes("localhost") && !redisUrl.includes("127.0.0.1"),
  );
}

export function isServerlessWithoutTcpRedis(): boolean {
  return isServerlessRuntime() && !hasExplicitTcpRedisUrl();
}

/**
 * Resolves Upstash REST credentials from UPSTASH_REDIS_REST_* or Vercel KV aliases.
 */
export function getUpstashRedisConfig(
  overrides?: Partial<UpstashRedisConfig>,
): UpstashRedisConfig | null {
  const url =
    sanitizeEnvValue(overrides?.url) ??
    sanitizeEnvValue(getRuntimeEnvVar("UPSTASH_REDIS_REST_URL")) ??
    sanitizeEnvValue(getRuntimeEnvVar("KV_REST_API_URL"));
  const token =
    sanitizeEnvValue(overrides?.token) ??
    sanitizeEnvValue(getRuntimeEnvVar("UPSTASH_REDIS_REST_TOKEN")) ??
    sanitizeEnvValue(getRuntimeEnvVar("KV_REST_API_TOKEN"));

  if (!url || !token || !isValidHttpUrl(url)) {
    return null;
  }

  return { url, token };
}

export function isUpstashConfigured(): boolean {
  return getUpstashRedisConfig() !== null;
}

/**
 * Creates a stateless HTTP-based Upstash Redis client for serverless runtimes.
 */
export function createUpstashRedisClient(
  overrides?: Partial<UpstashRedisConfig>,
): UpstashRedis | null {
  const config = getUpstashRedisConfig(overrides);
  if (!config) {
    return null;
  }

  return new UpstashRedis({
    url: config.url,
    token: config.token,
    enableAutoPipelining: true,
    readYourWrites: true,
  });
}

export const upstashRedis: UpstashRedis | null =
  process.env.NODE_ENV === "test" || isCloudflareWorkersRuntime()
    ? null
    : process.env.NODE_ENV === "development"
      ? (globalForRedis.upstashRedisClient ?? createUpstashRedisClient())
      : createUpstashRedisClient();

if (process.env.NODE_ENV === "development" && upstashRedis) {
  globalForRedis.upstashRedisClient = upstashRedis;
}

/**
 * Lazily resolves Upstash Redis client for runtimes (such as Cloudflare Workers)
 * where Worker bindings/secrets may only become available during request handling.
 */
export function getUpstashRedis(): UpstashRedis | null {
  if (process.env.NODE_ENV === "test") {
    return null;
  }
  if (upstashRedis) {
    return upstashRedis;
  }
  if (globalForRedis.upstashRedisClient) {
    return globalForRedis.upstashRedisClient;
  }
  const created = createUpstashRedisClient();
  if (created && !isServerlessRuntime()) {
    globalForRedis.upstashRedisClient = created;
  }
  return created;
}

export { UpstashRedis };

function createRedisClient(): Redis {
  const redisUrl = getRuntimeEnvVar("REDIS_URL") || "redis://localhost:6379";
  const disableRetry =
    process.env.NODE_ENV === "test" || isServerlessWithoutTcpRedis();

  const options: RedisOptions = {
    lazyConnect: true,
    connectTimeout: 1500,
    maxRetriesPerRequest: disableRetry ? 0 : 1,
    enableReadyCheck: true,
    enableOfflineQueue: !disableRetry,
    retryStrategy(times) {
      if (disableRetry || times > 2) {
        return null; // Fail fast instead of blocking serverless invocations for seconds
      }
      return Math.min(times * 150, 1000);
    },
  };

  const client = new Redis(redisUrl, options);

  client.on("connect", () => {
    if (process.env.NODE_ENV === "development") {
      console.info("[redis] Connected to Redis server");
    }
  });

  client.on("ready", () => {
    if (process.env.NODE_ENV === "development") {
      console.info("[redis] Redis client ready");
    }
  });

  client.on("error", (error: Error) => {
    // Avoid unhandled crashes in dev when Redis is not running
    if (process.env.NODE_ENV === "development") {
      console.warn("[redis] Redis connection warning:", error.message);
    } else {
      console.error("[redis] Redis connection error:", error);
    }
  });

  client.on("close", () => {
    if (process.env.NODE_ENV === "development") {
      console.info("[redis] Connection to Redis closed");
    }
  });

  return client;
}

function getTcpRedisClient(): Redis {
  if (globalForRedis.redisClient) {
    return globalForRedis.redisClient;
  }
  const client = createRedisClient();
  if (process.env.NODE_ENV !== "production" && !isServerlessWithoutTcpRedis()) {
    globalForRedis.redisClient = client;
  } else if (process.env.NODE_ENV === "production" && !isServerlessWithoutTcpRedis()) {
    globalForRedis.redisClient = client;
  }
  return client;
}

export const redis: Redis = new Proxy({} as Redis, {
  get(_target, prop) {
    const client = getTcpRedisClient() as unknown as Record<PropertyKey, unknown>;
    const value = client[prop];
    return typeof value === "function" ? value.bind(client) : value;
  },
});

/**
 * Graceful shutdown hook for the Redis client.
 */
export async function closeRedisConnection(): Promise<void> {
  const client = globalForRedis.redisClient;
  if (client && (client.status === "ready" || client.status === "connecting")) {
    await client.quit();
  }
}
