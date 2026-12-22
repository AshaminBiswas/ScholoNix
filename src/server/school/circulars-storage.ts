import "server-only";
import { randomUUID } from "node:crypto";
import { AuthorizationError, NotFoundError } from "@/lib/errors";
import {
  validateUploadedFilePayload,
  type SupportedUploadExtension,
} from "@/server/security/file-upload-guard";
import {
  getCircularsStorageAdapter,
  getImageKitConfig,
  getR2StorageConfig,
  getStorageAdapterByProvider,
  resolveCircularsStorageProviderName,
  type StorageProviderName,
} from "@/server/storage/storage-registry";

const CIRCULARS_FOLDER = "circulars";
const MAX_CIRCULAR_BYTES = 10 * 1024 * 1024; // 10 MB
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

export function assertTenantScopedCircularKey(schoolId: string, storageKey: string): void {
  const normalized = storageKey.replace(/\\/g, "/").replace(/^\/+/, "");
  if (
    !normalized ||
    normalized.includes("..") ||
    normalized.includes("\0") ||
    !normalized.startsWith(`${schoolId}/${CIRCULARS_FOLDER}/`)
  ) {
    throw new AuthorizationError(
      "Forbidden: Circular attachment does not belong to your school.",
    );
  }
}

export function buildCircularAssetUrl(
  storageKey: string,
  provider: string,
  download = false,
): string {
  return `/api/school/circulars/asset?key=${encodeURIComponent(storageKey)}&provider=${encodeURIComponent(provider)}${download ? "&download=1" : ""}`;
}

export const circularsStorage = {
  getStorageInfo() {
    return {
      activeProvider: resolveCircularsStorageProviderName(),
      imagekitConfigured: Boolean(getImageKitConfig()),
      r2Configured: Boolean(getR2StorageConfig()),
      maxFileSizeBytes: MAX_CIRCULAR_BYTES,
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
      maxBytes: MAX_CIRCULAR_BYTES,
      fallbackName: "circular-document",
    });

    const objectId = randomUUID();
    const storageKey = `${params.schoolId}/${CIRCULARS_FOLDER}/${objectId}/${validated.safeFileName}`;
    // ImageKit today via CIRCULARS_STORAGE_PROVIDER / STORAGE_PROVIDER; flip to R2 anytime
    const adapter = getCircularsStorageAdapter();
    const stored = await adapter.putObject({
      storageKey,
      buffer: params.buffer,
      mimeType: validated.canonicalMimeType,
      fileName: validated.safeFileName,
      isPrivate: true,
      tags: [`school:${params.schoolId}`, `folder:${CIRCULARS_FOLDER}`, `ext:${validated.extension}`],
    });

    const previewUrl = buildCircularAssetUrl(storageKey, stored.provider, false);
    const downloadUrl = buildCircularAssetUrl(storageKey, stored.provider, true);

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
    assertTenantScopedCircularKey(params.schoolId, params.storageKey);
    const hint = isValidProviderName(params.provider) ? params.provider : null;
    const adapter = getStorageAdapterByProvider(hint);
    const found = await adapter.getObject(params.storageKey);
    if (!found) {
      throw new NotFoundError("Circular attachment not found.");
    }
    return found;
  },

  async deleteAttachment(params: { schoolId: string; storageKey: string; provider?: string | null }) {
    assertTenantScopedCircularKey(params.schoolId, params.storageKey);
    const hint = isValidProviderName(params.provider) ? params.provider : null;
    const adapter = getStorageAdapterByProvider(hint);
    await adapter.deleteObject(params.storageKey);
  },
};
