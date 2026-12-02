import "server-only";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { AuthorizationError, NotFoundError, ValidationError } from "@/lib/errors";
import { getObjectStorageAdapter } from "@/server/storage/storage-registry";

const MAX_RESOURCE_BYTES = 15 * 1024 * 1024; // 15 MB per study file

const ALLOWED_EXTENSION_MIME = new Map<string, string[]>([
  [".pdf", ["application/pdf", "application/x-pdf"]],
  [".png", ["image/png", "image/x-png"]],
  [".jpg", ["image/jpeg", "image/jpg", "image/pjpeg"]],
  [".jpeg", ["image/jpeg", "image/jpg", "image/pjpeg"]],
  [".txt", ["text/plain"]],
  [".md", ["text/markdown", "text/plain"]],
  [
    ".pptx",
    [
      "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      "application/zip",
    ],
  ],
  [".ppt", ["application/vnd.ms-powerpoint"]],
  [
    ".docx",
    [
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "application/zip",
    ],
  ],
  [".doc", ["application/msword"]],
]);

function sanitizeFileName(rawName: string): string {
  const base = path.basename(rawName || "study-resource").replace(/[^a-zA-Z0-9._-]/g, "_");
  return base.slice(0, 120) || "study-resource";
}

function validateFileSignature(buf: Buffer, ext: string): boolean {
  if (buf.length === 0) return false;
  if (ext === ".pdf") {
    return buf.length >= 4 && buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46;
  }
  if (ext === ".png") {
    return (
      buf.length >= 8 &&
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47
    );
  }
  if (ext === ".jpg" || ext === ".jpeg") {
    return buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (ext === ".pptx" || ext === ".docx") {
    return buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b; // PK zip container
  }
  if (ext === ".ppt" || ext === ".doc") {
    return buf.length >= 4 && buf[0] === 0xd0 && buf[1] === 0xcf && buf[2] === 0x11 && buf[3] === 0xe0;
  }
  if (ext === ".txt" || ext === ".md") {
    return !buf.includes(0x00);
  }
  return false;
}

export type ResourceStorageFolder = "resources" | "documents" | "branding";

export function assertTenantScopedResourceKey(
  schoolId: string,
  storageKey: string,
  folder: ResourceStorageFolder = "resources",
): void {
  const normalized = storageKey.replace(/\\/g, "/").replace(/^\/+/, "");
  if (!normalized.startsWith(`${schoolId}/${folder}/`)) {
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
  }): Promise<{
    storageKey: string;
    fileName: string;
    fileExtension: string;
    mimeType: string;
    fileSizeBytes: number;
  }> {
    const folder = params.folder ?? "resources";
    if (params.buffer.length <= 0) {
      throw new ValidationError("Uploaded file cannot be empty.");
    }
    if (params.buffer.length > MAX_RESOURCE_BYTES) {
      throw new ValidationError("File exceeds maximum allowed size of 15 MB.");
    }

    const safeFileName = sanitizeFileName(params.fileName);
    const ext = path.extname(safeFileName).toLowerCase();
    const allowedMimes = ALLOWED_EXTENSION_MIME.get(ext);
    if (!allowedMimes) {
      throw new ValidationError(
        "Unsupported file extension. Upload PDF, PPT/PPTX, DOC/DOCX, TXT/MD, PNG, or JPG.",
      );
    }

    const rawMime = (params.mimeType || "").split(";")[0]?.trim().toLowerCase() || "";
    const canonicalMime =
      rawMime && rawMime !== "application/octet-stream"
        ? rawMime
        : allowedMimes[0]!;

    if (!allowedMimes.includes(canonicalMime)) {
      throw new ValidationError(
        `MIME type '${canonicalMime}' does not match extension '${ext}'.`,
      );
    }

    if (!validateFileSignature(params.buffer, ext)) {
      throw new ValidationError(
        `File signature validation failed for '${safeFileName}'. Upload a valid ${ext.slice(1).toUpperCase()} document.`,
      );
    }

    const objectId = randomUUID();
    const storageKey = `${params.schoolId}/${folder}/${objectId}/${safeFileName}`;

    const adapter = getObjectStorageAdapter();
    await adapter.putObject({
      storageKey,
      buffer: params.buffer,
      mimeType: canonicalMime,
      fileName: safeFileName,
      isPrivate: true,
    });

    return {
      storageKey,
      fileName: safeFileName,
      fileExtension: ext.slice(1),
      mimeType: canonicalMime,
      fileSizeBytes: params.buffer.length,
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
