import { z } from "zod";
import { sanitizedText } from "@/lib/validators/input-sanitizer";

const uuidSchema = z.string().uuid("Invalid identifier.");

export const chatActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("CREATE_DM_ROOM"),
    targetUserId: uuidSchema,
  }),
  z.object({
    action: z.literal("CREATE_GROUP_ROOM"),
    title: sanitizedText(140, { min: 2, message: "Group title must be at least 2 characters." }),
    memberUserIds: z.array(uuidSchema).min(1).max(100),
  }),
  z.object({
    action: z.literal("SEND_MESSAGE"),
    roomId: uuidSchema,
    body: sanitizedText(2000, {
      min: 1,
      message: "Message cannot be empty.",
      allowNewlines: true,
    }),
  }),
  z.object({
    action: z.literal("DELETE_MESSAGE"),
    messageId: uuidSchema,
  }),
  z.object({
    action: z.literal("MUTE_MEMBER"),
    roomId: uuidSchema,
    targetUserId: uuidSchema,
    durationMinutes: z.number().int().min(1).max(10080).default(30),
  }),
  z.object({
    action: z.literal("UNMUTE_MEMBER"),
    roomId: uuidSchema,
    targetUserId: uuidSchema,
  }),
  z.object({
    action: z.literal("TOGGLE_ROOM_LOCK"),
    roomId: uuidSchema,
    locked: z.boolean(),
  }),
  z.object({
    action: z.literal("REPORT_MESSAGE"),
    messageId: uuidSchema,
    reason: sanitizedText(450, { min: 3, message: "Please provide a short reason." }),
  }),
  z.object({
    action: z.literal("RESOLVE_REPORT"),
    reportId: uuidSchema,
    status: z.enum(["REVIEWED", "DISMISSED"]),
    resolutionNote: sanitizedText(450, { min: 0 }).optional().nullable(),
  }),
  z.object({
    action: z.literal("MARK_ROOM_READ"),
    roomId: uuidSchema,
  }),
]);

export type ChatActionInput = z.infer<typeof chatActionSchema>;

export const videoActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("START_SESSION"),
    roomId: uuidSchema,
    title: sanitizedText(140, { min: 2 }).optional(),
    mode: z.enum(["LECTURE", "INTERACTIVE"]).default("LECTURE"),
    maxPublishers: z.number().int().min(1).max(6).default(6),
  }),
  z.object({
    action: z.literal("JOIN_SESSION"),
    sessionId: uuidSchema,
  }),
  z.object({
    action: z.literal("LEAVE_SESSION"),
    sessionId: uuidSchema,
  }),
  z.object({
    action: z.literal("HEARTBEAT"),
    sessionId: uuidSchema,
  }),
  z.object({
    action: z.literal("SET_HAND_RAISE"),
    sessionId: uuidSchema,
    raised: z.boolean(),
  }),
  z.object({
    action: z.literal("SET_PARTICIPANT_PUBLISH"),
    sessionId: uuidSchema,
    targetUserId: uuidSchema,
    canPublish: z.boolean(),
  }),
  z.object({
    action: z.literal("MUTE_PARTICIPANT"),
    sessionId: uuidSchema,
    targetUserId: uuidSchema,
    muted: z.boolean(),
  }),
  z.object({
    action: z.literal("REMOVE_PARTICIPANT"),
    sessionId: uuidSchema,
    targetUserId: uuidSchema,
  }),
  z.object({
    action: z.literal("SET_SESSION_MODE"),
    sessionId: uuidSchema,
    mode: z.enum(["LECTURE", "INTERACTIVE"]),
  }),
  z.object({
    action: z.literal("LOCK_SESSION"),
    sessionId: uuidSchema,
    locked: z.boolean(),
  }),
  z.object({
    action: z.literal("END_SESSION"),
    sessionId: uuidSchema,
  }),
  z.object({
    action: z.literal("SEND_SIGNAL"),
    sessionId: uuidSchema,
    toUserId: uuidSchema,
    type: z.enum(["OFFER", "ANSWER", "ICE", "HOST_CONTROL"]),
    payload: z.record(z.string(), z.unknown()),
  }),
]);

export type VideoActionInput = z.infer<typeof videoActionSchema>;
