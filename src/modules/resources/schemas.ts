import { z } from "zod";

export const STUDY_RESOURCE_TYPES = ["PDF", "NOTES", "WORKSHEET", "PRESENTATION"] as const;

const SAFE_EXTERNAL_URL = z
  .string()
  .trim()
  .max(600)
  .refine(
    (val) =>
      val === "" ||
      val.startsWith("https://") ||
      val.startsWith("http://") ||
      val.startsWith("/"),
    { message: "Resource link must start with https://, http://, or /." },
  )
  .optional()
  .nullable();

export const createStudyResourceSchema = z.object({
  action: z.literal("CREATE_RESOURCE"),
  title: z.string().trim().min(2, "Title must be at least 2 characters.").max(180),
  description: z.string().trim().max(800).optional().nullable(),
  resourceType: z.enum(STUDY_RESOURCE_TYPES),
  className: z.string().trim().min(1, "Class is required.").max(60),
  sectionName: z.string().trim().min(1).max(20).default("ALL"),
  subjectName: z.string().trim().min(1, "Subject is required.").max(80),
  folderName: z.string().trim().max(80).optional().nullable(),
  noteContent: z.string().trim().max(15000).optional().nullable(),
  externalUrl: SAFE_EXTERNAL_URL,
  storageKey: z.string().trim().max(400).optional().nullable(),
  fileName: z.string().trim().max(180).optional().nullable(),
  fileExtension: z.string().trim().max(16).optional().nullable(),
  mimeType: z.string().trim().max(120).optional().nullable(),
  fileSizeBytes: z.number().int().min(0).max(20_000_000).optional().nullable(),
});

export const updateStudyResourceSchema = z.object({
  action: z.literal("UPDATE_RESOURCE"),
  resourceId: z.string().trim().min(1),
  title: z.string().trim().min(2).max(180),
  description: z.string().trim().max(800).optional().nullable(),
  resourceType: z.enum(STUDY_RESOURCE_TYPES),
  className: z.string().trim().min(1).max(60),
  sectionName: z.string().trim().min(1).max(20).default("ALL"),
  subjectName: z.string().trim().min(1).max(80),
  folderName: z.string().trim().max(80).optional().nullable(),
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
