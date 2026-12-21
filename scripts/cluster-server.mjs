import cluster from "node:cluster";
import os from "node:os";
import path from "node:path";
import { existsSync } from "node:fs";
import { pathToFileURL } from "node:url";

const standaloneEntry = path.resolve(process.cwd(), ".next", "standalone", "server.js");
const requestedWorkers = Number.parseInt(process.env.WEB_CONCURRENCY || "", 10);
const cpuCount = Math.max(1, os.availableParallelism?.() ?? os.cpus().length);
const workerCount =
  Number.isFinite(requestedWorkers) && requestedWorkers > 0
    ? Math.min(requestedWorkers, 64)
    : cpuCount;

if (cluster.isPrimary) {
  if (!existsSync(standaloneEntry)) {
    console.error(
      `[cluster] Standalone build not found at ${standaloneEntry}. Run 'pnpm build' first.`,
    );
    process.exit(1);
  }

  // Round-robin dispatch across workers (consistent balancing on Linux & Windows)
  cluster.schedulingPolicy = cluster.SCHED_RR;

  const port = Number.parseInt(process.env.PORT || "3000", 10);
  console.log(
    `[cluster] Primary PID ${process.pid} starting ${workerCount} workers on port ${port} (${cpuCount} CPU cores detected)`,
  );

  let shuttingDown = false;
  for (let i = 0; i < workerCount; i += 1) {
    cluster.fork();
  }

  cluster.on("exit", (worker, code, signal) => {
    if (shuttingDown) return;
    console.error(
      `[cluster] Worker PID ${worker.process.pid} exited (code=${code}, signal=${signal}). Respawning...`,
    );
    cluster.fork();
  });

  const shutdown = (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[cluster] Received ${signal}. Shutting down ${Object.keys(cluster.workers || {}).length} workers...`);
    for (const worker of Object.values(cluster.workers || {})) {
      worker?.kill(signal);
    }
    setTimeout(() => process.exit(0), 5000).unref();
  };

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
} else {
  // Import Next.js standalone server inside each worker process
  await import(pathToFileURL(standaloneEntry).href);
}
