import "server-only";
import { getRuntimeEnvVar, isCloudflareWorkersRuntime, isServerlessRuntime } from "@/lib/runtime/cloudflare";
import { hasExplicitTcpRedisUrl, isUpstashConfigured } from "@/server/integrations/redis/client";
import { hasConfiguredDatabaseUrl, hasDedicatedReadReplica } from "@/server/database/client";
import { tenantShardRouter } from "@/server/tenant/shard-router";
import { getImageKitConfig } from "@/server/storage/imagekit-adapter";
import { getR2StorageConfig } from "@/server/storage/r2-adapter";

export interface RuntimeParitySnapshot {
  runtime: {
    nodeEnv: string;
    serverless: boolean;
    cloudflareWorkers: boolean;
  };
  processes: {
    web: {
      databaseConfigured: boolean;
      readReplicaConfigured: boolean;
      shardCount: number;
      redisBackend: "upstash" | "ioredis" | "unconfigured";
      storageConfigured: boolean;
      authSecretStrong: boolean;
      metricsTokenConfigured: boolean;
      cronSecretConfigured: boolean;
    };
    apiSidecar: {
      fastifyProxyConfigured: boolean;
      targetHost: string | null;
    };
    worker: {
      bullMqEnabled: boolean;
      outboxMode: "postgres-outbox" | "cache-memory";
    };
    realtime: {
      transport: "socketio" | "cloudflare-ws";
      socketSecretConfigured: boolean;
      realtimeKitConfigured: boolean;
      endpointHost: string | null;
    };
  };
  warnings: string[];
}

function safeHost(rawUrl: string | undefined): string | null {
  const trimmed = rawUrl?.trim();
  if (!trimmed) return null;
  try {
    return new URL(trimmed).host;
  } catch {
    return null;
  }
}

/**
 * Computes a secret-safe parity & readiness snapshot across all 4 ScholoNix process roles
 * (Web/API, Background Outbox Worker, Realtime Engine, and Client Configuration Hints).
 * Never returns raw tokens, passwords, or full database/Redis URLs.
 */
export function inspectServerRuntimeParity(): RuntimeParitySnapshot {
  const nodeEnv = process.env.NODE_ENV || "development";
  const serverless = isServerlessRuntime();
  const cloudflareWorkers = isCloudflareWorkersRuntime();

  const databaseConfigured = hasConfiguredDatabaseUrl();
  const topology = tenantShardRouter.getTopologySummary();
  const upstashReady = isUpstashConfigured();
  const tcpRedisReady = hasExplicitTcpRedisUrl() || (!serverless && Boolean(getRuntimeEnvVar("REDIS_URL")?.trim()));
  const redisBackend: "upstash" | "ioredis" | "unconfigured" = upstashReady
    ? "upstash"
    : tcpRedisReady
      ? "ioredis"
      : "unconfigured";

  const authSecret = getRuntimeEnvVar("AUTH_SECRET")?.trim() || "";
  const socketSecret = getRuntimeEnvVar("SOCKET_TOKEN_SECRET")?.trim() || "";
  const metricsToken = getRuntimeEnvVar("METRICS_TOKEN")?.trim() || "";
  const cronSecret =
    getRuntimeEnvVar("CRON_SECRET")?.trim() ||
    getRuntimeEnvVar("INTERNAL_CRON_SECRET")?.trim() ||
    "";
  const fastifyUrl = getRuntimeEnvVar("FASTIFY_API_URL")?.trim();
  const realtimeUrl =
    getRuntimeEnvVar("REALTIME_SERVER_URL")?.trim() ||
    getRuntimeEnvVar("NEXT_PUBLIC_REALTIME_URL")?.trim() ||
    getRuntimeEnvVar("REALTIME_CF_URL")?.trim();
  const explicitTransport = (getRuntimeEnvVar("REALTIME_TRANSPORT") || "").trim().toLowerCase();
  const isWorkersHost = Boolean(realtimeUrl && /workers\.dev/i.test(realtimeUrl));
  const transport: "socketio" | "cloudflare-ws" =
    explicitTransport === "cloudflare-ws" || isWorkersHost ? "cloudflare-ws" : "socketio";

  const realtimeKitConfigured = Boolean(
    (getRuntimeEnvVar("CF_ACCOUNT_ID") || getRuntimeEnvVar("CLOUDFLARE_ACCOUNT_ID"))?.trim() &&
      (getRuntimeEnvVar("CF_REALTIME_APP_ID") || getRuntimeEnvVar("CF_REALTIMEKIT_APP_ID"))?.trim() &&
      (getRuntimeEnvVar("CF_API_TOKEN") || getRuntimeEnvVar("CF_REALTIME_API_TOKEN"))?.trim(),
  );
  const storageConfigured =
    nodeEnv !== "production" ||
    Boolean(getImageKitConfig() || getR2StorageConfig());

  const bullMqEnabled =
    nodeEnv !== "test" &&
    !cloudflareWorkers &&
    Boolean(getRuntimeEnvVar("REDIS_URL")?.trim()) &&
    !(serverless && (getRuntimeEnvVar("REDIS_URL")?.includes("localhost") || getRuntimeEnvVar("REDIS_URL")?.includes("127.0.0.1")));

  const warnings: string[] = [];
  if (nodeEnv === "production") {
    if (authSecret.length < 32) warnings.push("AUTH_SECRET is missing or shorter than 32 characters.");
    if (socketSecret.length < 16) warnings.push("SOCKET_TOKEN_SECRET is missing or shorter than 16 characters.");
    if (!metricsToken) warnings.push("METRICS_TOKEN is unset; /api/metrics will fail closed (403).");
    if (!cronSecret) warnings.push("CRON_SECRET / INTERNAL_CRON_SECRET is unset; automated outbox/lifecycle cron triggers require super-admin session.");
    if (!realtimeKitConfigured) warnings.push("CF_ACCOUNT_ID, CF_REALTIME_APP_ID, or CF_API_TOKEN is missing; audio/video calls will be unavailable.");
    if (!realtimeUrl) warnings.push("Realtime endpoint URL (NEXT_PUBLIC_REALTIME_URL / REALTIME_SERVER_URL) is unset.");
    if (redisBackend === "unconfigured") warnings.push("No Redis backend configured for cache/rate-limiting/queues.");
  }

  return {
    runtime: {
      nodeEnv,
      serverless,
      cloudflareWorkers,
    },
    processes: {
      web: {
        databaseConfigured,
        readReplicaConfigured: hasDedicatedReadReplica,
        shardCount: topology.shardCount,
        redisBackend,
        storageConfigured,
        authSecretStrong: authSecret.length >= 32,
        metricsTokenConfigured: Boolean(metricsToken),
        cronSecretConfigured: Boolean(cronSecret),
      },
      apiSidecar: {
        fastifyProxyConfigured: Boolean(fastifyUrl),
        targetHost: safeHost(fastifyUrl),
      },
      worker: {
        bullMqEnabled,
        outboxMode: databaseConfigured && nodeEnv !== "test" ? "postgres-outbox" : "cache-memory",
      },
      realtime: {
        transport,
        socketSecretConfigured: socketSecret.length >= 16,
        realtimeKitConfigured,
        endpointHost: safeHost(realtimeUrl),
      },
    },
    warnings,
  };
}
