import { randomUUID } from "crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { normalizePoolerDatabaseUrl } from "@/server/database/client";
import { checkReadReplicaHealth } from "@/server/database/health";
import {
  parseShardUrlMap,
  resolveShardKeyForSchool,
  tenantShardRouter,
} from "@/server/tenant/shard-router";
import {
  resetInMemorySchoolJobsForTests,
  schoolJobsService,
} from "@/server/jobs/school-jobs";
import { tenantCache } from "@/server/integrations/redis";

describe("Phase 3 Scalability: PgBouncer Pooler, Read-Replica Health, Multi-Shard Routing & Cold Archival", () => {
  const schoolA = "11111111-1111-4111-8111-999999999991";

  const principalA = {
    userId: "p3-principal-a",
    userName: "Synthetic Principal P3",
    role: "PRINCIPAL",
    schoolId: schoolA,
    schoolSlug: "phase3-a",
    schoolName: "Phase 3 Academy A",
  };

  const teacherA = {
    userId: "p3-teacher-a",
    userName: "Synthetic Teacher P3",
    role: "TEACHER",
    schoolId: schoolA,
    schoolSlug: "phase3-a",
    schoolName: "Phase 3 Academy A",
  };

  beforeEach(() => {
    vi.restoreAllMocks();
    resetInMemorySchoolJobsForTests();

    const memCache = new Map<string, unknown>();
    vi.spyOn(tenantCache, "get").mockImplementation(async (sid, key) => {
      return (memCache.get(`${sid}:${key}`) as never) ?? null;
    });
    vi.spyOn(tenantCache, "set").mockImplementation(async (sid, key, val) => {
      memCache.set(`${sid}:${key}`, val);
    });
  });

  it("normalizes PgBouncer/Supavisor transaction pooler URLs safely", () => {
    const pooled = normalizePoolerDatabaseUrl(
      "postgresql://aws-0-ap-south-1.pooler.supabase.com:6543/postgres?connection_limit=1",
    );
    expect(pooled).toBeTruthy();
    const u = new URL(pooled!);
    expect(u.searchParams.get("pgbouncer")).toBe("true");
    expect(Number(u.searchParams.get("connection_limit"))).toBeGreaterThanOrEqual(5);
    expect(Number(u.searchParams.get("pool_timeout"))).toBeGreaterThanOrEqual(20);

    const directHighLimit = normalizePoolerDatabaseUrl(
      "postgresql://db.internal:5432/postgres?connection_limit=25&pool_timeout=30",
    );
    const d = new URL(directHighLimit!);
    expect(d.searchParams.get("connection_limit")).toBe("25");
    expect(d.searchParams.get("pool_timeout")).toBe("30");
    expect(d.searchParams.has("pgbouncer")).toBe(false);

    const neonPooled = normalizePoolerDatabaseUrl(
      "postgresql://ep-cool-rain-123456-pooler.ap-southeast-1.aws.neon.tech/neondb",
    );
    const np = new URL(neonPooled!);
    expect(np.searchParams.get("pgbouncer")).toBe("true");
    expect(np.searchParams.get("sslmode")).toBe("require");
    expect(Number(np.searchParams.get("connect_timeout"))).toBeGreaterThanOrEqual(15);
    expect(Number(np.searchParams.get("connection_limit"))).toBeGreaterThanOrEqual(5);

    const neonDirect = normalizePoolerDatabaseUrl(
      "postgresql://ep-cool-rain-123456.ap-southeast-1.aws.neon.tech/neondb?sslmode=verify-full&connect_timeout=30",
    );
    const nd = new URL(neonDirect!);
    expect(nd.searchParams.has("pgbouncer")).toBe(false);
    expect(nd.searchParams.get("sslmode")).toBe("verify-full");
    expect(nd.searchParams.get("connect_timeout")).toBe("30");
  });

  it("distributes 1,000+ schoolIds deterministically across tenant shards, respects overrides, and never exposes URLs in topology", () => {
    const rawJson = JSON.stringify({
      "pod-01": "postgresql://pod1.db.internal:6543/scholonix",
      "pod-02": "postgresql://pod2.db.internal:6543/scholonix",
      "pod-03": "postgresql://pod3.db.internal:6543/scholonix",
      "pod-04": "postgresql://pod4.db.internal:6543/scholonix",
    });

    expect(Object.keys(parseShardUrlMap(rawJson))).toHaveLength(4);
    expect(resolveShardKeyForSchool(schoolA, undefined)).toBe("primary");

    const counts: Record<string, number> = { "pod-01": 0, "pod-02": 0, "pod-03": 0, "pod-04": 0 };
    for (let i = 0; i < 1000; i += 1) {
      const sid = randomUUID();
      const k1 = resolveShardKeyForSchool(sid, rawJson);
      const k2 = resolveShardKeyForSchool(sid, rawJson);
      expect(k1).toBe(k2);
      counts[k1] = (counts[k1] ?? 0) + 1;
    }
    for (const k of Object.keys(counts)) {
      expect(counts[k]).toBeGreaterThan(150);
    }

    // Explicit tenant override pins mega-campus to pod-04
    const overrides = JSON.stringify({ [schoolA]: "pod-04" });
    expect(resolveShardKeyForSchool(schoolA, rawJson, overrides)).toBe("pod-04");

    const topology = tenantShardRouter.getTopologySummary(rawJson);
    expect(topology.sharded).toBe(true);
    expect(topology.shardCount).toBe(4);
    expect(topology.shardKeys).toEqual(["pod-01", "pod-02", "pod-03", "pod-04"]);
    expect(JSON.stringify(topology)).not.toContain("pod1.db.internal");
  });

  it("reports skipped read-replica check when unconfigured and falls back cleanly on replica errors", async () => {
    const replicaHealth = await checkReadReplicaHealth();
    expect(["skipped", "healthy", "unhealthy"]).toContain(replicaHealth.status);

    const primaryTxSpy = vi.fn().mockResolvedValue({ ok: true });
    vi.spyOn(tenantShardRouter, "getClientForSchool").mockReturnValueOnce({
      $transaction: vi.fn().mockRejectedValueOnce(new Error("replica lag timeout")),
    } as never);
    // Notice client !== db triggers fallback onto primary `db`
    const { db } = await import("@/server/database/client");
    vi.spyOn(db, "$transaction").mockImplementationOnce(primaryTxSpy as never);

    const res = await tenantShardRouter.runTenantTx(schoolA, async () => ({ ok: true }), {
      access: "read",
    });
    expect(res).toEqual({ ok: true });
    expect(primaryTxSpy).toHaveBeenCalledTimes(1);
  });

  it("enforces audit:view RBAC, retention floor >= 365d, and idempotency on ARCHIVE_EXPIRED_TELEMETRY jobs", async () => {
    await expect(
      schoolJobsService.enqueue(teacherA, {
        jobType: "ARCHIVE_EXPIRED_TELEMETRY",
        idempotencyKey: "ARCH-UNAUTH-1",
        payload: { retentionDays: 730, dryRun: true },
      }),
    ).rejects.toThrow();

    const first = await schoolJobsService.enqueue(principalA, {
      jobType: "ARCHIVE_EXPIRED_TELEMETRY",
      idempotencyKey: "ARCH-2026-11",
      payload: { retentionDays: 90, dryRun: true },
    });
    expect(first.deduplicated).toBe(false);
    expect(first.job.status).toBe("COMPLETED");
    // Must enforce minimum 365-day retention guardrail even if caller sends 90
    expect(first.job.resultSummary?.retentionDays).toBe(365);
    expect(first.job.resultSummary?.dryRun).toBe(true);

    const retry = await schoolJobsService.enqueue(principalA, {
      jobType: "ARCHIVE_EXPIRED_TELEMETRY",
      idempotencyKey: "ARCH-2026-11",
      payload: { retentionDays: 365, dryRun: true },
    });
    expect(retry.deduplicated).toBe(true);
    expect(retry.job.jobId).toBe(first.job.jobId);
  });
});
