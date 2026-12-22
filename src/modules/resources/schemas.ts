import { z } from "zod";
import {
  isSafeHttpOrRelativeUrl,
  sanitizedOptionalText,
  sanitizedText,
  validateAndSanitizeFilename,
} from "@/lib/validators/input-sanitizer";

export const STUDY_RESOURCE_TYPES = [
  "PDF",
  "NOTES",
  "WORKSHEET",
  "PRESENTATION",
  "VIDEO",
  "ARCHIVE",
] as const;

export const STUDY_RESOURCE_VISIBILITIES = ["PUBLISHED", "DRAFT", "SCHEDULED"] as const;

export const STUDY_RESOURCE_SHARE_MODES = [
  "SPECIFIC_CLASS",
  "MULTIPLE_CLASSES",
  "SELECTED_STUDENTS",
  "SHARED_WITH_ME",
] as const;

export const STUDY_RESOURCE_STORAGE_PROVIDERS = [
  "imagekit",
  "r2",
  "local",
  "memory",
] as const;

const SAFE_EXTERNAL_URL = z
  .string()
  .trim()
  .max(600)
  .refine((val) => isSafeHttpOrRelativeUrl(val), {
    message: "Resource link must be a valid https://, http://, or single-slash relative path.",
  })
  .optional()
  .nullable();

const SAFE_RESOURCE_FILENAME = z
  .string()
  .trim()
  .max(180)
  .refine((val) => !val || validateAndSanitizeFilename(val).ok, {
    message: "Invalid or potentially unsafe resource filename.",
  })
  .optional()
  .nullable();

const ISO_DATE_OR_DATETIME = z
  .string()
  .trim()
  .max(40)
  .refine((val) => !val || /^\d{4}-\d{2}-\d{2}(T.*)?$/.test(val), {
    message: "Date must use YYYY-MM-DD or ISO-8601 format.",
  })
  .optional()
  .nullable();

export const studyResourceAttachmentSchema = z.object({
  id: sanitizedText(80, { min: 1 }),
  storageKey: sanitizedOptionalText(400),
  storageProvider: z.enum(STUDY_RESOURCE_STORAGE_PROVIDERS).optional().nullable(),
  fileId: sanitizedOptionalText(160),
  fileName: sanitizedText(180, { min: 1 }).refine(
    (val) => validateAndSanitizeFilename(val).ok,
    { message: "Invalid or potentially unsafe attachment filename." },
  ),
  fileExtension: sanitizedOptionalText(16),
  mimeType: sanitizedOptionalText(120),
  fileSizeBytes: z.number().int().min(0).max(100_000_000).default(0),
  externalUrl: SAFE_EXTERNAL_URL,
});

const targetClassSchema = z.object({
  className: sanitizedText(60, { min: 1 }),
  sectionName: sanitizedText(20, { min: 1 }).default("ALL"),
});

function validateScheduleWindow(
  data: { availableFrom?: string | null; expiresAt?: string | null },
  ctx: z.RefinementCtx,
) {
  if (data.availableFrom && data.expiresAt && data.expiresAt < data.availableFrom) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["expiresAt"],
      message: "Expiry date must be on or after the available-from date.",
    });
  }
}

const baseResourceFields = {
  title: sanitizedText(180, { min: 2, message: "Title must be at least 2 characters." }),
  topic: sanitizedOptionalText(160),
  description: sanitizedOptionalText(1200, { allowNewlines: true }),
  resourceType: z.enum(STUDY_RESOURCE_TYPES),
  academicYear: sanitizedOptionalText(32),
  className: sanitizedText(60, { min: 1, message: "Class is required." }),
  sectionName: sanitizedText(20, { min: 1 }).default("ALL"),
  subjectName: sanitizedText(80, { min: 1, message: "Subject is required." }),
  folderName: sanitizedOptionalText(120),
  noteContent: sanitizedOptionalText(15000, { allowNewlines: true }),
  externalUrl: SAFE_EXTERNAL_URL,
  storageKey: sanitizedOptionalText(400),
  storageProvider: z.enum(STUDY_RESOURCE_STORAGE_PROVIDERS).optional().nullable(),
  fileId: sanitizedOptionalText(160),
  fileName: SAFE_RESOURCE_FILENAME,
  fileExtension: sanitizedOptionalText(16),
  mimeType: sanitizedOptionalText(120),
  fileSizeBytes: z.number().int().min(0).max(100_000_000).optional().nullable(),
  pageCount: z.number().int().min(0).max(5000).optional().nullable(),
  attachments: z.array(studyResourceAttachmentSchema).max(20).optional(),
  visibility: z.enum(STUDY_RESOURCE_VISIBILITIES).optional(),
  shareMode: z.enum(STUDY_RESOURCE_SHARE_MODES).optional(),
  targetClasses: z.array(targetClassSchema).max(30).optional(),
  targetStudentIds: z.array(sanitizedText(80, { min: 1 })).max(300).optional(),
  sharedWithTeacherIds: z.array(sanitizedText(80, { min: 1 })).max(100).optional(),
  availableFrom: ISO_DATE_OR_DATETIME,
  expiresAt: ISO_DATE_OR_DATETIME,
  allowDownload: z.boolean().optional(),
  allowView: z.boolean().optional(),
};

export const createStudyResourceSchema = z
  .object({
    action: z.literal("CREATE_RESOURCE"),
    ...baseResourceFields,
  })
  .superRefine(validateScheduleWindow);

export const updateStudyResourceSchema = z
  .object({
    action: z.literal("UPDATE_RESOURCE"),
    resourceId: z.string().trim().min(1),
    ...baseResourceFields,
  })
  .superRefine(validateScheduleWindow);

export const resourceActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("CREATE_RESOURCE"),
    ...baseResourceFields,
  }),
  z.object({
    action: z.literal("UPDATE_RESOURCE"),
    resourceId: z.string().trim().min(1),
    ...baseResourceFields,
  }),
  z.object({
    action: z.literal("ARCHIVE_RESOURCE"),
    resourceId: z.string().trim().min(1),
  }),
  z.object({
    action: z.literal("DELETE_RESOURCE"),
    resourceId: z.string().trim().min(1),
  }),
]).superRefine((val, ctx) => {
  if (val.action === "CREATE_RESOURCE" || val.action === "UPDATE_RESOURCE") {
    validateScheduleWindow(val, ctx);
  }
});

export type ResourceActionInput = z.infer<typeof resourceActionSchema>;
