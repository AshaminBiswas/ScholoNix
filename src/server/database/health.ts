import "server-only";
import { db, dbRead, hasDedicatedReadReplica } from "./client";

export interface DatabaseHealthResult {
  status: "healthy" | "unhealthy" | "skipped";
  latencyMs: number;
  error?: string;
}

/**
 * Health check utility to test PostgreSQL primary connectivity and query execution.
 * Executes a simple lightweight query and records roundtrip latency.
 */
export async function checkDatabaseHealth(): Promise<DatabaseHealthResult> {
  const startTime = Date.now();
  try {
    await db.$queryRaw`SELECT 1 as healthy;`;
    const latencyMs = Date.now() - startTime;
    return {
      status: "healthy",
      latencyMs,
    };
  } catch (error: unknown) {
    const latencyMs = Date.now() - startTime;
    const message = error instanceof Error ? error.message : "Database connection failed";
    return {
      status: "unhealthy",
      latencyMs,
      error: message,
    };
  }
}

/**
 * Checks read-replica connectivity when DATABASE_READ_URL is configured.
 */
export async function checkReadReplicaHealth(): Promise<DatabaseHealthResult> {
  if (!hasDedicatedReadReplica) {
    return { status: "skipped", latencyMs: 0 };
  }
  const startTime = Date.now();
  try {
    await dbRead.$queryRaw`SELECT 1 as replica_healthy;`;
    return {
      status: "healthy",
      latencyMs: Date.now() - startTime,
    };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Read replica check failed";
    return {
      status: "unhealthy",
      latencyMs: Date.now() - startTime,
      error: message,
    };
  }
}
