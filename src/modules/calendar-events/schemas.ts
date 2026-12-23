import { z } from "zod";

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;
const timeHmRegex = /^\d{2}:\d{2}$/;

export const calendarEventAttachmentInputSchema = z.object({
  id: z.string().trim().min(1).max(160),
  fileName: z.string().trim().min(1).max(240),
  mimeType: z.string().trim().max(120).optional().default("application/pdf"),
  fileSizeBytes: z.number().int().min(0).max(10 * 1024 * 1024).optional().default(0),
  storageKey: z.string().trim().min(1).max(400),
  storageProvider: z.enum(["imagekit", "r2", "local", "memory"]).default("imagekit"),
});

export const calendarEventsQuerySchema = z.object({
  academicYear: z.string().trim().max(30).optional().default(""),
  search: z.string().trim().max(120).optional().default(""),
  status: z.enum(["all", "upcoming", "ongoing", "completed"]).optional().default("all"),
  category: z
    .enum(["all", "academic", "examination", "event", "holiday", "meeting"])
    .optional()
    .default("all"),
  tab: z.enum(["calendar", "events", "academic", "holiday"]).optional().default("calendar"),
  month: z.string().trim().max(10).optional().default(""),
  page: z.coerce.number().int().min(1).max(200).optional().default(1),
  pageSize: z.coerce.number().int().min(1).max(50).optional().default(5),
});

export const upsertCalendarEventSchema = z
  .object({
    id: z.string().trim().max(100).optional().nullable(),
    academicYear: z.string().trim().max(30).optional().default("2026 – 2027"),
    title: z.string().trim().min(2, "Event title is required.").max(160),
    description: z.string().trim().max(2000).optional().default(""),
    categoryName: z.string().trim().min(2).max(80).default("Academic"),
    eventType: z
      .enum(["SCHOOL_EVENT", "ACTIVITY", "COMPETITION", "WORKSHOP", "CELEBRATION"])
      .optional()
      .default("SCHOOL_EVENT"),
    status: z
      .enum(["PLANNED", "UPCOMING", "ONGOING", "COMPLETED", "CANCELLED"])
      .optional()
      .default("UPCOMING"),
    startDate: z.string().trim().regex(isoDateRegex, "Use YYYY-MM-DD for Start Date."),
    endDate: z.string().trim().regex(isoDateRegex, "Use YYYY-MM-DD for End Date."),
    startTime: z.string().trim().regex(timeHmRegex, "Use HH:MM").optional().nullable(),
    endTime: z.string().trim().regex(timeHmRegex, "Use HH:MM").optional().nullable(),
    isAllDay: z.boolean().optional().default(false),
    venueName: z.string().trim().max(160).optional().default(""),
    organizerName: z.string().trim().max(150).optional().default(""),
    classScope: z.string().trim().max(160).optional().default("All Classes"),
    attachments: z.array(calendarEventAttachmentInputSchema).max(5).optional().default([]),
  })
  .superRefine((data, ctx) => {
    if (data.endDate < data.startDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["endDate"],
        message: "End Date cannot be earlier than Start Date.",
      });
    }
  });
