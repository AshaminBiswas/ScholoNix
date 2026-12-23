import { z } from "zod";

export const libraryPortalQuerySchema = z.object({
  view: z
    .enum(["home", "browse", "loans", "requests", "fines", "desk"])
    .optional()
    .default("home"),
  search: z.string().trim().max(120).optional().default(""),
  category: z.string().trim().max(80).optional().default("All Books"),
  availability: z.enum(["all", "available", "issued"]).optional().default("all"),
  language: z.string().trim().max(60).optional().default("all"),
  bookType: z.string().trim().max(60).optional().default("all"),
  year: z.string().trim().max(12).optional().default("all"),
  sort: z
    .enum([
      "recent",
      "title_asc",
      "title_desc",
      "author_asc",
      "year_desc",
      "year_asc",
      "most_borrowed",
      "most_available",
    ])
    .optional()
    .default("recent"),
  loanTab: z
    .enum(["all", "active", "returned", "overdue", "renewed"])
    .optional()
    .default("active"),
  loanSearch: z.string().trim().max(120).optional().default(""),
  loanSort: z
    .enum([
      "due_asc",
      "due_desc",
      "recent",
      "oldest",
      "title_asc",
      "title_desc",
      "returned_recent",
    ])
    .optional()
    .default("due_asc"),
  requestStatus: z
    .enum(["all", "pending", "approved", "rejected", "cancelled"])
    .optional()
    .default("all"),
  fineTab: z.enum(["all", "pending", "paid"]).optional().default("all"),
  fineCategory: z
    .enum(["all", "Late Return", "Damaged Book", "Lost Book"])
    .optional()
    .default("all"),
  fineSort: z
    .enum(["recent", "oldest", "highest", "lowest"])
    .optional()
    .default("recent"),
  fineSearch: z.string().trim().max(120).optional().default(""),
  page: z.coerce.number().int().min(1).max(500).optional().default(1),
  pageSize: z.coerce.number().int().min(1).max(50).optional().default(10),
  studentId: z.string().trim().max(80).optional(),
});

export const libraryPortalAdminActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("UPSERT_BOOK_META"),
    bookId: z.string().trim().min(1),
    description: z.string().trim().max(1200).optional(),
    year: z.coerce.number().int().min(1800).max(2100).nullable().optional(),
    edition: z.string().trim().max(80).nullable().optional(),
    language: z.string().trim().max(60).nullable().optional(),
    bookType: z.string().trim().max(60).nullable().optional(),
    rackLocation: z.string().trim().max(40).nullable().optional(),
    shelfLocation: z.string().trim().max(40).nullable().optional(),
    coverUrl: z.string().trim().max(500).nullable().optional(),
  }),
  z.object({
    action: z.literal("CREATE_REQUEST"),
    bookId: z.string().trim().optional().nullable(),
    bookTitle: z.string().trim().min(2).max(160),
    author: z.string().trim().min(2).max(120),
    isbn: z.string().trim().max(32).optional().nullable(),
    category: z.string().trim().min(1).max(80),
    reason: z.string().trim().min(4).max(300),
    priority: z.enum(["Normal", "High", "Urgent"]).optional().default("Normal"),
    additionalRemarks: z.string().trim().max(300).optional().nullable(),
    requestedForUserId: z.string().trim().optional().nullable(),
    requestedForName: z.string().trim().optional().nullable(),
  }),
  z.object({
    action: z.literal("REVIEW_REQUEST"),
    requestId: z.string().trim().min(1),
    decision: z.enum(["approved", "rejected", "cancelled"]),
    remarks: z.string().trim().max(400).optional().nullable(),
    expectedAvailabilityDate: z.string().trim().max(60).optional().nullable(),
  }),
  z.object({
    action: z.literal("UPDATE_FINE_POLICY"),
    lateFeePerDayPaise: z.coerce.number().int().min(0).max(500000).optional(),
    gracePeriodDays: z.coerce.number().int().min(0).max(30).optional(),
    maxLateCapPaise: z.coerce.number().int().min(0).max(5000000).optional(),
    paymentDueDays: z.coerce.number().int().min(1).max(90).optional(),
    disputeWindowDays: z.coerce.number().int().min(1).max(90).optional(),
    maxActiveLoans: z.coerce.number().int().min(1).max(30).optional(),
    loanPeriodDays: z.coerce.number().int().min(1).max(90).optional(),
    maxRenewals: z.coerce.number().int().min(0).max(10).optional(),
  }),
  z.object({
    action: z.literal("RECORD_FINE_PAYMENT"),
    loanId: z.string().trim().min(1),
    paidAmountPaise: z.coerce.number().int().min(1).max(5000000),
    paymentMethod: z.string().trim().min(2).max(60),
    paymentRef: z.string().trim().min(2).max(80),
    paymentDate: z.string().trim().max(20).optional(),
  }),
  z.object({
    action: z.literal("REVIEW_DISPUTE"),
    disputeId: z.string().trim().min(1),
    status: z.enum(["Resolved", "Rejected"]),
    resolutionRemarks: z.string().trim().max(400).optional().nullable(),
  }),
]);

export const libraryPortalUploadMetaSchema = z.object({
  bookId: z.string().trim().min(1).max(120),
  kind: z.enum(["cover", "file"]).default("cover"),
});

export type LibraryPortalQueryInput = z.infer<typeof libraryPortalQuerySchema>;
export type LibraryPortalAdminActionInput = z.infer<typeof libraryPortalAdminActionSchema>;
