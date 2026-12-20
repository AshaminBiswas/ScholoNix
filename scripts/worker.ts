import { logger } from "@/lib/logger";
import { closeRedisConnection, closeRedisSubscriber } from "@/server/integrations/redis";
import { startSchoolJobWorkers } from "@/server/jobs/school-jobs";

const concurrency = Math.max(1, Number(process.env.WORKER_CONCURRENCY || "8"));
const worker = await startSchoolJobWorkers(concurrency);

logger.info({ concurrency }, "[Worker] ScholoNix BullMQ school job worker started");

async function shutdown(signal: string) {
  logger.info({ signal }, "[Worker] Shutting down BullMQ worker gracefully...");
  await worker.close().catch(() => {});
  await closeRedisSubscriber().catch(() => {});
  await closeRedisConnection().catch(() => {});
  process.exit(0);
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
