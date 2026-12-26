import { randomBytes, randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET as healthGet } from "@/app/api/health/route";
import { GET as readinessGet } from "@/app/api/health/readiness/route";
import { GET as metricsGet } from "@/app/api/metrics/route";
import {
  GET as outboxStatusGet,
  POST as outboxRunPost,
} from "@/app/api/platform/jobs/outbox/run/route";
import * as dbHealth from "@/server/database/health";
import * as redisHealth from "@/server/integrations/redis/health";
import {
  enqueueOutboxJobRecord,
  getOutboxDepthSummary,
  markOutboxJobFailedOrDeadLetter,
  resetInMemoryOutboxForTests,
  simulateStaleOutboxLockForTests,
} from "@/server/jobs/outbox-repository";
import {
  resetInMemorySchoolJobsForTests,
  schoolJobsService,
  sweepOutboxJobs,
} from "@/server/jobs/school-jobs";
import { startWorkerRuntime } from "@/server/jobs/worker-runtime";
import { resetMetricsRegistry } from "@/lib/observability/metrics";
import { buildFastifyApp } from "../../apps/api/src/app";
import { createRealtimeServer } from "../../apps/realtime/src/server";
import { buildCfWorkerHealthResponse } from "../../apps/realtime-cf/src/health";

describe("Steady-State 4-Process Architecture Hardening", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    resetMetricsRegistry();
    resetInMemorySchoolJobsForTests();
    resetInMemoryOutboxForTests();
    process.env = { ...originalEnv };
    delete process.env.METRICS_TOKEN;
    delete process.env.CRON_SECRET;
    delete process.env.INTERNAL_CRON_SECRET;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  it("supports durable outbox enqueue, idempotency, stale lock recovery, retry backoff, and dead-letter transitions", async () => {
    const schoolId = randomUUID();
    const otherSchoolId = randomUUID();
    const actor = {
      userId: randomUUID(),
      userName: "Principal Outbox",
      role: "PRINCIPAL",
      schoolId,
      schoolSlug: "outbox-school",
      schoolName: "Outbox Synthetic Academy",
    };

    const first = await enqueueOutboxJobRecord({
      schoolId,
      jobType: "NOTIFICATION_DISPATCH",
      idempotencyKey: "outbox-idem-1",
      triggeredBy: actor.userId,
      actor,
      payload: { channel: "IN_APP", campaignId: "cmp-outbox", recipientCount: 12 },
      maxAttempts: 2,
    });
    expect(first.deduplicated).toBe(false);
    expect(first.record.status).toBe("QUEUED");

    const dup = await enqueueOutboxJobRecord({
      schoolId,
      jobType: "NOTIFICATION_DISPATCH",
      idempotencyKey: "outbox-idem-1",
      triggeredBy: actor.userId,
      actor,
      payload: { channel: "IN_APP", campaignId: "cmp-outbox", recipientCount: 12 },
    });
    expect(dup.deduplicated).toBe(true);
    expect(dup.record.id).toBe(first.record.id);

    // Cross-tenant lookup remains strictly isolated
    await expect(
      schoolJobsService.getStatus(
        { ...actor, schoolId: otherSchoolId, schoolSlug: "other-school" },
        first.record.id,
      ),
    ).rejects.toThrow(/not found/i);

    // Simulate a crashed worker holding a stale lock > 5 minutes ago
    simulateStaleOutboxLockForTests(
      first.record.id,
      new Date(Date.now() - 10 * 60_000).toISOString(),
    );
    const sweep = await sweepOutboxJobs("test-worker-1");
    expect(sweep.claimed).toBe(1);
    expect(sweep.completed).toBe(1);
    expect(sweep.failed).toBe(0);

    // Verify failure -> retry -> DEAD_LETTER once maxAttempts exhausted
    const failJob = await enqueueOutboxJobRecord({
      schoolId,
      jobType: "STUDENT_ID_CARD_GENERATE",
      idempotencyKey: "outbox-dead-letter-1",
      triggeredBy: actor.userId,
      actor,
      payload: {},
      maxAttempts: 2,
    });
    const status1 = await markOutboxJobFailedOrDeadLetter(
      schoolId,
      failJob.record.id,
      1,
      2,
      "Transient error",
    );
    expect(status1).toBe("FAILED");
    const status2 = await markOutboxJobFailedOrDeadLetter(
      schoolId,
      failJob.record.id,
      2,
      2,
      "Permanent error",
    );
    expect(status2).toBe("DEAD_LETTER");

    const summary = await getOutboxDepthSummary();
    expect(summary.completed).toBeGreaterThanOrEqual(1);
    expect(summary.deadLetter).toBe(1);
  });

  it("protects /api/platform/jobs/outbox/run with CRON_SECRET and drains due jobs safely", async () => {
    const cronSecret = ["test", "cron", randomBytes(8).toString("hex")].join("-");
    process.env.CRON_SECRET = cronSecret;

    const unauthPost = await outboxRunPost(
      new NextRequest("http://localhost/api/platform/jobs/outbox/run", {
        method: "POST",
      }),
    );
    expect(unauthPost.status).toBe(401);

    const schoolId = randomUUID();
    const actor = {
      userId: randomUUID(),
      userName: "Principal Cron",
      role: "PRINCIPAL",
      schoolId,
      schoolSlug: "cron-school",
      schoolName: "Cron Synthetic School",
    };
    await enqueueOutboxJobRecord({
      schoolId,
      jobType: "NOTIFICATION_DISPATCH",
      idempotencyKey: "cron-sweep-1",
      triggeredBy: actor.userId,
      actor,
      payload: { channel: "IN_APP", campaignId: "cmp-cron", recipientCount: 7 },
    });

    const cronRes = await outboxRunPost(
      new NextRequest("http://localhost/api/platform/jobs/outbox/run", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-cron-secret": cronSecret,
        },
        body: JSON.stringify({ limit: 10 }),
      }),
    );
    expect(cronRes.status).toBe(200);
    const cronJson = await cronRes.json();
    expect(cronJson.success).toBe(true);
    expect(cronJson.summary.completed).toBe(1);

    const statusRes = await outboxStatusGet(
      new NextRequest("http://localhost/api/platform/jobs/outbox/run", {
        method: "GET",
        headers: { "x-cron-secret": cronSecret },
      }),
    );
    expect(statusRes.status).toBe(200);
    const statusText = await statusRes.text();
    expect(statusText).not.toContain(cronSecret);
    const statusJson = JSON.parse(statusText);
    expect(statusJson.parity.processes.worker.outboxMode).toBeTruthy();
  });

  it("populates Prometheus HTTP metrics from Next health/readiness and Fastify API hooks", async () => {
    vi.spyOn(dbHealth, "checkDatabaseHealth").mockResolvedValue({
      status: "healthy",
      latencyMs: 2,
    });
    vi.spyOn(redisHealth, "checkRedisHealth").mockResolvedValue({
      status: "healthy",
      latencyMs: 1,
      provider: "ioredis",
    });

    const hRes = healthGet();
    expect(hRes.status).toBe(200);

    const rRes = await readinessGet();
    expect(rRes.status).toBe(200);
    const rJson = await rRes.json();
    expect(rJson.parity.processes.web.databaseConfigured).toBeTypeOf("boolean");
    expect(rJson.outbox).toBeDefined();

    const fastify = await buildFastifyApp({
      logger: false,
      mountLegacyNextRoutes: false,
    });
    try {
      const fHealth = await fastify.inject({ method: "GET", url: "/api/health" });
      expect(fHealth.statusCode).toBe(200);
    } finally {
      await fastify.close();
    }

    const metricsRes = metricsGet(new NextRequest("http://localhost/api/metrics"));
    expect(metricsRes.status).toBe(200);
    const promText = await metricsRes.text();
    expect(promText).toContain('scholonix_http_requests_total{method="GET",route="/api/health",status="200"} 2');
    expect(promText).toContain('scholonix_http_requests_total{method="GET",route="/api/health/readiness",status="200"} 1');
  });

  it("runs worker runtime sweep loop and exposes optional /health and /readiness probes", async () => {
    vi.spyOn(dbHealth, "checkDatabaseHealth").mockResolvedValue({
      status: "healthy",
      latencyMs: 1,
    });
    vi.spyOn(redisHealth, "checkRedisHealth").mockResolvedValue({
      status: "healthy",
      latencyMs: 1,
      provider: "ioredis",
    });

    const runtime = await startWorkerRuntime({
      healthPort: 0,
      pollIntervalMs: 60_000,
      workerId: "test-worker-runtime",
    });
    try {
      const snap = runtime.getSnapshot();
      expect(snap.service).toBe("scholonix-worker");
      expect(snap.workerId).toBe("test-worker-runtime");
      const addr = runtime.httpServer?.address();
      expect(addr && typeof addr === "object").toBe(true);
      if (addr && typeof addr === "object") {
        const probeRes = await fetch(`http://127.0.0.1:${addr.port}/health`);
        expect(probeRes.status).toBe(200);
        const probeJson = await probeRes.json();
        expect(probeJson.ok).toBe(true);
      }
    } finally {
      await runtime.close();
    }
  });

  it("fails closed on Node realtime /metrics in production without METRICS_TOKEN and enforces CF Worker /readiness status", async () => {
    const rt = createRealtimeServer({
      port: 0,
      nodeEnv: "production",
      socketTokenSecret: randomBytes(24).toString("hex"),
      metricsToken: null,
    });
    const started = await rt.start();
    try {
      const metricsBlocked = await fetch(`http://127.0.0.1:${started.port}/metrics`);
      expect(metricsBlocked.status).toBe(403);

      const rtHealth = await fetch(`http://127.0.0.1:${started.port}/health`);
      expect(rtHealth.status).toBe(200);
      const rtHealthJson = await rtHealth.json();
      expect(rtHealthJson.capabilities.socketAuthReady).toBe(true);
    } finally {
      await rt.close();
    }

    const cfUnready = buildCfWorkerHealthResponse("/readiness", {}, {});
    expect(cfUnready.status).toBe(503);
    const cfUnreadyJson = await cfUnready.json();
    expect(cfUnreadyJson.ready).toBe(false);

    const cfLive = buildCfWorkerHealthResponse("/health", {}, {});
    expect(cfLive.status).toBe(200);

    const cfReady = buildCfWorkerHealthResponse("/readiness", {
      SOCKET_TOKEN_SECRET: randomBytes(24).toString("hex"),
      CORS_ORIGINS: "https://www.scholonix.com",
      BACKEND_API_URL: "https://www.scholonix.com",
    }, {});
    expect(cfReady.status).toBe(200);
    const cfReadyJson = await cfReady.json();
    expect(cfReadyJson.ready).toBe(true);
    expect(cfReadyJson.capabilities.realtimeKitConfigured).toBe(false);
    expect(cfReadyJson.capabilities.rtcProvider).toBe("unconfigured");

    const cfRealtimeReady = buildCfWorkerHealthResponse("/readiness", {
      SOCKET_TOKEN_SECRET: randomBytes(24).toString("hex"),
      CF_ACCOUNT_ID: "acc-cf-test",
      CF_REALTIME_APP_ID: "app-cf-test",
      CF_API_TOKEN: "tok-cf-test",
      CORS_ORIGINS: "https://www.scholonix.com",
      BACKEND_API_URL: "https://www.scholonix.com",
    }, {});
    expect(cfRealtimeReady.status).toBe(200);
    const cfRealtimeJson = await cfRealtimeReady.json();
    expect(cfRealtimeJson.capabilities.realtimeKitConfigured).toBe(true);
    expect(cfRealtimeJson.capabilities.rtcProvider).toBe("cloudflare-realtimekit");
  });
});
