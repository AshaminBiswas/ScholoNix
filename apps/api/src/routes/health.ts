import type { FastifyInstance } from "fastify";
import { checkDatabaseHealth, checkReadReplicaHealth } from "@/server/database/health";
import { checkRedisHealth } from "@/server/integrations/redis/health";
import { getOutboxDepthSummary } from "@/server/jobs/outbox-repository";
import { inspectServerRuntimeParity } from "@/server/system/runtime-parity";

export async function registerHealthRoutes(app: FastifyInstance): Promise<void> {
  app.get("/", async (_request, reply) => {
    return reply.code(200).send({
      status: "ok",
      service: "scholonix-fastify-api",
      message: "ScholoNix Backend API Server is running. Open http://localhost:3000 for the SaaS Web UI.",
      endpoints: {
        health: "/api/health",
        readiness: "/api/health/readiness",
      },
      timestamp: new Date().toISOString(),
    });
  });

  app.get("/api/health", async (_request, reply) => {
    return reply.code(200).send({
      status: "ok",
      service: "scholonix-fastify-api",
      timestamp: new Date().toISOString(),
    });
  });

  app.get("/api/health/readiness", async (_request, reply) => {
    const [database, redis, readReplica, outbox] = await Promise.all([
      checkDatabaseHealth(),
      checkRedisHealth(),
      checkReadReplicaHealth(),
      getOutboxDepthSummary(),
    ]);

    const parity = inspectServerRuntimeParity();
    const isReady = database.status === "healthy" && redis.status === "healthy";
    return reply.code(isReady ? 200 : 503).send({
      status: isReady ? "ready" : "degraded",
      timestamp: new Date().toISOString(),
      checks: {
        database,
        redis,
        readReplica,
      },
      outbox,
      parity,
    });
  });
}
