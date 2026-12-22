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
  getStudentNotesStorageAdapter,
  resolveStudentNotesStorageProviderName,
  type StorageProviderName,
} from "@/server/storage/storage-registry";

const NOTES_FOLDER = "student-notes";
const MAX_NOTE_BYTES = 20 * 1024 * 1024; // 20 MB
const ALLOWED_EXTENSIONS: readonly SupportedUploadExtension[] = [
  "pdf",
  "doc",
  "docx",
  "ppt",
  "pptx",
  "txt",
];

function isValidProviderName(value: string | null | undefined): value is StorageProviderName {
  return value === "imagekit" || value === "r2" || value === "local" || value === "memory";
}

export function assertTenantScopedStudentNoteKey(schoolId: string, storageKey: string): void {
  const normalized = storageKey.replace(/\\/g, "/").replace(/^\/+/, "");
  if (
    !normalized ||
    normalized.includes("..") ||
    normalized.includes("\0") ||
    !normalized.startsWith(`${schoolId}/${NOTES_FOLDER}/`)
  ) {
    throw new AuthorizationError("Forbidden: Student note file does not belong to your school.");
  }
}

export const studentNotesStorage = {
  getStorageInfo(): {
    activeProvider: StorageProviderName;
    imagekitConfigured: boolean;
    r2Configured: boolean;
    maxFileSizeBytes: number;
  } {
    return {
      activeProvider: resolveStudentNotesStorageProviderName(),
      imagekitConfigured: Boolean(getImageKitConfig()),
      r2Configured: Boolean(getR2StorageConfig()),
      maxFileSizeBytes: MAX_NOTE_BYTES,
    };
  },

  async uploadNoteFile(params: {
    schoolId: string;
    fileName: string;
    mimeType: string;
    buffer: Buffer;
  }): Promise<{
    storageKey: string;
    storageProvider: StorageProviderName;
    fileId: string | null;
    fileUrl: string;
    fileName: string;
    mimeType: string;
    fileSizeBytes: number;
    extension: SupportedUploadExtension;
  }> {
    const validated = validateUploadedFilePayload({
      fileName: params.fileName,
      mimeType: params.mimeType,
      buffer: params.buffer,
      allowedExtensions: ALLOWED_EXTENSIONS,
      maxBytes: MAX_NOTE_BYTES,
      fallbackName: "student-note",
    });

    const objectId = randomUUID();
    const storageKey = `${params.schoolId}/${NOTES_FOLDER}/${objectId}/${validated.safeFileName}`;
    // ImageKit today via STUDENT_NOTES_STORAGE_PROVIDER/STORAGE_PROVIDER; flip to R2 anytime
    const adapter = getStudentNotesStorageAdapter();
    const stored = await adapter.putObject({
      storageKey,
      buffer: params.buffer,
      mimeType: validated.canonicalMimeType,
      fileName: validated.safeFileName,
      isPrivate: true,
      tags: [`school:${params.schoolId}`, `folder:${NOTES_FOLDER}`, `ext:${validated.extension}`],
    });

    const proxyUrl = `/api/school/student-notes/asset?key=${encodeURIComponent(storageKey)}&provider=${encodeURIComponent(stored.provider)}`;

    return {
      storageKey,
      storageProvider: stored.provider,
      fileId: stored.fileId ?? null,
      fileUrl: stored.url || proxyUrl,
      fileName: validated.safeFileName,
      mimeType: validated.canonicalMimeType,
      fileSizeBytes: params.buffer.length,
      extension: validated.extension,
    };
  },

  async readNoteFile(params: {
    schoolId: string;
    storageKey: string;
    provider?: string | null;
  }): Promise<{ buffer: Buffer; mimeType: string; fileName: string; provider: StorageProviderName }> {
    assertTenantScopedStudentNoteKey(params.schoolId, params.storageKey);
    const hint = isValidProviderName(params.provider) ? params.provider : null;
    const adapter = getStorageAdapterByProvider(hint);
    const found = await adapter.getObject(params.storageKey);
    if (!found) {
      throw new NotFoundError("Student note file not found.");
    }
    return {
      buffer: found.buffer,
      mimeType: found.mimeType,
      fileName: found.fileName,
      provider: found.provider,
    };
  },

  async deleteNoteFile(params: {
    schoolId: string;
    storageKey: string;
    provider?: string | null;
  }): Promise<void> {
    assertTenantScopedStudentNoteKey(params.schoolId, params.storageKey);
    const hint = isValidProviderName(params.provider) ? params.provider : null;
    const adapter = getStorageAdapterByProvider(hint);
    await adapter.deleteObject(params.storageKey);
  },
};
