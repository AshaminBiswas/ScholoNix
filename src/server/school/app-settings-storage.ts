import "server-only";
import { randomUUID } from "node:crypto";
import { AuthorizationError, NotFoundError } from "@/lib/errors";
import {
  validateUploadedFilePayload,
  type SupportedUploadExtension,
} from "@/server/security/file-upload-guard";
import {
  getAppSettingsStorageAdapter,
  getImageKitConfig,
  getR2StorageConfig,
  getStorageAdapterByProvider,
  resolveAppSettingsStorageProviderName,
  type StorageProviderName,
} from "@/server/storage/storage-registry";

const APP_SETTINGS_FOLDER = "app-settings";
export const MAX_APP_SETTINGS_AVATAR_BYTES = 5 * 1024 * 1024; // 5 MB

const ALLOWED_EXTENSIONS: readonly SupportedUploadExtension[] = [
  "png",
  "jpg",
  "jpeg",
  "webp",
];

function isValidProviderName(value: string | null | undefined): value is StorageProviderName {
  return value === "imagekit" || value === "r2" || value === "local" || value === "memory";
}

export function assertTenantScopedAppSettingsKey(schoolId: string, storageKey: string): void {
  const normalized = storageKey.replace(/\\/g, "/").replace(/^\/+/, "");
  if (
    !normalized ||
    normalized.includes("..") ||
    normalized.includes("\0") ||
    !normalized.startsWith(`${schoolId}/${APP_SETTINGS_FOLDER}/`)
  ) {
    throw new AuthorizationError("Forbidden: Asset does not belong to your school.");
  }
}

export function buildAppSettingsAssetUrl(
  storageKey: string,
  provider: string,
  download = false,
): string {
  return `/api/school/app-settings/asset?key=${encodeURIComponent(storageKey)}&provider=${encodeURIComponent(provider)}${download ? "&download=1" : ""}`;
}

export const appSettingsStorage = {
  getStorageInfo() {
    return {
      activeProvider: resolveAppSettingsStorageProviderName(),
      imagekitConfigured: Boolean(getImageKitConfig()),
      r2Configured: Boolean(getR2StorageConfig()),
      maxAvatarBytes: MAX_APP_SETTINGS_AVATAR_BYTES,
    };
  },

  async uploadAvatar(params: {
    schoolId: string;
    userId: string;
    fileName: string;
    mimeType: string;
    buffer: Buffer;
  }) {
    const validated = validateUploadedFilePayload({
      fileName: params.fileName,
      mimeType: params.mimeType,
      buffer: params.buffer,
      allowedExtensions: ALLOWED_EXTENSIONS,
      maxBytes: MAX_APP_SETTINGS_AVATAR_BYTES,
      fallbackName: "profile-avatar",
    });

    const objectId = randomUUID();
    const safeUserSeg = params.userId.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 64) || "user";
    const storageKey = `${params.schoolId}/${APP_SETTINGS_FOLDER}/${safeUserSeg}/avatar/${objectId}/${validated.safeFileName}`;
    // ImageKit today via APP_SETTINGS_STORAGE_PROVIDER / STORAGE_PROVIDER; flip to R2 anytime
    const adapter = getAppSettingsStorageAdapter();
    const stored = await adapter.putObject({
      storageKey,
      buffer: params.buffer,
      mimeType: validated.canonicalMimeType,
      fileName: validated.safeFileName,
      isPrivate: true,
      tags: [
        `school:${params.schoolId}`,
        `folder:${APP_SETTINGS_FOLDER}`,
        `ext:${validated.extension}`,
      ],
    });

    return {
      storageKey,
      storageProvider: stored.provider,
      fileName: validated.safeFileName,
      mimeType: validated.canonicalMimeType,
      fileSizeBytes: params.buffer.length,
      previewUrl: buildAppSettingsAssetUrl(storageKey, stored.provider, false),
      downloadUrl: buildAppSettingsAssetUrl(storageKey, stored.provider, true),
    };
  },

  async readAsset(params: { schoolId: string; storageKey: string; provider?: string | null }) {
    assertTenantScopedAppSettingsKey(params.schoolId, params.storageKey);
    const hint = isValidProviderName(params.provider) ? params.provider : null;
    const adapter = getStorageAdapterByProvider(hint);
    const found = await adapter.getObject(params.storageKey);
    if (!found) {
      throw new NotFoundError("Settings asset not found.");
    }
    return found;
  },
};
