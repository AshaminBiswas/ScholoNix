import "server-only";
import { randomUUID } from "node:crypto";
import { AppError, AuthorizationError, NotFoundError, ValidationError } from "@/lib/errors";
import {
  MAX_CHAT_ATTACHMENT_BYTES,
  MAX_CHAT_ATTACHMENT_MB,
  formatAttachmentMb,
} from "@scholonix/comms-contracts";
import {
  EXTENSION_CANONICAL_MIME,
  normalizeUploadedMime,
  validateAndSanitizeFilename,
} from "@/lib/validators/input-sanitizer";
import {
  validateUploadedFilePayload,
  validateUploadedFileSlices,
  type SupportedUploadExtension,
} from "@/server/security/file-upload-guard";
import {
  generateR2PresignedPutUrl,
  getR2ObjectRange,
  getR2ObjectStream,
  getR2StorageConfig,
  headR2Object,
} from "@/server/storage/r2-adapter";
import {
  getCommunicationStorageAdapter,
  getImageKitConfig,
  getStorageAdapterByProvider,
  resolveCommunicationStorageProviderName,
  type StorageProviderName,
} from "@/server/storage/storage-registry";

const COMM_FOLDER = "communication";
const SECURITY_SLICE_BYTES = 256 * 1024;

export function resolveEffectiveMaxCommBytes(tenantMaxAttachmentMb?: number | null): number {
  const envRaw = process.env.MAX_CHAT_ATTACHMENT_MB?.trim();
  const envMb = envRaw ? Number(envRaw) : NaN;
  const tenantMb =
    typeof tenantMaxAttachmentMb === "number" && Number.isFinite(tenantMaxAttachmentMb)
      ? tenantMaxAttachmentMb
      : NaN;

  const capMb =
    Number.isFinite(envMb) && envMb >= 1
      ? Math.min(MAX_CHAT_ATTACHMENT_MB, Math.floor(envMb))
      : MAX_CHAT_ATTACHMENT_MB;

  if (Number.isFinite(tenantMb) && tenantMb >= 1) {
    return Math.min(capMb, Math.floor(tenantMb)) * 1024 * 1024;
  }
  return capMb * 1024 * 1024;
}

export const COMM_ALLOWED_EXTENSIONS: readonly SupportedUploadExtension[] = [
  "pdf",
  "doc",
  "docx",
  "xls",
  "xlsx",
  "ppt",
  "pptx",
  "zip",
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

export function validateCommUploadMetadata(params: {
  fileName: string;
  mimeType?: string | null;
  sizeBytes?: number | null;
  maxBytes: number;
}): { safeFileName: string; extension: SupportedUploadExtension; canonicalMimeType: string } {
  if (typeof params.sizeBytes === "number" && Number.isFinite(params.sizeBytes)) {
    if (params.sizeBytes <= 0) {
      throw new ValidationError("Uploaded file cannot be empty.");
    }
    if (params.sizeBytes > params.maxBytes) {
      const maxMb = Math.round((params.maxBytes / (1024 * 1024)) * 10) / 10;
      throw new AppError(
        `File size is ${formatAttachmentMb(params.sizeBytes)}. Maximum allowed attachment size is ${maxMb} MB.`,
        413,
        "PAYLOAD_TOO_LARGE",
      );
    }
  }

  const nameCheck = validateAndSanitizeFilename(params.fileName, "communication-file");
  if (!nameCheck.ok) {
    throw new ValidationError(nameCheck.error);
  }

  const ext = nameCheck.extension as SupportedUploadExtension;
  if (!COMM_ALLOWED_EXTENSIONS.includes(ext)) {
    throw new ValidationError(
      `Unsupported '.${ext}' file extension. Allowed formats: PDF, DOC/DOCX, XLS/XLSX, PPT/PPTX, ZIP, TXT, JPG/PNG/WEBP, and voice notes.`,
    );
  }

  const allowedMimes = EXTENSION_CANONICAL_MIME[ext];
  if (!allowedMimes) {
    throw new ValidationError(`Unsupported file extension '.${ext}'.`);
  }
  const declaredMime = normalizeUploadedMime(params.mimeType);
  if (
    declaredMime &&
    declaredMime !== "application/octet-stream" &&
    !allowedMimes.includes(declaredMime)
  ) {
    throw new ValidationError(
      `Declared MIME type '${declaredMime}' does not match file extension '.${ext}'.`,
    );
  }

  return {
    safeFileName: nameCheck.safeFileName,
    extension: ext,
    canonicalMimeType: allowedMimes[0]!,
  };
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
      maxFileSizeBytes: resolveEffectiveMaxCommBytes(MAX_CHAT_ATTACHMENT_MB),
    };
  },

  prepareDirectR2Upload(params: {
    schoolId: string;
    scope: "MESSAGE" | "NOTICE" | "CIRCULAR";
    fileName: string;
    mimeType?: string | null;
    sizeBytes: number;
    maxBytes?: number;
  }): {
    directUpload: true;
    storageKey: string;
    uploadUrl: string;
    safeFileName: string;
    canonicalMimeType: string;
    maxBytes: number;
  } | { directUpload: false; maxBytes: number } {
    const maxBytes = params.maxBytes ?? MAX_CHAT_ATTACHMENT_BYTES;
    const meta = validateCommUploadMetadata({
      fileName: params.fileName,
      mimeType: params.mimeType,
      sizeBytes: params.sizeBytes,
      maxBytes,
    });
    const activeProvider = resolveCommunicationStorageProviderName();
    const r2Config = getR2StorageConfig();
    if (activeProvider !== "r2" || !r2Config) {
      return { directUpload: false, maxBytes };
    }
    const objectId = randomUUID();
    const storageKey = `${params.schoolId}/${COMM_FOLDER}/${params.scope.toLowerCase()}/${objectId}/${meta.safeFileName}`;
    const uploadUrl = generateR2PresignedPutUrl({
      config: r2Config,
      storageKey,
      expiresInSeconds: 900,
    });
    return {
      directUpload: true,
      storageKey,
      uploadUrl,
      safeFileName: meta.safeFileName,
      canonicalMimeType: meta.canonicalMimeType,
      maxBytes,
    };
  },

  async verifyAndFinalizeDirectR2Upload(params: {
    schoolId: string;
    storageKey: string;
    fileName: string;
    mimeType: string;
    maxBytes: number;
  }) {
    assertTenantScopedCommKey(params.schoolId, params.storageKey);
    const r2Adapter = getStorageAdapterByProvider("r2");
    const headMeta = await headR2Object(params.storageKey);
    if (!headMeta || headMeta.contentLength <= 0) {
      await r2Adapter.deleteObject(params.storageKey).catch(() => {});
      throw new ValidationError("Uploaded file was not found in R2 storage or is empty.");
    }
    if (headMeta.contentLength > params.maxBytes) {
      await r2Adapter.deleteObject(params.storageKey).catch(() => {});
      const maxMb = Math.round((params.maxBytes / (1024 * 1024)) * 10) / 10;
      throw new AppError(
        `File size is ${formatAttachmentMb(headMeta.contentLength)}. Maximum allowed attachment size is ${maxMb} MB.`,
        413,
        "PAYLOAD_TOO_LARGE",
      );
    }

    const headEnd = Math.min(headMeta.contentLength - 1, SECURITY_SLICE_BYTES - 1);
    const headBuffer = await getR2ObjectRange(params.storageKey, 0, headEnd);
    if (!headBuffer || headBuffer.length === 0) {
      await r2Adapter.deleteObject(params.storageKey).catch(() => {});
      throw new ValidationError("Could not verify uploaded file signature in R2 storage.");
    }

    let tailBuffer: Buffer | undefined;
    if (headMeta.contentLength > SECURITY_SLICE_BYTES) {
      const tailStart = Math.max(0, headMeta.contentLength - SECURITY_SLICE_BYTES);
      tailBuffer = (await getR2ObjectRange(params.storageKey, tailStart, headMeta.contentLength - 1)) ?? undefined;
    }

    let validated;
    try {
      validated = validateUploadedFileSlices({
        fileName: params.fileName,
        mimeType: params.mimeType,
        headBuffer,
        tailBuffer,
        totalSizeBytes: headMeta.contentLength,
        allowedExtensions: COMM_ALLOWED_EXTENSIONS,
        maxBytes: params.maxBytes,
        fallbackName: "communication-file",
      });
    } catch (securityErr) {
      await r2Adapter.deleteObject(params.storageKey).catch(() => {});
      throw securityErr;
    }

    return {
      storageKey: params.storageKey,
      storageProvider: "r2" as const,
      fileId: null,
      fileUrl: buildCommAssetDownloadUrl(params.storageKey, "r2", false),
      fileName: validated.safeFileName,
      mimeType: validated.canonicalMimeType,
      fileSizeBytes: headMeta.contentLength,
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
    const maxBytes = params.maxBytesOverride ?? resolveEffectiveMaxCommBytes(MAX_CHAT_ATTACHMENT_MB);
    if (params.buffer.length > maxBytes) {
      const maxMb = Math.round((maxBytes / (1024 * 1024)) * 10) / 10;
      throw new AppError(
        `File size is ${formatAttachmentMb(params.buffer.length)}. Maximum allowed attachment size is ${maxMb} MB.`,
        413,
        "PAYLOAD_TOO_LARGE",
      );
    }

    const validated = validateUploadedFilePayload({
      fileName: params.fileName,
      mimeType: params.mimeType,
      buffer: params.buffer,
      allowedExtensions: COMM_ALLOWED_EXTENSIONS,
      maxBytes,
      fallbackName: "communication-file",
    });

    const objectId = randomUUID();
    const storageKey = `${params.schoolId}/${COMM_FOLDER}/${params.scope.toLowerCase()}/${objectId}/${validated.safeFileName}`;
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

  async readFileStream(params: {
    schoolId: string;
    storageKey: string;
    provider?: string | null;
    rangeHeader?: string | null;
  }) {
    assertTenantScopedCommKey(params.schoolId, params.storageKey);
    const hint = isValidProviderName(params.provider) ? params.provider : null;
    const targetProvider = hint ?? resolveCommunicationStorageProviderName();
    if (targetProvider !== "r2") return null;
    const streamed = await getR2ObjectStream(params.storageKey, params.rangeHeader);
    if (!streamed) {
      throw new NotFoundError("Attachment file not found.");
    }
    return streamed;
  },

  async deleteFile(params: { schoolId: string; storageKey: string; provider?: string | null }) {
    assertTenantScopedCommKey(params.schoolId, params.storageKey);
    const hint = isValidProviderName(params.provider) ? params.provider : null;
    const adapter = getStorageAdapterByProvider(hint);
    await adapter.deleteObject(params.storageKey);
  },
};
