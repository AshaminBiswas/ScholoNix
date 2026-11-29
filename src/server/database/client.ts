import "server-only";
import { PrismaClient } from "@prisma/client";

/**
 * Global singleton pattern for PrismaClient.
 * Prevents multiple instances being created during Next.js Hot Module Reloading (HMR)
 * in development, which would exhaust PostgreSQL connection limits.
 */
const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
  prismaUrl: string | undefined;
};

function buildResolvedDatabaseUrl(): string | undefined {
  const raw = process.env.DATABASE_URL?.trim();
  if (!raw) return undefined;
  const isServerless = Boolean(
    process.env.VERCEL ||
      process.env.VERCEL_ENV ||
      process.env.AWS_LAMBDA_FUNCTION_NAME,
  );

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
    // Automatically enable PgBouncer transaction-mode compatibility for Supabase / pooled ports
    const usesPoolerHost =
      parsed.port === "6543" || parsed.hostname.toLowerCase().includes("pooler.");
    if (usesPoolerHost && !parsed.searchParams.has("pgbouncer")) {
      parsed.searchParams.set("pgbouncer", "true");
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

const resolvedDatabaseUrl = buildResolvedDatabaseUrl();

export const db: PrismaClient =
  globalForPrisma.prisma && globalForPrisma.prismaUrl === resolvedDatabaseUrl
    ? globalForPrisma.prisma
    : new PrismaClient({
        ...(resolvedDatabaseUrl
          ? { datasources: { db: { url: resolvedDatabaseUrl } } }
          : {}),
        transactionOptions: {
          maxWait: 10_000,
          timeout: 25_000,
        },
        log:
          process.env.NODE_ENV === "development"
            ? [
                { emit: "stdout", level: "warn" },
                { emit: "stdout", level: "error" },
              ]
            : [{ emit: "stdout", level: "error" }],
      });

// Cache PrismaClient across module reloads and warm serverless container invocations
globalForPrisma.prisma = db;
globalForPrisma.prismaUrl = resolvedDatabaseUrl;
