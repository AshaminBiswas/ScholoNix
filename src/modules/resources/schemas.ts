import { z } from "zod";
import {
  isSafeHttpOrRelativeUrl,
  sanitizedOptionalText,
  sanitizedText,
  validateAndSanitizeFilename,
} from "@/lib/validators/input-sanitizer";

export const STUDY_RESOURCE_TYPES = ["PDF", "NOTES", "WORKSHEET", "PRESENTATION"] as const;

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

export const createStudyResourceSchema = z.object({
  action: z.literal("CREATE_RESOURCE"),
  title: sanitizedText(180, { min: 2, message: "Title must be at least 2 characters." }),
  description: sanitizedOptionalText(800, { allowNewlines: true }),
  resourceType: z.enum(STUDY_RESOURCE_TYPES),
  className: sanitizedText(60, { min: 1, message: "Class is required." }),
  sectionName: sanitizedText(20, { min: 1 }).default("ALL"),
  subjectName: sanitizedText(80, { min: 1, message: "Subject is required." }),
  folderName: sanitizedOptionalText(80),
  noteContent: sanitizedOptionalText(15000, { allowNewlines: true }),
  externalUrl: SAFE_EXTERNAL_URL,
  storageKey: sanitizedOptionalText(400),
  fileName: SAFE_RESOURCE_FILENAME,
  fileExtension: sanitizedOptionalText(16),
  mimeType: sanitizedOptionalText(120),
  fileSizeBytes: z.number().int().min(0).max(20_000_000).optional().nullable(),
});

export const updateStudyResourceSchema = z.object({
  action: z.literal("UPDATE_RESOURCE"),
  resourceId: z.string().trim().min(1),
  title: sanitizedText(180, { min: 2 }),
  description: sanitizedOptionalText(800, { allowNewlines: true }),
  resourceType: z.enum(STUDY_RESOURCE_TYPES),
  className: sanitizedText(60, { min: 1 }),
  sectionName: sanitizedText(20, { min: 1 }).default("ALL"),
  subjectName: sanitizedText(80, { min: 1 }),
  folderName: sanitizedOptionalText(80),
});

export const resourceActionSchema = z.discriminatedUnion("action", [
  createStudyResourceSchema,
  updateStudyResourceSchema,
  z.object({
    action: z.literal("ARCHIVE_RESOURCE"),
    resourceId: z.string().trim().min(1),
  }),
  z.object({
    action: z.literal("DELETE_RESOURCE"),
    resourceId: z.string().trim().min(1),
  }),
]);

export type ResourceActionInput = z.infer<typeof resourceActionSchema>;
