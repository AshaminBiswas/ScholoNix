import "server-only";
import { randomUUID } from "node:crypto";
import { ValidationError } from "@/lib/errors";
import {
  REGISTRATION_DOCUMENT_TYPES,
  type RegistrationDocumentType,
  type SchoolRegistrationDocumentInput,
} from "@/modules/schools/schemas/registration";
import {
  validateUploadedFilePayload,
  type SupportedUploadExtension,
} from "@/server/security/file-upload-guard";
import { getObjectStorageAdapter } from "@/server/storage/storage-registry";

const MAX_REG_DOC_BYTES = 5 * 1024 * 1024;
const ALLOWED_REG_EXTENSIONS: readonly SupportedUploadExtension[] = [
  "pdf",
  "jpg",
  "jpeg",
  "png",
  "webp",
];

const DOC_TYPE_LABELS: Record<RegistrationDocumentType, string> = {
  GOVT_REGISTRATION_CERTIFICATE: "Government Registration Certificate",
  UDISE_CERTIFICATE: "U-DISE Code Certificate",
  AFFILIATION_CERTIFICATE: "Board Affiliation Certificate",
  TRUST_SOCIETY_DEED: "Trust / Society Registration Deed",
  OTHER: "Supporting Registration Document",
};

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

    const validated = validateUploadedFilePayload({
      fileName: params.fileName,
      mimeType: params.mimeType,
      buffer: params.buffer,
      allowedExtensions: ALLOWED_REG_EXTENSIONS,
      maxBytes: MAX_REG_DOC_BYTES,
      fallbackName: "registration-document",
    });

    const sessionSegment = sanitizeRegistrationSessionSegment(params.registrationSessionId);
    const storageExt = validated.extension === "jpeg" ? "jpg" : validated.extension;
    const storageKey = `schools/registration-pending/${sessionSegment}/${params.documentType.toLowerCase()}-${randomUUID()}.${storageExt}`;

    const adapter = getObjectStorageAdapter();
    const stored = await adapter.putObject({
      storageKey,
      buffer: params.buffer,
      mimeType: validated.canonicalMimeType,
      fileName: validated.safeFileName,
      isPrivate: true,
      tags: ["school-registration", params.documentType.toLowerCase()],
    });

    return {
      documentType: params.documentType,
      documentLabel:
        params.documentLabel?.trim().slice(0, 160) || DOC_TYPE_LABELS[params.documentType],
      fileName: validated.safeFileName,
      mimeType: validated.canonicalMimeType as SchoolRegistrationDocumentInput["mimeType"],
      sizeBytes: stored.sizeBytes,
      storageKey: stored.storageKey,
      storageProvider: stored.provider,
      fileUrl: stored.url ?? null,
    };
  },
};
