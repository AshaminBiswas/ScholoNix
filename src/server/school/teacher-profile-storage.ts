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
  getTeacherProfileStorageAdapter,
  resolveTeacherProfileStorageProviderName,
  type StorageProviderName,
} from "@/server/storage/storage-registry";

const PROFILE_FOLDER = "teacher-profiles";
export const MAX_TEACHER_PROFILE_PHOTO_BYTES = 5 * 1024 * 1024; // 5 MB

const ALLOWED_EXTENSIONS: readonly SupportedUploadExtension[] = [
  "jpg",
  "jpeg",
  "png",
  "webp",
];

function isValidProviderName(value: string | null | undefined): value is StorageProviderName {
  return value === "imagekit" || value === "r2" || value === "local" || value === "memory";
}

export function assertTenantScopedTeacherProfileKey(schoolId: string, storageKey: string): void {
  const normalized = storageKey.replace(/\\/g, "/").replace(/^\/+/, "");
  if (
    !normalized ||
    normalized.includes("..") ||
    normalized.includes("\0") ||
    !normalized.startsWith(`${schoolId}/${PROFILE_FOLDER}/`)
  ) {
    throw new AuthorizationError("Forbidden: Profile photo does not belong to your school.");
  }
}

export function buildTeacherProfileAssetUrl(
  storageKey: string,
  provider: string,
): string {
  return `/api/school/teacher-profile/asset?key=${encodeURIComponent(storageKey)}&provider=${encodeURIComponent(provider)}`;
}

export const teacherProfileStorage = {
  getStorageInfo() {
    return {
      activeProvider: resolveTeacherProfileStorageProviderName(),
      imagekitConfigured: Boolean(getImageKitConfig()),
      r2Configured: Boolean(getR2StorageConfig()),
      maxPhotoBytes: MAX_TEACHER_PROFILE_PHOTO_BYTES,
    };
  },

  async uploadPhoto(params: {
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
      maxBytes: MAX_TEACHER_PROFILE_PHOTO_BYTES,
      fallbackName: "profile-photo",
    });

    const objectId = randomUUID();
    const safeUserSeg = params.userId.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 64) || "user";
    const storageKey = `${params.schoolId}/${PROFILE_FOLDER}/${safeUserSeg}/${objectId}/${validated.safeFileName}`;
    // ImageKit today via TEACHER_PROFILE_STORAGE_PROVIDER / STORAGE_PROVIDER; flip to R2 anytime
    const adapter = getTeacherProfileStorageAdapter();
    const stored = await adapter.putObject({
      storageKey,
      buffer: params.buffer,
      mimeType: validated.canonicalMimeType,
      fileName: validated.safeFileName,
      isPrivate: true,
      tags: [
        `school:${params.schoolId}`,
        `folder:${PROFILE_FOLDER}`,
        `ext:${validated.extension}`,
      ],
    });

    return {
      storageKey,
      storageProvider: stored.provider,
      fileName: validated.safeFileName,
      mimeType: validated.canonicalMimeType,
      fileSizeBytes: params.buffer.length,
      previewUrl: buildTeacherProfileAssetUrl(storageKey, stored.provider),
    };
  },

  async readPhoto(params: { schoolId: string; storageKey: string; provider?: string | null }) {
    assertTenantScopedTeacherProfileKey(params.schoolId, params.storageKey);
    const hint = isValidProviderName(params.provider) ? params.provider : null;
    const adapter = getStorageAdapterByProvider(hint);
    const found = await adapter.getObject(params.storageKey);
    if (!found) {
      throw new NotFoundError("Profile photo not found.");
    }
    return found;
  },
};
