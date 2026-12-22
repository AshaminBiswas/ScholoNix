import "server-only";
import { randomUUID } from "node:crypto";
import { AuthorizationError, NotFoundError } from "@/lib/errors";
import {
  validateUploadedFilePayload,
  type SupportedUploadExtension,
} from "@/server/security/file-upload-guard";
import {
  getAssessmentStorageAdapter,
  getImageKitConfig,
  getR2StorageConfig,
  getStorageAdapterByProvider,
  resolveAssessmentStorageProviderName,
  type StorageProviderName,
} from "@/server/storage/storage-registry";

const ASSESSMENT_FOLDER = "assessments";
const MAX_ASSESSMENT_BYTES = 15 * 1024 * 1024; // 15 MB
const ALLOWED_EXTENSIONS: readonly SupportedUploadExtension[] = [
  "pdf",
  "png",
  "jpg",
  "jpeg",
  "webp",
  "doc",
  "docx",
];

function isValidProviderName(value: string | null | undefined): value is StorageProviderName {
  return value === "imagekit" || value === "r2" || value === "local" || value === "memory";
}

export function assertTenantScopedAssessmentKey(schoolId: string, storageKey: string): void {
  const normalized = storageKey.replace(/\\/g, "/").replace(/^\/+/, "");
  if (
    !normalized ||
    normalized.includes("..") ||
    normalized.includes("\0") ||
    !normalized.startsWith(`${schoolId}/${ASSESSMENT_FOLDER}/`)
  ) {
    throw new AuthorizationError("Forbidden: Assessment attachment does not belong to your school.");
  }
}

export const assessmentsStorage = {
  getStorageInfo(): {
    activeProvider: StorageProviderName;
    imagekitConfigured: boolean;
    r2Configured: boolean;
    maxFileSizeBytes: number;
  } {
    return {
      activeProvider: resolveAssessmentStorageProviderName(),
      imagekitConfigured: Boolean(getImageKitConfig()),
      r2Configured: Boolean(getR2StorageConfig()),
      maxFileSizeBytes: MAX_ASSESSMENT_BYTES,
    };
  },

  async uploadAttachment(params: {
    schoolId: string;
    fileName: string;
    mimeType: string;
    buffer: Buffer;
  }): Promise<{
    storageKey: string;
    storageProvider: StorageProviderName;
    fileId: string | null;
    assetUrl: string;
    fileName: string;
    mimeType: string;
    fileSizeBytes: number;
  }> {
    const validated = validateUploadedFilePayload({
      fileName: params.fileName,
      mimeType: params.mimeType,
      buffer: params.buffer,
      allowedExtensions: ALLOWED_EXTENSIONS,
      maxBytes: MAX_ASSESSMENT_BYTES,
      fallbackName: "assessment-file",
    });

    const objectId = randomUUID();
    const storageKey = `${params.schoolId}/${ASSESSMENT_FOLDER}/${objectId}/${validated.safeFileName}`;
    // ImageKit today via ASSESSMENT_STORAGE_PROVIDER/STORAGE_PROVIDER; flip to R2 anytime
    const adapter = getAssessmentStorageAdapter();
    const stored = await adapter.putObject({
      storageKey,
      buffer: params.buffer,
      mimeType: validated.canonicalMimeType,
      fileName: validated.safeFileName,
      isPrivate: true,
      tags: [`school:${params.schoolId}`, `folder:${ASSESSMENT_FOLDER}`, `ext:${validated.extension}`],
    });

    const proxyUrl = `/api/school/assessments/asset?key=${encodeURIComponent(storageKey)}&provider=${encodeURIComponent(stored.provider)}`;

    return {
      storageKey,
      storageProvider: stored.provider,
      fileId: stored.fileId ?? null,
      assetUrl: stored.url || proxyUrl,
      fileName: validated.safeFileName,
      mimeType: validated.canonicalMimeType,
      fileSizeBytes: params.buffer.length,
    };
  },

  async readAttachment(params: {
    schoolId: string;
    storageKey: string;
    provider?: string | null;
  }): Promise<{ buffer: Buffer; mimeType: string; fileName: string; provider: StorageProviderName }> {
    assertTenantScopedAssessmentKey(params.schoolId, params.storageKey);
    const hint = isValidProviderName(params.provider) ? params.provider : null;
    const adapter = getStorageAdapterByProvider(hint);
    const obj = await adapter.getObject(params.storageKey);
    if (!obj) throw new NotFoundError("Assessment attachment not found.");
    return {
      buffer: obj.buffer,
      mimeType: obj.mimeType,
      fileName: obj.fileName,
      provider: obj.provider,
    };
  },

  async deleteAttachment(params: {
    schoolId: string;
    storageKey: string;
    provider?: string | null;
  }): Promise<void> {
    assertTenantScopedAssessmentKey(params.schoolId, params.storageKey);
    const hint = isValidProviderName(params.provider) ? params.provider : null;
    const adapter = getStorageAdapterByProvider(hint);
    await adapter.deleteObject(params.storageKey);
  },
};
