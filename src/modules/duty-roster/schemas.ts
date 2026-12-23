import { z } from "zod";

const isoDate = z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");

export const dutyRosterQuerySchema = z.object({
  category: z.string().trim().max(80).optional().default("all"),
  teacher: z.string().trim().max(160).optional().default("all"),
  status: z.string().trim().max(30).optional().default("all"),
  range: z.enum(["this-week", "this-month", "custom", "all"]).optional().default("this-week"),
  weekDate: z.string().trim().max(20).optional().default(""),
  startDate: z.string().trim().max(20).optional().default(""),
  endDate: z.string().trim().max(20).optional().default(""),
  page: z.coerce.number().int().min(1).max(200).optional().default(1),
  pageSize: z.coerce.number().int().min(1).max(50).optional().default(7),
});

export const createDutyAssignmentSchema = z.object({
  referenceCode: z.string().trim().max(40).optional(),
  title: z.string().trim().min(2).max(160),
  category: z.string().trim().min(2).max(80).default("Campus Supervision"),
  teacherUserId: z.string().trim().uuid().optional().nullable(),
  teacherName: z.string().trim().min(2).max(160),
  assignedByName: z.string().trim().max(160).optional().default("Principal Office"),
  dutyDate: isoDate,
  startTime: z.string().trim().min(2).max(12),
  endTime: z.string().trim().min(2).max(12),
  location: z.string().trim().min(2).max(160),
  locationDetail: z.string().trim().max(240).optional().default(""),
  status: z
    .enum(["Scheduled", "In Progress", "Completed", "Upcoming", "Pending", "Cancelled"])
    .optional()
    .default("Scheduled"),
  instructions: z.string().trim().max(2000).optional().default(""),
  remarks: z.string().trim().max(1000).optional().default(""),
  storageProvider: z.enum(["imagekit", "r2", "local", "memory"]).optional().nullable(),
  storageKey: z.string().trim().max(400).optional().nullable(),
  fileName: z.string().trim().max(240).optional().nullable(),
  mimeType: z.string().trim().max(120).optional().nullable(),
  fileSizeBytes: z.number().int().min(0).max(10 * 1024 * 1024).optional().default(0),
});

export const updateDutyAssignmentSchema = createDutyAssignmentSchema.partial().extend({
  id: z.string().trim().uuid(),
});
