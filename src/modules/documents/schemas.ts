import { z } from "zod";
import {
  isSafeHttpOrRelativeUrl,
  sanitizedOptionalText,
  sanitizedText,
  validateAndSanitizeFilename,
} from "@/lib/validators/input-sanitizer";

const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const DOCUMENT_CATEGORIES = [
  "BIRTH_CERTIFICATE",
  "IDENTITY_PROOF",
  "PREVIOUS_TC",
  "MARKSHEET",
  "DEGREE_QUALIFICATION",
  "EXPERIENCE_LETTER",
  "APPOINTMENT_LETTER",
  "MEDICAL_RECORD",
  "PHOTOGRAPH",
  "OTHER",
] as const;

export const CERTIFICATE_TYPES = ["BONAFIDE", "CHARACTER", "TRANSFER"] as const;

const SAFE_DOC_URL = z
  .string()
  .trim()
  .max(600)
  .refine((val) => isSafeHttpOrRelativeUrl(val), {
    message: "Document URL must be a valid https://, http://, or single-slash relative path.",
  })
  .optional()
  .nullable();

const SAFE_DOC_FILENAME = z
  .string()
  .trim()
  .max(180)
  .refine((val) => !val || validateAndSanitizeFilename(val).ok, {
    message: "Invalid or potentially unsafe document filename.",
  })
  .optional()
  .nullable();

export const documentsActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("CREATE_DOCUMENT"),
    ownerType: z.enum(["STUDENT", "TEACHER"]),
    ownerId: z.string().trim().min(1, "Select student or teacher record."),
    documentTitle: sanitizedText(160, { min: 2, message: "Document title required." }),
    category: z.enum(DOCUMENT_CATEGORIES),
    storageKey: sanitizedOptionalText(400),
    fileName: SAFE_DOC_FILENAME,
    mimeType: sanitizedOptionalText(120),
    fileSizeBytes: z.number().int().min(0).max(20_000_000).optional().nullable(),
    externalUrl: SAFE_DOC_URL,
    remarks: sanitizedOptionalText(300, { allowNewlines: true }),
  }),
  z.object({
    action: z.literal("VERIFY_DOCUMENT"),
    documentId: z.string().trim().min(1),
    verificationStatus: z.enum(["PENDING", "VERIFIED", "REJECTED"]),
    remarks: sanitizedOptionalText(300, { allowNewlines: true }),
  }),
  z.object({
    action: z.literal("DELETE_DOCUMENT"),
    documentId: z.string().trim().min(1),
  }),
  z.object({
    action: z.literal("UPDATE_TEMPLATE"),
    type: z.enum(CERTIFICATE_TYPES),
    title: sanitizedText(120, { min: 3 }),
    headerLine: sanitizedText(160, { min: 3 }),
    bodyTemplate: sanitizedText(3000, { min: 15, allowNewlines: true }),
    signatoryName: sanitizedText(100, { min: 2 }),
    signatoryTitle: sanitizedText(100, { min: 2 }),
  }),
  z.object({
    action: z.literal("GENERATE_CERTIFICATE"),
    certificateType: z.enum(CERTIFICATE_TYPES),
    studentId: z.string().trim().min(1, "Select a student."),
    issueDate: z.string().trim().regex(dateRegex, "Use YYYY-MM-DD").optional(),
    leavingDate: z.string().trim().regex(dateRegex, "Use YYYY-MM-DD").optional().nullable(),
    reason: sanitizedText(240, { min: 0 }).optional(),
    conductNote: sanitizedText(240, { min: 0 }).optional(),
    markStudentTransferred: z.boolean().optional(),
  }),
  z.object({
    action: z.literal("REVOKE_CERTIFICATE"),
    certificateId: z.string().trim().min(1),
    revokeReason: sanitizedText(300, { min: 3, allowNewlines: true }),
  }),
]);

export type DocumentsActionInput = z.infer<typeof documentsActionSchema>;
