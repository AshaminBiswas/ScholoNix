import "server-only";
import { randomUUID } from "node:crypto";
import {
  AuthorizationError,
  NotFoundError,
  ServiceUnavailableError,
} from "@/lib/errors";
import { logger } from "@/lib/logger";
import type {
  AdmissionDocumentType,
  AdmissionUploadedDocument,
  EnquiryCommunicationAttachment,
} from "@/modules/school/admissions/types";
import {
  validateUploadedFilePayload,
  type SupportedUploadExtension,
} from "@/server/security/file-upload-guard";
import { createLocalStorageAdapter } from "@/server/storage/local-adapter";
import {
  getObjectStorageAdapter,
  type SignedUrlOptions,
} from "@/server/storage/storage-registry";

const PHOTO_EXTENSIONS: readonly SupportedUploadExtension[] = ["jpg", "jpeg", "png"];
const DOC_EXTENSIONS: readonly SupportedUploadExtension[] = ["pdf", "jpg", "jpeg", "png"];
const MAX_PHOTO_BYTES = 2 * 1024 * 1024;
const MAX_DOC_BYTES = 5 * 1024 * 1024;

export interface StoredUploadObject {
  buffer: Buffer;
  mimeType: string;
  fileName: string;
  versionTag?: string;
}

const DOC_TYPE_LABELS: Record<AdmissionDocumentType, string> = {
  student_photo: "Student Photograph",
  father_aadhaar: "Father's Aadhaar Card",
  mother_aadhaar: "Mother's Aadhaar Card",
  birth_certificate: "Birth Certificate",
  student_aadhaar: "Student's Aadhaar Card",
  last_marksheet: "Last Passing Marksheet",
};

/** Validates that a storageKey belongs strictly to the requesting school tenant. */
export function assertTenantDocumentStorageKey(schoolId: string, storageKey: string): void {
  const normalized = storageKey.replace(/\\/g, "/");
  if (
    !normalized ||
    normalized.includes("..") ||
    normalized.includes("\0") ||
    !normalized.startsWith(`${schoolId}/admissions/`)
  ) {
    throw new AuthorizationError("Access denied: document belongs to another tenant or is invalid.");
  }
}

function buildPdfStorageKey(schoolId: string, applicationId: string): {
  cleanAppId: string;
  storageKey: string;
} {
  const cleanAppId = applicationId.replace(/[^a-zA-Z0-9_-]/g, "");
  const storageKey = `${schoolId}/admissions/pdf/${cleanAppId}.pdf`;
  assertTenantDocumentStorageKey(schoolId, storageKey);
  return { cleanAppId, storageKey };
}

export const admissionsDocumentStorage = {
  validateAndSaveDocument: async (params: {
    schoolId: string;
    docType: AdmissionDocumentType;
    fileName: string;
    mimeType: string;
    buffer: Buffer;
    label?: string;
  }): Promise<AdmissionUploadedDocument> => {
    const { schoolId, docType, buffer } = params;
    const isPhoto = docType === "student_photo";
    const validated = validateUploadedFilePayload({
      fileName: params.fileName,
      mimeType: params.mimeType,
      buffer,
      allowedExtensions: isPhoto ? PHOTO_EXTENSIONS : DOC_EXTENSIONS,
      maxBytes: isPhoto ? MAX_PHOTO_BYTES : MAX_DOC_BYTES,
      fallbackName: isPhoto ? "student-photo" : "admission-document",
    });

    const storageExt = validated.extension === "jpeg" ? "jpg" : validated.extension;
    const objectId = randomUUID();
    const storageKey = `${schoolId}/admissions/${objectId}.${storageExt}`;
    const resolvedLabel = params.label?.trim() || DOC_TYPE_LABELS[docType];

    const adapter = getObjectStorageAdapter();
    try {
      await adapter.putObject({
        storageKey,
        buffer,
        mimeType: validated.canonicalMimeType,
        fileName: validated.safeFileName,
        isPrivate: true,
        overwrite: false,
        tags: [`school:${schoolId}`, `doc:${docType}`],
      });
    } catch (storageErr) {
      logger.error(
        {
          event: "ADMISSION_DOCUMENT_STORE_FAILED",
          provider: adapter.provider,
          schoolId,
          storageKey,
          error: storageErr instanceof Error ? storageErr.message : String(storageErr),
        },
        "[AdmissionsDocumentStorage] Failed storing uploaded document",
      );
      throw new ServiceUnavailableError(
        "Document storage is temporarily unavailable. Please try again or check storage configuration.",
      );
    }

    return {
      key: objectId,
      docType,
      label: resolvedLabel,
      fileName: validated.safeFileName,
      mimeType: validated.canonicalMimeType,
      sizeBytes: validated.sizeBytes,
      storageKey,
      uploadedAt: new Date().toISOString(),
    };
  },

  readDocument: async (
    schoolId: string,
    storageKey: string,
  ): Promise<StoredUploadObject> => {
    assertTenantDocumentStorageKey(schoolId, storageKey);
    const adapter = getObjectStorageAdapter();
    const found = await adapter.getObject(storageKey);
    if (found) {
      return {
        buffer: found.buffer,
        mimeType: found.mimeType,
        fileName: found.fileName,
        versionTag: found.versionTag,
      };
    }

    // Legacy transition fallback: inspect local disk in non-test environments if primary is cloud
    if (process.env.NODE_ENV !== "test" && adapter.provider !== "local") {
      const legacyLocal = await createLocalStorageAdapter().getObject(storageKey);
      if (legacyLocal) {
        return {
          buffer: legacyLocal.buffer,
          mimeType: legacyLocal.mimeType,
          fileName: legacyLocal.fileName,
          versionTag: legacyLocal.versionTag,
        };
      }
    }

    throw new NotFoundError("Admission document");
  },

  readDocumentIfExists: async (
    schoolId: string,
    storageKey: string,
  ): Promise<StoredUploadObject | null> => {
    try {
      return await admissionsDocumentStorage.readDocument(schoolId, storageKey);
    } catch {
      return null;
    }
  },

  getSignedDocumentUrl: async (
    schoolId: string,
    storageKey: string,
    options?: SignedUrlOptions,
  ): Promise<string | null> => {
    assertTenantDocumentStorageKey(schoolId, storageKey);
    const adapter = getObjectStorageAdapter();
    if (!adapter.getSignedUrl) return null;
    return adapter.getSignedUrl(storageKey, options);
  },

  saveGeneratedPdf: async (
    schoolId: string,
    applicationId: string,
    buffer: Buffer,
    versionTag?: string,
  ): Promise<string> => {
    const { cleanAppId, storageKey } = buildPdfStorageKey(schoolId, applicationId);
    const adapter = getObjectStorageAdapter();

    try {
      await adapter.putObject({
        storageKey,
        buffer,
        mimeType: "application/pdf",
        fileName: `${cleanAppId}.pdf`,
        isPrivate: true,
        overwrite: true,
        versionTag,
        tags: [`school:${schoolId}`, "doc:application_pdf"],
      });
      return storageKey;
    } catch (storageErr) {
      logger.error(
        {
          event: "ADMISSION_PDF_STORE_FAILED",
          provider: adapter.provider,
          schoolId,
          storageKey,
          error: storageErr instanceof Error ? storageErr.message : String(storageErr),
        },
        "[AdmissionsDocumentStorage] Failed storing generated PDF",
      );
      throw new ServiceUnavailableError("Generated PDF storage is temporarily unavailable.");
    }
  },

  readGeneratedPdf: async (
    schoolId: string,
    applicationId: string,
  ): Promise<StoredUploadObject | null> => {
    const { storageKey } = buildPdfStorageKey(schoolId, applicationId);
    const adapter = getObjectStorageAdapter();

    try {
      const found = await adapter.getObject(storageKey);
      if (found) {
        return {
          buffer: found.buffer,
          mimeType: found.mimeType || "application/pdf",
          fileName: found.fileName,
          versionTag: found.versionTag,
        };
      }
    } catch {
      // Regenerate seamlessly on demand if remote lookup fails
    }

    if (process.env.NODE_ENV !== "test" && adapter.provider !== "local") {
      try {
        const legacyLocal = await createLocalStorageAdapter().getObject(storageKey);
        if (legacyLocal) {
          return {
            buffer: legacyLocal.buffer,
            mimeType: legacyLocal.mimeType || "application/pdf",
            fileName: legacyLocal.fileName,
            versionTag: legacyLocal.versionTag,
          };
        }
      } catch {
        // Ignore legacy fallback read errors
      }
    }

    return null;
  },

  getSignedPdfUrl: async (
    schoolId: string,
    applicationId: string,
    options?: SignedUrlOptions,
  ): Promise<string | null> => {
    const { storageKey } = buildPdfStorageKey(schoolId, applicationId);
    const adapter = getObjectStorageAdapter();
    if (!adapter.getSignedUrl) return null;
    return adapter.getSignedUrl(storageKey, options);
  },

  uploadEnquiryAttachment: async (
    schoolId: string,
    enquiryId: string,
    file: { buffer: Buffer; mimeType: string; fileName: string },
  ): Promise<EnquiryCommunicationAttachment> => {
    const cleanSchool = schoolId.replace(/[^a-zA-Z0-9_-]/g, "");
    const cleanEnquiry = enquiryId.replace(/[^a-zA-Z0-9_-]/g, "");
    const validated = validateUploadedFilePayload({
      fileName: file.fileName,
      mimeType: file.mimeType,
      buffer: file.buffer,
      allowedExtensions: DOC_EXTENSIONS,
      maxBytes: MAX_DOC_BYTES,
      fallbackName: "enquiry-attachment",
    });

    const storageExt = validated.extension === "jpeg" ? "jpg" : validated.extension;
    const uniqueKey = randomUUID();
    const storageKey = `${cleanSchool}/admissions/enquiries/${cleanEnquiry}/${uniqueKey}.${storageExt}`;
    assertTenantDocumentStorageKey(schoolId, storageKey);

    const adapter = getObjectStorageAdapter();
    try {
      await adapter.putObject({
        storageKey,
        buffer: file.buffer,
        mimeType: validated.canonicalMimeType,
        fileName: validated.safeFileName,
        isPrivate: true,
        overwrite: false,
        tags: [`school:${schoolId}`, "doc:enquiry_attachment"],
      });
    } catch (storageErr) {
      logger.error(
        {
          event: "ENQUIRY_ATTACHMENT_UPLOAD_FAILED",
          provider: adapter.provider,
          schoolId,
          storageKey,
          error: storageErr instanceof Error ? storageErr.message : String(storageErr),
        },
        "[AdmissionsDocumentStorage] Failed storing enquiry attachment",
      );
      throw new ServiceUnavailableError("Attachment storage is temporarily unavailable.");
    }

    return {
      key: uniqueKey,
      fileName: validated.safeFileName,
      mimeType: validated.canonicalMimeType,
      sizeBytes: validated.sizeBytes,
      storageKey,
      uploadedAt: new Date().toISOString(),
    };
  },
};
