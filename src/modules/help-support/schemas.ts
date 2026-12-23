import { z } from "zod";

export const helpSupportQuerySchema = z.object({
  search: z.string().trim().max(120).optional().default(""),
  status: z
    .enum(["All", "Open", "In Progress", "Waiting for Response", "Resolved", "Closed"])
    .optional()
    .default("All"),
  sort: z.enum(["newest", "oldest", "priority"]).optional().default("newest"),
});

export const helpSupportActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("CREATE_TICKET"),
    category: z.string().trim().min(2).max(80),
    priority: z.enum(["Low", "Medium", "High", "Urgent"]).optional().default("Medium"),
    module: z.string().trim().min(2).max(60).optional().default("General"),
    subject: z.string().trim().min(5, "Subject must be at least 5 characters").max(160),
    description: z.string().trim().min(10, "Description must be at least 10 characters").max(2000),
    attachments: z
      .array(
        z.object({
          id: z.string().trim().min(1),
          fileName: z.string().trim().min(1),
          mimeType: z.string().trim().min(1),
          fileSizeBytes: z.coerce.number().int().min(1),
          storageKey: z.string().trim().min(1),
          storageProvider: z.string().trim().min(1),
          previewUrl: z.string().trim().min(1),
          downloadUrl: z.string().trim().min(1),
        }),
      )
      .max(5)
      .optional()
      .default([]),
  }),
  z.object({
    action: z.literal("REPLY_TICKET"),
    ticketId: z.string().trim().min(1),
    message: z.string().trim().min(1).max(1500),
  }),
  z.object({
    action: z.literal("UPDATE_TICKET_STATUS"),
    ticketId: z.string().trim().min(1),
    status: z.enum(["Open", "In Progress", "Waiting for Response", "Resolved", "Closed"]),
  }),
  z.object({
    action: z.literal("VOTE_FAQ"),
    faqId: z.string().trim().min(1),
    direction: z.enum(["up", "down"]),
  }),
  z.object({
    action: z.literal("TOGGLE_BOOKMARK"),
    guideId: z.string().trim().min(1),
  }),
  z.object({
    action: z.literal("SEND_CHAT_MESSAGE"),
    text: z.string().trim().min(1).max(1200),
  }),
  z.object({
    action: z.literal("UPDATE_CONTACT"),
    phone: z.string().trim().min(6).max(32),
    email: z.string().trim().email().max(120),
    whatsapp: z.string().trim().min(6).max(32),
    hoursLabel: z.string().trim().min(3).max(80).optional(),
  }),
  z.object({
    action: z.literal("UPSERT_FAQ"),
    faqId: z.string().trim().optional(),
    category: z.string().trim().min(2).max(60),
    question: z.string().trim().min(5).max(200),
    answer: z.string().trim().min(10).max(1200),
  }),
]);

export type HelpSupportQueryInput = z.infer<typeof helpSupportQuerySchema>;
export type HelpSupportActionInput = z.infer<typeof helpSupportActionSchema>;
