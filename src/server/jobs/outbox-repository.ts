import "server-only";
import { randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { logger } from "@/lib/logger";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import { tenantShardRouter } from "@/server/tenant/shard-router";

export type OutboxJobStatus = "QUEUED" | "PROCESSING" | "COMPLETED" | "FAILED" | "DEAD_LETTER";

export interface OutboxActorSnapshot {
  userId: string;
  userName: string;
  role: string;
  schoolId: string;
  schoolSlug: string;
  schoolName: string;
}

export interface OutboxJobRecord {
  id: string;
  schoolId: string;
  jobType: string;
  idempotencyKey: string;
  status: OutboxJobStatus;
  attempts: number;
  maxAttempts: number;
  triggeredBy: string;
  actor: OutboxActorSnapshot;
  payload: Record<string, unknown>;
  resultSummary: Record<string, unknown> | null;
  errorMessage: string | null;
  nextRetryAt: string;
  lockedAt: string | null;
  lockedBy: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface EnqueueOutboxInput {
  schoolId: string;
  jobType: string;
  idempotencyKey: string;
  triggeredBy: string;
  actor: OutboxActorSnapshot;
  payload: Record<string, unknown>;
  maxAttempts?: number;
}

export interface OutboxDepthSummary {
  source: "postgres" | "memory";
  queued: number;
  processing: number;
  failed: number;
  deadLetter: number;
  completed: number;
}

const DEFAULT_MAX_ATTEMPTS = 5;
const DEFAULT_STALE_LOCK_MS = 5 * 60_000;

interface InMemoryOutboxStore {
  byId: Map<string, OutboxJobRecord>;
  byCompositeKey: Map<string, string>;
}

const globalForOutbox = globalThis as unknown as {
  __scholonixOutboxStore?: InMemoryOutboxStore;
  __scholonixOutboxTableWarned?: boolean;
};

function getInMemoryOutboxStore(): InMemoryOutboxStore {
  if (!globalForOutbox.__scholonixOutboxStore) {
    globalForOutbox.__scholonixOutboxStore = {
      byId: new Map(),
      byCompositeKey: new Map(),
    };
  }
  return globalForOutbox.__scholonixOutboxStore;
}

export function resetInMemoryOutboxForTests(): void {
  globalForOutbox.__scholonixOutboxStore = {
    byId: new Map(),
    byCompositeKey: new Map(),
  };
}

export function simulateStaleOutboxLockForTests(jobId: string, lockedAtIso: string): void {
  const rec = getInMemoryOutboxStore().byId.get(jobId);
  if (!rec) return;
  rec.status = "PROCESSING";
  rec.lockedAt = lockedAtIso;
  rec.lockedBy = "stale-worker";
}

export function shouldUseOutboxDb(): boolean {
  if (process.env.NODE_ENV === "test" || Boolean(process.env.VITEST)) {
    return false;
  }
  return hasConfiguredDatabaseUrl();
}

function isMissingOutboxTableError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const code = "code" in err ? String((err as { code?: unknown }).code ?? "") : "";
  const msg = "message" in err ? String((err as { message?: unknown }).message ?? "") : "";
  return (
    code === "P2021" ||
    code === "P2022" ||
    code === "42P01" ||
    msg.includes("school_outbox_jobs")
  );
}

function warnMissingOutboxTableOnce(err: unknown): void {
  if (globalForOutbox.__scholonixOutboxTableWarned) return;
  globalForOutbox.__scholonixOutboxTableWarned = true;
  logger.warn(
    { err: err instanceof Error ? err.message : String(err) },
    "[Outbox] school_outbox_jobs table unavailable; falling back cleanly until prisma migrate deploy runs",
  );
}

function computeNextRetryAt(attempts: number): Date {
  const baseDelayMs = 5_000 * 2 ** Math.max(0, Math.min(attempts, 10));
  const cappedMs = Math.min(3_600_000, baseDelayMs);
  return new Date(Date.now() + cappedMs);
}

function mapPrismaRow(row: {
  id: string;
  schoolId: string;
  jobType: string;
  idempotencyKey: string;
  status: string;
  attempts: number;
  maxAttempts: number;
  triggeredBy: string;
  actorJson: Prisma.JsonValue;
  payloadJson: Prisma.JsonValue;
  resultSummaryJson: Prisma.JsonValue | null;
  errorMessage: string | null;
  nextRetryAt: Date;
  lockedAt: Date | null;
  lockedBy: string | null;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}): OutboxJobRecord {
  return {
    id: row.id,
    schoolId: row.schoolId,
    jobType: row.jobType,
    idempotencyKey: row.idempotencyKey,
    status: row.status as OutboxJobStatus,
    attempts: row.attempts,
    maxAttempts: row.maxAttempts,
    triggeredBy: row.triggeredBy,
    actor: (row.actorJson ?? {}) as unknown as OutboxActorSnapshot,
    payload: (row.payloadJson ?? {}) as Record<string, unknown>,
    resultSummary: (row.resultSummaryJson as Record<string, unknown> | null) ?? null,
    errorMessage: row.errorMessage ?? null,
    nextRetryAt: row.nextRetryAt.toISOString(),
    lockedAt: row.lockedAt ? row.lockedAt.toISOString() : null,
    lockedBy: row.lockedBy ?? null,
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function enqueueMemory(input: EnqueueOutboxInput): { record: OutboxJobRecord; deduplicated: boolean } {
  const store = getInMemoryOutboxStore();
  const composite = `${input.schoolId}:${input.jobType}:${input.idempotencyKey}`;
  const existingId = store.byCompositeKey.get(composite);
  if (existingId) {
    const existing = store.byId.get(existingId);
    if (existing) {
      return { record: existing, deduplicated: true };
    }
  }

  const nowIso = new Date().toISOString();
  const rec: OutboxJobRecord = {
    id: randomUUID(),
    schoolId: input.schoolId,
    jobType: input.jobType,
    idempotencyKey: input.idempotencyKey,
    status: "QUEUED",
    attempts: 0,
    maxAttempts: Math.max(1, input.maxAttempts ?? DEFAULT_MAX_ATTEMPTS),
    triggeredBy: input.triggeredBy,
    actor: input.actor,
    payload: input.payload,
    resultSummary: null,
    errorMessage: null,
    nextRetryAt: nowIso,
    lockedAt: null,
    lockedBy: null,
    completedAt: null,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  store.byId.set(rec.id, rec);
  store.byCompositeKey.set(composite, rec.id);
  return { record: rec, deduplicated: false };
}

/**
 * Atomically inserts a tenant outbox job inside an existing Prisma transaction
 * (enabling true Transactional Outbox writes alongside domain mutations).
 */
export async function enqueueOutboxJobInTx(
  tx: Prisma.TransactionClient,
  input: EnqueueOutboxInput,
): Promise<{ record: OutboxJobRecord; deduplicated: boolean }> {
  const existing = await tx.schoolOutboxJob.findUnique({
    where: {
      schoolId_jobType_idempotencyKey: {
        schoolId: input.schoolId,
        jobType: input.jobType,
        idempotencyKey: input.idempotencyKey,
      },
    },
  });
  if (existing) {
    return { record: mapPrismaRow(existing), deduplicated: true };
  }

  const created = await tx.schoolOutboxJob.create({
    data: {
      schoolId: input.schoolId,
      jobType: input.jobType,
      idempotencyKey: input.idempotencyKey,
      status: "QUEUED",
      attempts: 0,
      maxAttempts: Math.max(1, input.maxAttempts ?? DEFAULT_MAX_ATTEMPTS),
      triggeredBy: input.triggeredBy,
      actorJson: input.actor as unknown as Prisma.InputJsonValue,
      payloadJson: input.payload as unknown as Prisma.InputJsonValue,
      nextRetryAt: new Date(),
    },
  });
  return { record: mapPrismaRow(created), deduplicated: false };
}

export async function enqueueOutboxJobRecord(
  input: EnqueueOutboxInput,
): Promise<{ record: OutboxJobRecord; deduplicated: boolean }> {
  if (!shouldUseOutboxDb()) {
    return enqueueMemory(input);
  }

  try {
    return await tenantShardRouter.runTenantTx(input.schoolId, (tx) =>
      enqueueOutboxJobInTx(tx, input),
    );
  } catch (err) {
    if (isMissingOutboxTableError(err)) {
      warnMissingOutboxTableOnce(err);
      return enqueueMemory(input);
    }
    throw err;
  }
}

export async function getOutboxJobById(
  schoolId: string,
  jobId: string,
): Promise<OutboxJobRecord | null> {
  if (!shouldUseOutboxDb()) {
    const rec = getInMemoryOutboxStore().byId.get(jobId) ?? null;
    return rec && rec.schoolId === schoolId ? rec : null;
  }

  try {
    const row = await tenantShardRouter.runTenantTx(
      schoolId,
      (tx) =>
        tx.schoolOutboxJob.findFirst({
          where: { id: jobId, schoolId },
        }),
      { access: "read" },
    );
    return row ? mapPrismaRow(row) : null;
  } catch (err) {
    if (isMissingOutboxTableError(err)) {
      warnMissingOutboxTableOnce(err);
      const rec = getInMemoryOutboxStore().byId.get(jobId) ?? null;
      return rec && rec.schoolId === schoolId ? rec : null;
    }
    throw err;
  }
}

export async function listRecentOutboxJobs(
  schoolId: string,
  limit = 25,
): Promise<OutboxJobRecord[]> {
  const safeLimit = Math.max(1, Math.min(100, limit));
  if (!shouldUseOutboxDb()) {
    return Array.from(getInMemoryOutboxStore().byId.values())
      .filter((r) => r.schoolId === schoolId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, safeLimit);
  }

  try {
    const rows = await tenantShardRouter.runTenantTx(
      schoolId,
      (tx) =>
        tx.schoolOutboxJob.findMany({
          where: { schoolId },
          orderBy: { createdAt: "desc" },
          take: safeLimit,
        }),
      { access: "read" },
    );
    return rows.map(mapPrismaRow);
  } catch (err) {
    if (isMissingOutboxTableError(err)) {
      warnMissingOutboxTableOnce(err);
      return Array.from(getInMemoryOutboxStore().byId.values())
        .filter((r) => r.schoolId === schoolId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, safeLimit);
    }
    throw err;
  }
}

export async function markOutboxJobProcessing(
  schoolId: string,
  jobId: string,
  workerId: string,
): Promise<OutboxJobRecord | null> {
  if (!shouldUseOutboxDb()) {
    const rec = getInMemoryOutboxStore().byId.get(jobId);
    if (!rec || rec.schoolId !== schoolId) return null;
    rec.status = "PROCESSING";
    rec.attempts += 1;
    rec.lockedAt = new Date().toISOString();
    rec.lockedBy = workerId;
    rec.updatedAt = new Date().toISOString();
    return rec;
  }

  try {
    return await tenantShardRouter.runTenantTx(schoolId, async (tx) => {
      const updated = await tx.schoolOutboxJob.updateMany({
        where: { id: jobId, schoolId },
        data: {
          status: "PROCESSING",
          attempts: { increment: 1 },
          lockedAt: new Date(),
          lockedBy: workerId.slice(0, 100),
        },
      });
      if (updated.count === 0) return null;
      const row = await tx.schoolOutboxJob.findFirst({ where: { id: jobId, schoolId } });
      return row ? mapPrismaRow(row) : null;
    });
  } catch (err) {
    if (isMissingOutboxTableError(err)) {
      warnMissingOutboxTableOnce(err);
      return null;
    }
    throw err;
  }
}

export async function markOutboxJobCompleted(
  schoolId: string,
  jobId: string,
  resultSummary: Record<string, unknown>,
): Promise<void> {
  if (!shouldUseOutboxDb()) {
    const rec = getInMemoryOutboxStore().byId.get(jobId);
    if (!rec || rec.schoolId !== schoolId) return;
    const nowIso = new Date().toISOString();
    rec.status = "COMPLETED";
    rec.resultSummary = resultSummary;
    rec.errorMessage = null;
    rec.lockedAt = null;
    rec.lockedBy = null;
    rec.completedAt = nowIso;
    rec.updatedAt = nowIso;
    return;
  }

  try {
    await tenantShardRouter.runTenantTx(schoolId, async (tx) => {
      await tx.schoolOutboxJob.updateMany({
        where: { id: jobId, schoolId },
        data: {
          status: "COMPLETED",
          resultSummaryJson: resultSummary as Prisma.InputJsonValue,
          errorMessage: null,
          lockedAt: null,
          lockedBy: null,
          completedAt: new Date(),
        },
      });
    });
  } catch (err) {
    if (isMissingOutboxTableError(err)) {
      warnMissingOutboxTableOnce(err);
      return;
    }
    throw err;
  }
}

export async function markOutboxJobFailedOrDeadLetter(
  schoolId: string,
  jobId: string,
  attempts: number,
  maxAttempts: number,
  errorMessage: string,
): Promise<OutboxJobStatus> {
  const isDead = attempts >= maxAttempts;
  const nextStatus: OutboxJobStatus = isDead ? "DEAD_LETTER" : "FAILED";
  const nextRetry = computeNextRetryAt(attempts);

  if (!shouldUseOutboxDb()) {
    const rec = getInMemoryOutboxStore().byId.get(jobId);
    if (rec && rec.schoolId === schoolId) {
      rec.status = nextStatus;
      rec.errorMessage = errorMessage.slice(0, 500);
      rec.lockedAt = null;
      rec.lockedBy = null;
      rec.nextRetryAt = nextRetry.toISOString();
      rec.updatedAt = new Date().toISOString();
    }
    return nextStatus;
  }

  try {
    await tenantShardRouter.runTenantTx(schoolId, async (tx) => {
      await tx.schoolOutboxJob.updateMany({
        where: { id: jobId, schoolId },
        data: {
          status: nextStatus,
          errorMessage: errorMessage.slice(0, 500),
          lockedAt: null,
          lockedBy: null,
          nextRetryAt: nextRetry,
        },
      });
    });
  } catch (err) {
    if (isMissingOutboxTableError(err)) {
      warnMissingOutboxTableOnce(err);
      return nextStatus;
    }
    throw err;
  }

  return nextStatus;
}

/**
 * Claims due outbox jobs using PostgreSQL `FOR UPDATE SKIP LOCKED` and reclaims
 * locks stuck in `PROCESSING` past `staleLockMs`. Sets `app.outbox_dispatcher = 'true'`
 * strictly within the claim transaction; actual job execution must still run
 * per-job inside `tenantShardRouter.runTenantTx(job.schoolId, ...)`.
 */
export async function claimDueOutboxJobs(
  workerId: string,
  limit = 20,
  staleLockMs = DEFAULT_STALE_LOCK_MS,
): Promise<OutboxJobRecord[]> {
  const safeLimit = Math.max(1, Math.min(100, limit));
  const staleCutoff = new Date(Date.now() - Math.max(10_000, staleLockMs));
  const now = new Date();

  if (!shouldUseOutboxDb()) {
    const store = getInMemoryOutboxStore();
    const nowMs = now.getTime();
    const staleMs = staleCutoff.getTime();

    // Release stale locks in-memory with identical state transition semantics
    for (const rec of store.byId.values()) {
      if (rec.status === "PROCESSING" && rec.lockedAt && Date.parse(rec.lockedAt) < staleMs) {
        rec.status = rec.attempts >= rec.maxAttempts ? "DEAD_LETTER" : "FAILED";
        rec.lockedAt = null;
        rec.lockedBy = null;
        rec.errorMessage = rec.errorMessage || "Recovered expired worker lock";
        rec.nextRetryAt = new Date(nowMs).toISOString();
      }
    }

    const due = Array.from(store.byId.values())
      .filter(
        (rec) =>
          (rec.status === "QUEUED" || rec.status === "FAILED") &&
          Date.parse(rec.nextRetryAt) <= nowMs &&
          rec.attempts < rec.maxAttempts,
      )
      .sort((a, b) => a.nextRetryAt.localeCompare(b.nextRetryAt))
      .slice(0, safeLimit);

    const claimed: OutboxJobRecord[] = [];
    for (const rec of due) {
      rec.status = "PROCESSING";
      rec.attempts += 1;
      rec.lockedAt = now.toISOString();
      rec.lockedBy = workerId;
      rec.updatedAt = now.toISOString();
      claimed.push(rec);
    }
    return claimed;
  }

  try {
    return await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT set_config('app.outbox_dispatcher', 'true', true)`;

      // Recover stale PROCESSING locks from crashed workers
      await tx.$executeRaw`
        UPDATE "public"."school_outbox_jobs"
        SET
          "status" = CASE WHEN "attempts" >= "max_attempts" THEN 'DEAD_LETTER' ELSE 'FAILED' END,
          "locked_at" = NULL,
          "locked_by" = NULL,
          "error_message" = COALESCE("error_message", 'Recovered expired worker lock'),
          "next_retry_at" = NOW(),
          "updated_at" = NOW()
        WHERE "status" = 'PROCESSING'
          AND "locked_at" < ${staleCutoff}
      `;

      const claimedRows = await tx.$queryRaw<
        Array<{
          id: string;
          school_id: string;
          job_type: string;
          idempotency_key: string;
          status: string;
          attempts: number;
          max_attempts: number;
          triggered_by: string;
          actor_json: Prisma.JsonValue;
          payload_json: Prisma.JsonValue;
          result_summary_json: Prisma.JsonValue | null;
          error_message: string | null;
          next_retry_at: Date;
          locked_at: Date | null;
          locked_by: string | null;
          completed_at: Date | null;
          created_at: Date;
          updated_at: Date;
        }>
      >`
        WITH due AS (
          SELECT "id"
          FROM "public"."school_outbox_jobs"
          WHERE "status" IN ('QUEUED', 'FAILED')
            AND "next_retry_at" <= NOW()
            AND "attempts" < "max_attempts"
          ORDER BY "next_retry_at" ASC, "created_at" ASC
          FOR UPDATE SKIP LOCKED
          LIMIT ${safeLimit}
        )
        UPDATE "public"."school_outbox_jobs" AS j
        SET
          "status" = 'PROCESSING',
          "attempts" = j."attempts" + 1,
          "locked_at" = NOW(),
          "locked_by" = ${workerId.slice(0, 100)},
          "updated_at" = NOW()
        FROM due
        WHERE j."id" = due."id"
        RETURNING j.*
      `;

      return claimedRows.map((row) =>
        mapPrismaRow({
          id: row.id,
          schoolId: row.school_id,
          jobType: row.job_type,
          idempotencyKey: row.idempotency_key,
          status: row.status,
          attempts: row.attempts,
          maxAttempts: row.max_attempts,
          triggeredBy: row.triggered_by,
          actorJson: row.actor_json,
          payloadJson: row.payload_json,
          resultSummaryJson: row.result_summary_json,
          errorMessage: row.error_message,
          nextRetryAt: row.next_retry_at,
          lockedAt: row.locked_at,
          lockedBy: row.locked_by,
          completedAt: row.completed_at,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
        }),
      );
    });
  } catch (err) {
    if (isMissingOutboxTableError(err)) {
      warnMissingOutboxTableOnce(err);
      return [];
    }
    throw err;
  }
}

export async function getOutboxDepthSummary(): Promise<OutboxDepthSummary> {
  const empty: OutboxDepthSummary = {
    source: shouldUseOutboxDb() ? "postgres" : "memory",
    queued: 0,
    processing: 0,
    failed: 0,
    deadLetter: 0,
    completed: 0,
  };

  if (!shouldUseOutboxDb()) {
    for (const rec of getInMemoryOutboxStore().byId.values()) {
      if (rec.status === "QUEUED") empty.queued += 1;
      else if (rec.status === "PROCESSING") empty.processing += 1;
      else if (rec.status === "FAILED") empty.failed += 1;
      else if (rec.status === "DEAD_LETTER") empty.deadLetter += 1;
      else if (rec.status === "COMPLETED") empty.completed += 1;
    }
    return empty;
  }

  try {
    const grouped = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT set_config('app.outbox_dispatcher', 'true', true)`;
      return tx.schoolOutboxJob.groupBy({
        by: ["status"],
        _count: { _all: true },
      });
    });

    for (const row of grouped) {
      const count = row._count._all;
      if (row.status === "QUEUED") empty.queued = count;
      else if (row.status === "PROCESSING") empty.processing = count;
      else if (row.status === "FAILED") empty.failed = count;
      else if (row.status === "DEAD_LETTER") empty.deadLetter = count;
      else if (row.status === "COMPLETED") empty.completed = count;
    }
    return empty;
  } catch (err) {
    if (isMissingOutboxTableError(err)) {
      warnMissingOutboxTableOnce(err);
      return { ...empty, source: "memory" };
    }
    return empty;
  }
}
