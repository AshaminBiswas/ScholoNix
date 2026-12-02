import { z } from "zod";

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
    name: z.string().trim().min(2, "Category name is required.").max(80),
    description: z.string().trim().max(240).optional().default(""),
  }),
  z.object({
    action: z.literal("UPSERT_BOOK"),
    id: z.string().trim().optional().nullable(),
    title: z.string().trim().min(2, "Book title is required.").max(180),
    author: z.string().trim().min(2, "Author name is required.").max(140),
    isbn: z.string().trim().max(32).optional().nullable(),
    accessionCode: z.string().trim().max(40).optional().nullable(),
    publisher: z.string().trim().max(120).optional().nullable(),
    categoryId: z.string().trim().min(1, "Select a book category."),
    shelfLocation: z.string().trim().max(60).optional().nullable(),
    totalCopies: z.coerce.number().int().min(1, "At least 1 copy required.").max(500),
  }),
  z.object({
    action: z.literal("REGISTER_MEMBER"),
    memberType: z.enum(LIBRARY_MEMBER_TYPES),
    linkedProfileId: z.string().trim().optional().nullable(),
    memberName: z.string().trim().min(2).max(140).optional(),
    memberCode: z.string().trim().max(40).optional(),
    departmentOrClass: z.string().trim().max(80).optional(),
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
    remarks: z.string().trim().max(240).optional().nullable(),
  }),
  z.object({
    action: z.literal("RETURN_BOOK"),
    circulationId: z.string().trim().min(1, "Select an active issue record."),
    returnDate: z.string().trim().regex(dateRegex, "Use YYYY-MM-DD").optional(),
    condition: z.enum(RETURN_CONDITIONS).default("GOOD"),
    remarks: z.string().trim().max(240).optional().nullable(),
  }),
]);

export type LibraryActionInput = z.infer<typeof libraryActionSchema>;
