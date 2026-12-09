import "server-only";
import { randomUUID } from "node:crypto";
import { gunzipSync, gzipSync } from "node:zlib";
import { AuthorizationError, NotFoundError } from "@/lib/errors";
import {
  validateUploadedFilePayload,
  type SupportedUploadExtension,
} from "@/server/security/file-upload-guard";
import {
  createImageKitStorageAdapter,
  getImageKitConfig,
  getObjectStorageAdapter,
} from "@/server/storage/storage-registry";

const MAX_RESOURCE_BYTES = 15 * 1024 * 1024; // 15 MB per study file

const DEFAULT_STUDY_EXTENSIONS: readonly SupportedUploadExtension[] = [
  "pdf",
  "png",
  "jpg",
  "jpeg",
  "txt",
  "md",
  "pptx",
  "ppt",
  "docx",
  "doc",
];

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

function resolveStudyStorageAdapter() {
  if (process.env.NODE_ENV !== "test" && getImageKitConfig()) {
    return createImageKitStorageAdapter();
  }
  return getObjectStorageAdapter();
}

function isGzipBuffer(buf: Buffer): boolean {
  return buf.length >= 2 && buf[0] === 0x1f && buf[1] === 0x8b;
}

export const resourceStorage = {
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
    fileName: string;
    fileExtension: string;
    mimeType: string;
    fileSizeBytes: number;
    compressedSizeBytes: number;
    compressionSavedBytes: number;
    storageProvider: string;
  }> {
    const folder = params.folder ?? "resources";
    const validated = validateUploadedFilePayload({
      fileName: params.fileName,
      mimeType: params.mimeType,
      buffer: params.buffer,
      allowedExtensions: params.allowedExtensions ?? DEFAULT_STUDY_EXTENSIONS,
      maxBytes: params.maxBytes ?? MAX_RESOURCE_BYTES,
      fallbackName: "study-resource",
    });

    const gzipped = gzipSync(params.buffer, { level: 9 });
    const useCompressed = gzipped.length < params.buffer.length;
    const payloadToStore = useCompressed ? gzipped : params.buffer;

    const objectId = randomUUID();
    const storedFileName = useCompressed
      ? `${validated.safeFileName}.gz`
      : validated.safeFileName;
    const storageKey = `${params.schoolId}/${folder}/${objectId}/${storedFileName}`;

    const adapter = resolveStudyStorageAdapter();
    await adapter.putObject({
      storageKey,
      buffer: payloadToStore,
      mimeType: useCompressed ? "application/gzip" : validated.canonicalMimeType,
      fileName: storedFileName,
      isPrivate: true,
      tags: [
        `school:${params.schoolId}`,
        `folder:${folder}`,
        useCompressed ? "compressed:gzip" : "compressed:none",
      ],
    });

    return {
      storageKey,
      fileName: validated.safeFileName,
      fileExtension: validated.extension,
      mimeType: validated.canonicalMimeType,
      fileSizeBytes: validated.sizeBytes,
      compressedSizeBytes: payloadToStore.length,
      compressionSavedBytes: Math.max(0, validated.sizeBytes - payloadToStore.length),
      storageProvider: adapter.provider,
    };
  },

  async readStudyFile(params: {
    schoolId: string;
    storageKey: string;
    folder?: ResourceStorageFolder;
  }) {
    assertTenantScopedResourceKey(params.schoolId, params.storageKey, params.folder ?? "resources");
    const adapter = resolveStudyStorageAdapter();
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
    folder?: ResourceStorageFolder;
  }): Promise<void> {
    assertTenantScopedResourceKey(params.schoolId, params.storageKey, params.folder ?? "resources");
    const adapter = resolveStudyStorageAdapter();
    await adapter.deleteObject(params.storageKey).catch(() => {});
  },
};
