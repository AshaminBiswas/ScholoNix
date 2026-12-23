import "server-only";
import { randomUUID } from "node:crypto";
import { AuthorizationError, NotFoundError } from "@/lib/errors";
import {
  validateUploadedFilePayload,
  type SupportedUploadExtension,
} from "@/server/security/file-upload-guard";
import {
  getImageKitConfig,
  getLibraryStorageAdapter,
  getR2StorageConfig,
  getStorageAdapterByProvider,
  resolveLibraryStorageProviderName,
  type StorageProviderName,
} from "@/server/storage/storage-registry";

const LIBRARY_FOLDER = "library";
export const MAX_LIBRARY_COVER_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_LIBRARY_FILE_BYTES = 15 * 1024 * 1024; // 15 MB

const COVER_EXTENSIONS: readonly SupportedUploadExtension[] = ["jpg", "jpeg", "png", "webp"];
const FILE_EXTENSIONS: readonly SupportedUploadExtension[] = [
  "pdf",
  "doc",
  "docx",
  "txt",
  "jpg",
  "jpeg",
  "png",
];

function isValidProviderName(value: string | null | undefined): value is StorageProviderName {
  return value === "imagekit" || value === "r2" || value === "local" || value === "memory";
}

export function assertTenantScopedLibraryKey(schoolId: string, storageKey: string): void {
  const normalized = storageKey.replace(/\\/g, "/").replace(/^\/+/, "");
  if (
    !normalized ||
    normalized.includes("..") ||
    normalized.includes("\0") ||
    !normalized.startsWith(`${schoolId}/${LIBRARY_FOLDER}/`)
  ) {
    throw new AuthorizationError("Forbidden: Library asset does not belong to your school.");
  }
}

export function buildLibraryAssetUrl(
  storageKey: string,
  provider: string,
  download = false,
): string {
  return `/api/school/library-portal/asset?key=${encodeURIComponent(storageKey)}&provider=${encodeURIComponent(provider)}${download ? "&download=1" : ""}`;
}

export const libraryStorage = {
  getStorageInfo() {
    return {
      activeProvider: resolveLibraryStorageProviderName(),
      imagekitConfigured: Boolean(getImageKitConfig()),
      r2Configured: Boolean(getR2StorageConfig()),
      maxCoverBytes: MAX_LIBRARY_COVER_BYTES,
      maxFileBytes: MAX_LIBRARY_FILE_BYTES,
    };
  },

  async uploadFile(params: {
    schoolId: string;
    bookId: string;
    kind: "cover" | "file";
    fileName: string;
    mimeType: string;
    buffer: Buffer;
  }) {
    const isCover = params.kind === "cover";
    const validated = validateUploadedFilePayload({
      fileName: params.fileName,
      mimeType: params.mimeType,
      buffer: params.buffer,
      allowedExtensions: isCover ? COVER_EXTENSIONS : FILE_EXTENSIONS,
      maxBytes: isCover ? MAX_LIBRARY_COVER_BYTES : MAX_LIBRARY_FILE_BYTES,
      fallbackName: isCover ? "book-cover" : "library-document",
    });

    const objectId = randomUUID();
    const safeBookSeg = params.bookId.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 64) || "book";
    const storageKey = `${params.schoolId}/${LIBRARY_FOLDER}/${safeBookSeg}/${params.kind}/${objectId}/${validated.safeFileName}`;
    // ImageKit today via LIBRARY_STORAGE_PROVIDER / STORAGE_PROVIDER; flip to Cloudflare R2 anytime
    const adapter = getLibraryStorageAdapter();
    const stored = await adapter.putObject({
      storageKey,
      buffer: params.buffer,
      mimeType: validated.canonicalMimeType,
      fileName: validated.safeFileName,
      isPrivate: true,
      tags: [
        `school:${params.schoolId}`,
        `folder:${LIBRARY_FOLDER}`,
        `kind:${params.kind}`,
        `ext:${validated.extension}`,
      ],
    });

    return {
      storageKey,
      storageProvider: stored.provider,
      fileName: validated.safeFileName,
      mimeType: validated.canonicalMimeType,
      fileSizeBytes: params.buffer.length,
      previewUrl: buildLibraryAssetUrl(storageKey, stored.provider, false),
      downloadUrl: buildLibraryAssetUrl(storageKey, stored.provider, true),
    };
  },

  async readFile(params: { schoolId: string; storageKey: string; provider?: string | null }) {
    assertTenantScopedLibraryKey(params.schoolId, params.storageKey);
    const hint = isValidProviderName(params.provider) ? params.provider : null;
    const adapter = getStorageAdapterByProvider(hint);
    const found = await adapter.getObject(params.storageKey);
    if (!found) {
      throw new NotFoundError("Library asset not found.");
    }
    return found;
  },
};
