import { z } from "zod";

export const commHubStorageProviderSchema = z.enum(["imagekit", "r2", "local", "memory"]);

export const commHubActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("SEND_ROOM_MESSAGE"),
    roomId: z.string().trim().min(1).max(120),
    body: z.string().trim().min(1).max(2000),
    subject: z.string().trim().max(180).optional().nullable(),
    replyToMessageId: z.string().trim().max(120).optional().nullable(),
    replyToSnippet: z.string().trim().max(240).optional().nullable(),
    attachmentId: z.string().trim().max(120).optional().nullable(),
  }),
  z.object({
    action: z.literal("COMPOSE_BROADCAST"),
    recipients: z
      .array(
        z.object({
          targetType: z.enum(["ROOM", "USER"]),
          roomId: z.string().trim().max(120).optional().nullable(),
          userId: z.string().trim().max(120).optional().nullable(),
          label: z.string().trim().max(160).optional(),
        }),
      )
      .min(1)
      .max(30),
    subject: z.string().trim().min(1).max(180).optional(),
    body: z.string().trim().min(1).max(2000),
    attachmentId: z.string().trim().max(120).optional().nullable(),
  }),
  z.object({
    action: z.literal("TOGGLE_MUTE_ROOM"),
    roomId: z.string().trim().min(1).max(120),
    muted: z.boolean(),
  }),
  z.object({
    action: z.literal("CREATE_CIRCULAR"),
    circularNumber: z.string().trim().min(2).max(60),
    title: z.string().trim().min(2).max(180),
    body: z.string().trim().min(2).max(5000),
    department: z.string().trim().min(2).max(100).default("Administration"),
    applicableTo: z.string().trim().min(2).max(120).default("All Faculty & Parents"),
    publishDate: z.string().trim().max(20).optional(),
    validUntil: z.string().trim().max(20).optional().nullable(),
    pageCount: z.number().int().min(1).max(500).default(1),
    audienceRoles: z.array(z.enum(["ALL", "TEACHER", "PARENT", "STUDENT", "STAFF"])).default(["ALL"]),
    attachmentId: z.string().trim().max(120).optional().nullable(),
  }),
  z.object({
    action: z.literal("DELETE_CIRCULAR"),
    circularId: z.string().trim().min(1).max(120),
  }),
  z.object({
    action: z.literal("TOGGLE_EVENT_RSVP"),
    eventId: z.string().trim().min(1).max(120),
  }),
  z.object({
    action: z.literal("ACK_NOTICE"),
    noticeId: z.string().trim().min(1).max(120),
  }),
  z.object({
    action: z.literal("MARK_NOTICE_READ"),
    noticeId: z.string().trim().min(1).max(120),
  }),
]);

export type CommHubAction = z.infer<typeof commHubActionSchema>;
