import "server-only";
import { randomUUID } from "node:crypto";
import { AuthorizationError, NotFoundError } from "@/lib/errors";
import {
  validateUploadedFilePayload,
  type SupportedUploadExtension,
} from "@/server/security/file-upload-guard";
import {
  getImageKitConfig,
  getQuestionBankStorageAdapter,
  getR2StorageConfig,
  getStorageAdapterByProvider,
  resolveQuestionBankStorageProviderName,
  type StorageProviderName,
} from "@/server/storage/storage-registry";

const DEFAULT_MAX_QUESTION_ASSET_BYTES = 10 * 1024 * 1024; // 10 MB per diagram / attachment
const QUESTION_BANK_FOLDER = "question-bank";
const ALLOWED_QUESTION_EXTENSIONS: readonly SupportedUploadExtension[] = [
  "png",
  "jpg",
  "jpeg",
  "webp",
  "pdf",
];

function isValidProviderName(value: string | null | undefined): value is StorageProviderName {
  return value === "imagekit" || value === "r2" || value === "local" || value === "memory";
}

export function assertTenantScopedQuestionBankKey(schoolId: string, storageKey: string): void {
  const normalized = storageKey.replace(/\\/g, "/").replace(/^\/+/, "");
  if (
    !normalized ||
    normalized.includes("..") ||
    normalized.includes("\0") ||
    !normalized.startsWith(`${schoolId}/${QUESTION_BANK_FOLDER}/`)
  ) {
    throw new AuthorizationError("Forbidden: Question bank asset does not belong to your school.");
  }
}

export const questionBankStorage = {
  getStorageInfo(): {
    activeProvider: StorageProviderName;
    imagekitConfigured: boolean;
    r2Configured: boolean;
    maxFileSizeBytes: number;
  } {
    return {
      activeProvider: resolveQuestionBankStorageProviderName(),
      imagekitConfigured: Boolean(getImageKitConfig()),
      r2Configured: Boolean(getR2StorageConfig()),
      maxFileSizeBytes: DEFAULT_MAX_QUESTION_ASSET_BYTES,
    };
  },

  async uploadAsset(params: {
    schoolId: string;
    fileName: string;
    mimeType: string;
    buffer: Buffer;
  }): Promise<{
    storageKey: string;
    storageProvider: StorageProviderName;
    fileId: string | null;
    assetUrl: string;
    directUrl: string | null;
    fileName: string;
    mimeType: string;
    fileSizeBytes: number;
  }> {
    const validated = validateUploadedFilePayload({
      fileName: params.fileName,
      mimeType: params.mimeType,
      buffer: params.buffer,
      allowedExtensions: ALLOWED_QUESTION_EXTENSIONS,
      maxBytes: DEFAULT_MAX_QUESTION_ASSET_BYTES,
      fallbackName: "question-asset",
    });

    const objectId = randomUUID();
    const storageKey = `${params.schoolId}/${QUESTION_BANK_FOLDER}/${objectId}/${validated.safeFileName}`;
    // ImageKit today via QUESTION_BANK_STORAGE_PROVIDER/STORAGE_PROVIDER; flip to R2 anytime
    const adapter = getQuestionBankStorageAdapter();
    const stored = await adapter.putObject({
      storageKey,
      buffer: params.buffer,
      mimeType: validated.canonicalMimeType,
      fileName: validated.safeFileName,
      isPrivate: true,
      tags: [
        `school:${params.schoolId}`,
        `folder:${QUESTION_BANK_FOLDER}`,
        `ext:${validated.extension}`,
      ],
    });

    const proxyUrl = `/api/school/question-bank/asset?key=${encodeURIComponent(storageKey)}&provider=${encodeURIComponent(stored.provider)}`;

    return {
      storageKey,
      storageProvider: stored.provider,
      fileId: stored.fileId ?? null,
      assetUrl: stored.url || proxyUrl,
      directUrl: stored.url ?? null,
      fileName: validated.safeFileName,
      mimeType: validated.canonicalMimeType,
      fileSizeBytes: params.buffer.length,
    };
  },

  async readAsset(params: {
    schoolId: string;
    storageKey: string;
    provider?: string | null;
  }): Promise<{
    buffer: Buffer;
    mimeType: string;
    fileName: string;
    provider: StorageProviderName;
    signedUrl?: string;
  }> {
    assertTenantScopedQuestionBankKey(params.schoolId, params.storageKey);
    const providerHint = isValidProviderName(params.provider) ? params.provider : null;
    const adapter = getStorageAdapterByProvider(providerHint);
    const object = await adapter.getObject(params.storageKey);
    if (!object) {
      throw new NotFoundError("Question bank asset not found.");
    }
    return {
      buffer: object.buffer,
      mimeType: object.mimeType,
      fileName: object.fileName,
      provider: object.provider,
      signedUrl: object.signedUrl,
    };
  },

  async deleteAsset(params: {
    schoolId: string;
    storageKey: string;
    provider?: string | null;
  }): Promise<void> {
    assertTenantScopedQuestionBankKey(params.schoolId, params.storageKey);
    const providerHint = isValidProviderName(params.provider) ? params.provider : null;
    const adapter = getStorageAdapterByProvider(providerHint);
    await adapter.deleteObject(params.storageKey);
  },
};
