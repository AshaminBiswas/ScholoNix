import "server-only";
import { randomUUID } from "node:crypto";
import { AuthorizationError, NotFoundError } from "@/lib/errors";
import {
  validateUploadedFilePayload,
  type SupportedUploadExtension,
} from "@/server/security/file-upload-guard";
import {
  getDutyRosterStorageAdapter,
  getImageKitConfig,
  getR2StorageConfig,
  getStorageAdapterByProvider,
  resolveDutyRosterStorageProviderName,
  type StorageProviderName,
} from "@/server/storage/storage-registry";

const DUTY_ROSTER_FOLDER = "duty-roster";
export const MAX_DUTY_ATTACHMENT_BYTES = 10 * 1024 * 1024; // 10 MB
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

export function assertTenantScopedDutyKey(schoolId: string, storageKey: string): void {
  const normalized = storageKey.replace(/\\/g, "/").replace(/^\/+/, "");
  if (
    !normalized ||
    normalized.includes("..") ||
    normalized.includes("\0") ||
    !normalized.startsWith(`${schoolId}/${DUTY_ROSTER_FOLDER}/`)
  ) {
    throw new AuthorizationError(
      "Forbidden: Duty roster attachment does not belong to your school.",
    );
  }
}

export function buildDutyRosterAssetUrl(
  storageKey: string,
  provider: string,
  download = false,
): string {
  return `/api/school/duty-roster/asset?key=${encodeURIComponent(storageKey)}&provider=${encodeURIComponent(provider)}${download ? "&download=1" : ""}`;
}

export const dutyRosterStorage = {
  getStorageInfo() {
    return {
      activeProvider: resolveDutyRosterStorageProviderName(),
      imagekitConfigured: Boolean(getImageKitConfig()),
      r2Configured: Boolean(getR2StorageConfig()),
      maxFileSizeBytes: MAX_DUTY_ATTACHMENT_BYTES,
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
      maxBytes: MAX_DUTY_ATTACHMENT_BYTES,
      fallbackName: "duty-roster-document",
    });

    const objectId = randomUUID();
    const storageKey = `${params.schoolId}/${DUTY_ROSTER_FOLDER}/${objectId}/${validated.safeFileName}`;
    // ImageKit today via DUTY_ROSTER_STORAGE_PROVIDER / STORAGE_PROVIDER; flip to R2 anytime
    const adapter = getDutyRosterStorageAdapter();
    const stored = await adapter.putObject({
      storageKey,
      buffer: params.buffer,
      mimeType: validated.canonicalMimeType,
      fileName: validated.safeFileName,
      isPrivate: true,
      tags: [`school:${params.schoolId}`, `folder:${DUTY_ROSTER_FOLDER}`, `ext:${validated.extension}`],
    });

    return {
      storageKey,
      storageProvider: stored.provider,
      fileName: validated.safeFileName,
      mimeType: validated.canonicalMimeType,
      fileSizeBytes: params.buffer.length,
      previewUrl: buildDutyRosterAssetUrl(storageKey, stored.provider, false),
      downloadUrl: buildDutyRosterAssetUrl(storageKey, stored.provider, true),
    };
  },

  async readAttachment(params: { schoolId: string; storageKey: string; provider?: string | null }) {
    assertTenantScopedDutyKey(params.schoolId, params.storageKey);
    const hint = isValidProviderName(params.provider) ? params.provider : null;
    const adapter = getStorageAdapterByProvider(hint);
    const found = await adapter.getObject(params.storageKey);
    if (!found) {
      throw new NotFoundError("Duty roster attachment not found.");
    }
    return found;
  },
};
