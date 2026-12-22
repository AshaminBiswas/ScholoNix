import "server-only";
import { randomUUID } from "node:crypto";
import { gunzipSync, gzipSync } from "node:zlib";
import { AuthorizationError, NotFoundError } from "@/lib/errors";
import {
  validateUploadedFilePayload,
  type SupportedUploadExtension,
} from "@/server/security/file-upload-guard";
import {
  getImageKitConfig,
  getR2StorageConfig,
  getStorageAdapterByProvider,
  getStudyMaterialStorageAdapter,
  resolveStudyMaterialStorageProviderName,
  type StorageProviderName,
} from "@/server/storage/storage-registry";

const DEFAULT_MAX_RESOURCE_BYTES = 100 * 1024 * 1024; // 100 MB per study material file

function resolveMaxResourceBytes(): number {
  const configured = Number(process.env.STUDY_MATERIAL_MAX_BYTES || "");
  if (Number.isFinite(configured) && configured >= 1024 * 1024 && configured <= 250 * 1024 * 1024) {
    return Math.round(configured);
  }
  return DEFAULT_MAX_RESOURCE_BYTES;
}

const DEFAULT_STUDY_EXTENSIONS: readonly SupportedUploadExtension[] = [
  "pdf",
  "png",
  "jpg",
  "jpeg",
  "webp",
  "txt",
  "md",
  "pptx",
  "ppt",
  "docx",
  "doc",
  "mp4",
  "zip",
];

// Formats that are already compressed internally — avoid wasting CPU/memory gzipping them.
const SKIP_GZIP_EXTENSIONS = new Set([
  "pdf",
  "png",
  "jpg",
  "jpeg",
  "webp",
  "pptx",
  "docx",
  "mp4",
  "zip",
]);

export type ResourceStorageFolder = "resources" | "documents" | "branding" | "student-photos";

export function assertTenantScopedResourceKey(
  schoolId: string,
  storageKey: string,
  folder: ResourceStorageFolder = "resources",
): void {
  const normalized = storageKey.replace(/\\/g, "/").replace(/^\/+/, "");
  if (
    !normalized ||
    normalized.includes("..") ||
    normalized.includes("\0") ||
    !normalized.startsWith(`${schoolId}/${folder}/`)
  ) {
    throw new AuthorizationError("Forbidden: Stored file key does not belong to your school.");
  }
}

function isGzipBuffer(buf: Buffer): boolean {
  return buf.length >= 2 && buf[0] === 0x1f && buf[1] === 0x8b;
}

function isValidProviderName(value: string | null | undefined): value is StorageProviderName {
  return value === "imagekit" || value === "r2" || value === "local" || value === "memory";
}

export const resourceStorage = {
  /** Returns non-secret metadata describing the active Study Material storage backend. */
  getStorageInfo(): {
    activeProvider: StorageProviderName;
    imagekitConfigured: boolean;
    r2Configured: boolean;
    maxFileSizeBytes: number;
  } {
    return {
      activeProvider: resolveStudyMaterialStorageProviderName(),
      imagekitConfigured: Boolean(getImageKitConfig()),
      r2Configured: Boolean(getR2StorageConfig()),
      maxFileSizeBytes: resolveMaxResourceBytes(),
    };
  },

  async uploadStudyFile(params: {
    schoolId: string;
    fileName: string;
    mimeType: string;
    buffer: Buffer;
    folder?: ResourceStorageFolder;
    allowedExtensions?: readonly SupportedUploadExtension[];
    maxBytes?: number;
  }): Promise<{
    storageKey: string;
    fileId: string | null;
    storageUrl: string | null;
    fileName: string;
    fileExtension: string;
    mimeType: string;
    fileSizeBytes: number;
    compressedSizeBytes: number;
    compressionSavedBytes: number;
    storageProvider: StorageProviderName;
  }> {
    const folder = params.folder ?? "resources";
    const validated = validateUploadedFilePayload({
      fileName: params.fileName,
      mimeType: params.mimeType,
      buffer: params.buffer,
      allowedExtensions: params.allowedExtensions ?? DEFAULT_STUDY_EXTENSIONS,
      maxBytes: params.maxBytes ?? resolveMaxResourceBytes(),
      fallbackName: "study-resource",
    });

    const shouldTryGzip =
      !SKIP_GZIP_EXTENSIONS.has(validated.extension) && params.buffer.length <= 10 * 1024 * 1024;
    const gzipped = shouldTryGzip ? gzipSync(params.buffer, { level: 9 }) : null;
    const useCompressed = Boolean(gzipped && gzipped.length < params.buffer.length);
    const payloadToStore = useCompressed && gzipped ? gzipped : params.buffer;

    const objectId = randomUUID();
    const storedFileName = useCompressed
      ? `${validated.safeFileName}.gz`
      : validated.safeFileName;
    const storageKey = `${params.schoolId}/${folder}/${objectId}/${storedFileName}`;

    // Uses STUDY_MATERIAL_STORAGE_PROVIDER (ImageKit today, Cloudflare R2 when flipped)
    const adapter = getStudyMaterialStorageAdapter();
    const stored = await adapter.putObject({
      storageKey,
      buffer: payloadToStore,
      mimeType: useCompressed ? "application/gzip" : validated.canonicalMimeType,
      fileName: storedFileName,
      isPrivate: true,
      tags: [
        `school:${params.schoolId}`,
        `folder:${folder}`,
        `ext:${validated.extension}`,
        useCompressed ? "compressed:gzip" : "compressed:none",
      ],
    });

    return {
      storageKey,
      fileId: stored.fileId ?? null,
      storageUrl: stored.url ?? null,
      fileName: validated.safeFileName,
      fileExtension: validated.extension,
      mimeType: validated.canonicalMimeType,
      fileSizeBytes: validated.sizeBytes,
      compressedSizeBytes: payloadToStore.length,
      compressionSavedBytes: Math.max(0, validated.sizeBytes - payloadToStore.length),
      storageProvider: adapter.provider,
    };
  },

  async getSignedDownloadUrl(params: {
    schoolId: string;
    storageKey: string;
    storageProvider?: StorageProviderName | string | null;
    folder?: ResourceStorageFolder;
    disposition?: "inline" | "attachment";
    downloadFilename?: string;
    expiresInSeconds?: number;
  }): Promise<{ url: string; provider: StorageProviderName; expiresInSeconds: number } | null> {
    assertTenantScopedResourceKey(params.schoolId, params.storageKey, params.folder ?? "resources");
    // Compressed `.gz` payloads must be proxied and decompressed server-side.
    if (params.storageKey.endsWith(".gz")) {
      return null;
    }
    const provider = isValidProviderName(params.storageProvider)
      ? params.storageProvider
      : resolveStudyMaterialStorageProviderName();
    const adapter = getStorageAdapterByProvider(provider);
    if (!adapter.getSignedUrl) return null;
    const expiresInSeconds = params.expiresInSeconds ?? 300;
    const url = await adapter.getSignedUrl(params.storageKey, {
      expiresInSeconds,
      disposition: params.disposition ?? "attachment",
      downloadFilename: params.downloadFilename,
    });
    if (!url) return null;
    return { url, provider: adapter.provider, expiresInSeconds };
  },

  async readStudyFile(params: {
    schoolId: string;
    storageKey: string;
    storageProvider?: StorageProviderName | string | null;
    folder?: ResourceStorageFolder;
  }) {
    assertTenantScopedResourceKey(params.schoolId, params.storageKey, params.folder ?? "resources");
    const provider = isValidProviderName(params.storageProvider)
      ? params.storageProvider
      : resolveStudyMaterialStorageProviderName();
    const adapter = getStorageAdapterByProvider(provider);
    const obj = await adapter.getObject(params.storageKey);
    if (!obj) {
      throw new NotFoundError("Uploaded file was not found in storage.");
    }
    if (params.storageKey.endsWith(".gz") || isGzipBuffer(obj.buffer)) {
      try {
        const decompressed = gunzipSync(obj.buffer);
        const restoredName = obj.fileName?.endsWith(".gz")
          ? obj.fileName.slice(0, -3)
          : obj.fileName;
        return {
          ...obj,
          buffer: decompressed,
          fileName: restoredName,
          sizeBytes: decompressed.length,
        };
      } catch {
        return obj;
      }
    }
    return obj;
  },

  async deleteStudyFile(params: {
    schoolId: string;
    storageKey: string;
    storageProvider?: StorageProviderName | string | null;
    folder?: ResourceStorageFolder;
  }): Promise<void> {
    assertTenantScopedResourceKey(params.schoolId, params.storageKey, params.folder ?? "resources");
    const provider = isValidProviderName(params.storageProvider)
      ? params.storageProvider
      : resolveStudyMaterialStorageProviderName();
    const adapter = getStorageAdapterByProvider(provider);
    await adapter.deleteObject(params.storageKey).catch(() => {});
  },
};
