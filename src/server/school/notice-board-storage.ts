import "server-only";
import { randomUUID } from "node:crypto";
import { AuthorizationError, NotFoundError } from "@/lib/errors";
import {
  validateUploadedFilePayload,
  type SupportedUploadExtension,
} from "@/server/security/file-upload-guard";
import {
  getImageKitConfig,
  getNoticeBoardStorageAdapter,
  getR2StorageConfig,
  getStorageAdapterByProvider,
  resolveNoticeBoardStorageProviderName,
  type StorageProviderName,
} from "@/server/storage/storage-registry";

const NOTICE_BOARD_FOLDER = "notice-board";
const MAX_NOTICE_FILE_BYTES = 10 * 1024 * 1024; // 10 MB
const ALLOWED_EXTENSIONS: readonly SupportedUploadExtension[] = [
  "pdf",
  "doc",
  "docx",
  "jpg",
  "jpeg",
  "png",
  "txt",
];

function isValidProviderName(value: string | null | undefined): value is StorageProviderName {
  return value === "imagekit" || value === "r2" || value === "local" || value === "memory";
}

export function assertTenantScopedNoticeBoardKey(schoolId: string, storageKey: string): void {
  const normalized = storageKey.replace(/\\/g, "/").replace(/^\/+/, "");
  if (
    !normalized ||
    normalized.includes("..") ||
    normalized.includes("\0") ||
    !normalized.startsWith(`${schoolId}/${NOTICE_BOARD_FOLDER}/`)
  ) {
    throw new AuthorizationError(
      "Forbidden: Notice attachment does not belong to your school.",
    );
  }
}

export function buildNoticeBoardAssetUrl(
  storageKey: string,
  provider: string,
  download = false,
): string {
  return `/api/school/notice-board/asset?key=${encodeURIComponent(storageKey)}&provider=${encodeURIComponent(provider)}${download ? "&download=1" : ""}`;
}

export const noticeBoardStorage = {
  getStorageInfo() {
    return {
      activeProvider: resolveNoticeBoardStorageProviderName(),
      imagekitConfigured: Boolean(getImageKitConfig()),
      r2Configured: Boolean(getR2StorageConfig()),
      maxFileSizeBytes: MAX_NOTICE_FILE_BYTES,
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
      maxBytes: MAX_NOTICE_FILE_BYTES,
      fallbackName: "notice-attachment",
    });

    const objectId = randomUUID();
    const storageKey = `${params.schoolId}/${NOTICE_BOARD_FOLDER}/${objectId}/${validated.safeFileName}`;
    // ImageKit today via NOTICE_BOARD_STORAGE_PROVIDER / STORAGE_PROVIDER; flip to R2 anytime
    const adapter = getNoticeBoardStorageAdapter();
    const stored = await adapter.putObject({
      storageKey,
      buffer: params.buffer,
      mimeType: validated.canonicalMimeType,
      fileName: validated.safeFileName,
      isPrivate: true,
      tags: [`school:${params.schoolId}`, `folder:${NOTICE_BOARD_FOLDER}`, `ext:${validated.extension}`],
    });

    const previewUrl = buildNoticeBoardAssetUrl(storageKey, stored.provider, false);
    const downloadUrl = buildNoticeBoardAssetUrl(storageKey, stored.provider, true);

    return {
      storageKey,
      storageProvider: stored.provider,
      fileId: stored.fileId ?? null,
      fileUrl: stored.url || previewUrl,
      previewUrl,
      downloadUrl,
      fileName: validated.safeFileName,
      mimeType: validated.canonicalMimeType,
      fileSizeBytes: params.buffer.length,
      sizeKb: Math.max(1, Math.round(params.buffer.length / 1024)),
      extension: validated.extension,
    };
  },

  async readAttachment(params: { schoolId: string; storageKey: string; provider?: string | null }) {
    assertTenantScopedNoticeBoardKey(params.schoolId, params.storageKey);
    const hint = isValidProviderName(params.provider) ? params.provider : null;
    const adapter = getStorageAdapterByProvider(hint);
    const found = await adapter.getObject(params.storageKey);
    if (!found) {
      throw new NotFoundError("Notice attachment not found.");
    }
    return found;
  },
};
