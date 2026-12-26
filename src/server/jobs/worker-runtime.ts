import "server-only";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { timingSafeEqual } from "node:crypto";
import type { Worker } from "bullmq";
import { logger } from "@/lib/logger";
import { closeRedisConnection, closeRedisSubscriber, redis } from "@/server/integrations/redis";
import { checkDatabaseHealth } from "@/server/database/health";
import { checkRedisHealth } from "@/server/integrations/redis/health";
import {
  getOutboxDepthSummary,
  startSchoolJobWorkers,
  sweepOutboxJobs,
  shouldUseBullMqRuntime,
  type OutboxSweepSummary,
} from "./school-jobs";

export interface WorkerProbeSnapshot {
  ok: boolean;
  service: "scholonix-worker";
  workerId: string;
  bullmqRunning: boolean;
  outboxPollIntervalMs: number;
  lastSweepAt: string | null;
  lastSweepSummary: OutboxSweepSummary | null;
  totals: {
    sweeps: number;
    claimed: number;
    completed: number;
    failed: number;
    deadLettered: number;
  };
  uptimeSeconds: number;
}

export interface WorkerRuntimeOptions {
  concurrency?: number;
  pollIntervalMs?: number;
  healthPort?: number;
  workerId?: string;
}

export interface WorkerRuntimeHandle {
  workerId: string;
  worker: Worker | null;
  httpServer: Server | null;
  runSweepTick: () => Promise<OutboxSweepSummary | null>;
  getSnapshot: () => WorkerProbeSnapshot;
  close: () => Promise<void>;
}

function safeBearerMatch(authHeader: string, token: string): boolean {
  const expected = `Bearer ${token}`;
  const a = Buffer.from(authHeader, "utf8");
  const b = Buffer.from(expected, "utf8");
  return a.length > 0 && a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Starts the durable ScholoNix background runtime:
 * 1. BullMQ worker (`scholonix-school-jobs`) when TCP Redis is configured
 * 2. Periodic Postgres Transactional Outbox recovery/retry poller (`FOR UPDATE SKIP LOCKED`)
 * 3. Optional lightweight `/health`, `/readiness`, `/metrics` HTTP probe server
 */
export async function startWorkerRuntime(
  options: WorkerRuntimeOptions = {},
): Promise<WorkerRuntimeHandle> {
  const concurrency = Math.max(1, options.concurrency ?? Number(process.env.WORKER_CONCURRENCY || "8"));
  const rawPoll = options.pollIntervalMs ?? Number(process.env.OUTBOX_POLL_INTERVAL_MS || "15000");
  const pollIntervalMs = Number.isFinite(rawPoll) && rawPoll >= 3000 ? rawPoll : 15000;
  const workerId = options.workerId || `worker:${process.pid}`;

  const startedAtMs = Date.now();
  let lastSweepAt: string | null = null;
  let lastSweepSummary: OutboxSweepSummary | null = null;
  let isSweeping = false;
  let stopped = false;

  const totals = {
    sweeps: 0,
    claimed: 0,
    completed: 0,
    failed: 0,
    deadLettered: 0,
  };

  let worker: Worker | null = null;
  if (shouldUseBullMqRuntime()) {
    worker = await startSchoolJobWorkers(concurrency);
  } else {
    logger.warn(
      { workerId },
      "[Worker] BullMQ disabled (no explicit non-serverless REDIS_URL); running Postgres outbox poller only",
    );
  }

  const getSnapshot = (): WorkerProbeSnapshot => ({
    ok: !stopped,
    service: "scholonix-worker",
    workerId,
    bullmqRunning: Boolean(worker && !worker.closing),
    outboxPollIntervalMs: pollIntervalMs,
    lastSweepAt,
    lastSweepSummary,
    totals: { ...totals },
    uptimeSeconds: Math.floor((Date.now() - startedAtMs) / 1000),
  });

  const writeHeartbeat = async () => {
    if (process.env.NODE_ENV === "test") return;
    try {
      if (redis.status === "ready") {
        await redis.set(
          "scholonix:worker:heartbeat",
          JSON.stringify({
            workerId,
            ts: new Date().toISOString(),
            bullmqRunning: Boolean(worker),
            lastSweepAt,
          }),
          "EX",
          60,
        );
      }
    } catch {
      // Non-fatal heartbeat failure
    }
  };

  const runSweepTick = async (): Promise<OutboxSweepSummary | null> => {
    if (stopped || isSweeping) return null;
    isSweeping = true;
    try {
      const summary = await sweepOutboxJobs(workerId, { limit: 25 });
      lastSweepAt = new Date().toISOString();
      lastSweepSummary = summary;
      totals.sweeps += 1;
      totals.claimed += summary.claimed;
      totals.completed += summary.completed;
      totals.failed += summary.failed;
      totals.deadLettered += summary.deadLettered;
      await writeHeartbeat();
      return summary;
    } catch (err) {
      logger.error({ err, workerId }, "[Worker] Outbox sweep tick failed");
      return null;
    } finally {
      isSweeping = false;
    }
  };

  const pollTimer = setInterval(() => {
    void runSweepTick();
  }, pollIntervalMs);
  pollTimer.unref?.();

  // Trigger initial recovery sweep on startup
  void runSweepTick();

  const rawHealthPort =
    options.healthPort !== undefined
      ? options.healthPort
      : Number(process.env.WORKER_HEALTH_PORT || "0");
  const shouldBindProbeServer =
    Number.isFinite(rawHealthPort) &&
    (options.healthPort !== undefined ? rawHealthPort >= 0 : rawHealthPort > 0);
  let httpServer: Server | null = null;
  if (shouldBindProbeServer) {
    const metricsToken = process.env.METRICS_TOKEN?.trim() || "";
    const handleReq = async (req: IncomingMessage, res: ServerResponse) => {
      const url = (req.url || "/").split("?")[0];
      if (url === "/health" || url === "/") {
        res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
        res.end(JSON.stringify(getSnapshot()));
        return;
      }
      if (url === "/readiness") {
        const [database, redisHealth, outbox] = await Promise.all([
          checkDatabaseHealth(),
          checkRedisHealth(),
          getOutboxDepthSummary(),
        ]);
        const ready =
          !stopped &&
          database.status === "healthy" &&
          (!shouldUseBullMqRuntime() || redisHealth.status === "healthy");
        res.writeHead(ready ? 200 : 503, {
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
        });
        res.end(
          JSON.stringify({
            ready,
            service: "scholonix-worker",
            checks: { database, redis: redisHealth },
            outbox,
            worker: getSnapshot(),
          }),
        );
        return;
      }
      if (url === "/metrics") {
        const isProd = process.env.NODE_ENV === "production";
        if (metricsToken) {
          if (!safeBearerMatch(req.headers.authorization || "", metricsToken)) {
            res.writeHead(401, { "Content-Type": "text/plain" });
            res.end("Unauthorized");
            return;
          }
        } else if (isProd) {
          res.writeHead(403, { "Content-Type": "text/plain" });
          res.end("Forbidden: METRICS_TOKEN required in production");
          return;
        }
        const outbox = await getOutboxDepthSummary();
        res.writeHead(200, {
          "Content-Type": "text/plain; version=0.0.4; charset=utf-8",
          "Cache-Control": "no-store",
        });
        res.end(
          [
            "# HELP scholonix_worker_outbox_sweeps_total Outbox polling sweeps executed",
            "# TYPE scholonix_worker_outbox_sweeps_total counter",
            `scholonix_worker_outbox_sweeps_total ${totals.sweeps}`,
            "# HELP scholonix_worker_outbox_completed_total Outbox jobs completed",
            "# TYPE scholonix_worker_outbox_completed_total counter",
            `scholonix_worker_outbox_completed_total ${totals.completed}`,
            "# HELP scholonix_worker_outbox_dead_letter_total Outbox jobs moved to dead letter",
            "# TYPE scholonix_worker_outbox_dead_letter_total counter",
            `scholonix_worker_outbox_dead_letter_total ${totals.deadLettered}`,
            "# HELP scholonix_worker_outbox_queued Current queued outbox rows",
            "# TYPE scholonix_worker_outbox_queued gauge",
            `scholonix_worker_outbox_queued ${outbox.queued}`,
            "# HELP scholonix_worker_outbox_failed Current retry-pending failed outbox rows",
            "# TYPE scholonix_worker_outbox_failed gauge",
            `scholonix_worker_outbox_failed ${outbox.failed}`,
            "",
          ].join("\n"),
        );
        return;
      }
      res.writeHead(404, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Not Found" }));
    };

    httpServer = createServer((req, res) => {
      void handleReq(req, res);
    });
    await new Promise<void>((resolveListen) => {
      httpServer!.listen(rawHealthPort, "0.0.0.0", () => resolveListen());
    });
    logger.info({ port: rawHealthPort, workerId }, "[Worker] Worker health probe listening");
  }

  logger.info(
    { concurrency, pollIntervalMs, workerId, bullmqRunning: Boolean(worker) },
    "[Worker] ScholoNix durable background runtime started",
  );

  const close = async () => {
    stopped = true;
    clearInterval(pollTimer);
    if (httpServer) {
      await new Promise<void>((resolveClose) => httpServer!.close(() => resolveClose()));
    }
    if (worker) {
      await worker.close().catch(() => {});
    }
    await closeRedisSubscriber().catch(() => {});
    await closeRedisConnection().catch(() => {});
  };

  return {
    workerId,
    worker,
    httpServer,
    runSweepTick,
    getSnapshot,
    close,
  };
}
