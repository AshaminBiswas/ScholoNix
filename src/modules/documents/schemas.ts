import { z } from "zod";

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
  .refine(
    (val) =>
      val === "" ||
      val.startsWith("https://") ||
      val.startsWith("http://") ||
      val.startsWith("/"),
    { message: "Document URL must begin with https://, http://, or /." },
  )
  .optional()
  .nullable();

export const documentsActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("CREATE_DOCUMENT"),
    ownerType: z.enum(["STUDENT", "TEACHER"]),
    ownerId: z.string().trim().min(1, "Select student or teacher record."),
    documentTitle: z.string().trim().min(2, "Document title required.").max(160),
    category: z.enum(DOCUMENT_CATEGORIES),
    storageKey: z.string().trim().max(400).optional().nullable(),
    fileName: z.string().trim().max(180).optional().nullable(),
    mimeType: z.string().trim().max(120).optional().nullable(),
    fileSizeBytes: z.number().int().min(0).max(20_000_000).optional().nullable(),
    externalUrl: SAFE_DOC_URL,
    remarks: z.string().trim().max(300).optional().nullable(),
  }),
  z.object({
    action: z.literal("VERIFY_DOCUMENT"),
    documentId: z.string().trim().min(1),
    verificationStatus: z.enum(["PENDING", "VERIFIED", "REJECTED"]),
    remarks: z.string().trim().max(300).optional().nullable(),
  }),
  z.object({
    action: z.literal("DELETE_DOCUMENT"),
    documentId: z.string().trim().min(1),
  }),
  z.object({
    action: z.literal("UPDATE_TEMPLATE"),
    type: z.enum(CERTIFICATE_TYPES),
    title: z.string().trim().min(3).max(120),
    headerLine: z.string().trim().min(3).max(160),
    bodyTemplate: z.string().trim().min(15).max(3000),
    signatoryName: z.string().trim().min(2).max(100),
    signatoryTitle: z.string().trim().min(2).max(100),
  }),
  z.object({
    action: z.literal("GENERATE_CERTIFICATE"),
    certificateType: z.enum(CERTIFICATE_TYPES),
    studentId: z.string().trim().min(1, "Select a student."),
    issueDate: z.string().trim().regex(dateRegex, "Use YYYY-MM-DD").optional(),
    leavingDate: z.string().trim().regex(dateRegex, "Use YYYY-MM-DD").optional().nullable(),
    reason: z.string().trim().max(240).optional(),
    conductNote: z.string().trim().max(240).optional(),
    markStudentTransferred: z.boolean().optional(),
  }),
  z.object({
    action: z.literal("REVOKE_CERTIFICATE"),
    certificateId: z.string().trim().min(1),
    revokeReason: z.string().trim().min(3).max(300),
  }),
]);

export type DocumentsActionInput = z.infer<typeof documentsActionSchema>;
