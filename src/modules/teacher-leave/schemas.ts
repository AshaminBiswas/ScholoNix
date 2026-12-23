import { z } from "zod";

const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const teacherLeaveTypeSchema = z.enum([
  "CASUAL",
  "SICK",
  "MEDICAL",
  "EARNED",
  "PERSONAL",
  "EMERGENCY",
  "DUTY",
  "UNPAID",
  "OTHER",
]);

export const teacherLeaveDurationOptionSchema = z.enum([
  "FULL_DAY",
  "HALF_DAY_FIRST",
  "HALF_DAY_SECOND",
  "MULTIPLE_DAYS",
]);

export const teacherLeaveStatusFilterSchema = z.enum([
  "ALL",
  "APPROVED",
  "PENDING",
  "REJECTED",
  "CANCELLED",
  "WITHDRAWN",
  "DRAFT",
  "CANCEL_REQUESTED",
]);

export const teacherLeaveAttachmentSchema = z.object({
  id: z.string().trim().min(1).max(160),
  fileName: z.string().trim().min(1).max(240),
  fileSizeBytes: z.number().int().min(0).max(5 * 1024 * 1024),
  mimeType: z.string().trim().max(120).optional().nullable(),
  storageKey: z.string().trim().max(400).optional().nullable(),
  storageProvider: z.string().trim().max(40).optional().nullable(),
});

export const teacherLeaveQuerySchema = z.object({
  leaveType: z.string().trim().max(30).optional().default("ALL"),
  status: z.string().trim().max(30).optional().default("ALL"),
  session: z.enum(["current", "previous", "all"]).optional().default("current"),
  search: z.string().trim().max(120).optional().default(""),
  page: z.coerce.number().int().min(1).max(500).optional().default(1),
  pageSize: z.coerce.number().int().min(1).max(50).optional().default(5),
  scope: z.enum(["mine", "approvals"]).optional().default("mine"),
});

export const submitTeacherLeaveSchema = z
  .object({
    requestId: z.string().trim().min(1).max(120).optional().nullable(),
    leaveType: teacherLeaveTypeSchema,
    durationOption: teacherLeaveDurationOptionSchema.optional(),
    durationMode: z.enum(["FULL", "HALF"]).optional(),
    halfDaySession: z.enum(["FIRST_HALF", "SECOND_HALF"]).optional().nullable(),
    fromDate: z.string().trim().regex(dateRegex, "Use YYYY-MM-DD for From Date."),
    toDate: z.string().trim().regex(dateRegex, "Use YYYY-MM-DD for To Date."),
    reason: z
      .string()
      .trim()
      .min(3, "Please enter a reason for your leave.")
      .max(300, "Reason cannot exceed 300 characters."),
    academicYear: z.string().trim().max(40).optional().nullable(),
    contactNumber: z.string().trim().max(32).optional().nullable(),
    alternateContact: z.string().trim().max(32).optional().nullable(),
    saveAsDraft: z.boolean().optional().default(false),
    attachments: z.array(teacherLeaveAttachmentSchema).max(5).optional().default([]),
  })
  .superRefine((data, ctx) => {
    const isHalf =
      data.durationOption === "HALF_DAY_FIRST" ||
      data.durationOption === "HALF_DAY_SECOND" ||
      data.durationMode === "HALF";
    if (!isHalf && data.toDate < data.fromDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["toDate"],
        message: "To Date cannot be earlier than From Date.",
      });
    }
  });

export const mutateTeacherLeaveSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("WITHDRAW"),
    requestId: z.string().trim().min(1).max(120),
  }),
  z.object({
    action: z.literal("REQUEST_CANCELLATION"),
    requestId: z.string().trim().min(1).max(120),
    reason: z.string().trim().min(3, "Please provide a cancellation reason.").max(300),
  }),
  z.object({
    action: z.literal("REVIEW"),
    requestId: z.string().trim().min(1).max(120),
    status: z.enum(["APPROVED", "REJECTED", "CANCELLED"]),
    reviewerNote: z.string().trim().max(400).optional().nullable(),
    substituteTeacherName: z.string().trim().max(120).optional().nullable(),
  }),
]);
