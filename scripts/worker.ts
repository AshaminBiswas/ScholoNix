import "./env-bootstrap";
import { logger } from "@/lib/logger";
import { startWorkerRuntime } from "@/server/jobs/worker-runtime";

const runtime = await startWorkerRuntime();

let shuttingDown = false;
async function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info({ signal, workerId: runtime.workerId }, "[Worker] Shutting down durable worker gracefully...");
  await runtime.close();
  process.exit(0);
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
