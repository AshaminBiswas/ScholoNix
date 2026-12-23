import "server-only";
import { randomUUID } from "node:crypto";
import { AuthorizationError, NotFoundError } from "@/lib/errors";
import {
  validateUploadedFilePayload,
  type SupportedUploadExtension,
} from "@/server/security/file-upload-guard";
import {
  getDocumentsPortalStorageAdapter,
  getImageKitConfig,
  getR2StorageConfig,
  getStorageAdapterByProvider,
  resolveDocumentsPortalStorageProviderName,
  type StorageProviderName,
} from "@/server/storage/storage-registry";

const DOCUMENTS_FOLDER = "documents-vault";
export const MAX_DOCUMENTS_PORTAL_FILE_BYTES = 25 * 1024 * 1024; // 25 MB

const ALLOWED_EXTENSIONS: readonly SupportedUploadExtension[] = [
  "pdf",
  "doc",
  "docx",
  "ppt",
  "pptx",
  "txt",
  "md",
  "jpg",
  "jpeg",
  "png",
  "webp",
  "zip",
];

function isValidProviderName(value: string | null | undefined): value is StorageProviderName {
  return value === "imagekit" || value === "r2" || value === "local" || value === "memory";
}

export function assertTenantScopedDocumentKey(schoolId: string, storageKey: string): void {
  const normalized = storageKey.replace(/\\/g, "/").replace(/^\/+/, "");
  if (
    !normalized ||
    normalized.includes("..") ||
    normalized.includes("\0") ||
    !normalized.startsWith(`${schoolId}/${DOCUMENTS_FOLDER}/`)
  ) {
    throw new AuthorizationError("Forbidden: Document asset does not belong to your school.");
  }
}

export function buildDocumentsPortalAssetUrl(
  storageKey: string,
  provider: string,
  download = false,
): string {
  return `/api/school/documents-portal/asset?key=${encodeURIComponent(storageKey)}&provider=${encodeURIComponent(provider)}${download ? "&download=1" : ""}`;
}

export const documentsPortalStorage = {
  getStorageInfo() {
    return {
      activeProvider: resolveDocumentsPortalStorageProviderName(),
      imagekitConfigured: Boolean(getImageKitConfig()),
      r2Configured: Boolean(getR2StorageConfig()),
      maxFileBytes: MAX_DOCUMENTS_PORTAL_FILE_BYTES,
    };
  },

  async uploadFile(params: {
    schoolId: string;
    folderId: string;
    fileName: string;
    mimeType: string;
    buffer: Buffer;
  }) {
    const validated = validateUploadedFilePayload({
      fileName: params.fileName,
      mimeType: params.mimeType,
      buffer: params.buffer,
      allowedExtensions: ALLOWED_EXTENSIONS,
      maxBytes: MAX_DOCUMENTS_PORTAL_FILE_BYTES,
      fallbackName: "school-document",
    });

    const objectId = randomUUID();
    const safeFolderSeg = params.folderId.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 64) || "general";
    const storageKey = `${params.schoolId}/${DOCUMENTS_FOLDER}/${safeFolderSeg}/${objectId}/${validated.safeFileName}`;
    // ImageKit today via DOCUMENTS_PORTAL_STORAGE_PROVIDER / STORAGE_PROVIDER; flip to R2 anytime
    const adapter = getDocumentsPortalStorageAdapter();
    const stored = await adapter.putObject({
      storageKey,
      buffer: params.buffer,
      mimeType: validated.canonicalMimeType,
      fileName: validated.safeFileName,
      isPrivate: true,
      tags: [
        `school:${params.schoolId}`,
        `folder:${DOCUMENTS_FOLDER}`,
        `ext:${validated.extension}`,
      ],
    });

    return {
      storageKey,
      storageProvider: stored.provider,
      fileName: validated.safeFileName,
      mimeType: validated.canonicalMimeType,
      fileSizeBytes: params.buffer.length,
      previewUrl: buildDocumentsPortalAssetUrl(storageKey, stored.provider, false),
      downloadUrl: buildDocumentsPortalAssetUrl(storageKey, stored.provider, true),
    };
  },

  async readFile(params: { schoolId: string; storageKey: string; provider?: string | null }) {
    assertTenantScopedDocumentKey(params.schoolId, params.storageKey);
    const hint = isValidProviderName(params.provider) ? params.provider : null;
    const adapter = getStorageAdapterByProvider(hint);
    const found = await adapter.getObject(params.storageKey);
    if (!found) {
      throw new NotFoundError("Document file not found.");
    }
    return found;
  },
};
