import "server-only";
import { randomUUID } from "node:crypto";
import { AuthorizationError, NotFoundError } from "@/lib/errors";
import {
  validateUploadedFilePayload,
  type SupportedUploadExtension,
} from "@/server/security/file-upload-guard";
import {
  getHelpSupportStorageAdapter,
  getImageKitConfig,
  getR2StorageConfig,
  getStorageAdapterByProvider,
  resolveHelpSupportStorageProviderName,
  type StorageProviderName,
} from "@/server/storage/storage-registry";

const HELP_SUPPORT_FOLDER = "help-support";
export const MAX_HELP_SUPPORT_FILE_BYTES = 15 * 1024 * 1024; // 15 MB

const ALLOWED_EXTENSIONS: readonly SupportedUploadExtension[] = [
  "png",
  "jpg",
  "jpeg",
  "webp",
  "pdf",
  "doc",
  "docx",
  "txt",
];

function isValidProviderName(value: string | null | undefined): value is StorageProviderName {
  return value === "imagekit" || value === "r2" || value === "local" || value === "memory";
}

export function assertTenantScopedHelpSupportKey(schoolId: string, storageKey: string): void {
  const normalized = storageKey.replace(/\\/g, "/").replace(/^\/+/, "");
  if (
    !normalized ||
    normalized.includes("..") ||
    normalized.includes("\0") ||
    !normalized.startsWith(`${schoolId}/${HELP_SUPPORT_FOLDER}/`)
  ) {
    throw new AuthorizationError("Forbidden: Support attachment does not belong to your school.");
  }
}

export function buildHelpSupportAssetUrl(
  storageKey: string,
  provider: string,
  download = false,
): string {
  return `/api/school/help-support/asset?key=${encodeURIComponent(storageKey)}&provider=${encodeURIComponent(provider)}${download ? "&download=1" : ""}`;
}

export const helpSupportStorage = {
  getStorageInfo() {
    return {
      activeProvider: resolveHelpSupportStorageProviderName(),
      imagekitConfigured: Boolean(getImageKitConfig()),
      r2Configured: Boolean(getR2StorageConfig()),
      maxFileBytes: MAX_HELP_SUPPORT_FILE_BYTES,
    };
  },

  async uploadFile(params: {
    schoolId: string;
    ticketId: string;
    fileName: string;
    mimeType: string;
    buffer: Buffer;
  }) {
    const validated = validateUploadedFilePayload({
      fileName: params.fileName,
      mimeType: params.mimeType,
      buffer: params.buffer,
      allowedExtensions: ALLOWED_EXTENSIONS,
      maxBytes: MAX_HELP_SUPPORT_FILE_BYTES,
      fallbackName: "support-attachment",
    });

    const objectId = randomUUID();
    const safeTicketSeg = params.ticketId.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 64) || "general";
    const storageKey = `${params.schoolId}/${HELP_SUPPORT_FOLDER}/${safeTicketSeg}/${objectId}/${validated.safeFileName}`;
    // ImageKit today via HELP_SUPPORT_STORAGE_PROVIDER / STORAGE_PROVIDER; flip to R2 anytime
    const adapter = getHelpSupportStorageAdapter();
    const stored = await adapter.putObject({
      storageKey,
      buffer: params.buffer,
      mimeType: validated.canonicalMimeType,
      fileName: validated.safeFileName,
      isPrivate: true,
      tags: [
        `school:${params.schoolId}`,
        `folder:${HELP_SUPPORT_FOLDER}`,
        `ext:${validated.extension}`,
      ],
    });

    return {
      storageKey,
      storageProvider: stored.provider,
      fileName: validated.safeFileName,
      mimeType: validated.canonicalMimeType,
      fileSizeBytes: params.buffer.length,
      previewUrl: buildHelpSupportAssetUrl(storageKey, stored.provider, false),
      downloadUrl: buildHelpSupportAssetUrl(storageKey, stored.provider, true),
    };
  },

  async readFile(params: { schoolId: string; storageKey: string; provider?: string | null }) {
    assertTenantScopedHelpSupportKey(params.schoolId, params.storageKey);
    const hint = isValidProviderName(params.provider) ? params.provider : null;
    const adapter = getStorageAdapterByProvider(hint);
    const found = await adapter.getObject(params.storageKey);
    if (!found) {
      throw new NotFoundError("Support attachment not found.");
    }
    return found;
  },
};
