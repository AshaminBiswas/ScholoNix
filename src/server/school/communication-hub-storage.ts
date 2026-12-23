import "server-only";
import { randomUUID } from "node:crypto";
import { AuthorizationError, NotFoundError } from "@/lib/errors";
import {
  validateUploadedFilePayload,
  type SupportedUploadExtension,
} from "@/server/security/file-upload-guard";
import {
  getCommunicationStorageAdapter,
  getImageKitConfig,
  getR2StorageConfig,
  getStorageAdapterByProvider,
  resolveCommunicationStorageProviderName,
  type StorageProviderName,
} from "@/server/storage/storage-registry";

const COMM_FOLDER = "communication";
const DEFAULT_MAX_COMM_BYTES = 10 * 1024 * 1024;
function resolveMaxCommBytes(): number {
  const envMb = Number(process.env.MAX_CHAT_ATTACHMENT_MB || "");
  if (Number.isFinite(envMb) && envMb >= 1 && envMb <= 50) {
    return Math.floor(envMb * 1024 * 1024);
  }
  return DEFAULT_MAX_COMM_BYTES;
}
const ALLOWED_EXTENSIONS: readonly SupportedUploadExtension[] = [
  "pdf",
  "doc",
  "docx",
  "jpg",
  "jpeg",
  "png",
  "webp",
  "txt",
  "webm",
  "ogg",
  "m4a",
  "mp3",
  "wav",
  "aac",
];

function isValidProviderName(value: string | null | undefined): value is StorageProviderName {
  return value === "imagekit" || value === "r2" || value === "local" || value === "memory";
}

export function assertTenantScopedCommKey(schoolId: string, storageKey: string): void {
  const normalized = storageKey.replace(/\\/g, "/").replace(/^\/+/, "");
  if (
    !normalized ||
    normalized.includes("..") ||
    normalized.includes("\0") ||
    !normalized.startsWith(`${schoolId}/${COMM_FOLDER}/`)
  ) {
    throw new AuthorizationError(
      "Forbidden: Communication attachment does not belong to your school.",
    );
  }
}

export function buildCommAssetDownloadUrl(storageKey: string, provider: string, download = false) {
  return `/api/school/communication-hub/asset?key=${encodeURIComponent(storageKey)}&provider=${encodeURIComponent(provider)}${download ? "&download=1" : ""}`;
}

export const communicationHubStorage = {
  getStorageInfo(): {
    activeProvider: StorageProviderName;
    imagekitConfigured: boolean;
    r2Configured: boolean;
    maxFileSizeBytes: number;
  } {
    return {
      activeProvider: resolveCommunicationStorageProviderName(),
      imagekitConfigured: Boolean(getImageKitConfig()),
      r2Configured: Boolean(getR2StorageConfig()),
      maxFileSizeBytes: resolveMaxCommBytes(),
    };
  },

  async uploadFile(params: {
    schoolId: string;
    scope: "MESSAGE" | "NOTICE" | "CIRCULAR";
    fileName: string;
    mimeType: string;
    buffer: Buffer;
    maxBytesOverride?: number;
  }) {
    const validated = validateUploadedFilePayload({
      fileName: params.fileName,
      mimeType: params.mimeType,
      buffer: params.buffer,
      allowedExtensions: ALLOWED_EXTENSIONS,
      maxBytes: params.maxBytesOverride ?? resolveMaxCommBytes(),
      fallbackName: "communication-file",
    });

    const objectId = randomUUID();
    const storageKey = `${params.schoolId}/${COMM_FOLDER}/${params.scope.toLowerCase()}/${objectId}/${validated.safeFileName}`;
    // ImageKit today via COMMUNICATION_STORAGE_PROVIDER / STORAGE_PROVIDER; flip to R2 anytime
    const adapter = getCommunicationStorageAdapter();
    const stored = await adapter.putObject({
      storageKey,
      buffer: params.buffer,
      mimeType: validated.canonicalMimeType,
      fileName: validated.safeFileName,
      isPrivate: true,
      tags: [`school:${params.schoolId}`, `folder:${COMM_FOLDER}`, `scope:${params.scope}`],
    });

    return {
      storageKey,
      storageProvider: stored.provider,
      fileId: stored.fileId ?? null,
      fileUrl: stored.url || buildCommAssetDownloadUrl(storageKey, stored.provider, false),
      fileName: validated.safeFileName,
      mimeType: validated.canonicalMimeType,
      fileSizeBytes: params.buffer.length,
    };
  },

  async readFile(params: { schoolId: string; storageKey: string; provider?: string | null }) {
    assertTenantScopedCommKey(params.schoolId, params.storageKey);
    const hint = isValidProviderName(params.provider) ? params.provider : null;
    const adapter = getStorageAdapterByProvider(hint);
    const found = await adapter.getObject(params.storageKey);
    if (!found) {
      throw new NotFoundError("Attachment file not found.");
    }
    return found;
  },

  async deleteFile(params: { schoolId: string; storageKey: string; provider?: string | null }) {
    assertTenantScopedCommKey(params.schoolId, params.storageKey);
    const hint = isValidProviderName(params.provider) ? params.provider : null;
    const adapter = getStorageAdapterByProvider(hint);
    await adapter.deleteObject(params.storageKey);
  },
};
