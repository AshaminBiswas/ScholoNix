import { z } from "zod";

export const studentNoteFormatSchema = z.enum(["PDF", "DOC", "PPT", "TXT"]);
export const studentNoteStatusSchema = z.enum(["DRAFT", "PUBLISHED", "ASSIGNED", "ARCHIVED"]);
export const studentNoteShareScopeSchema = z.enum(["PRIVATE", "PUBLIC", "CLASSES", "SELECTED"]);
export const storageProviderSchema = z.enum(["imagekit", "r2", "local", "memory"]);

export const studentNotesQuerySchema = z.object({
  academicYear: z.string().trim().max(32).optional(),
  className: z.string().trim().max(60).optional(),
  sectionName: z.string().trim().max(20).optional(),
  subjectName: z.string().trim().max(100).optional(),
  format: z.enum(["ALL", "PDF", "DOC", "PPT", "TXT"]).default("ALL"),
  status: z.enum(["ALL", "DRAFT", "PUBLISHED", "ASSIGNED"]).default("ALL"),
  search: z.string().trim().max(140).optional(),
  studentId: z.string().trim().max(120).optional(),
});

export const studentNotesActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("SAVE_NOTE"),
    id: z.string().trim().max(120).optional().nullable(),
    academicYear: z.string().trim().min(4).max(32).default("2026-2027"),
    className: z.string().trim().min(1).max(60),
    sectionName: z.string().trim().min(1).max(20).default("A"),
    subjectName: z.string().trim().min(1).max(100),
    title: z.string().trim().min(2).max(180),
    chapter: z.string().trim().min(1).max(120).default("Chapter 1"),
    format: studentNoteFormatSchema.default("PDF"),
    status: studentNoteStatusSchema.default("PUBLISHED"),
    pageCount: z.number().int().min(1).max(500).default(8),
    dueDate: z.string().trim().max(20).optional().nullable(),
    shareScope: studentNoteShareScopeSchema.default("PUBLIC"),
    shareLabel: z.string().trim().max(80).optional().nullable(),
    parentsEnabled: z.boolean().default(true),
    storageProvider: storageProviderSchema.optional().nullable(),
    storageKey: z.string().trim().max(400).optional().nullable(),
    fileId: z.string().trim().max(160).optional().nullable(),
    fileUrl: z.string().trim().max(1500).optional().nullable(),
    fileName: z.string().trim().max(240).optional().nullable(),
    mimeType: z.string().trim().max(120).optional().nullable(),
    fileSizeBytes: z.number().int().min(0).max(50_000_000).optional(),
  }),
  z.object({
    action: z.literal("SHARE_NOTE"),
    noteId: z.string().trim().min(1).max(120),
    shareScope: studentNoteShareScopeSchema.default("PUBLIC"),
    shareLabel: z.string().trim().max(80).optional().nullable(),
    parentsEnabled: z.boolean().default(true),
  }),
  z.object({
    action: z.literal("ARCHIVE_NOTE"),
    noteId: z.string().trim().min(1).max(120),
  }),
  z.object({
    action: z.literal("RESTORE_NOTE"),
    noteId: z.string().trim().min(1).max(120),
  }),
  z.object({
    action: z.literal("DELETE_NOTE"),
    noteId: z.string().trim().min(1).max(120),
  }),
  z.object({
    action: z.literal("MARK_NOTE_READ"),
    noteId: z.string().trim().min(1).max(120),
  }),
]);

export type StudentNotesQuery = z.infer<typeof studentNotesQuerySchema>;
export type StudentNotesAction = z.infer<typeof studentNotesActionSchema>;
