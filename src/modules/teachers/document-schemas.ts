import { z } from "zod";
import {
  sanitizedText,
  validateAndSanitizeFilename,
} from "@/lib/validators/input-sanitizer";

export const ALLOWED_TEACHER_DOCUMENT_MIMES = [
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
  "text/plain",
] as const;

export const MAX_TEACHER_DOCUMENT_BYTES = 2 * 1024 * 1024; // 2 MB

export const uploadTeacherDocumentSchema = z.object({
  title: sanitizedText(120, {
    min: 2,
    message: "Document title must be at least 2 characters.",
  }),
  category: z.enum([
    "QUALIFICATION_CERTIFICATE",
    "EXPERIENCE_LETTER",
    "ID_PROOF",
    "APPOINTMENT_LETTER",
    "RESUME",
    "OTHER",
  ]),
  fileName: z
    .string()
    .trim()
    .min(1, "File name is required.")
    .max(160)
    .refine((val) => validateAndSanitizeFilename(val).ok, {
      message: "Filename contains forbidden characters or blocked file extension.",
    }),
  mimeType: z.enum(ALLOWED_TEACHER_DOCUMENT_MIMES, {
    message: "Unsupported file format. Upload PDF, PNG, JPG, WEBP, or TXT.",
  }),
  contentBase64: z
    .string()
    .trim()
    .min(4, "File content cannot be empty.")
    .max(3_200_000, "File exceeds maximum allowed size (2 MB)."),
});

export type UploadTeacherDocumentInput = z.infer<typeof uploadTeacherDocumentSchema>;
