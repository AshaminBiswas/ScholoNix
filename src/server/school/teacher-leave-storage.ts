import "server-only";
import { randomUUID } from "node:crypto";
import { AuthorizationError, NotFoundError } from "@/lib/errors";
import {
  validateUploadedFilePayload,
  type SupportedUploadExtension,
} from "@/server/security/file-upload-guard";
import {
  getImageKitConfig,
  getR2StorageConfig,
  getStorageAdapterByProvider,
  getTeacherLeaveStorageAdapter,
  resolveTeacherLeaveStorageProviderName,
  type StorageProviderName,
} from "@/server/storage/storage-registry";

const TEACHER_LEAVE_FOLDER = "teacher-leave";
export const MAX_TEACHER_LEAVE_FILE_BYTES = 5 * 1024 * 1024; // 5 MB max per HTML spec
const ALLOWED_EXTENSIONS: readonly SupportedUploadExtension[] = [
  "pdf",
  "jpg",
  "jpeg",
  "png",
];

function isValidProviderName(value: string | null | undefined): value is StorageProviderName {
  return value === "imagekit" || value === "r2" || value === "local" || value === "memory";
}

export function assertTenantScopedTeacherLeaveKey(schoolId: string, storageKey: string): void {
  const normalized = storageKey.replace(/\\/g, "/").replace(/^\/+/, "");
  if (
    !normalized ||
    normalized.includes("..") ||
    normalized.includes("\0") ||
    !normalized.startsWith(`${schoolId}/${TEACHER_LEAVE_FOLDER}/`)
  ) {
    throw new AuthorizationError(
      "Forbidden: Leave attachment does not belong to your school.",
    );
  }
}

export function buildTeacherLeaveAssetUrl(
  storageKey: string,
  provider: string,
  download = false,
): string {
  return `/api/school/teacher-leave/asset?key=${encodeURIComponent(storageKey)}&provider=${encodeURIComponent(provider)}${download ? "&download=1" : ""}`;
}

export const teacherLeaveStorage = {
  getStorageInfo() {
    return {
      activeProvider: resolveTeacherLeaveStorageProviderName(),
      imagekitConfigured: Boolean(getImageKitConfig()),
      r2Configured: Boolean(getR2StorageConfig()),
      maxFileSizeBytes: MAX_TEACHER_LEAVE_FILE_BYTES,
    };
  },

  async uploadAttachment(params: {
    schoolId: string;
    fileName: string;
    mimeType: string;
    buffer: Buffer;
  }) {
    const validated = validateUploadedFilePayload({
      fileName: params.fileName,
      mimeType: params.mimeType,
      buffer: params.buffer,
      allowedExtensions: ALLOWED_EXTENSIONS,
      maxBytes: MAX_TEACHER_LEAVE_FILE_BYTES,
      fallbackName: "leave-supporting-document",
    });

    const objectId = randomUUID();
    const storageKey = `${params.schoolId}/${TEACHER_LEAVE_FOLDER}/${objectId}/${validated.safeFileName}`;
    // ImageKit today via TEACHER_LEAVE_STORAGE_PROVIDER / STORAGE_PROVIDER; flip to R2 anytime
    const adapter = getTeacherLeaveStorageAdapter();
    const stored = await adapter.putObject({
      storageKey,
      buffer: params.buffer,
      mimeType: validated.canonicalMimeType,
      fileName: validated.safeFileName,
      isPrivate: true,
      tags: [
        `school:${params.schoolId}`,
        `folder:${TEACHER_LEAVE_FOLDER}`,
        `ext:${validated.extension}`,
      ],
    });

    const previewUrl = buildTeacherLeaveAssetUrl(storageKey, stored.provider, false);
    const downloadUrl = buildTeacherLeaveAssetUrl(storageKey, stored.provider, true);

    return {
      id: stored.fileId || objectId,
      storageKey,
      storageProvider: stored.provider,
      fileId: stored.fileId ?? null,
      fileUrl: stored.url || previewUrl,
      previewUrl,
      downloadUrl,
      fileName: validated.safeFileName,
      mimeType: validated.canonicalMimeType,
      fileSizeBytes: params.buffer.length,
      extension: validated.extension,
    };
  },

  async readAttachment(params: { schoolId: string; storageKey: string; provider?: string | null }) {
    assertTenantScopedTeacherLeaveKey(params.schoolId, params.storageKey);
    const hint = isValidProviderName(params.provider) ? params.provider : null;
    const adapter = getStorageAdapterByProvider(hint);
    const found = await adapter.getObject(params.storageKey);
    if (!found) {
      throw new NotFoundError("Leave attachment not found.");
    }
    return found;
  },
};
