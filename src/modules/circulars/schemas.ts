import { z } from "zod";

export const circularsQuerySchema = z.object({
  tab: z.enum(["all", "active", "expiring", "archived"]).default("all"),
  academicYear: z.string().trim().max(32).optional(),
  department: z.string().trim().max(80).optional(),
  status: z.string().trim().max(40).optional(),
  priority: z.string().trim().max(40).optional(),
  search: z.string().trim().max(140).optional(),
  page: z.coerce.number().int().min(1).max(200).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(5),
  studentId: z.string().trim().max(120).optional(),
});

export const circularsActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("MARK_READ"),
    circularId: z.string().trim().min(1).max(160),
  }),
  z.object({
    action: z.literal("ACKNOWLEDGE"),
    circularId: z.string().trim().min(1).max(160),
  }),
  z.object({
    action: z.literal("CREATE_CIRCULAR"),
    circularNumber: z.string().trim().min(2).max(60),
    title: z.string().trim().min(2).max(180),
    body: z.string().trim().min(2).max(5000),
    department: z.string().trim().min(2).max(100).default("Administration"),
    applicableTo: z.string().trim().min(2).max(120).default("All Faculty & Parents"),
    publishDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    validUntil: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional()
      .nullable(),
    pageCount: z.number().int().min(1).max(500).default(1),
    audienceRoles: z
      .array(z.enum(["ALL", "TEACHER", "PARENT", "STUDENT", "STAFF"]))
      .default(["ALL"]),
    storageProvider: z.enum(["imagekit", "r2", "local", "memory"]).optional().nullable(),
    storageKey: z.string().trim().max(400).optional().nullable(),
    fileId: z.string().trim().max(160).optional().nullable(),
    fileUrl: z.string().trim().max(1500).optional().nullable(),
    fileName: z.string().trim().max(240).optional().nullable(),
    mimeType: z.string().trim().max(120).optional().nullable(),
    fileSizeBytes: z.number().int().min(0).max(50_000_000).optional(),
  }),
  z.object({
    action: z.literal("DELETE_CIRCULAR"),
    circularId: z.string().trim().min(1).max(160),
  }),
]);

export type CircularsQuery = z.infer<typeof circularsQuerySchema>;
export type CircularsAction = z.infer<typeof circularsActionSchema>;
