import "server-only";
import { createImageKitStorageAdapter, getImageKitConfig } from "./imagekit-adapter";
import { createLocalStorageAdapter } from "./local-adapter";
import { createMemoryStorageAdapter } from "./memory-adapter";
import { createR2StorageAdapter, getR2StorageConfig } from "./r2-adapter";
import type { ObjectStorageAdapter, StorageProviderName } from "./types";
import { ServiceUnavailableError } from "@/lib/errors";

/**
 * Resolves the configured primary storage provider name.
 * Defaults to ImageKit when credentials are configured, memory in test mode,
 * and local temp/disk fallback in unconfigured local dev.
 */
export function resolveStorageProviderName(): StorageProviderName {
  if (process.env.NODE_ENV === "test") {
    return "memory";
  }

  const explicit = (process.env.STORAGE_PROVIDER || "auto").trim().toLowerCase();
  if (explicit === "imagekit") return "imagekit";
  if (explicit === "r2") return "r2";
  if (explicit === "local") return "local";

  if (getImageKitConfig()) {
    return "imagekit";
  }
  if (getR2StorageConfig()) {
    return "r2";
  }
  if (process.env.NODE_ENV === "production") {
    throw new ServiceUnavailableError(
      "Object storage is not configured. Set STORAGE_PROVIDER to imagekit or r2 and provide its credentials.",
    );
  }
  return "local";
}

/**
 * Resolves the active storage provider specifically for Study Material uploads.
 * Honors `STUDY_MATERIAL_STORAGE_PROVIDER` (`imagekit | r2 | local | auto`) so
 * schools can run Study Material on ImageKit today and flip to Cloudflare R2
 * in the future via a single environment variable change without breaking
 * existing ImageKit files.
 */
export function resolveStudyMaterialStorageProviderName(): StorageProviderName {
  if (process.env.NODE_ENV === "test") {
    return "memory";
  }

  const explicit = (process.env.STUDY_MATERIAL_STORAGE_PROVIDER || "auto").trim().toLowerCase();
  if (explicit === "imagekit") return "imagekit";
  if (explicit === "r2") return "r2";
  if (explicit === "local") return "local";

  return resolveStorageProviderName();
}

/**
 * Resolves the active storage provider specifically for Question Bank diagrams and attachments.
 * Honors `QUESTION_BANK_STORAGE_PROVIDER` (`imagekit | r2 | local | auto`) so
 * static assets use ImageKit today and switch seamlessly to Cloudflare R2 later
 * without breaking legacy ImageKit references.
 */
export function resolveQuestionBankStorageProviderName(): StorageProviderName {
  if (process.env.NODE_ENV === "test") {
    return "memory";
  }

  const explicit = (process.env.QUESTION_BANK_STORAGE_PROVIDER || "auto").trim().toLowerCase();
  if (explicit === "imagekit") return "imagekit";
  if (explicit === "r2") return "r2";
  if (explicit === "local") return "local";

  return resolveStorageProviderName();
}

/**
 * Resolves the active storage provider for exported Grade & Result PDF/CSV reports.
 * Honors `GRADE_RESULT_STORAGE_PROVIDER` (`imagekit | r2 | local | auto`) so
 * exported reports use ImageKit today and switch seamlessly to Cloudflare R2 later.
 */
export function resolveGradeResultStorageProviderName(): StorageProviderName {
  if (process.env.NODE_ENV === "test") {
    return "memory";
  }

  const explicit = (process.env.GRADE_RESULT_STORAGE_PROVIDER || "auto").trim().toLowerCase();
  if (explicit === "imagekit") return "imagekit";
  if (explicit === "r2") return "r2";
  if (explicit === "local") return "local";

  return resolveStorageProviderName();
}

/**
 * Resolves the active storage provider for Assessment worksheets & student submissions.
 * Honors `ASSESSMENT_STORAGE_PROVIDER` (`imagekit | r2 | local | auto`) so files use
 * ImageKit today and flip seamlessly to Cloudflare R2 later.
 */
export function resolveAssessmentStorageProviderName(): StorageProviderName {
  if (process.env.NODE_ENV === "test") {
    return "memory";
  }

  const explicit = (process.env.ASSESSMENT_STORAGE_PROVIDER || "auto").trim().toLowerCase();
  if (explicit === "imagekit") return "imagekit";
  if (explicit === "r2") return "r2";
  if (explicit === "local") return "local";

  return resolveStorageProviderName();
}

/**
 * Resolves the active storage provider for Performance Report exports (PDF/CSV).
 * Honors `PERFORMANCE_STORAGE_PROVIDER` (`imagekit | r2 | local | auto`) so exports use
 * ImageKit today and flip seamlessly to Cloudflare R2 later.
 */
export function resolvePerformanceStorageProviderName(): StorageProviderName {
  if (process.env.NODE_ENV === "test") {
    return "memory";
  }

  const explicit = (process.env.PERFORMANCE_STORAGE_PROVIDER || "auto").trim().toLowerCase();
  if (explicit === "imagekit") return "imagekit";
  if (explicit === "r2") return "r2";
  if (explicit === "local") return "local";

  return resolveStorageProviderName();
}

/**
 * Resolves the active storage provider for Unified Reports Hub exports (PDF/CSV).
 * Honors `REPORTS_HUB_STORAGE_PROVIDER` (`imagekit | r2 | local | auto`) so exports use
 * ImageKit today and flip seamlessly to Cloudflare R2 later.
 */
export function resolveReportsHubStorageProviderName(): StorageProviderName {
  if (process.env.NODE_ENV === "test") {
    return "memory";
  }

  const explicit = (process.env.REPORTS_HUB_STORAGE_PROVIDER || "auto").trim().toLowerCase();
  if (explicit === "imagekit") return "imagekit";
  if (explicit === "r2") return "r2";
  if (explicit === "local") return "local";

  return resolveStorageProviderName();
}

/**
 * Resolves the active storage provider for Student Notes files (PDF/DOC/PPT/TXT).
 * Honors `STUDENT_NOTES_STORAGE_PROVIDER` (`imagekit | r2 | local | auto`) so files use
 * ImageKit today and flip seamlessly to Cloudflare R2 later.
 */
export function resolveStudentNotesStorageProviderName(): StorageProviderName {
  if (process.env.NODE_ENV === "test") {
    return "memory";
  }

  const explicit = (process.env.STUDENT_NOTES_STORAGE_PROVIDER || "auto").trim().toLowerCase();
  if (explicit === "imagekit") return "imagekit";
  if (explicit === "r2") return "r2";
  if (explicit === "local") return "local";

  return resolveStorageProviderName();
}

/**
 * Resolves the active storage provider for Communication Hub attachments (PDF/DOC/JPG/PNG/TXT).
 * Honors `COMMUNICATION_STORAGE_PROVIDER` (`imagekit | r2 | local | auto`) so files use
 * ImageKit today and flip seamlessly to Cloudflare R2 later.
 */
export function resolveCommunicationStorageProviderName(): StorageProviderName {
  if (process.env.NODE_ENV === "test") {
    return "memory";
  }

  const explicit = (process.env.COMMUNICATION_STORAGE_PROVIDER || "auto").trim().toLowerCase();
  if (explicit === "imagekit") return "imagekit";
  if (explicit === "r2") return "r2";
  if (explicit === "local") return "local";

  return resolveStorageProviderName();
}

/**
 * Resolves the active storage provider for Notice Board attachments (PDF/DOC/JPG/PNG/TXT).
 * Honors `NOTICE_BOARD_STORAGE_PROVIDER` (`imagekit | r2 | local | auto`) so files use
 * ImageKit today and flip seamlessly to Cloudflare R2 later.
 */
export function resolveNoticeBoardStorageProviderName(): StorageProviderName {
  if (process.env.NODE_ENV === "test") {
    return "memory";
  }

  const explicit = (process.env.NOTICE_BOARD_STORAGE_PROVIDER || "auto").trim().toLowerCase();
  if (explicit === "imagekit") return "imagekit";
  if (explicit === "r2") return "r2";
  if (explicit === "local") return "local";

  return resolveStorageProviderName();
}

/**
 * Resolves the active storage provider for Official Circulars attachments (PDF/DOC/JPG/PNG/TXT).
 * Honors `CIRCULARS_STORAGE_PROVIDER` (`imagekit | r2 | local | auto`) so files use
 * ImageKit today and flip seamlessly to Cloudflare R2 later.
 */
export function resolveCircularsStorageProviderName(): StorageProviderName {
  if (process.env.NODE_ENV === "test") {
    return "memory";
  }

  const explicit = (process.env.CIRCULARS_STORAGE_PROVIDER || "auto").trim().toLowerCase();
  if (explicit === "imagekit") return "imagekit";
  if (explicit === "r2") return "r2";
  if (explicit === "local") return "local";

  return resolveStorageProviderName();
}

/**
 * Returns an `ObjectStorageAdapter` for a specific provider (useful when reading
 * or deleting legacy records stored on ImageKit after migrating new uploads to R2).
 */
export function getStorageAdapterByProvider(
  provider?: StorageProviderName | null,
): ObjectStorageAdapter {
  const target = provider ?? resolveStorageProviderName();
  switch (target) {
    case "memory":
      return createMemoryStorageAdapter();
    case "imagekit":
      return createImageKitStorageAdapter();
    case "r2":
      return createR2StorageAdapter();
    case "local":
    default:
      return createLocalStorageAdapter();
  }
}

/** Returns the active primary `ObjectStorageAdapter` for tenant files, images, and PDFs. */
export function getObjectStorageAdapter(): ObjectStorageAdapter {
  return getStorageAdapterByProvider(resolveStorageProviderName());
}

/** Returns the active `ObjectStorageAdapter` for new Study Material uploads. */
export function getStudyMaterialStorageAdapter(): ObjectStorageAdapter {
  return getStorageAdapterByProvider(resolveStudyMaterialStorageProviderName());
}

/** Returns the active `ObjectStorageAdapter` for new Question Bank image/file uploads. */
export function getQuestionBankStorageAdapter(): ObjectStorageAdapter {
  return getStorageAdapterByProvider(resolveQuestionBankStorageProviderName());
}

/** Returns the active `ObjectStorageAdapter` for exported Grade & Result reports. */
export function getGradeResultStorageAdapter(): ObjectStorageAdapter {
  return getStorageAdapterByProvider(resolveGradeResultStorageProviderName());
}

/** Returns the active `ObjectStorageAdapter` for Assessment attachments & submissions. */
export function getAssessmentStorageAdapter(): ObjectStorageAdapter {
  return getStorageAdapterByProvider(resolveAssessmentStorageProviderName());
}

/** Returns the active `ObjectStorageAdapter` for exported Performance reports. */
export function getPerformanceStorageAdapter(): ObjectStorageAdapter {
  return getStorageAdapterByProvider(resolvePerformanceStorageProviderName());
}

/** Returns the active `ObjectStorageAdapter` for Unified Reports Hub exports. */
export function getReportsHubStorageAdapter(): ObjectStorageAdapter {
  return getStorageAdapterByProvider(resolveReportsHubStorageProviderName());
}

/** Returns the active `ObjectStorageAdapter` for Student Notes files. */
export function getStudentNotesStorageAdapter(): ObjectStorageAdapter {
  return getStorageAdapterByProvider(resolveStudentNotesStorageProviderName());
}

/** Returns the active `ObjectStorageAdapter` for Communication Hub attachments. */
export function getCommunicationStorageAdapter(): ObjectStorageAdapter {
  return getStorageAdapterByProvider(resolveCommunicationStorageProviderName());
}

/** Returns the active `ObjectStorageAdapter` for Notice Board attachments. */
export function getNoticeBoardStorageAdapter(): ObjectStorageAdapter {
  return getStorageAdapterByProvider(resolveNoticeBoardStorageProviderName());
}

/** Returns the active `ObjectStorageAdapter` for Official Circulars attachments. */
export function getCircularsStorageAdapter(): ObjectStorageAdapter {
  return getStorageAdapterByProvider(resolveCircularsStorageProviderName());
}

export { createImageKitStorageAdapter, getImageKitConfig } from "./imagekit-adapter";
export { createR2StorageAdapter, getR2StorageConfig, generateR2PresignedUrl } from "./r2-adapter";
export type * from "./types";
