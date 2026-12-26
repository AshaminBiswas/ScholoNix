import { NextResponse } from "next/server";
import { recordHttpRequestMetric } from "@/lib/observability/metrics";
import { checkDatabaseHealth, checkReadReplicaHealth } from "@/server/database/health";
import { checkRedisHealth } from "@/server/integrations/redis/health";
import { getOutboxDepthSummary } from "@/server/jobs/outbox-repository";
import { inspectServerRuntimeParity } from "@/server/system/runtime-parity";

export const dynamic = "force-dynamic";

/**
 * Readiness probe endpoint.
 * Verifies backing datastores (PostgreSQL, optional read replica, Redis),
 * reports non-PII outbox queue depth and cross-process parity status.
 */
export async function GET() {
  const startMs = performance.now();
  const [database, redis, readReplica, outbox] = await Promise.all([
    checkDatabaseHealth(),
    checkRedisHealth(),
    checkReadReplicaHealth(),
    getOutboxDepthSummary(),
  ]);

  const parity = inspectServerRuntimeParity();
  const isReady = database.status === "healthy" && redis.status === "healthy";
  const status = isReady ? 200 : 503;

  recordHttpRequestMetric({
    method: "GET",
    route: "/api/health/readiness",
    status,
    durationSeconds: Math.max(0, (performance.now() - startMs) / 1000),
  });

  return NextResponse.json(
    {
      status: isReady ? "ready" : "degraded",
      timestamp: new Date().toISOString(),
      checks: {
        database,
        redis,
        readReplica,
      },
      outbox,
      parity,
    },
    { status },
  );
}
