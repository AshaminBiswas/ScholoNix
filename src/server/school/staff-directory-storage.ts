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
  getStaffDirectoryStorageAdapter,
  getStorageAdapterByProvider,
  resolveStaffDirectoryStorageProviderName,
  type StorageProviderName,
} from "@/server/storage/storage-registry";

const STAFF_DIR_FOLDER = "staff-directory";
export const MAX_STAFF_AVATAR_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_STAFF_DOC_BYTES = 10 * 1024 * 1024; // 10 MB

const AVATAR_EXTENSIONS: readonly SupportedUploadExtension[] = ["jpg", "jpeg", "png", "webp"];
const DOC_EXTENSIONS: readonly SupportedUploadExtension[] = [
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

export function assertTenantScopedStaffDirKey(schoolId: string, storageKey: string): void {
  const normalized = storageKey.replace(/\\/g, "/").replace(/^\/+/, "");
  if (
    !normalized ||
    normalized.includes("..") ||
    normalized.includes("\0") ||
    !normalized.startsWith(`${schoolId}/${STAFF_DIR_FOLDER}/`)
  ) {
    throw new AuthorizationError(
      "Forbidden: Staff directory asset does not belong to your school.",
    );
  }
}

export function buildStaffDirectoryAssetUrl(
  storageKey: string,
  provider: string,
  download = false,
): string {
  return `/api/school/staff-directory/asset?key=${encodeURIComponent(storageKey)}&provider=${encodeURIComponent(provider)}${download ? "&download=1" : ""}`;
}

export const staffDirectoryStorage = {
  getStorageInfo() {
    return {
      activeProvider: resolveStaffDirectoryStorageProviderName(),
      imagekitConfigured: Boolean(getImageKitConfig()),
      r2Configured: Boolean(getR2StorageConfig()),
      maxAvatarBytes: MAX_STAFF_AVATAR_BYTES,
      maxDocumentBytes: MAX_STAFF_DOC_BYTES,
    };
  },

  async uploadFile(params: {
    schoolId: string;
    staffId: string;
    kind: "avatar" | "doc";
    fileName: string;
    mimeType: string;
    buffer: Buffer;
  }) {
    const isAvatar = params.kind === "avatar";
    const validated = validateUploadedFilePayload({
      fileName: params.fileName,
      mimeType: params.mimeType,
      buffer: params.buffer,
      allowedExtensions: isAvatar ? AVATAR_EXTENSIONS : DOC_EXTENSIONS,
      maxBytes: isAvatar ? MAX_STAFF_AVATAR_BYTES : MAX_STAFF_DOC_BYTES,
      fallbackName: isAvatar ? "staff-avatar" : "staff-document",
    });

    const objectId = randomUUID();
    const safeStaffSeg = params.staffId.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 64) || "staff";
    const storageKey = `${params.schoolId}/${STAFF_DIR_FOLDER}/${safeStaffSeg}/${params.kind}/${objectId}/${validated.safeFileName}`;
    // ImageKit today via STAFF_DIRECTORY_STORAGE_PROVIDER / STORAGE_PROVIDER; flip to R2 anytime
    const adapter = getStaffDirectoryStorageAdapter();
    const stored = await adapter.putObject({
      storageKey,
      buffer: params.buffer,
      mimeType: validated.canonicalMimeType,
      fileName: validated.safeFileName,
      isPrivate: true,
      tags: [
        `school:${params.schoolId}`,
        `folder:${STAFF_DIR_FOLDER}`,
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
      previewUrl: buildStaffDirectoryAssetUrl(storageKey, stored.provider, false),
      downloadUrl: buildStaffDirectoryAssetUrl(storageKey, stored.provider, true),
    };
  },

  async readFile(params: { schoolId: string; storageKey: string; provider?: string | null }) {
    assertTenantScopedStaffDirKey(params.schoolId, params.storageKey);
    const hint = isValidProviderName(params.provider) ? params.provider : null;
    const adapter = getStorageAdapterByProvider(hint);
    const found = await adapter.getObject(params.storageKey);
    if (!found) {
      throw new NotFoundError("Staff directory asset not found.");
    }
    return found;
  },
};
