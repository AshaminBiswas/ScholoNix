/* eslint-disable @typescript-eslint/no-explicit-any */
import "server-only";
import { randomUUID } from "node:crypto";
import { NotFoundError } from "@/lib/errors";
import { authRepository } from "@/server/auth/auth-repository";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import type {
  AssessmentStatus,
  AssessmentStorageProvider,
  AssessmentSubmissionStatus,
  AssessmentType,
} from "@/modules/assessments/types";

export interface StoredAssessment {
  id: string;
  schoolId: string;
  academicYear: string;
  className: string;
  sectionName: string;
  subjectName: string;
  title: string;
  type: AssessmentType;
  totalMarks: number;
  passingMarks: number;
  dueDate: string;
  instructions: string | null;
  status: AssessmentStatus;
  assignedAt: string | null;
  attachmentProvider: AssessmentStorageProvider | null;
  attachmentStorageKey: string | null;
  attachmentUrl: string | null;
  attachmentFileId: string | null;
  attachmentFileName: string | null;
  createdByUserId: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface StoredAssessmentSubmission {
  id: string;
  schoolId: string;
  assessmentId: string;
  studentId: string;
  studentName: string;
  admissionNumber: string;
  rollNumber: string;
  status: AssessmentSubmissionStatus;
  submittedAt: string | null;
  marksObtained: number | null;
  remarks: string | null;
  attachmentProvider: AssessmentStorageProvider | null;
  attachmentStorageKey: string | null;
  attachmentUrl: string | null;
  attachmentFileId: string | null;
  attachmentFileName: string | null;
  evaluatedByUserId: string | null;
  evaluatedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

interface TenantAssessmentsMemState {
  assessments: StoredAssessment[];
  submissions: StoredAssessmentSubmission[];
}

const globalForAssessments = globalThis as unknown as {
  __scholonixAssessmentsStore?: Record<string, TenantAssessmentsMemState>;
};

function getMemState(schoolId: string): TenantAssessmentsMemState {
  if (!globalForAssessments.__scholonixAssessmentsStore) {
    globalForAssessments.__scholonixAssessmentsStore = {};
  }
  if (!globalForAssessments.__scholonixAssessmentsStore[schoolId]) {
    globalForAssessments.__scholonixAssessmentsStore[schoolId] = {
      assessments: [],
      submissions: [],
    };
  }
  return globalForAssessments.__scholonixAssessmentsStore[schoolId]!;
}

async function canUseDb(): Promise<boolean> {
  if (process.env.NODE_ENV === "test" || !hasConfiguredDatabaseUrl()) return false;
  return authRepository.canUsePrismaForPlatform();
}

function isMissingTableError(error: unknown): boolean {
  const code = (error as { code?: string })?.code;
  const msg = error instanceof Error ? error.message : String(error ?? "");
  return (
    code === "P2021" ||
    code === "P2022" ||
    msg.includes("does not exist") ||
    msg.includes("assessments") ||
    msg.includes("assessment_submissions")
  );
}

function normalizeYear(value: string): string {
  return value.replace(/\s+/g, "").replace(/[–—]/g, "-").trim() || "2026-2027";
}

function mapDbAssessment(row: any): StoredAssessment {
  return {
    id: row.id,
    schoolId: row.schoolId,
    academicYear: row.academicYear,
    className: row.className,
    sectionName: row.sectionName,
    subjectName: row.subjectName,
    title: row.title,
    type: (row.type || "UNIT_TEST") as AssessmentType,
    totalMarks: Number(row.totalMarks ?? 20),
    passingMarks: Number(row.passingMarks ?? 8),
    dueDate: row.dueDate,
    instructions: row.instructions ?? null,
    status: (row.status || "NOT_ASSIGNED") as AssessmentStatus,
    assignedAt: row.assignedAt ? new Date(row.assignedAt).toISOString() : null,
    attachmentProvider: (row.attachmentProvider ?? null) as AssessmentStorageProvider | null,
    attachmentStorageKey: row.attachmentStorageKey ?? null,
    attachmentUrl: row.attachmentUrl ?? null,
    attachmentFileId: row.attachmentFileId ?? null,
    attachmentFileName: row.attachmentFileName ?? null,
    createdByUserId: row.createdByUserId,
    createdByName: row.createdByName,
    createdAt: new Date(row.createdAt).toISOString(),
    updatedAt: new Date(row.updatedAt).toISOString(),
  };
}

function mapDbSubmission(row: any): StoredAssessmentSubmission {
  return {
    id: row.id,
    schoolId: row.schoolId,
    assessmentId: row.assessmentId,
    studentId: row.studentId,
    studentName: row.studentName,
    admissionNumber: row.admissionNumber || "",
    rollNumber: row.rollNumber || "",
    status: (row.status || "PENDING") as AssessmentSubmissionStatus,
    submittedAt: row.submittedAt ? new Date(row.submittedAt).toISOString() : null,
    marksObtained:
      row.marksObtained === null || row.marksObtained === undefined
        ? null
        : Number(row.marksObtained),
    remarks: row.remarks ?? null,
    attachmentProvider: (row.attachmentProvider ?? null) as AssessmentStorageProvider | null,
    attachmentStorageKey: row.attachmentStorageKey ?? null,
    attachmentUrl: row.attachmentUrl ?? null,
    attachmentFileId: row.attachmentFileId ?? null,
    attachmentFileName: row.attachmentFileName ?? null,
    evaluatedByUserId: row.evaluatedByUserId ?? null,
    evaluatedAt: row.evaluatedAt ? new Date(row.evaluatedAt).toISOString() : null,
    createdAt: new Date(row.createdAt).toISOString(),
    updatedAt: new Date(row.updatedAt).toISOString(),
  };
}

export const assessmentsRepository = {
  async listAllRaw(schoolId: string): Promise<{
    assessments: StoredAssessment[];
    submissions: StoredAssessmentSubmission[];
  }> {
    if (await canUseDb()) {
      try {
        return await db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
          const [assessmentRows, submissionRows] = await Promise.all([
            (tx as any).assessment.findMany({
              where: { schoolId },
              orderBy: { createdAt: "desc" },
            }),
            (tx as any).assessmentSubmission.findMany({
              where: { schoolId },
              orderBy: { updatedAt: "desc" },
            }),
          ]);
          return {
            assessments: assessmentRows.map(mapDbAssessment),
            submissions: submissionRows.map(mapDbSubmission),
          };
        });
      } catch (err) {
        if (!isMissingTableError(err)) throw err;
      }
    }
    const mem = getMemState(schoolId);
    return {
      assessments: [...mem.assessments],
      submissions: [...mem.submissions],
    };
  },

  async findAssessmentById(schoolId: string, assessmentId: string): Promise<StoredAssessment | null> {
    if (await canUseDb()) {
      try {
        return await db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
          const row = await (tx as any).assessment.findFirst({
            where: { id: assessmentId, schoolId },
          });
          return row ? mapDbAssessment(row) : null;
        });
      } catch (err) {
        if (!isMissingTableError(err)) throw err;
      }
    }
    return getMemState(schoolId).assessments.find((a) => a.id === assessmentId) ?? null;
  },

  async createAssessment(input: {
    schoolId: string;
    academicYear: string;
    className: string;
    sectionName: string;
    subjectName: string;
    title: string;
    type: AssessmentType;
    totalMarks: number;
    passingMarks: number;
    dueDate: string;
    instructions?: string | null;
    status: AssessmentStatus;
    assignedAt?: string | null;
    attachmentProvider?: AssessmentStorageProvider | null;
    attachmentStorageKey?: string | null;
    attachmentUrl?: string | null;
    attachmentFileId?: string | null;
    attachmentFileName?: string | null;
    createdByUserId: string;
    createdByName: string;
  }): Promise<StoredAssessment> {
    const year = normalizeYear(input.academicYear);
    if (await canUseDb()) {
      try {
        return await db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT set_config('app.current_school_id', ${input.schoolId}, true)`;
          const created = await (tx as any).assessment.create({
            data: {
              schoolId: input.schoolId,
              academicYear: year,
              className: input.className,
              sectionName: input.sectionName,
              subjectName: input.subjectName,
              title: input.title,
              type: input.type,
              totalMarks: input.totalMarks,
              passingMarks: input.passingMarks,
              dueDate: input.dueDate,
              instructions: input.instructions ?? null,
              status: input.status,
              assignedAt: input.assignedAt ? new Date(input.assignedAt) : null,
              attachmentProvider: input.attachmentProvider ?? null,
              attachmentStorageKey: input.attachmentStorageKey ?? null,
              attachmentUrl: input.attachmentUrl ?? null,
              attachmentFileId: input.attachmentFileId ?? null,
              attachmentFileName: input.attachmentFileName ?? null,
              createdByUserId: input.createdByUserId,
              createdByName: input.createdByName,
            },
          });
          return mapDbAssessment(created);
        });
      } catch (err) {
        if (!isMissingTableError(err)) throw err;
      }
    }

    const now = new Date().toISOString();
    const record: StoredAssessment = {
      id: randomUUID(),
      schoolId: input.schoolId,
      academicYear: year,
      className: input.className,
      sectionName: input.sectionName,
      subjectName: input.subjectName,
      title: input.title,
      type: input.type,
      totalMarks: input.totalMarks,
      passingMarks: input.passingMarks,
      dueDate: input.dueDate,
      instructions: input.instructions ?? null,
      status: input.status,
      assignedAt: input.assignedAt ?? null,
      attachmentProvider: input.attachmentProvider ?? null,
      attachmentStorageKey: input.attachmentStorageKey ?? null,
      attachmentUrl: input.attachmentUrl ?? null,
      attachmentFileId: input.attachmentFileId ?? null,
      attachmentFileName: input.attachmentFileName ?? null,
      createdByUserId: input.createdByUserId,
      createdByName: input.createdByName,
      createdAt: now,
      updatedAt: now,
    };
    getMemState(input.schoolId).assessments.unshift(record);
    return record;
  },

  async updateAssessmentStatus(input: {
    schoolId: string;
    assessmentId: string;
    status: AssessmentStatus;
    assignedAt?: string | null;
  }): Promise<StoredAssessment> {
    if (await canUseDb()) {
      try {
        return await db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT set_config('app.current_school_id', ${input.schoolId}, true)`;
          const existing = await (tx as any).assessment.findFirst({
            where: { id: input.assessmentId, schoolId: input.schoolId },
          });
          if (!existing) throw new NotFoundError("Assessment not found.");
          const updated = await (tx as any).assessment.update({
            where: { id: input.assessmentId },
            data: {
              status: input.status,
              assignedAt:
                input.assignedAt !== undefined
                  ? input.assignedAt
                    ? new Date(input.assignedAt)
                    : null
                  : existing.assignedAt,
            },
          });
          return mapDbAssessment(updated);
        });
      } catch (err) {
        if (err instanceof NotFoundError || !isMissingTableError(err)) throw err;
      }
    }

    const mem = getMemState(input.schoolId);
    const idx = mem.assessments.findIndex((a) => a.id === input.assessmentId);
    if (idx === -1) throw new NotFoundError("Assessment not found.");
    const prev = mem.assessments[idx]!;
    const updated: StoredAssessment = {
      ...prev,
      status: input.status,
      assignedAt: input.assignedAt !== undefined ? input.assignedAt : prev.assignedAt,
      updatedAt: new Date().toISOString(),
    };
    mem.assessments[idx] = updated;
    return updated;
  },

  async deleteAssessment(
    schoolId: string,
    assessmentId: string,
  ): Promise<{ deleted: StoredAssessment; removedSubmissions: StoredAssessmentSubmission[] }> {
    if (await canUseDb()) {
      try {
        return await db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
          const existing = await (tx as any).assessment.findFirst({
            where: { id: assessmentId, schoolId },
          });
          if (!existing) throw new NotFoundError("Assessment not found.");
          const subs = await (tx as any).assessmentSubmission.findMany({
            where: { schoolId, assessmentId },
          });
          await (tx as any).assessment.delete({ where: { id: assessmentId } });
          return {
            deleted: mapDbAssessment(existing),
            removedSubmissions: subs.map(mapDbSubmission),
          };
        });
      } catch (err) {
        if (err instanceof NotFoundError || !isMissingTableError(err)) throw err;
      }
    }

    const mem = getMemState(schoolId);
    const existing = mem.assessments.find((a) => a.id === assessmentId);
    if (!existing) throw new NotFoundError("Assessment not found.");
    const removedSubmissions = mem.submissions.filter((s) => s.assessmentId === assessmentId);
    mem.assessments = mem.assessments.filter((a) => a.id !== assessmentId);
    mem.submissions = mem.submissions.filter((s) => s.assessmentId !== assessmentId);
    return { deleted: existing, removedSubmissions };
  },

  async listSubmissionsForAssessment(
    schoolId: string,
    assessmentId: string,
  ): Promise<StoredAssessmentSubmission[]> {
    if (await canUseDb()) {
      try {
        return await db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
          const rows = await (tx as any).assessmentSubmission.findMany({
            where: { schoolId, assessmentId },
            orderBy: { updatedAt: "desc" },
          });
          return rows.map(mapDbSubmission);
        });
      } catch (err) {
        if (!isMissingTableError(err)) throw err;
      }
    }
    return getMemState(schoolId).submissions.filter((s) => s.assessmentId === assessmentId);
  },

  async upsertSubmissions(input: {
    schoolId: string;
    assessmentId: string;
    evaluatedByUserId: string;
    entries: Array<{
      studentId: string;
      studentName: string;
      admissionNumber: string;
      rollNumber: string;
      status: AssessmentSubmissionStatus;
      marksObtained: number | null;
      remarks?: string | null;
    }>;
  }): Promise<StoredAssessmentSubmission[]> {
    const nowIso = new Date().toISOString();
    if (await canUseDb()) {
      try {
        return await db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT set_config('app.current_school_id', ${input.schoolId}, true)`;
          const results: StoredAssessmentSubmission[] = [];
          for (const entry of input.entries) {
            const existing = await (tx as any).assessmentSubmission.findFirst({
              where: {
                schoolId: input.schoolId,
                assessmentId: input.assessmentId,
                studentId: entry.studentId,
              },
            });
            const submittedAt =
              entry.status !== "PENDING"
                ? existing?.submittedAt ?? new Date(nowIso)
                : existing?.submittedAt ?? null;
            const isGraded = entry.marksObtained !== null;
            const saved = existing
              ? await (tx as any).assessmentSubmission.update({
                  where: { id: existing.id },
                  data: {
                    studentName: entry.studentName,
                    admissionNumber: entry.admissionNumber,
                    rollNumber: entry.rollNumber,
                    status: entry.status,
                    submittedAt,
                    marksObtained: entry.marksObtained,
                    remarks: entry.remarks !== undefined ? entry.remarks : existing.remarks,
                    evaluatedByUserId: isGraded ? input.evaluatedByUserId : existing.evaluatedByUserId,
                    evaluatedAt: isGraded ? new Date(nowIso) : existing.evaluatedAt,
                  },
                })
              : await (tx as any).assessmentSubmission.create({
                  data: {
                    schoolId: input.schoolId,
                    assessmentId: input.assessmentId,
                    studentId: entry.studentId,
                    studentName: entry.studentName,
                    admissionNumber: entry.admissionNumber,
                    rollNumber: entry.rollNumber,
                    status: entry.status,
                    submittedAt,
                    marksObtained: entry.marksObtained,
                    remarks: entry.remarks ?? null,
                    evaluatedByUserId: isGraded ? input.evaluatedByUserId : null,
                    evaluatedAt: isGraded ? new Date(nowIso) : null,
                  },
                });
            results.push(mapDbSubmission(saved));
          }
          return results;
        });
      } catch (err) {
        if (!isMissingTableError(err)) throw err;
      }
    }

    const mem = getMemState(input.schoolId);
    const savedList: StoredAssessmentSubmission[] = [];
    for (const entry of input.entries) {
      const idx = mem.submissions.findIndex(
        (s) => s.assessmentId === input.assessmentId && s.studentId === entry.studentId,
      );
      const prev = idx !== -1 ? mem.submissions[idx]! : null;
      const isGraded = entry.marksObtained !== null;
      const next: StoredAssessmentSubmission = {
        id: prev?.id ?? randomUUID(),
        schoolId: input.schoolId,
        assessmentId: input.assessmentId,
        studentId: entry.studentId,
        studentName: entry.studentName,
        admissionNumber: entry.admissionNumber,
        rollNumber: entry.rollNumber,
        status: entry.status,
        submittedAt:
          entry.status !== "PENDING" ? prev?.submittedAt ?? nowIso : prev?.submittedAt ?? null,
        marksObtained: entry.marksObtained,
        remarks: entry.remarks !== undefined ? entry.remarks : prev?.remarks ?? null,
        attachmentProvider: prev?.attachmentProvider ?? null,
        attachmentStorageKey: prev?.attachmentStorageKey ?? null,
        attachmentUrl: prev?.attachmentUrl ?? null,
        attachmentFileId: prev?.attachmentFileId ?? null,
        attachmentFileName: prev?.attachmentFileName ?? null,
        evaluatedByUserId: isGraded ? input.evaluatedByUserId : prev?.evaluatedByUserId ?? null,
        evaluatedAt: isGraded ? nowIso : prev?.evaluatedAt ?? null,
        createdAt: prev?.createdAt ?? nowIso,
        updatedAt: nowIso,
      };
      if (idx !== -1) mem.submissions[idx] = next;
      else mem.submissions.push(next);
      savedList.push(next);
    }
    return savedList;
  },

  async upsertStudentSubmission(input: {
    schoolId: string;
    assessmentId: string;
    studentId: string;
    studentName: string;
    admissionNumber: string;
    rollNumber: string;
    status: "SUBMITTED" | "LATE";
    remarks?: string | null;
    attachmentProvider?: AssessmentStorageProvider | null;
    attachmentStorageKey?: string | null;
    attachmentUrl?: string | null;
    attachmentFileId?: string | null;
    attachmentFileName?: string | null;
  }): Promise<StoredAssessmentSubmission> {
    const nowIso = new Date().toISOString();
    if (await canUseDb()) {
      try {
        return await db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT set_config('app.current_school_id', ${input.schoolId}, true)`;
          const existing = await (tx as any).assessmentSubmission.findFirst({
            where: {
              schoolId: input.schoolId,
              assessmentId: input.assessmentId,
              studentId: input.studentId,
            },
          });
          const saved = existing
            ? await (tx as any).assessmentSubmission.update({
                where: { id: existing.id },
                data: {
                  studentName: input.studentName,
                  admissionNumber: input.admissionNumber,
                  rollNumber: input.rollNumber,
                  status: input.status,
                  submittedAt: new Date(nowIso),
                  remarks: input.remarks ?? existing.remarks,
                  attachmentProvider:
                    input.attachmentProvider !== undefined
                      ? input.attachmentProvider
                      : existing.attachmentProvider,
                  attachmentStorageKey:
                    input.attachmentStorageKey !== undefined
                      ? input.attachmentStorageKey
                      : existing.attachmentStorageKey,
                  attachmentUrl:
                    input.attachmentUrl !== undefined ? input.attachmentUrl : existing.attachmentUrl,
                  attachmentFileId:
                    input.attachmentFileId !== undefined
                      ? input.attachmentFileId
                      : existing.attachmentFileId,
                  attachmentFileName:
                    input.attachmentFileName !== undefined
                      ? input.attachmentFileName
                      : existing.attachmentFileName,
                },
              })
            : await (tx as any).assessmentSubmission.create({
                data: {
                  schoolId: input.schoolId,
                  assessmentId: input.assessmentId,
                  studentId: input.studentId,
                  studentName: input.studentName,
                  admissionNumber: input.admissionNumber,
                  rollNumber: input.rollNumber,
                  status: input.status,
                  submittedAt: new Date(nowIso),
                  marksObtained: null,
                  remarks: input.remarks ?? null,
                  attachmentProvider: input.attachmentProvider ?? null,
                  attachmentStorageKey: input.attachmentStorageKey ?? null,
                  attachmentUrl: input.attachmentUrl ?? null,
                  attachmentFileId: input.attachmentFileId ?? null,
                  attachmentFileName: input.attachmentFileName ?? null,
                },
              });
          return mapDbSubmission(saved);
        });
      } catch (err) {
        if (!isMissingTableError(err)) throw err;
      }
    }

    const mem = getMemState(input.schoolId);
    const idx = mem.submissions.findIndex(
      (s) => s.assessmentId === input.assessmentId && s.studentId === input.studentId,
    );
    const prev = idx !== -1 ? mem.submissions[idx]! : null;
    const next: StoredAssessmentSubmission = {
      id: prev?.id ?? randomUUID(),
      schoolId: input.schoolId,
      assessmentId: input.assessmentId,
      studentId: input.studentId,
      studentName: input.studentName,
      admissionNumber: input.admissionNumber,
      rollNumber: input.rollNumber,
      status: input.status,
      submittedAt: nowIso,
      marksObtained: prev?.marksObtained ?? null,
      remarks: input.remarks !== undefined ? input.remarks : prev?.remarks ?? null,
      attachmentProvider:
        input.attachmentProvider !== undefined
          ? input.attachmentProvider
          : prev?.attachmentProvider ?? null,
      attachmentStorageKey:
        input.attachmentStorageKey !== undefined
          ? input.attachmentStorageKey
          : prev?.attachmentStorageKey ?? null,
      attachmentUrl:
        input.attachmentUrl !== undefined ? input.attachmentUrl : prev?.attachmentUrl ?? null,
      attachmentFileId:
        input.attachmentFileId !== undefined
          ? input.attachmentFileId
          : prev?.attachmentFileId ?? null,
      attachmentFileName:
        input.attachmentFileName !== undefined
          ? input.attachmentFileName
          : prev?.attachmentFileName ?? null,
      evaluatedByUserId: prev?.evaluatedByUserId ?? null,
      evaluatedAt: prev?.evaluatedAt ?? null,
      createdAt: prev?.createdAt ?? nowIso,
      updatedAt: nowIso,
    };
    if (idx !== -1) mem.submissions[idx] = next;
    else mem.submissions.push(next);
    return next;
  },
};
