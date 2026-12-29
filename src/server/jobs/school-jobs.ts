import "server-only";
import { randomUUID } from "crypto";
import type { Worker } from "bullmq";
import { createJobLogger } from "@/lib/logger";
import { NotFoundError, TenantNotFoundError, ValidationError } from "@/lib/errors";
import { authorize, type Permission } from "@/server/authorization/permissions";
import { tenantCache } from "@/server/integrations/redis";
import { logAuditEvent } from "@/server/security/audit-logger";
import { admissionsRepository } from "@/server/school/admissions-repository";
import { schoolDashboardService } from "@/server/school/school-dashboard-service";
import { staffService } from "@/server/school/staff-service";
import { tenantShardRouter } from "@/server/tenant/shard-router";
import { hasConfiguredDatabaseUrl } from "@/server/database/client";
import { isCloudflareWorkersRuntime, isServerlessRuntime } from "@/lib/runtime/cloudflare";
import type { TenantJobPayload } from "./index";
import {
  claimDueOutboxJobs,
  enqueueOutboxJobRecord,
  getOutboxDepthSummary,
  getOutboxJobById,
  listRecentOutboxJobs,
  markOutboxJobCompleted,
  markOutboxJobFailedOrDeadLetter,
  markOutboxJobProcessing,
  resetInMemoryOutboxForTests,
  shouldUseOutboxDb,
  type OutboxJobRecord,
} from "./outbox-repository";

export type SchoolJobType =
  | "STAFF_PAYROLL_RUN"
  | "ANALYTICS_CACHE_WARMUP"
  | "NOTIFICATION_DISPATCH"
  | "COMMS_PUSH_DISPATCH"
  | "ARCHIVE_EXPIRED_TELEMETRY"
  | "STUDENT_ID_CARD_GENERATE"
  | "FEE_RECEIPT_PDF_GENERATE"
  | "REPORT_CARD_PDF_GENERATE"
  | "CLASS_REPORT_CARDS_BULK_PDF_GENERATE";

export type SchoolJobStatusValue = "QUEUED" | "ACTIVE" | "COMPLETED" | "FAILED" | "DEAD_LETTER";

export interface SchoolJobActor {
  userId: string;
  userName: string;
  role: string;
  schoolId: string;
  schoolSlug: string;
  schoolName: string;
}

export interface SchoolJobRecord {
  jobId: string;
  schoolId: string;
  jobType: SchoolJobType;
  idempotencyKey: string;
  status: SchoolJobStatusValue;
  attempts: number;
  maxAttempts?: number;
  triggeredBy: string;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
  resultSummary: Record<string, unknown> | null;
  errorMessage: string | null;
}

export interface EnqueueSchoolJobInput {
  jobType: SchoolJobType;
  idempotencyKey: string;
  payload: Record<string, unknown>;
}

export interface OutboxSweepSummary {
  workerId: string;
  claimed: number;
  completed: number;
  failed: number;
  deadLettered: number;
}

const JOB_QUEUE_NAME = "scholonix-school-jobs";
const JOB_TTL_SECONDS = 86_400;
const DEFAULT_MAX_ATTEMPTS = 5;

const REQUIRED_PERMISSION_BY_JOB: Record<SchoolJobType, Permission> = {
  STAFF_PAYROLL_RUN: "staff:payroll:write",
  ANALYTICS_CACHE_WARMUP: "reports:view",
  NOTIFICATION_DISPATCH: "parents:communicate",
  COMMS_PUSH_DISPATCH: "notices:read",
  ARCHIVE_EXPIRED_TELEMETRY: "audit:view",
  STUDENT_ID_CARD_GENERATE: "students:read",
  FEE_RECEIPT_PDF_GENERATE: "fees:read",
  REPORT_CARD_PDF_GENERATE: "exams:read",
  CLASS_REPORT_CARDS_BULK_PDF_GENERATE: "exams:read",
};

interface InternalJobStore {
  byId: Record<string, SchoolJobRecord>;
  byIdemKey: Record<string, string>;
  recentIds: string[];
}

const globalForJobs = globalThis as unknown as {
  __scholonixJobStore?: Record<string, InternalJobStore>;
};

function getMemoryJobStore(schoolId: string): InternalJobStore {
  if (!globalForJobs.__scholonixJobStore) {
    globalForJobs.__scholonixJobStore = {};
  }
  if (!globalForJobs.__scholonixJobStore[schoolId]) {
    globalForJobs.__scholonixJobStore[schoolId] = {
      byId: {},
      byIdemKey: {},
      recentIds: [],
    };
  }
  return globalForJobs.__scholonixJobStore[schoolId]!;
}

export function resetInMemorySchoolJobsForTests(): void {
  globalForJobs.__scholonixJobStore = {};
  resetInMemoryOutboxForTests();
}

export function shouldUseBullMqRuntime(): boolean {
  if (
    process.env.NODE_ENV === "test" ||
    Boolean(process.env.VITEST) ||
    isCloudflareWorkersRuntime()
  ) {
    return false;
  }
  const redisUrl = process.env.REDIS_URL?.trim();
  if (!redisUrl) return false;
  if (isServerlessRuntime() && (redisUrl.includes("localhost") || redisUrl.includes("127.0.0.1"))) {
    return false;
  }
  return true;
}

function outboxToJobRecord(rec: OutboxJobRecord): SchoolJobRecord {
  const mappedStatus: SchoolJobStatusValue =
    rec.status === "PROCESSING" ? "ACTIVE" : (rec.status as SchoolJobStatusValue);
  return {
    jobId: rec.id,
    schoolId: rec.schoolId,
    jobType: rec.jobType as SchoolJobType,
    idempotencyKey: rec.idempotencyKey,
    status: mappedStatus,
    attempts: rec.attempts,
    maxAttempts: rec.maxAttempts,
    triggeredBy: rec.triggeredBy,
    createdAt: rec.createdAt,
    updatedAt: rec.updatedAt,
    completedAt: rec.completedAt,
    resultSummary: rec.resultSummary,
    errorMessage: rec.errorMessage,
  };
}

async function saveJobRecord(record: SchoolJobRecord): Promise<void> {
  const store = getMemoryJobStore(record.schoolId);
  store.byId[record.jobId] = record;
  store.byIdemKey[`${record.jobType}:${record.idempotencyKey}`] = record.jobId;
  if (!store.recentIds.includes(record.jobId)) {
    store.recentIds.unshift(record.jobId);
    if (store.recentIds.length > 100) store.recentIds.length = 100;
  }

  await Promise.all([
    tenantCache.set(record.schoolId, `jobs:rec:${record.jobId}`, record, JOB_TTL_SECONDS),
    tenantCache.set(
      record.schoolId,
      `jobs:idem:${record.jobType}:${record.idempotencyKey}`,
      record.jobId,
      JOB_TTL_SECONDS,
    ),
    tenantCache.set(record.schoolId, "jobs:recent", store.recentIds, JOB_TTL_SECONDS),
  ]).catch(() => {});
}

async function getJobById(schoolId: string, jobId: string): Promise<SchoolJobRecord | null> {
  if (shouldUseOutboxDb()) {
    const dbRec = await getOutboxJobById(schoolId, jobId);
    if (dbRec) {
      const mapped = outboxToJobRecord(dbRec);
      getMemoryJobStore(schoolId).byId[jobId] = mapped;
      return mapped;
    }
  }
  if (process.env.NODE_ENV !== "test") {
    const cached = await tenantCache
      .get<SchoolJobRecord>(schoolId, `jobs:rec:${jobId}`)
      .catch(() => null);
    if (cached && cached.schoolId === schoolId) {
      getMemoryJobStore(schoolId).byId[jobId] = cached;
      return cached;
    }
  }
  const mem = getMemoryJobStore(schoolId).byId[jobId];
  if (mem) return mem;
  const cached = await tenantCache
    .get<SchoolJobRecord>(schoolId, `jobs:rec:${jobId}`)
    .catch(() => null);
  return cached && cached.schoolId === schoolId ? cached : null;
}

export async function processSchoolJobPayload(
  jobId: string,
  payload: TenantJobPayload & {
    jobType: SchoolJobType;
    idempotencyKey: string;
    actor: SchoolJobActor;
  },
  options?: { preClaimedAttempts?: number; workerId?: string },
): Promise<Record<string, unknown>> {
  const { schoolId, jobType, idempotencyKey, actor, data } = payload;
  if (!schoolId?.trim()) {
    throw new TenantNotFoundError("schoolId is required to run background job.");
  }

  // Re-check tenant authorization inside the job execution boundary
  authorize(
    { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
    REQUIRED_PERMISSION_BY_JOB[jobType],
  );

  if (options?.preClaimedAttempts === undefined) {
    await markOutboxJobProcessing(
      schoolId,
      jobId,
      options?.workerId ?? (shouldUseBullMqRuntime() ? "bullmq-worker" : "inline-runner"),
    );
  }

  const existing = await getJobById(schoolId, jobId);
  const effectiveAttempts = options?.preClaimedAttempts ?? (existing ? Math.max(1, existing.attempts) : 1);
  const maxAttempts = existing?.maxAttempts ?? DEFAULT_MAX_ATTEMPTS;
  const nowIso = new Date().toISOString();
  const baseRecord: SchoolJobRecord = existing ?? {
    jobId,
    schoolId,
    jobType,
    idempotencyKey,
    status: "ACTIVE",
    attempts: effectiveAttempts,
    maxAttempts,
    triggeredBy: actor.userId,
    createdAt: nowIso,
    updatedAt: nowIso,
    completedAt: null,
    resultSummary: null,
    errorMessage: null,
  };

  await saveJobRecord({
    ...baseRecord,
    status: "ACTIVE",
    attempts: effectiveAttempts,
    updatedAt: nowIso,
  });

  const jLog = createJobLogger(jobType, jobId, schoolId);

  try {
    let resultSummary: Record<string, unknown>;

    switch (jobType) {
      case "STAFF_PAYROLL_RUN": {
        const year = Number(data.year);
        const month = Number(data.month);
        const workingDays = Number(data.workingDays ?? 26);
        const run = await staffService.createPayrollRun(actor, {
          year,
          month,
          workingDays,
          idempotencyKey,
        });
        resultSummary = {
          payrollRunId: run.id,
          year: run.year,
          month: run.month,
          totalStaff: run.totalStaff,
          status: run.status,
        };
        break;
      }

      case "ANALYTICS_CACHE_WARMUP": {
        await admissionsRepository.invalidateTenantSnapshotCache(schoolId);
        const summary = await schoolDashboardService.getDashboardData(schoolId, actor.userId);
        resultSummary = {
          warmedSchoolId: summary.school.id,
          totalStudents: summary.kpis.totalStudents.value,
          totalStaff: summary.kpis.totalStaff.value,
        };
        break;
      }

      case "NOTIFICATION_DISPATCH": {
        // Queue payloads avoid raw PII; worker resolves recipients by IDs when supplied
        const channel = String(data.channel || "IN_APP").slice(0, 30);
        const campaignId = String(data.campaignId || idempotencyKey).slice(0, 120);
        const targetUserIds = Array.isArray(data.targetUserIds)
          ? data.targetUserIds.map(String).filter(Boolean)
          : [];
        const recipientCount = Math.max(targetUserIds.length, Number(data.recipientCount || 0));

        let pushSent = 0;
        if (targetUserIds.length > 0 && channel === "PUSH") {
          const { dispatchCommsPushNotifications } = await import(
            "@/server/school/comms-push-service"
          );
          const pushRes = await dispatchCommsPushNotifications({
            schoolId,
            dedupKey: `notif:${campaignId}:${idempotencyKey}`,
            kind: "BROADCAST",
            targetUserIds,
            title: String(data.title || "School Announcement"),
            body: String(data.body || "You have a new school notification."),
            roomId: String(data.roomId || campaignId),
            hidePreview: data.hidePreview !== false,
            bypassQuietHours: Boolean(data.bypassQuietHours),
          });
          pushSent = pushRes.sent;
        }

        await logAuditEvent({
          schoolId,
          actorId: actor.userId,
          action: "NOTIFICATION_CAMPAIGN_DISPATCHED",
          entityType: "school_jobs",
          entityId: jobId,
          details: { channel, campaignId, recipientCount, pushSent },
        });
        resultSummary = {
          channel,
          campaignId,
          recipientCount,
          pushSent,
          dispatched: true,
        };
        break;
      }

      case "COMMS_PUSH_DISPATCH": {
        const { dispatchCommsPushNotifications } = await import(
          "@/server/school/comms-push-service"
        );
        const dispatchRes = await dispatchCommsPushNotifications({
          schoolId,
          dedupKey: String(data.dedupKey || idempotencyKey),
          kind: String(data.kind || "NEW_MESSAGE") as
            | "NEW_MESSAGE"
            | "INCOMING_CALL"
            | "MISSED_CALL"
            | "BROADCAST",
          targetUserIds: Array.isArray(data.targetUserIds)
            ? data.targetUserIds.map(String)
            : [],
          title: String(data.title || "ScholoNix"),
          body: String(data.body || "New update"),
          roomId: String(data.roomId || ""),
          callId: typeof data.callId === "string" ? data.callId : null,
          hidePreview: data.hidePreview !== false,
          bypassQuietHours: Boolean(data.bypassQuietHours),
          quietHoursStart:
            typeof data.quietHoursStart === "string" ? data.quietHoursStart : null,
          quietHoursEnd:
            typeof data.quietHoursEnd === "string" ? data.quietHoursEnd : null,
          quietHoursTz:
            typeof data.quietHoursTz === "string" ? data.quietHoursTz : null,
        });
        resultSummary = dispatchRes as unknown as Record<string, unknown>;
        break;
      }

      case "ARCHIVE_EXPIRED_TELEMETRY": {
        const retentionDays = Math.max(365, Math.min(3650, Number(data.retentionDays || 730)));
        const dryRun = data.dryRun !== false;
        const cutoff = new Date(Date.now() - retentionDays * 86_400_000);
        let eligibleAuditLogs = 0;
        let eligibleAttendanceEntries = 0;

        if (process.env.NODE_ENV !== "test" && hasConfiguredDatabaseUrl()) {
          const counts = await tenantShardRouter.runTenantTx(
            schoolId,
            async (tx) => {
              const [aud, att] = await Promise.all([
                tx.auditLog.count({ where: { schoolId, createdAt: { lt: cutoff } } }),
                tx.attendanceEntry.count({ where: { schoolId, createdAt: { lt: cutoff } } }),
              ]);
              return { aud, att };
            },
            { access: "read" },
          );
          eligibleAuditLogs = counts.aud;
          eligibleAttendanceEntries = counts.att;
        }

        await logAuditEvent({
          schoolId,
          actorId: actor.userId,
          action: "TELEMETRY_ARCHIVAL_SCANNED",
          entityType: "school_jobs",
          entityId: jobId,
          details: {
            retentionDays,
            cutoffIso: cutoff.toISOString(),
            dryRun,
            eligibleAuditLogs,
            eligibleAttendanceEntries,
          },
        });

        resultSummary = {
          retentionDays,
          cutoffIso: cutoff.toISOString(),
          dryRun,
          eligibleAuditLogs,
          eligibleAttendanceEntries,
        };
        break;
      }

      case "STUDENT_ID_CARD_GENERATE": {
        const targetStudentId = String(data.studentId || "").trim();
        const targetAdmissionNo = String(data.admissionNumber || "").trim();
        if (!targetStudentId && !targetAdmissionNo) {
          throw new ValidationError("studentId or admissionNumber is required.");
        }

        const [{ studentRepository }, { resolveSchoolBrand }, { buildStudentIdCardsPdf }] =
          await Promise.all([
            import("@/server/school/student-repository"),
            import("@/server/pdf/core"),
            import("@/server/pdf/builders/student-pdf"),
          ]);

        const snapshot = await studentRepository.getSnapshot(schoolId);
        const student = snapshot.students.find(
          (s) =>
            (targetStudentId && s.id === targetStudentId) ||
            (targetAdmissionNo && s.admissionNumber === targetAdmissionNo),
        );
        if (!student) {
          throw new NotFoundError("Student");
        }

        const schoolBrand = await resolveSchoolBrand({
          schoolId,
          fallbackName: actor.schoolName,
          fallbackSlug: actor.schoolSlug,
        });
        const tpl = snapshot.settings.idCardConfig.defaultTemplate;

        const pdfResult = await buildStudentIdCardsPdf({
          schoolName: schoolBrand.name,
          schoolLogoUrl: schoolBrand.logoUrl,
          students: [student],
          settings: snapshot.settings,
          primaryColor: tpl?.primaryColor,
          secondaryColor: tpl?.secondaryColor,
          accentColor: tpl?.accentColor,
          fontId: tpl?.fontId,
          layoutMode: "cr80",
          showLanyardSlot: tpl?.showLanyardSlot ?? true,
          includeBleedMarks: tpl?.includeBleedMarks ?? false,
        });

        await logAuditEvent({
          schoolId,
          actorId: actor.userId,
          action: "STUDENT_ID_CARD_AUTO_GENERATED",
          entityType: "StudentIdCards",
          entityId: student.id,
          details: {
            jobId,
            admissionNumber: student.admissionNumber,
            filename: pdfResult.filename,
            pageCount: pdfResult.pageCount,
            sizeBytes: pdfResult.buffer.byteLength,
            trigger: String(data.trigger || "ADMISSION"),
          },
        });

        resultSummary = {
          generated: true,
          studentId: student.id,
          admissionNumber: student.admissionNumber,
          filename: pdfResult.filename,
          pageCount: pdfResult.pageCount,
          sizeBytes: pdfResult.buffer.byteLength,
        };
        break;
      }

      case "FEE_RECEIPT_PDF_GENERATE": {
        const paymentId = String(data.paymentId || "").trim();
        const receiptNumber = String(data.receiptNumber || "").trim();
        if (!paymentId && !receiptNumber) {
          throw new ValidationError("paymentId or receiptNumber is required.");
        }

        const [
          { feesService },
          { resolveSchoolBrand },
          { buildFeeReceiptPdf },
          { pdfArtifactStore },
        ] = await Promise.all([
          import("@/server/school/fees-service"),
          import("@/server/pdf/core"),
          import("@/server/pdf/builders/finance-pdf"),
          import("@/server/pdf/artifact-store"),
        ]);

        const receiptData = await feesService.getReceiptForPdf({
          actor: {
            userId: actor.userId,
            userName: actor.userName,
            role: "SCHOOL_ADMIN",
            schoolId,
            schoolSlug: actor.schoolSlug,
            schoolName: actor.schoolName,
          },
          paymentId: paymentId || null,
          receiptNumber: receiptNumber || null,
        });

        const versionTag = receiptData.payment.isReversed ? "reversed" : "v1";
        const schoolBrand = await resolveSchoolBrand({
          schoolId,
          fallbackName: receiptData.schoolName || actor.schoolName,
          fallbackSlug: actor.schoolSlug,
        });

        const pdfResult = await buildFeeReceiptPdf({
          schoolId,
          schoolName: receiptData.schoolName,
          schoolSlug: actor.schoolSlug,
          schoolBrand,
          payment: receiptData.payment,
          ledger: receiptData.ledger,
        });

        const stored = await pdfArtifactStore.putArtifact({
          schoolId,
          documentType: "FEE_RECEIPT",
          entityKey: receiptData.payment.receiptNumber,
          versionTag,
          result: pdfResult,
        });

        await logAuditEvent({
          schoolId,
          actorId: actor.userId,
          action: "FEE_RECEIPT_PDF_AUTO_GENERATED",
          entityType: "FeePayment",
          entityId: receiptData.payment.id,
          details: {
            jobId,
            receiptNumber: receiptData.payment.receiptNumber,
            versionTag,
            storageKey: stored.storageKey,
            provider: stored.provider,
            sizeBytes: stored.sizeBytes,
            sha256: stored.sha256,
            trigger: String(data.trigger || "PAYMENT_VERIFIED"),
          },
        });

        resultSummary = {
          generated: true,
          paymentId: receiptData.payment.id,
          receiptNumber: receiptData.payment.receiptNumber,
          versionTag,
          storageKey: stored.storageKey,
          provider: stored.provider,
          filename: stored.filename,
          pageCount: stored.pageCount,
          sizeBytes: stored.sizeBytes,
          sha256: stored.sha256,
        };
        break;
      }

      case "REPORT_CARD_PDF_GENERATE": {
        const examId = String(data.examId || "").trim();
        const studentId = String(data.studentId || "").trim();
        if (!examId || !studentId) {
          throw new ValidationError("examId and studentId are required.");
        }

        const [
          { examsService },
          { resolveSchoolBrand },
          { buildReportCardPdf },
          { pdfArtifactStore },
          { computeReportCardRevisionHash },
        ] = await Promise.all([
          import("@/server/school/exams-service"),
          import("@/server/pdf/core"),
          import("@/server/pdf/builders/student-pdf"),
          import("@/server/pdf/artifact-store"),
          import("@/modules/exams/report-card-themes"),
        ]);

        const cardData = await examsService.getReportCardData({
          actor: {
            userId: actor.userId,
            userName: actor.userName,
            role: "SCHOOL_ADMIN",
            schoolId,
            schoolSlug: actor.schoolSlug,
            schoolName: actor.schoolName,
          },
          examId,
          studentId,
          allowDraftPreview: true,
        });

        const revisionHash = computeReportCardRevisionHash({
          status: cardData.exam.status,
          updatedAt: cardData.exam.updatedAt,
          marks: cardData.result.subjects.map((s) => [s.paperId, s.marksObtained, s.isAbsent, s.grade]),
          themeRevision: cardData.themeRevision,
          themeId: cardData.themeConfig.themeId,
          themePrimary: cardData.themeConfig.primaryHex,
        });
        const versionTag = `${cardData.exam.status.toLowerCase()}-${revisionHash}`;

        const schoolBrand = await resolveSchoolBrand({
          schoolId,
          fallbackName: cardData.schoolName || actor.schoolName,
          fallbackSlug: actor.schoolSlug,
        });

        const pdfResult = await buildReportCardPdf({
          schoolId,
          schoolName: cardData.schoolName,
          schoolSlug: actor.schoolSlug,
          schoolBrand,
          exam: cardData.exam,
          result: cardData.result,
          gradingScale: cardData.gradingScale,
          themeConfig: cardData.themeConfig,
          classAveragePct: cardData.classAveragePct,
        });

        const stored = await pdfArtifactStore.putArtifact({
          schoolId,
          documentType: "REPORT_CARD",
          entityKey: `${cardData.exam.id}_${cardData.result.studentId}`,
          versionTag,
          result: pdfResult,
        });

        resultSummary = {
          generated: true,
          examId: cardData.exam.id,
          studentId: cardData.result.studentId,
          versionTag,
          storageKey: stored.storageKey,
          provider: stored.provider,
          sizeBytes: stored.sizeBytes,
          sha256: stored.sha256,
        };
        break;
      }

      case "CLASS_REPORT_CARDS_BULK_PDF_GENERATE": {
        const examId = String(data.examId || "").trim();
        const className = String(data.className || "").trim();
        const sectionName = String(data.sectionName || "ALL").trim() || "ALL";
        if (!examId || !className) {
          throw new ValidationError("examId and className are required.");
        }

        const [
          { examsService },
          { resolveSchoolBrand },
          { buildBulkClassReportCardsPdf },
          { pdfArtifactStore },
          { computeReportCardRevisionHash },
        ] = await Promise.all([
          import("@/server/school/exams-service"),
          import("@/server/pdf/core"),
          import("@/server/pdf/builders/student-pdf"),
          import("@/server/pdf/artifact-store"),
          import("@/modules/exams/report-card-themes"),
        ]);

        const bulkData = await examsService.getClassReportCardsForBulkPdf({
          actor: {
            userId: actor.userId,
            userName: actor.userName,
            role: "SCHOOL_ADMIN",
            schoolId,
            schoolSlug: actor.schoolSlug,
            schoolName: actor.schoolName,
          },
          examId,
          className,
          sectionName,
          allowDraftPreview: true,
        });

        const revisionHash = computeReportCardRevisionHash({
          status: bulkData.exam.status,
          updatedAt: bulkData.exam.updatedAt,
          students: bulkData.results.map((r) => [r.studentId, r.totalObtainedMarks, r.grade]),
          themeRevision: bulkData.themeRevision,
          themeId: bulkData.themeConfig.themeId,
          themePrimary: bulkData.themeConfig.primaryHex,
        });
        const versionTag = `${bulkData.exam.status.toLowerCase()}-${revisionHash}`;
        const classKey = `bulk_${bulkData.exam.id}_${bulkData.className}_${bulkData.sectionName}`;

        const schoolBrand = await resolveSchoolBrand({
          schoolId,
          fallbackName: bulkData.schoolName || actor.schoolName,
          fallbackSlug: actor.schoolSlug,
        });

        const pdfResult = await buildBulkClassReportCardsPdf({
          schoolId,
          schoolName: bulkData.schoolName,
          schoolSlug: actor.schoolSlug,
          schoolBrand,
          exam: bulkData.exam,
          className: bulkData.className,
          sectionName: bulkData.sectionName,
          results: bulkData.results,
          gradingScale: bulkData.gradingScale,
          themeConfig: bulkData.themeConfig,
          classAveragePct: bulkData.classAveragePct,
        });

        const stored = await pdfArtifactStore.putArtifact({
          schoolId,
          documentType: "REPORT_CARD",
          entityKey: classKey,
          versionTag,
          result: pdfResult,
        });

        resultSummary = {
          generated: true,
          examId: bulkData.exam.id,
          className: bulkData.className,
          sectionName: bulkData.sectionName,
          studentCount: bulkData.results.length,
          pageCount: stored.pageCount,
          versionTag,
          storageKey: stored.storageKey,
          provider: stored.provider,
          sizeBytes: stored.sizeBytes,
          sha256: stored.sha256,
        };
        break;
      }

      default:
        throw new ValidationError(`Unsupported background job type '${String(jobType)}'.`);
    }

    const doneIso = new Date().toISOString();
    await markOutboxJobCompleted(schoolId, jobId, resultSummary);
    await saveJobRecord({
      ...baseRecord,
      status: "COMPLETED",
      attempts: effectiveAttempts,
      updatedAt: doneIso,
      completedAt: doneIso,
      resultSummary,
      errorMessage: null,
    });
    jLog.info({ resultSummary }, "Background tenant job completed");
    return resultSummary;
  } catch (err) {
    const failIso = new Date().toISOString();
    const message = err instanceof Error ? err.message : "Job execution failed";
    const nextOutboxStatus = await markOutboxJobFailedOrDeadLetter(
      schoolId,
      jobId,
      effectiveAttempts,
      maxAttempts,
      message,
    );
    await saveJobRecord({
      ...baseRecord,
      status: nextOutboxStatus === "DEAD_LETTER" ? "DEAD_LETTER" : "FAILED",
      attempts: effectiveAttempts,
      updatedAt: failIso,
      errorMessage: message.slice(0, 300),
    });
    jLog.error({ err, nextOutboxStatus }, "Background tenant job failed");
    throw err;
  }
}

export const schoolJobsService = {
  async enqueue(
    actor: SchoolJobActor,
    input: EnqueueSchoolJobInput,
  ): Promise<{ job: SchoolJobRecord; deduplicated: boolean }> {
    const cleanKey = input.idempotencyKey.trim();
    if (!cleanKey) {
      throw new ValidationError("idempotencyKey is required.");
    }

    authorize(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      REQUIRED_PERMISSION_BY_JOB[input.jobType],
    );

    const outbox = await enqueueOutboxJobRecord({
      schoolId: actor.schoolId,
      jobType: input.jobType,
      idempotencyKey: cleanKey,
      triggeredBy: actor.userId,
      actor,
      payload: input.payload,
      maxAttempts: DEFAULT_MAX_ATTEMPTS,
    });
    const queuedRecord = outboxToJobRecord(outbox.record);

    if (outbox.deduplicated) {
      return { job: queuedRecord, deduplicated: true };
    }

    await saveJobRecord(queuedRecord);

    const fullPayload = {
      schoolId: actor.schoolId,
      triggeredBy: actor.userId,
      data: input.payload,
      jobType: input.jobType,
      idempotencyKey: cleanKey,
      actor,
      outboxJobId: queuedRecord.jobId,
    };

    if (shouldUseBullMqRuntime()) {
      try {
        const { createTenantQueue, dispatchTenantJob } = await import("./index");
        const queue = createTenantQueue<typeof fullPayload, SchoolJobType>(JOB_QUEUE_NAME);
        await dispatchTenantJob(queue, input.jobType, fullPayload, {
          jobId: `${actor.schoolId}:${input.jobType}:${cleanKey}`,
        });
        await queue.close().catch(() => {});
      } catch (queueErr) {
        // Outbox row remains durably persisted in QUEUED state for worker recovery sweep
        createJobLogger(input.jobType, queuedRecord.jobId, actor.schoolId).warn(
          { err: queueErr },
          "[Outbox] BullMQ dispatch unavailable; persisted in outbox for worker recovery",
        );
      }
      return { job: queuedRecord, deduplicated: false };
    }

    // Single-node / serverless / test runtime: attempt immediate execution while preserving outbox state
    await processSchoolJobPayload(queuedRecord.jobId, fullPayload);
    const completed = (await getJobById(actor.schoolId, queuedRecord.jobId)) ?? queuedRecord;
    return { job: completed, deduplicated: false };
  },

  async getStatus(actor: SchoolJobActor, jobId: string): Promise<SchoolJobRecord> {
    authorize(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "reports:view",
    );
    const rec = await getJobById(actor.schoolId, jobId);
    if (!rec || rec.schoolId !== actor.schoolId) {
      throw new NotFoundError("Background job");
    }
    return rec;
  },

  async listRecent(actor: SchoolJobActor): Promise<SchoolJobRecord[]> {
    authorize(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "reports:view",
    );
    if (shouldUseOutboxDb()) {
      const dbRecords = await listRecentOutboxJobs(actor.schoolId, 25);
      if (dbRecords.length > 0) {
        return dbRecords.map(outboxToJobRecord);
      }
    }
    const store = getMemoryJobStore(actor.schoolId);
    const ids =
      store.recentIds.length > 0
        ? store.recentIds
        : ((await tenantCache.get<string[]>(actor.schoolId, "jobs:recent")) ?? []);
    const records = await Promise.all(ids.slice(0, 25).map((id) => getJobById(actor.schoolId, id)));
    return records.filter((r): r is SchoolJobRecord => Boolean(r));
  },
};

/**
 * Claims due or stale-locked transactional outbox jobs using `FOR UPDATE SKIP LOCKED`
 * and executes each inside its own strict tenant boundary.
 */
export async function sweepOutboxJobs(
  workerId: string,
  options?: { limit?: number; staleLockMs?: number },
): Promise<OutboxSweepSummary> {
  const claimed = await claimDueOutboxJobs(
    workerId,
    options?.limit ?? 20,
    options?.staleLockMs,
  );
  let completed = 0;
  let failed = 0;
  let deadLettered = 0;

  for (const job of claimed) {
    try {
      await processSchoolJobPayload(
        job.id,
        {
          schoolId: job.schoolId,
          triggeredBy: job.triggeredBy,
          data: job.payload,
          jobType: job.jobType as SchoolJobType,
          idempotencyKey: job.idempotencyKey,
          actor: job.actor,
        },
        {
          preClaimedAttempts: job.attempts,
          workerId,
        },
      );
      completed += 1;
    } catch {
      if (job.attempts >= job.maxAttempts) {
        deadLettered += 1;
      } else {
        failed += 1;
      }
    }
  }

  return {
    workerId,
    claimed: claimed.length,
    completed,
    failed,
    deadLettered,
  };
}

export { getOutboxDepthSummary };

export async function startSchoolJobWorkers(
  concurrency: number = 8,
): Promise<
  Worker<
    TenantJobPayload & {
      jobType: SchoolJobType;
      idempotencyKey: string;
      actor: SchoolJobActor;
      outboxJobId?: string;
    }
  >
> {
  const { createTenantWorker } = await import("./index");
  return createTenantWorker(
    JOB_QUEUE_NAME,
    async (job) => {
      const targetJobId = String(job.data.outboxJobId || job.id || randomUUID());
      return processSchoolJobPayload(targetJobId, job.data, {
        workerId: `bullmq:${process.pid}`,
      });
    },
    concurrency,
  );
}
