/* eslint-disable @typescript-eslint/no-explicit-any */
import "server-only";
import { randomUUID } from "crypto";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import { authRepository } from "@/server/auth/auth-repository";
import {
  invalidateTenantExtendedConfig,
  readTenantExtendedConfig,
} from "@/server/school/extended-config-cache";
import type {
  ExamSubmissionAnswerItem,
  ExamSubmissionSource,
  ExamSubmissionStatus,
  StoredExamSubmissionRecord,
} from "@/modules/exam-submissions/types";

interface TenantExamSubmissionsState {
  records: StoredExamSubmissionRecord[];
}

const globalForSubmissions = globalThis as unknown as {
  __scholonixExamSubmissionsStore?: Record<string, TenantExamSubmissionsState>;
};

function defaultState(): TenantExamSubmissionsState {
  return { records: [] };
}

function normalizeState(
  raw: Partial<TenantExamSubmissionsState> | null | undefined,
): TenantExamSubmissionsState {
  if (!raw || typeof raw !== "object" || !Array.isArray(raw.records)) {
    return defaultState();
  }
  return {
    records: raw.records,
  };
}

function getMemoryState(schoolId: string): TenantExamSubmissionsState {
  if (!globalForSubmissions.__scholonixExamSubmissionsStore) {
    globalForSubmissions.__scholonixExamSubmissionsStore = {};
  }
  if (!globalForSubmissions.__scholonixExamSubmissionsStore[schoolId]) {
    globalForSubmissions.__scholonixExamSubmissionsStore[schoolId] = defaultState();
  }
  return globalForSubmissions.__scholonixExamSubmissionsStore[schoolId]!;
}

async function canUseDb(): Promise<boolean> {
  if (process.env.NODE_ENV === "test" || !hasConfiguredDatabaseUrl()) return false;
  return authRepository.canUsePrismaForPlatform();
}

async function getState(schoolId: string): Promise<TenantExamSubmissionsState> {
  if (await canUseDb()) {
    try {
      const ext = await readTenantExtendedConfig(schoolId);
      const res = ext?.examSubmissionsV1 as Partial<TenantExamSubmissionsState> | undefined;
      return normalizeState(res);
    } catch {
      return getMemoryState(schoolId);
    }
  }
  return getMemoryState(schoolId);
}

async function saveState(
  schoolId: string,
  updater: (current: TenantExamSubmissionsState) => TenantExamSubmissionsState,
): Promise<TenantExamSubmissionsState> {
  if (await canUseDb()) {
    try {
      return await db
        .$transaction(async (tx) => {
          await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
          const existing = await (tx as any).admissionSetting.findUnique({
            where: { schoolId },
            select: { id: true, extendedConfig: true },
          });
          const existingExt =
            existing?.extendedConfig && typeof existing.extendedConfig === "object"
              ? { ...(existing.extendedConfig as Record<string, unknown>) }
              : {};
          const current = normalizeState(
            existingExt.examSubmissionsV1 as Partial<TenantExamSubmissionsState> | undefined,
          );
          const next = updater(current);
          existingExt.examSubmissionsV1 = next;

          if (existing) {
            await (tx as any).admissionSetting.update({
              where: { schoolId },
              data: { extendedConfig: existingExt as any },
            });
          } else {
            await (tx as any).admissionSetting.create({
              data: {
                schoolId,
                currentAcademicYear: "2026 – 2027",
                enabledGrades: ["Class I", "Class II", "Class III", "Class IV", "Class V"],
                extendedConfig: existingExt as any,
              },
            });
          }
          return next;
        })
        .then(async (saved) => {
          await invalidateTenantExtendedConfig(schoolId);
          return saved;
        });
    } catch {
      // Fallback cleanly to ephemeral store
    }
  }

  const mem = getMemoryState(schoolId);
  const next = updater(mem);
  globalForSubmissions.__scholonixExamSubmissionsStore![schoolId] = next;
  return next;
}

export function buildExamSubmissionKey(examSource: ExamSubmissionSource, examKeyId: string): string {
  return `${examSource}:${examKeyId.trim()}`;
}

export const examSubmissionsRepository = {
  async listByExam(params: {
    schoolId: string;
    examKey: string;
  }): Promise<StoredExamSubmissionRecord[]> {
    const state = await getState(params.schoolId);
    return state.records.filter((r) => r.examKey === params.examKey);
  },

  async upsertSubmission(params: {
    schoolId: string;
    examKey: string;
    examId: string;
    examSource: ExamSubmissionSource;
    studentId: string;
    status?: ExamSubmissionStatus;
    submittedAt?: string | null;
    questionsAttempted?: number;
    timeSpentMinutes?: number;
    answers?: ExamSubmissionAnswerItem[];
    teacherFeedback?: string | null;
    incrementReminder?: boolean;
    reminderSentAt?: string | null;
  }): Promise<StoredExamSubmissionRecord> {
    const nowIso = new Date().toISOString();
    let savedRecord: StoredExamSubmissionRecord | null = null;

    await saveState(params.schoolId, (state) => {
      const idx = state.records.findIndex(
        (r) => r.examKey === params.examKey && r.studentId === params.studentId,
      );
      const existing = idx >= 0 ? state.records[idx]! : null;
      const nextStatus = params.status ?? existing?.status ?? "PENDING";
      const nextSubmittedAt =
        params.submittedAt !== undefined
          ? params.submittedAt
          : nextStatus === "SUBMITTED"
            ? existing?.submittedAt ?? nowIso
            : nextStatus === "NOT_ATTEMPTED"
              ? null
              : existing?.submittedAt ?? null;

      const record: StoredExamSubmissionRecord = {
        id: existing?.id ?? randomUUID(),
        examKey: params.examKey,
        examId: params.examId,
        examSource: params.examSource,
        studentId: params.studentId,
        status: nextStatus,
        submittedAt: nextSubmittedAt,
        questionsAttempted: params.questionsAttempted ?? existing?.questionsAttempted ?? 0,
        timeSpentMinutes: params.timeSpentMinutes ?? existing?.timeSpentMinutes ?? 0,
        answers: params.answers ?? existing?.answers ?? [],
        teacherFeedback:
          params.teacherFeedback !== undefined
            ? params.teacherFeedback
            : existing?.teacherFeedback ?? null,
        reminderSentAt:
          params.reminderSentAt !== undefined
            ? params.reminderSentAt
            : existing?.reminderSentAt ?? null,
        reminderCount:
          (existing?.reminderCount ?? 0) + (params.incrementReminder ? 1 : 0),
        updatedAt: nowIso,
      };

      savedRecord = record;
      const nextRecords = [...state.records];
      if (idx >= 0) nextRecords[idx] = record;
      else nextRecords.unshift(record);

      return {
        ...state,
        records: nextRecords.slice(0, 5000),
      };
    });

    return savedRecord!;
  },

  async bulkRecordReminders(params: {
    schoolId: string;
    examKey: string;
    examId: string;
    examSource: ExamSubmissionSource;
    studentIds: string[];
    defaultStatus?: ExamSubmissionStatus;
  }): Promise<StoredExamSubmissionRecord[]> {
    const nowIso = new Date().toISOString();
    const targetSet = new Set(params.studentIds);
    const updated: StoredExamSubmissionRecord[] = [];

    await saveState(params.schoolId, (state) => {
      const nextRecords = [...state.records];
      for (const studentId of targetSet) {
        const idx = nextRecords.findIndex(
          (r) => r.examKey === params.examKey && r.studentId === studentId,
        );
        const existing = idx >= 0 ? nextRecords[idx]! : null;
        const rec: StoredExamSubmissionRecord = {
          id: existing?.id ?? randomUUID(),
          examKey: params.examKey,
          examId: params.examId,
          examSource: params.examSource,
          studentId,
          status: existing?.status ?? params.defaultStatus ?? "PENDING",
          submittedAt: existing?.submittedAt ?? null,
          questionsAttempted: existing?.questionsAttempted ?? 0,
          timeSpentMinutes: existing?.timeSpentMinutes ?? 0,
          answers: existing?.answers ?? [],
          teacherFeedback: existing?.teacherFeedback ?? null,
          reminderSentAt: nowIso,
          reminderCount: (existing?.reminderCount ?? 0) + 1,
          updatedAt: nowIso,
        };
        updated.push(rec);
        if (idx >= 0) nextRecords[idx] = rec;
        else nextRecords.unshift(rec);
      }
      return {
        ...state,
        records: nextRecords.slice(0, 5000),
      };
    });

    return updated;
  },
};
