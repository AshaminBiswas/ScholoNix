/* eslint-disable @typescript-eslint/no-explicit-any */
import "server-only";
import { randomUUID } from "crypto";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import { authRepository } from "@/server/auth/auth-repository";
import {
  invalidateTenantExtendedConfig,
  readTenantExtendedConfig,
} from "@/server/school/extended-config-cache";
import type { ExamSubmissionSource } from "@/modules/exam-submissions/types";
import type { StoredEvaluationRecord } from "@/modules/exam-evaluation/types";

interface TenantExamEvaluationState {
  records: StoredEvaluationRecord[];
}

const globalForEvaluation = globalThis as unknown as {
  __scholonixExamEvaluationStore?: Record<string, TenantExamEvaluationState>;
};

function defaultState(): TenantExamEvaluationState {
  return { records: [] };
}

function normalizeState(
  raw: Partial<TenantExamEvaluationState> | null | undefined,
): TenantExamEvaluationState {
  if (!raw || typeof raw !== "object" || !Array.isArray(raw.records)) {
    return defaultState();
  }
  return { records: raw.records };
}

function getMemoryState(schoolId: string): TenantExamEvaluationState {
  if (!globalForEvaluation.__scholonixExamEvaluationStore) {
    globalForEvaluation.__scholonixExamEvaluationStore = {};
  }
  if (!globalForEvaluation.__scholonixExamEvaluationStore[schoolId]) {
    globalForEvaluation.__scholonixExamEvaluationStore[schoolId] = defaultState();
  }
  return globalForEvaluation.__scholonixExamEvaluationStore[schoolId]!;
}

async function canUseDb(): Promise<boolean> {
  if (process.env.NODE_ENV === "test" || !hasConfiguredDatabaseUrl()) return false;
  return authRepository.canUsePrismaForPlatform();
}

async function getState(schoolId: string): Promise<TenantExamEvaluationState> {
  if (await canUseDb()) {
    try {
      const ext = await readTenantExtendedConfig(schoolId);
      const res = ext?.examEvaluationV1 as Partial<TenantExamEvaluationState> | undefined;
      return normalizeState(res);
    } catch {
      return getMemoryState(schoolId);
    }
  }
  return getMemoryState(schoolId);
}

async function saveState(
  schoolId: string,
  updater: (current: TenantExamEvaluationState) => TenantExamEvaluationState,
): Promise<TenantExamEvaluationState> {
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
            existingExt.examEvaluationV1 as Partial<TenantExamEvaluationState> | undefined,
          );
          const next = updater(current);
          existingExt.examEvaluationV1 = next;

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
  globalForEvaluation.__scholonixExamEvaluationStore![schoolId] = next;
  return next;
}

export const examEvaluationRepository = {
  async listByExam(params: {
    schoolId: string;
    examKey: string;
  }): Promise<StoredEvaluationRecord[]> {
    const state = await getState(params.schoolId);
    return state.records.filter((r) => r.examKey === params.examKey);
  },

  async upsertEvaluation(params: {
    schoolId: string;
    examKey: string;
    examId: string;
    examSource: ExamSubmissionSource;
    studentId: string;
    questionMarks: Record<string, number>;
    totalMarksObtained: number;
    isDraft: boolean;
    reviewed?: boolean;
    teacherFeedback: string;
    evaluatedByName: string;
  }): Promise<StoredEvaluationRecord> {
    const nowIso = new Date().toISOString();
    let saved: StoredEvaluationRecord | null = null;

    await saveState(params.schoolId, (state) => {
      const idx = state.records.findIndex(
        (r) => r.examKey === params.examKey && r.studentId === params.studentId,
      );
      const existing = idx >= 0 ? state.records[idx]! : null;
      const record: StoredEvaluationRecord = {
        id: existing?.id ?? randomUUID(),
        examKey: params.examKey,
        examId: params.examId,
        examSource: params.examSource,
        studentId: params.studentId,
        questionMarks: params.questionMarks,
        totalMarksObtained: params.totalMarksObtained,
        isDraft: params.isDraft,
        reviewed: params.reviewed ?? !params.isDraft,
        teacherFeedback: params.teacherFeedback,
        evaluatedByName: params.evaluatedByName,
        evaluatedAt: params.isDraft ? existing?.evaluatedAt ?? null : nowIso,
        updatedAt: nowIso,
      };
      saved = record;
      const nextRecords = [...state.records];
      if (idx >= 0) nextRecords[idx] = record;
      else nextRecords.unshift(record);
      return { ...state, records: nextRecords.slice(0, 5000) };
    });

    return saved!;
  },

  async bulkMarkReviewed(params: {
    schoolId: string;
    examKey: string;
    examId: string;
    examSource: ExamSubmissionSource;
    studentIds: string[];
    evaluatedByName: string;
  }): Promise<number> {
    const nowIso = new Date().toISOString();
    const targetSet = new Set(params.studentIds);
    let count = 0;

    await saveState(params.schoolId, (state) => {
      const nextRecords = [...state.records];
      for (const studentId of targetSet) {
        const idx = nextRecords.findIndex(
          (r) => r.examKey === params.examKey && r.studentId === studentId,
        );
        const existing = idx >= 0 ? nextRecords[idx]! : null;
        if (existing) {
          nextRecords[idx] = {
            ...existing,
            reviewed: true,
            isDraft: false,
            evaluatedAt: existing.evaluatedAt ?? nowIso,
            updatedAt: nowIso,
          };
          count += 1;
        } else {
          nextRecords.unshift({
            id: randomUUID(),
            examKey: params.examKey,
            examId: params.examId,
            examSource: params.examSource,
            studentId,
            questionMarks: {},
            totalMarksObtained: 0,
            isDraft: false,
            reviewed: true,
            teacherFeedback: "",
            evaluatedByName: params.evaluatedByName,
            evaluatedAt: nowIso,
            updatedAt: nowIso,
          });
          count += 1;
        }
      }
      return { ...state, records: nextRecords.slice(0, 5000) };
    });

    return count;
  },
};
