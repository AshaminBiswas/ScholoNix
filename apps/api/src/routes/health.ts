import type { FastifyInstance } from "fastify";
import { checkDatabaseHealth } from "@/server/database/health";
import { checkRedisHealth } from "@/server/integrations/redis/health";

export async function registerHealthRoutes(app: FastifyInstance): Promise<void> {
  app.get("/api/health", async (_request, reply) => {
    return reply.code(200).send({
      status: "ok",
      service: "scholonix-fastify-api",
      timestamp: new Date().toISOString(),
    });
  });

  app.get("/api/health/readiness", async (_request, reply) => {
    const [database, redis] = await Promise.all([
      checkDatabaseHealth(),
      checkRedisHealth(),
    ]);

    const isReady = database.status === "healthy" && redis.status === "healthy";
    return reply.code(isReady ? 200 : 503).send({
      status: isReady ? "ready" : "degraded",
      timestamp: new Date().toISOString(),
      checks: {
        database,
        redis,
      },
    });
  });
}
