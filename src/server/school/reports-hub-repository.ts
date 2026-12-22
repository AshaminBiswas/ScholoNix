/* eslint-disable @typescript-eslint/no-explicit-any */
import "server-only";
import { randomUUID } from "node:crypto";
import { NotFoundError } from "@/lib/errors";
import { authRepository } from "@/server/auth/auth-repository";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import type {
  ReportHubArtifactDTO,
  ReportsHubCategory,
  ReportsHubFormat,
  ReportsHubSection,
  ReportsHubStatus,
  ReportsHubStorageProvider,
} from "@/modules/reports-hub/types";

const CATEGORY_LABELS: Record<ReportsHubCategory, string> = {
  STUDENT_PROGRESS: "Student Progress",
  SUBJECT_WISE: "Subject-wise",
  EXAM_RESULT: "Exam Results",
  ATTENDANCE_REGISTER: "Attendance Register",
  ATTENDANCE_LOW: "Low Attendance",
  ATTENDANCE_TERM: "Term Attendance",
  ASSESSMENT: "Assessment",
  GRADE: "Grade Analysis",
  HOMEWORK: "Homework",
  SYLLABUS: "Syllabus Coverage",
  CONSOLIDATED: "Consolidated",
  CUSTOM: "Custom Report",
};

export function getReportCategoryLabel(category: ReportsHubCategory): string {
  return CATEGORY_LABELS[category] ?? "Report";
}

const globalForHub = globalThis as unknown as {
  __scholonixReportsHubArtifacts?: Record<string, ReportHubArtifactDTO[]>;
};

function getMemList(schoolId: string): ReportHubArtifactDTO[] {
  if (!globalForHub.__scholonixReportsHubArtifacts) {
    globalForHub.__scholonixReportsHubArtifacts = {};
  }
  if (!globalForHub.__scholonixReportsHubArtifacts[schoolId]) {
    globalForHub.__scholonixReportsHubArtifacts[schoolId] = [];
  }
  return globalForHub.__scholonixReportsHubArtifacts[schoolId]!;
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
    msg.includes("report_hub_artifacts")
  );
}

function toDto(row: any): ReportHubArtifactDTO {
  const id = String(row.id);
  const category = (row.category || "CUSTOM") as ReportsHubCategory;
  return {
    id,
    schoolId: String(row.schoolId),
    category,
    categoryLabel: getReportCategoryLabel(category),
    section: (row.section || "ACADEMIC") as ReportsHubSection,
    title: String(row.title),
    academicYear: String(row.academicYear),
    className: String(row.className),
    sectionName: String(row.sectionName),
    subjectName: String(row.subjectName),
    dateRangeLabel: String(row.dateRangeLabel || "This Term"),
    format: (row.format === "CSV" ? "CSV" : "PDF") as ReportsHubFormat,
    status: (row.status || "READY") as ReportsHubStatus,
    fileName: String(row.fileName),
    mimeType: String(row.mimeType),
    fileSizeBytes: Number(row.fileSizeBytes || 0),
    rowCount: Number(row.rowCount || 0),
    downloadCount: Number(row.downloadCount || 0),
    storageProvider: (row.storageProvider || "memory") as ReportsHubStorageProvider,
    storageKey: String(row.storageKey),
    fileId: row.fileId ?? null,
    storageUrl: row.storageUrl ?? null,
    downloadUrl: `/api/school/reports-hub/export?artifactId=${encodeURIComponent(id)}`,
    createdByUserId: String(row.createdByUserId),
    createdByName: String(row.createdByName),
    createdAt: new Date(row.createdAt).toISOString(),
  };
}

export const reportsHubRepository = {
  async listArtifacts(schoolId: string): Promise<ReportHubArtifactDTO[]> {
    if (await canUseDb()) {
      try {
        return await db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
          const rows = await (tx as any).reportHubArtifact.findMany({
            where: { schoolId },
            orderBy: { createdAt: "desc" },
            take: 100,
          });
          return rows.map(toDto);
        });
      } catch (err) {
        if (!isMissingTableError(err)) throw err;
      }
    }
    return [...getMemList(schoolId)];
  },

  async findArtifactById(schoolId: string, artifactId: string): Promise<ReportHubArtifactDTO | null> {
    if (await canUseDb()) {
      try {
        return await db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
          const row = await (tx as any).reportHubArtifact.findFirst({
            where: { id: artifactId, schoolId },
          });
          return row ? toDto(row) : null;
        });
      } catch (err) {
        if (!isMissingTableError(err)) throw err;
      }
    }
    return getMemList(schoolId).find((a) => a.id === artifactId) ?? null;
  },

  async createArtifact(
    input: Omit<
      ReportHubArtifactDTO,
      "id" | "categoryLabel" | "downloadCount" | "downloadUrl" | "createdAt"
    >,
  ): Promise<ReportHubArtifactDTO> {
    if (await canUseDb()) {
      try {
        return await db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT set_config('app.current_school_id', ${input.schoolId}, true)`;
          const row = await (tx as any).reportHubArtifact.create({
            data: {
              schoolId: input.schoolId,
              category: input.category,
              section: input.section,
              title: input.title,
              academicYear: input.academicYear,
              className: input.className,
              sectionName: input.sectionName,
              subjectName: input.subjectName,
              dateRangeLabel: input.dateRangeLabel,
              format: input.format,
              status: input.status,
              fileName: input.fileName,
              mimeType: input.mimeType,
              fileSizeBytes: input.fileSizeBytes,
              rowCount: input.rowCount,
              downloadCount: 0,
              storageProvider: input.storageProvider,
              storageKey: input.storageKey,
              fileId: input.fileId,
              storageUrl: input.storageUrl,
              createdByUserId: input.createdByUserId,
              createdByName: input.createdByName,
            },
          });
          return toDto(row);
        });
      } catch (err) {
        if (!isMissingTableError(err)) throw err;
      }
    }
    const id = randomUUID();
    const record: ReportHubArtifactDTO = {
      ...input,
      id,
      categoryLabel: getReportCategoryLabel(input.category),
      downloadCount: 0,
      downloadUrl: `/api/school/reports-hub/export?artifactId=${encodeURIComponent(id)}`,
      createdAt: new Date().toISOString(),
    };
    const list = getMemList(input.schoolId);
    list.unshift(record);
    if (list.length > 100) list.length = 100;
    return record;
  },

  async incrementDownloadCount(schoolId: string, artifactId: string): Promise<void> {
    if (await canUseDb()) {
      try {
        await db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
          await (tx as any).reportHubArtifact.updateMany({
            where: { id: artifactId, schoolId },
            data: { downloadCount: { increment: 1 } },
          });
        });
        return;
      } catch (err) {
        if (!isMissingTableError(err)) throw err;
      }
    }
    const list = getMemList(schoolId);
    const idx = list.findIndex((a) => a.id === artifactId);
    if (idx !== -1) {
      const prev = list[idx]!;
      list[idx] = { ...prev, downloadCount: prev.downloadCount + 1 };
    }
  },

  async deleteArtifact(schoolId: string, artifactId: string): Promise<ReportHubArtifactDTO> {
    if (await canUseDb()) {
      try {
        return await db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
          const existing = await (tx as any).reportHubArtifact.findFirst({
            where: { id: artifactId, schoolId },
          });
          if (!existing) throw new NotFoundError("Report artifact not found.");
          await (tx as any).reportHubArtifact.delete({ where: { id: artifactId } });
          return toDto(existing);
        });
      } catch (err) {
        if (err instanceof NotFoundError || !isMissingTableError(err)) throw err;
      }
    }
    const list = getMemList(schoolId);
    const existing = list.find((a) => a.id === artifactId);
    if (!existing) throw new NotFoundError("Report artifact not found.");
    globalForHub.__scholonixReportsHubArtifacts![schoolId] = list.filter(
      (a) => a.id !== artifactId,
    );
    return existing;
  },

  async requireArtifact(schoolId: string, artifactId: string): Promise<ReportHubArtifactDTO> {
    const found = await this.findArtifactById(schoolId, artifactId);
    if (!found) throw new NotFoundError("Report artifact not found.");
    return found;
  },
};
