import "server-only";
import { cache } from "react";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import {
  getHyperdriveConnectionString,
  getRuntimeEnvVar,
  isCloudflareWorkersRuntime,
  isServerlessRuntime,
} from "@/lib/runtime/cloudflare";

/**
 * Global singleton pattern for PrismaClient in long-lived Node.js runtimes.
 * Prevents multiple instances being created during Next.js Hot Module Reloading (HMR)
 * in development, which would exhaust PostgreSQL connection limits.
 */
const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
  prismaUrl: string | undefined;
  prismaRead: PrismaClient | undefined;
  prismaReadUrl: string | undefined;
};

export function normalizePoolerDatabaseUrl(rawUrl?: string): string | undefined {
  const raw = rawUrl?.trim();
  if (!raw) return undefined;
  const isServerless = isServerlessRuntime();

  try {
    const parsed = new URL(raw);
    const minLimit = isServerless ? 5 : 10;
    const currentLimit = Number(parsed.searchParams.get("connection_limit") || "0");
    if (!currentLimit || currentLimit < minLimit) {
      parsed.searchParams.set("connection_limit", String(minLimit));
    }
    const currentPoolTimeout = Number(parsed.searchParams.get("pool_timeout") || "0");
    if (!currentPoolTimeout || currentPoolTimeout < 20) {
      parsed.searchParams.set("pool_timeout", "20");
    }
    const hostnameLower = parsed.hostname.toLowerCase();
    // Automatically enable PgBouncer transaction-mode compatibility for Neon (-pooler.) / Supabase (pooler. / :6543)
    const usesPoolerHost =
      parsed.port === "6543" ||
      hostnameLower.includes("-pooler.") ||
      hostnameLower.includes("pooler.");
    if (usesPoolerHost && !parsed.searchParams.has("pgbouncer")) {
      parsed.searchParams.set("pgbouncer", "true");
    }
    // Ensure cold-start / pooler handshake timeout >= 15s for cloud PgBouncer & Neon hosts
    if (usesPoolerHost || hostnameLower.endsWith(".neon.tech")) {
      const currentConnectTimeout = Number(parsed.searchParams.get("connect_timeout") || "0");
      if (!currentConnectTimeout || currentConnectTimeout < 15) {
        parsed.searchParams.set("connect_timeout", "15");
      }
    }
    if (hostnameLower.endsWith(".neon.tech") && !parsed.searchParams.has("sslmode")) {
      parsed.searchParams.set("sslmode", "require");
    }
    return parsed.toString();
  } catch {
    if (/[?&]connection_limit=1(?:&|$)/i.test(raw)) {
      return raw.replace(
        /([?&])connection_limit=1(&|$)/i,
        `$1connection_limit=${isServerless ? 5 : 10}$2`,
      );
    }
    return raw;
  }
}

export function hasConfiguredDatabaseUrl(): boolean {
  return Boolean(
    getHyperdriveConnectionString() || getRuntimeEnvVar("DATABASE_URL")?.trim(),
  );
}

const PRISMA_LOG_LEVELS =
  process.env.NODE_ENV === "development"
    ? [
        { emit: "stdout" as const, level: "warn" as const },
        { emit: "stdout" as const, level: "error" as const },
      ]
    : [{ emit: "stdout" as const, level: "error" as const }];

export function createConfiguredPrismaClient(databaseUrl?: string): PrismaClient {
  if (isCloudflareWorkersRuntime()) {
    const connectionString =
      databaseUrl?.trim() ||
      getHyperdriveConnectionString() ||
      getRuntimeEnvVar("DATABASE_URL")?.trim();

    if (!connectionString) {
      throw new Error(
        "PostgreSQL connection unavailable: configure Cloudflare Hyperdrive (HYPERDRIVE) or DATABASE_URL.",
      );
    }

    const adapter = new PrismaPg({
      connectionString,
      max: 1,
      idleTimeoutMillis: 50,
    });

    return new PrismaClient({
      adapter,
      transactionOptions: {
        maxWait: 10_000,
        timeout: 25_000,
      },
      log: PRISMA_LOG_LEVELS,
    });
  }

  const resolved = normalizePoolerDatabaseUrl(databaseUrl);
  return new PrismaClient({
    ...(resolved ? { datasources: { db: { url: resolved } } } : {}),
    transactionOptions: {
      maxWait: 10_000,
      timeout: 25_000,
    },
    log: PRISMA_LOG_LEVELS,
  });
}

const getRequestScopedPrimaryPrisma = cache(() => createConfiguredPrismaClient());
const getRequestScopedReadPrisma = cache(() => {
  const readUrl = getRuntimeEnvVar("DATABASE_READ_URL")?.trim();
  return readUrl ? createConfiguredPrismaClient(readUrl) : getRequestScopedPrimaryPrisma();
});

function createWorkersPrismaProxy(getClient: () => PrismaClient): PrismaClient {
  return new Proxy({} as PrismaClient, {
    get(_target, prop) {
      const client = getClient() as unknown as Record<PropertyKey, unknown>;
      const value = client[prop];
      return typeof value === "function" ? value.bind(client) : value;
    },
  });
}

const resolvedDatabaseUrl = normalizePoolerDatabaseUrl(process.env.DATABASE_URL);
const resolvedReadDatabaseUrl = normalizePoolerDatabaseUrl(
  process.env.DATABASE_READ_URL?.trim() || process.env.DATABASE_URL,
);

export const db: PrismaClient = isCloudflareWorkersRuntime()
  ? createWorkersPrismaProxy(getRequestScopedPrimaryPrisma)
  : globalForPrisma.prisma && globalForPrisma.prismaUrl === resolvedDatabaseUrl
    ? globalForPrisma.prisma
    : createConfiguredPrismaClient(process.env.DATABASE_URL);

export const hasDedicatedReadReplica: boolean = Boolean(
  process.env.DATABASE_READ_URL?.trim() &&
    resolvedReadDatabaseUrl &&
    resolvedReadDatabaseUrl !== resolvedDatabaseUrl,
);

/**
 * Read-replica Prisma client (DATABASE_READ_URL). Falls back seamlessly to primary `db`
 * when no separate read replica URL is provisioned.
 */
export const dbRead: PrismaClient = isCloudflareWorkersRuntime()
  ? createWorkersPrismaProxy(getRequestScopedReadPrisma)
  : !hasDedicatedReadReplica
    ? db
    : globalForPrisma.prismaRead && globalForPrisma.prismaReadUrl === resolvedReadDatabaseUrl
      ? globalForPrisma.prismaRead
      : createConfiguredPrismaClient(process.env.DATABASE_READ_URL);

// Cache PrismaClient across module reloads in long-lived Node.js runtimes only.
if (!isCloudflareWorkersRuntime()) {
  globalForPrisma.prisma = db;
  globalForPrisma.prismaUrl = resolvedDatabaseUrl;
  if (hasDedicatedReadReplica) {
    globalForPrisma.prismaRead = dbRead;
    globalForPrisma.prismaReadUrl = resolvedReadDatabaseUrl;
  }
}
