import { z } from "zod";

export const noticeBoardQuerySchema = z.object({
  tab: z.enum(["all", "important", "myclass", "archived"]).default("all"),
  academicYear: z.string().trim().max(32).optional(),
  className: z.string().trim().max(60).optional(),
  sectionName: z.string().trim().max(20).optional(),
  category: z.string().trim().max(40).optional(),
  status: z.string().trim().max(40).optional(),
  priority: z.string().trim().max(40).optional(),
  search: z.string().trim().max(140).optional(),
  studentId: z.string().trim().max(120).optional(),
});

export const noticeBoardActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("MARK_READ"),
    noticeId: z.string().trim().min(1).max(120),
  }),
  z.object({
    action: z.literal("TOGGLE_IMPORTANT"),
    noticeId: z.string().trim().min(1).max(120),
    important: z.boolean(),
  }),
  z.object({
    action: z.literal("TOGGLE_ARCHIVE"),
    noticeId: z.string().trim().min(1).max(120),
    archived: z.boolean(),
  }),
  z.object({
    action: z.literal("ACKNOWLEDGE"),
    noticeId: z.string().trim().min(1).max(120),
  }),
  z.object({
    action: z.literal("MARK_UNREAD"),
    noticeId: z.string().trim().min(1).max(120),
  }),
  z.object({
    action: z.literal("CREATE_NOTICE"),
    title: z.string().trim().min(3).max(180),
    body: z.string().trim().min(5).max(6000),
    category: z
      .enum(["NOTICE", "CIRCULAR", "ANNOUNCEMENT", "HOLIDAY", "EXAM", "FEE"])
      .default("NOTICE"),
    priority: z.enum(["NORMAL", "IMPORTANT", "URGENT"]).default("NORMAL"),
    targetScope: z.enum(["WHOLE_SCHOOL", "CLASSES"]).default("WHOLE_SCHOOL"),
    targetClasses: z.array(z.string().trim().min(1)).max(40).default([]),
    targetSections: z.array(z.string().trim().min(1)).max(20).default([]),
    audienceRoles: z
      .array(z.enum(["ALL", "TEACHER", "PARENT", "STUDENT", "STAFF"]))
      .min(1)
      .default(["ALL"]),
    publishDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/),
    expiryDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional()
      .nullable(),
    requiresAcknowledgement: z.boolean().default(false),
    attachments: z
      .array(
        z.object({
          name: z.string().trim().min(1).max(120),
          fileUrl: z.string().trim().max(600).optional().nullable(),
          mimeType: z.string().trim().max(120).optional().nullable(),
          sizeKb: z.number().int().min(1).max(51_200).optional().nullable(),
        }),
      )
      .max(10)
      .default([]),
  }),
]);

export type NoticeBoardQuery = z.infer<typeof noticeBoardQuerySchema>;
export type NoticeBoardAction = z.infer<typeof noticeBoardActionSchema>;
