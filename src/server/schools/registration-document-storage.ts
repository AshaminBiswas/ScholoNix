import "server-only";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { ValidationError } from "@/lib/errors";
import {
  REGISTRATION_DOCUMENT_TYPES,
  type RegistrationDocumentType,
  type SchoolRegistrationDocumentInput,
} from "@/modules/schools/schemas/registration";
import { getObjectStorageAdapter } from "@/server/storage/storage-registry";

const MAX_REG_DOC_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
]);

const DOC_TYPE_LABELS: Record<RegistrationDocumentType, string> = {
  GOVT_REGISTRATION_CERTIFICATE: "Government Registration Certificate",
  UDISE_CERTIFICATE: "U-DISE Code Certificate",
  AFFILIATION_CERTIFICATE: "Board Affiliation Certificate",
  TRUST_SOCIETY_DEED: "Trust / Society Registration Deed",
  OTHER: "Supporting Registration Document",
};

function sanitizeFileName(raw: string): string {
  const base = path.basename(raw || "document").replace(/[^a-zA-Z0-9._-]/g, "_");
  return base.slice(0, 120) || "document";
}

function normalizeMime(rawMime: string, fileName: string): string {
  const clean = rawMime.split(";")[0]?.trim().toLowerCase() || "";
  if (clean === "image/jpg" || clean === "image/pjpeg") return "image/jpeg";
  if (clean === "image/x-png") return "image/png";
  if (clean === "application/x-pdf") return "application/pdf";
  if (!clean || clean === "application/octet-stream") {
    const ext = path.extname(fileName || "").toLowerCase();
    if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
    if (ext === ".png") return "image/png";
    if (ext === ".webp") return "image/webp";
    if (ext === ".pdf") return "application/pdf";
  }
  return clean;
}

function getExtForMime(mime: string): string {
  if (mime === "image/jpeg") return "jpg";
  if (mime === "image/png") return "png";
  if (mime === "image/webp") return "webp";
  return "pdf";
}

function matchesMagicBytes(buf: Buffer, mime: string): boolean {
  if (buf.length < 12) return false;
  if (mime === "image/jpeg") {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mime === "image/png") {
    return (
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a
    );
  }
  if (mime === "image/webp") {
    return (
      buf[0] === 0x52 &&
      buf[1] === 0x49 &&
      buf[2] === 0x46 &&
      buf[3] === 0x46 &&
      buf[8] === 0x57 &&
      buf[9] === 0x45 &&
      buf[10] === 0x42 &&
      buf[11] === 0x50
    );
  }
  if (mime === "application/pdf") {
    return buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46;
  }
  return false;
}

export function sanitizeRegistrationSessionSegment(raw?: string | null): string {
  const cleaned = (raw || "").trim().replace(/[^a-zA-Z0-9_-]/g, "");
  if (cleaned.length >= 6) return cleaned.slice(0, 64);
  return `sess_${randomUUID().replace(/-/g, "").slice(0, 16)}`;
}

export const registrationDocumentStorage = {
  async savePendingDocument(params: {
    registrationSessionId?: string | null;
    documentType: RegistrationDocumentType;
    documentLabel?: string;
    fileName: string;
    mimeType: string;
    buffer: Buffer;
  }): Promise<SchoolRegistrationDocumentInput> {
    if (!REGISTRATION_DOCUMENT_TYPES.includes(params.documentType)) {
      throw new ValidationError("Unsupported registration document type.");
    }
    if (!params.buffer || params.buffer.length === 0) {
      throw new ValidationError("Uploaded file is empty.");
    }
    if (params.buffer.length > MAX_REG_DOC_BYTES) {
      throw new ValidationError("Document exceeds the 5 MB upload limit.");
    }

    const safeFileName = sanitizeFileName(params.fileName);
    const mime = normalizeMime(params.mimeType, safeFileName);
    if (!ALLOWED_MIME_TYPES.has(mime)) {
      throw new ValidationError("Only PDF, JPG, PNG, and WEBP documents are supported.");
    }
    if (!matchesMagicBytes(params.buffer, mime)) {
      throw new ValidationError(
        "File signature does not match a valid PDF, JPG, PNG, or WEBP document.",
      );
    }

    const sessionSegment = sanitizeRegistrationSessionSegment(params.registrationSessionId);
    const ext = getExtForMime(mime);
    const storageKey = `schools/registration-pending/${sessionSegment}/${params.documentType.toLowerCase()}-${randomUUID()}.${ext}`;

    const adapter = getObjectStorageAdapter();
    const stored = await adapter.putObject({
      storageKey,
      buffer: params.buffer,
      mimeType: mime,
      fileName: safeFileName,
      isPrivate: true,
      tags: ["school-registration", params.documentType.toLowerCase()],
    });

    return {
      documentType: params.documentType,
      documentLabel:
        params.documentLabel?.trim().slice(0, 160) || DOC_TYPE_LABELS[params.documentType],
      fileName: safeFileName,
      mimeType: mime as SchoolRegistrationDocumentInput["mimeType"],
      sizeBytes: stored.sizeBytes,
      storageKey: stored.storageKey,
      storageProvider: stored.provider,
      fileUrl: stored.url ?? null,
    };
  },
};
