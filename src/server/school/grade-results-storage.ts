import "server-only";
import { randomUUID } from "node:crypto";
import { AuthorizationError, NotFoundError } from "@/lib/errors";
import {
  getGradeResultStorageAdapter,
  getImageKitConfig,
  getR2StorageConfig,
  getStorageAdapterByProvider,
  resolveGradeResultStorageProviderName,
  type StorageProviderName,
} from "@/server/storage/storage-registry";

const GRADE_RESULT_FOLDER = "grade-results";

function isValidProviderName(value: string | null | undefined): value is StorageProviderName {
  return value === "imagekit" || value === "r2" || value === "local" || value === "memory";
}

function sanitizeFilename(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9._-]+/g, "_").replace(/^_+|_+$/g, "") || "grade-result-report";
}

export function assertTenantScopedGradeResultKey(schoolId: string, storageKey: string): void {
  const normalized = storageKey.replace(/\\/g, "/").replace(/^\/+/, "");
  if (
    !normalized ||
    normalized.includes("..") ||
    normalized.includes("\0") ||
    !normalized.startsWith(`${schoolId}/${GRADE_RESULT_FOLDER}/`)
  ) {
    throw new AuthorizationError("Forbidden: Result export does not belong to your school.");
  }
}

export const gradeResultsStorage = {
  getStorageInfo(): {
    activeProvider: StorageProviderName;
    imagekitConfigured: boolean;
    r2Configured: boolean;
  } {
    return {
      activeProvider: resolveGradeResultStorageProviderName(),
      imagekitConfigured: Boolean(getImageKitConfig()),
      r2Configured: Boolean(getR2StorageConfig()),
    };
  },

  async saveExportBuffer(params: {
    schoolId: string;
    fileName: string;
    mimeType: string;
    buffer: Buffer;
    format: "PDF" | "CSV";
  }): Promise<{
    storageKey: string;
    storageProvider: StorageProviderName;
    fileId: string | null;
    storageUrl: string | null;
    fileName: string;
    mimeType: string;
    fileSizeBytes: number;
  }> {
    const safeName = sanitizeFilename(params.fileName);
    const objectId = randomUUID();
    const storageKey = `${params.schoolId}/${GRADE_RESULT_FOLDER}/${objectId}/${safeName}`;
    // ImageKit today via GRADE_RESULT_STORAGE_PROVIDER/STORAGE_PROVIDER; flip to R2 anytime
    const adapter = getGradeResultStorageAdapter();
    const stored = await adapter.putObject({
      storageKey,
      buffer: params.buffer,
      mimeType: params.mimeType,
      fileName: safeName,
      isPrivate: true,
      tags: [
        `school:${params.schoolId}`,
        `folder:${GRADE_RESULT_FOLDER}`,
        `format:${params.format.toLowerCase()}`,
      ],
    });
    return {
      storageKey,
      storageProvider: stored.provider,
      fileId: stored.fileId ?? null,
      storageUrl: stored.url ?? null,
      fileName: safeName,
      mimeType: params.mimeType,
      fileSizeBytes: params.buffer.length,
    };
  },

  async readExportBuffer(params: {
    schoolId: string;
    storageKey: string;
    provider?: string | null;
  }): Promise<{
    buffer: Buffer;
    mimeType: string;
    fileName: string;
    provider: StorageProviderName;
  }> {
    assertTenantScopedGradeResultKey(params.schoolId, params.storageKey);
    const hint = isValidProviderName(params.provider) ? params.provider : null;
    const adapter = getStorageAdapterByProvider(hint);
    const found = await adapter.getObject(params.storageKey);
    if (!found) {
      throw new NotFoundError("Result export file not found.");
    }
    return {
      buffer: found.buffer,
      mimeType: found.mimeType,
      fileName: found.fileName,
      provider: found.provider,
    };
  },
};
