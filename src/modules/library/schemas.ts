import { z } from "zod";
import { sanitizedOptionalText, sanitizedText } from "@/lib/validators/input-sanitizer";

const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const LIBRARY_MEMBER_TYPES = ["STUDENT", "TEACHER", "STAFF"] as const;
export const RETURN_CONDITIONS = ["GOOD", "DAMAGED", "LOST"] as const;

export const libraryActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("UPSERT_CATEGORY"),
    id: z.string().trim().optional().nullable(),
    code: z
      .string()
      .trim()
      .min(2, "Category code must be 2–16 characters.")
      .max(16)
      .transform((v) => v.toUpperCase().replace(/[^A-Z0-9_-]/g, "")),
    name: sanitizedText(80, { min: 2, message: "Category name is required." }),
    description: sanitizedText(240, { min: 0, allowNewlines: true }).optional().default(""),
  }),
  z.object({
    action: z.literal("UPSERT_BOOK"),
    id: z.string().trim().optional().nullable(),
    title: sanitizedText(180, { min: 2, message: "Book title is required." }),
    author: sanitizedText(140, { min: 2, message: "Author name is required." }),
    isbn: sanitizedOptionalText(32),
    accessionCode: sanitizedOptionalText(40),
    publisher: sanitizedOptionalText(120),
    categoryId: z.string().trim().min(1, "Select a book category."),
    shelfLocation: sanitizedOptionalText(60),
    totalCopies: z.coerce.number().int().min(1, "At least 1 copy required.").max(500),
  }),
  z.object({
    action: z.literal("REGISTER_MEMBER"),
    memberType: z.enum(LIBRARY_MEMBER_TYPES),
    linkedProfileId: z.string().trim().optional().nullable(),
    memberName: sanitizedText(140, { min: 2 }).optional(),
    memberCode: sanitizedText(40, { min: 0 }).optional(),
    departmentOrClass: sanitizedText(80, { min: 0 }).optional(),
    maxBooksAllowed: z.coerce.number().int().min(1).max(20).optional(),
  }),
  z.object({
    action: z.literal("TOGGLE_MEMBER_STATUS"),
    memberId: z.string().trim().min(1),
    status: z.enum(["ACTIVE", "SUSPENDED"]),
  }),
  z.object({
    action: z.literal("ISSUE_BOOK"),
    bookId: z.string().trim().min(1, "Select a book to issue."),
    memberId: z.string().trim().min(1, "Select a library member."),
    issueDate: z.string().trim().regex(dateRegex, "Use YYYY-MM-DD").optional(),
    dueDate: z.string().trim().regex(dateRegex, "Due date (YYYY-MM-DD) is required."),
    remarks: sanitizedOptionalText(240, { allowNewlines: true }),
  }),
  z.object({
    action: z.literal("RETURN_BOOK"),
    circulationId: z.string().trim().min(1, "Select an active issue record."),
    returnDate: z.string().trim().regex(dateRegex, "Use YYYY-MM-DD").optional(),
    condition: z.enum(RETURN_CONDITIONS).default("GOOD"),
    remarks: sanitizedOptionalText(240, { allowNewlines: true }),
  }),
]);

export type LibraryActionInput = z.infer<typeof libraryActionSchema>;
