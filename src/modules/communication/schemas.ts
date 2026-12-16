import { z } from "zod";
import {
  isSafeHttpOrRelativeUrl,
  sanitizedText,
  validateAndSanitizeFilename,
} from "@/lib/validators/input-sanitizer";

const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

const SAFE_ATTACHMENT_URL = z
  .string()
  .trim()
  .max(600)
  .refine((val) => isSafeHttpOrRelativeUrl(val), {
    message: "Attachment link must be a valid https://, http://, or single-slash relative path.",
  })
  .optional()
  .nullable();

export const noticeAttachmentInputSchema = z.object({
  id: z.string().trim().optional(),
  name: sanitizedText(120, { min: 1, message: "Attachment name required." }).refine(
    (val) =>
      !val.includes("..") &&
      !/[\\/]/.test(val) &&
      (!val.includes(".") || validateAndSanitizeFilename(val).ok),
    { message: "Attachment name contains forbidden path characters or blocked extension." },
  ),
  fileUrl: SAFE_ATTACHMENT_URL,
  mimeType: sanitizedText(100, { min: 0 }).optional().nullable(),
  sizeKb: z.number().int().min(1).max(51_200).optional().nullable(),
});

export const NOTICE_CATEGORIES = [
  "NOTICE",
  "CIRCULAR",
  "ANNOUNCEMENT",
  "HOLIDAY",
  "EXAM",
  "FEE",
] as const;

export const NOTICE_PRIORITIES = ["NORMAL", "IMPORTANT", "URGENT"] as const;
export const NOTICE_AUDIENCE_ROLES = ["ALL", "TEACHER", "PARENT", "STUDENT", "STAFF"] as const;

const createOrUpdateFields = {
  title: sanitizedText(180, { min: 3, message: "Title must be at least 3 characters." }),
  body: sanitizedText(6000, {
    min: 5,
    message: "Notice body must be at least 5 characters.",
    allowNewlines: true,
  }),
  category: z.enum(NOTICE_CATEGORIES).default("NOTICE"),
  priority: z.enum(NOTICE_PRIORITIES).default("NORMAL"),
  isPinned: z.boolean().default(false),
  requiresAcknowledgement: z.boolean().default(false),
  targetScope: z.enum(["WHOLE_SCHOOL", "CLASSES"]).default("WHOLE_SCHOOL"),
  targetClasses: z.array(sanitizedText(60, { min: 1 })).max(40).default([]),
  targetSections: z.array(sanitizedText(20, { min: 1 })).max(20).default([]),
  audienceRoles: z.array(z.enum(NOTICE_AUDIENCE_ROLES)).min(1).default(["ALL"]),
  publishDate: z.string().trim().regex(dateRegex, "Use YYYY-MM-DD"),
  expiryDate: z.string().trim().regex(dateRegex, "Use YYYY-MM-DD").optional().nullable(),
  attachments: z.array(noticeAttachmentInputSchema).max(10).default([]),
};

const createNoticeObjectSchema = z.object({
  action: z.literal("CREATE_NOTICE"),
  publishImmediately: z.boolean().default(true),
  ...createOrUpdateFields,
});

const updateNoticeObjectSchema = z.object({
  action: z.literal("UPDATE_NOTICE"),
  noticeId: z.string().trim().min(1),
  ...createOrUpdateFields,
});

export const createNoticeSchema = createNoticeObjectSchema
  .refine((val) => !val.expiryDate || val.expiryDate >= val.publishDate, {
    message: "Expiry date must be on or after publish date.",
    path: ["expiryDate"],
  })
  .refine(
    (val) => val.targetScope === "WHOLE_SCHOOL" || val.targetClasses.length > 0,
    {
      message: "Select at least one class when targeting selected classes/sections.",
      path: ["targetClasses"],
    },
  );

export const updateNoticeSchema = updateNoticeObjectSchema
  .refine((val) => !val.expiryDate || val.expiryDate >= val.publishDate, {
    message: "Expiry date must be on or after publish date.",
    path: ["expiryDate"],
  })
  .refine(
    (val) => val.targetScope === "WHOLE_SCHOOL" || val.targetClasses.length > 0,
    {
      message: "Select at least one class when targeting selected classes/sections.",
      path: ["targetClasses"],
    },
  );

const rawCommunicationActionSchema = z.discriminatedUnion("action", [
  createNoticeObjectSchema,
  updateNoticeObjectSchema,
  z.object({
    action: z.literal("PUBLISH_NOTICE"),
    noticeId: z.string().trim().min(1),
  }),
  z.object({
    action: z.literal("ARCHIVE_NOTICE"),
    noticeId: z.string().trim().min(1),
  }),
  z.object({
    action: z.literal("TOGGLE_PIN_NOTICE"),
    noticeId: z.string().trim().min(1),
    isPinned: z.boolean(),
  }),
  z.object({
    action: z.literal("DELETE_NOTICE"),
    noticeId: z.string().trim().min(1),
  }),
  z.object({
    action: z.literal("MARK_NOTICE_READ"),
    noticeId: z.string().trim().min(1),
  }),
  z.object({
    action: z.literal("ACKNOWLEDGE_NOTICE"),
    noticeId: z.string().trim().min(1),
    note: z.string().trim().max(300).optional().nullable(),
  }),
  z.object({
    action: z.literal("TOGGLE_NOTICE_IMPORTANT"),
    noticeId: z.string().trim().min(1),
    important: z.boolean(),
  }),
  z.object({
    action: z.literal("TOGGLE_NOTICE_ARCHIVE"),
    noticeId: z.string().trim().min(1),
    archived: z.boolean(),
  }),
  z.object({
    action: z.literal("MARK_NOTIFICATION_READ"),
    notificationId: z.string().trim().optional().nullable(),
  }),
]);

export const communicationActionSchema = rawCommunicationActionSchema.superRefine((val, ctx) => {
  if (val.action !== "CREATE_NOTICE" && val.action !== "UPDATE_NOTICE") return;
  if (val.expiryDate && val.expiryDate < val.publishDate) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Expiry date must be on or after publish date.",
      path: ["expiryDate"],
    });
  }
  if (val.targetScope === "CLASSES" && val.targetClasses.length === 0) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Select at least one class when targeting selected classes/sections.",
      path: ["targetClasses"],
    });
  }
});

export type CommunicationActionInput = z.infer<typeof communicationActionSchema>;
