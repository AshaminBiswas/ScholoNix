/* eslint-disable @typescript-eslint/no-explicit-any */
import "server-only";
import { randomUUID } from "node:crypto";
import { NotFoundError } from "@/lib/errors";
import { authRepository } from "@/server/auth/auth-repository";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import type {
  PerformanceExportFormat,
  PerformanceReportArtifactDTO,
  PerformanceReportType,
  PerformanceStorageProvider,
} from "@/modules/performance/types";

const globalForPerfExports = globalThis as unknown as {
  __scholonixPerformanceArtifacts?: Record<string, PerformanceReportArtifactDTO[]>;
};

function getMemList(schoolId: string): PerformanceReportArtifactDTO[] {
  if (!globalForPerfExports.__scholonixPerformanceArtifacts) {
    globalForPerfExports.__scholonixPerformanceArtifacts = {};
  }
  if (!globalForPerfExports.__scholonixPerformanceArtifacts[schoolId]) {
    globalForPerfExports.__scholonixPerformanceArtifacts[schoolId] = [];
  }
  return globalForPerfExports.__scholonixPerformanceArtifacts[schoolId]!;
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
    msg.includes("performance_report_artifacts")
  );
}

function toDto(row: any): PerformanceReportArtifactDTO {
  const id = String(row.id);
  return {
    id,
    schoolId: String(row.schoolId),
    reportType: (row.reportType || "CLASS_SUMMARY") as PerformanceReportType,
    reportTitle: String(row.reportTitle),
    academicYear: String(row.academicYear),
    className: String(row.className),
    sectionName: String(row.sectionName),
    subjectName: String(row.subjectName),
    format: (row.format === "CSV" ? "CSV" : "PDF") as PerformanceExportFormat,
    fileName: String(row.fileName),
    mimeType: String(row.mimeType),
    fileSizeBytes: Number(row.fileSizeBytes || 0),
    rowCount: Number(row.rowCount || 0),
    storageProvider: (row.storageProvider || "memory") as PerformanceStorageProvider,
    storageKey: String(row.storageKey),
    fileId: row.fileId ?? null,
    storageUrl: row.storageUrl ?? null,
    downloadUrl: `/api/school/performance/export?artifactId=${encodeURIComponent(id)}`,
    createdByUserId: String(row.createdByUserId),
    createdByName: String(row.createdByName),
    createdAt: new Date(row.createdAt).toISOString(),
  };
}

export const performanceRepository = {
  async listArtifacts(schoolId: string): Promise<PerformanceReportArtifactDTO[]> {
    if (await canUseDb()) {
      try {
        return await db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
          const rows = await (tx as any).performanceReportArtifact.findMany({
            where: { schoolId },
            orderBy: { createdAt: "desc" },
            take: 25,
          });
          return rows.map(toDto);
        });
      } catch (err) {
        if (!isMissingTableError(err)) throw err;
      }
    }
    return [...getMemList(schoolId)].slice(0, 25);
  },

  async findArtifactById(
    schoolId: string,
    artifactId: string,
  ): Promise<PerformanceReportArtifactDTO | null> {
    if (await canUseDb()) {
      try {
        return await db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
          const row = await (tx as any).performanceReportArtifact.findFirst({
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
    input: Omit<PerformanceReportArtifactDTO, "id" | "downloadUrl" | "createdAt">,
  ): Promise<PerformanceReportArtifactDTO> {
    if (await canUseDb()) {
      try {
        return await db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT set_config('app.current_school_id', ${input.schoolId}, true)`;
          const row = await (tx as any).performanceReportArtifact.create({
            data: {
              schoolId: input.schoolId,
              reportType: input.reportType,
              reportTitle: input.reportTitle,
              academicYear: input.academicYear,
              className: input.className,
              sectionName: input.sectionName,
              subjectName: input.subjectName,
              format: input.format,
              fileName: input.fileName,
              mimeType: input.mimeType,
              fileSizeBytes: input.fileSizeBytes,
              rowCount: input.rowCount,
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
    const record: PerformanceReportArtifactDTO = {
      ...input,
      id,
      downloadUrl: `/api/school/performance/export?artifactId=${encodeURIComponent(id)}`,
      createdAt: new Date().toISOString(),
    };
    const list = getMemList(input.schoolId);
    list.unshift(record);
    if (list.length > 50) list.length = 50;
    return record;
  },

  async requireArtifact(
    schoolId: string,
    artifactId: string,
  ): Promise<PerformanceReportArtifactDTO> {
    const found = await this.findArtifactById(schoolId, artifactId);
    if (!found) throw new NotFoundError("Performance report artifact not found.");
    return found;
  },
};
