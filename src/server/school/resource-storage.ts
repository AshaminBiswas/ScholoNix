import "server-only";
import { randomUUID } from "node:crypto";
import { AuthorizationError, NotFoundError } from "@/lib/errors";
import {
  validateUploadedFilePayload,
  type SupportedUploadExtension,
} from "@/server/security/file-upload-guard";
import { getObjectStorageAdapter } from "@/server/storage/storage-registry";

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

export type ResourceStorageFolder = "resources" | "documents" | "branding";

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

    const objectId = randomUUID();
    const storageKey = `${params.schoolId}/${folder}/${objectId}/${validated.safeFileName}`;

    const adapter = getObjectStorageAdapter();
    await adapter.putObject({
      storageKey,
      buffer: params.buffer,
      mimeType: validated.canonicalMimeType,
      fileName: validated.safeFileName,
      isPrivate: true,
    });

    return {
      storageKey,
      fileName: validated.safeFileName,
      fileExtension: validated.extension,
      mimeType: validated.canonicalMimeType,
      fileSizeBytes: validated.sizeBytes,
    };
  },

  async readStudyFile(params: {
    schoolId: string;
    storageKey: string;
    folder?: ResourceStorageFolder;
  }) {
    assertTenantScopedResourceKey(params.schoolId, params.storageKey, params.folder ?? "resources");
    const adapter = getObjectStorageAdapter();
    const obj = await adapter.getObject(params.storageKey);
    if (!obj) {
      throw new NotFoundError("Uploaded file was not found in storage.");
    }
    return obj;
  },

  async deleteStudyFile(params: {
    schoolId: string;
    storageKey: string;
    folder?: ResourceStorageFolder;
  }): Promise<void> {
    assertTenantScopedResourceKey(params.schoolId, params.storageKey, params.folder ?? "resources");
    const adapter = getObjectStorageAdapter();
    await adapter.deleteObject(params.storageKey).catch(() => {});
  },
};
