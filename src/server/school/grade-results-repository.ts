/* eslint-disable @typescript-eslint/no-explicit-any */
import "server-only";
import { randomUUID } from "node:crypto";
import { NotFoundError } from "@/lib/errors";
import { authRepository } from "@/server/auth/auth-repository";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import type {
  GradeResultExportArtifactDTO,
  GradeResultExportFormat,
  GradeResultStorageProvider,
} from "@/modules/grade-results/types";

const globalForExports = globalThis as unknown as {
  __scholonixResultExportArtifacts?: Record<string, GradeResultExportArtifactDTO[]>;
};

function getMemList(schoolId: string): GradeResultExportArtifactDTO[] {
  if (!globalForExports.__scholonixResultExportArtifacts) {
    globalForExports.__scholonixResultExportArtifacts = {};
  }
  if (!globalForExports.__scholonixResultExportArtifacts[schoolId]) {
    globalForExports.__scholonixResultExportArtifacts[schoolId] = [];
  }
  return globalForExports.__scholonixResultExportArtifacts[schoolId]!;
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
    msg.includes("result_export_artifacts")
  );
}

function toDto(row: any): GradeResultExportArtifactDTO {
  const id = String(row.id);
  return {
    id,
    schoolId: String(row.schoolId),
    examId: String(row.examId),
    examTitle: String(row.examTitle),
    academicYear: String(row.academicYear),
    className: String(row.className),
    sectionName: String(row.sectionName),
    format: (row.format === "CSV" ? "CSV" : "PDF") as GradeResultExportFormat,
    fileName: String(row.fileName),
    mimeType: String(row.mimeType),
    fileSizeBytes: Number(row.fileSizeBytes || 0),
    rowCount: Number(row.rowCount || 0),
    passRatePct: Number(row.passRatePct || 0),
    classAvgPct: Number(row.classAvgPct || 0),
    storageProvider: (row.storageProvider || "memory") as GradeResultStorageProvider,
    storageKey: String(row.storageKey),
    fileId: row.fileId ?? null,
    storageUrl: row.storageUrl ?? null,
    downloadUrl: `/api/school/grade-results/export?artifactId=${encodeURIComponent(id)}`,
    createdByUserId: String(row.createdByUserId),
    createdByName: String(row.createdByName),
    createdAt: new Date(row.createdAt).toISOString(),
  };
}

export const gradeResultsRepository = {
  async listArtifacts(schoolId: string, examId?: string): Promise<GradeResultExportArtifactDTO[]> {
    if (await canUseDb()) {
      try {
        return await db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
          const rows = await (tx as any).resultExportArtifact.findMany({
            where: { schoolId, ...(examId ? { examId } : {}) },
            orderBy: { createdAt: "desc" },
            take: 25,
          });
          return rows.map(toDto);
        });
      } catch (err) {
        if (!isMissingTableError(err)) throw err;
      }
    }
    const list = getMemList(schoolId);
    return (examId ? list.filter((a) => a.examId === examId) : list).slice(0, 25);
  },

  async findArtifactById(schoolId: string, artifactId: string): Promise<GradeResultExportArtifactDTO | null> {
    if (await canUseDb()) {
      try {
        return await db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
          const row = await (tx as any).resultExportArtifact.findFirst({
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

  async createArtifact(input: Omit<GradeResultExportArtifactDTO, "id" | "downloadUrl" | "createdAt">): Promise<GradeResultExportArtifactDTO> {
    if (await canUseDb()) {
      try {
        return await db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT set_config('app.current_school_id', ${input.schoolId}, true)`;
          const row = await (tx as any).resultExportArtifact.create({
            data: {
              schoolId: input.schoolId,
              examId: input.examId,
              examTitle: input.examTitle,
              academicYear: input.academicYear,
              className: input.className,
              sectionName: input.sectionName,
              format: input.format,
              fileName: input.fileName,
              mimeType: input.mimeType,
              fileSizeBytes: input.fileSizeBytes,
              rowCount: input.rowCount,
              passRatePct: input.passRatePct,
              classAvgPct: input.classAvgPct,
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
    const record: GradeResultExportArtifactDTO = {
      ...input,
      id,
      downloadUrl: `/api/school/grade-results/export?artifactId=${encodeURIComponent(id)}`,
      createdAt: new Date().toISOString(),
    };
    const list = getMemList(input.schoolId);
    list.unshift(record);
    if (list.length > 50) list.length = 50;
    return record;
  },

  async requireArtifact(schoolId: string, artifactId: string): Promise<GradeResultExportArtifactDTO> {
    const found = await this.findArtifactById(schoolId, artifactId);
    if (!found) throw new NotFoundError("Result export artifact not found.");
    return found;
  },
};
