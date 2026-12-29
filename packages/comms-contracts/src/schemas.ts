import { z } from "zod";

const uuidOrId = z.string().min(1).max(120);

export const socketJoinRoomSchema = z.object({
  roomId: uuidOrId,
});

export const socketSendMessageSchema = z.object({
  roomId: uuidOrId,
  body: z.string().max(4000).default(""),
  messageType: z
    .enum(["TEXT", "IMAGE", "PDF", "AUDIO", "DOC", "VIDEO", "SYSTEM", "CALL_EVENT"])
    .default("TEXT"),
  clientTempId: z.string().min(4).max(80).optional(),
  replyToMessageId: uuidOrId.optional().nullable(),
  replyToSnippet: z.string().max(240).optional().nullable(),
  attachmentId: uuidOrId.optional().nullable(),
  metadata: z.record(z.string(), z.unknown()).optional().nullable(),
});

export const socketEditMessageSchema = z.object({
  roomId: uuidOrId,
  messageId: uuidOrId,
  body: z.string().min(1).max(4000),
});

export const socketDeleteMessageSchema = z.object({
  roomId: uuidOrId,
  messageId: uuidOrId,
});

export const socketReactionSchema = z.object({
  roomId: uuidOrId,
  messageId: uuidOrId,
  emoji: z.string().min(1).max(16),
});

export const socketTypingSchema = z.object({
  roomId: uuidOrId,
});

export const socketReceiptSchema = z.object({
  roomId: uuidOrId,
  status: z.enum(["DELIVERED", "READ"]),
  messageIds: z.array(uuidOrId).min(1).max(200),
});

export const socketSyncCatchupSchema = z.object({
  rooms: z
    .array(
      z.object({
        roomId: uuidOrId,
        since: z.string().datetime({ offset: true }).optional().nullable(),
      }),
    )
    .max(100),
});

export const socketCallInitiateSchema = z.object({
  roomId: uuidOrId,
  callType: z.enum(["AUDIO", "VIDEO"]),
  targetUserIds: z.array(uuidOrId).min(1).max(200),
  scope: z.enum(["DM", "GROUP", "CLASS", "TRIP", "SUPPORT", "INTERNAL"]).optional(),
  tripId: uuidOrId.optional().nullable(),
});

export const socketCallIdSchema = z.object({
  callId: uuidOrId,
  roomId: uuidOrId.optional(),
  reason: z.string().max(120).optional(),
});

export const socketWebRtcSignalDataSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("ready") }),
  z.object({ type: z.literal("renegotiate") }),
  z.object({
    type: z.literal("offer"),
    sdp: z.string().min(1).max(65_536),
  }),
  z.object({
    type: z.literal("answer"),
    sdp: z.string().min(1).max(65_536),
  }),
  z.object({
    type: z.literal("candidate"),
    candidate: z.string().max(4096),
    sdpMid: z.string().max(128).nullable().optional(),
    sdpMLineIndex: z.number().int().min(0).max(32).nullable().optional(),
    usernameFragment: z.string().max(256).nullable().optional(),
  }),
]);

export const socketCallSignalSchema = z.object({
  callId: uuidOrId,
  roomId: uuidOrId.optional(),
  targetUserId: uuidOrId.optional(),
  signal: socketWebRtcSignalDataSchema,
});

export const socketCallMediaStateSchema = z.object({
  callId: uuidOrId,
  roomId: uuidOrId,
  audioMuted: z.boolean(),
  videoEnabled: z.boolean(),
  screenSharing: z.boolean().default(false),
  speakerOn: z.boolean().optional(),
});

export const socketPresenceSetSchema = z.object({
  status: z.enum(["online", "away"]),
});

export const commsMessageCreateSchema = z.object({
  body: z.string().max(4000).default(""),
  messageType: z
    .enum(["TEXT", "IMAGE", "PDF", "AUDIO", "DOC", "VIDEO", "SYSTEM", "CALL_EVENT"])
    .default("TEXT"),
  clientTempId: z.string().min(4).max(80).optional(),
  replyToMessageId: z.string().uuid().optional().nullable(),
  replyToSnippet: z.string().max(240).optional().nullable(),
  attachmentId: z.string().uuid().optional().nullable(),
  metadata: z.record(z.string(), z.unknown()).optional().nullable(),
});

export const commsConversationCreateSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("DM"),
    targetUserId: z.string().uuid(),
    tripId: z.string().uuid().optional().nullable(),
  }),
  z.object({
    kind: z.literal("GROUP"),
    title: z.string().min(2).max(160),
    description: z.string().max(400).optional().nullable(),
    memberUserIds: z.array(z.string().uuid()).min(1).max(200),
    subtype: z
      .enum(["CLASS_GROUP", "STAFF_GROUP", "ADMIN_DESK", "ANNOUNCEMENT", "BRANCH_INTERNAL"])
      .optional(),
    broadcastOnly: z.boolean().default(false),
  }),
  z.object({
    kind: z.literal("BROADCAST"),
    title: z.string().min(2).max(160),
    description: z.string().max(400).optional().nullable(),
    audienceRoles: z.array(z.enum(["TEACHER", "STAFF", "PARENT", "STUDENT", "DRIVER"])).min(1),
    initialBody: z.string().min(1).max(4000).optional(),
    attachmentId: z.string().uuid().optional().nullable(),
  }),
  z.object({
    kind: z.literal("TRIP"),
    tripId: z.string().uuid(),
    targetParentUserId: z.string().uuid().optional(),
  }),
]);

export const commsConversationPatchSchema = z.object({
  title: z.string().min(2).max(160).optional(),
  description: z.string().max(400).nullable().optional(),
  isLocked: z.boolean().optional(),
  broadcastOnly: z.boolean().optional(),
  archived: z.boolean().optional(),
  notificationsMuted: z.boolean().optional(),
  markUnread: z.boolean().optional(),
  mutedUntil: z.string().datetime({ offset: true }).nullable().optional(),
});

export const commsSettingsPatchSchema = z.object({
  chatEnabled: z.boolean().optional(),
  audioCallsEnabled: z.boolean().optional(),
  videoCallsEnabled: z.boolean().optional(),
  screenShareEnabled: z.boolean().optional(),
  voiceNotesEnabled: z.boolean().optional(),
  groupCallsEnabled: z.boolean().optional(),
  studentDmEnabled: z.boolean().optional(),
  studentCallingPolicy: z.enum(["DISABLED", "TEACHER_ONLY", "CLASS_GROUP"]).optional(),
  parentDriverChatMode: z.enum(["DISABLED", "ACTIVE_TRIP_ONLY", "ASSIGNED_ROUTE"]).optional(),
  maxParticipantsPerCall: z.number().int().min(2).max(50).optional(),
  maxDailyCallMinutes: z.number().int().min(0).max(50000).optional(),
  maxAttachmentMb: z.number().int().min(1).max(100).optional(),
  messageRetentionDays: z.number().int().min(7).max(3650).optional(),
  quietHoursStart: z
    .string()
    .regex(/^\d{2}:\d{2}$/)
    .nullable()
    .optional(),
  quietHoursEnd: z
    .string()
    .regex(/^\d{2}:\d{2}$/)
    .nullable()
    .optional(),
  quietHoursTz: z.string().min(1).max(64).optional(),
  profanityFilterEnabled: z.boolean().optional(),
  rtcProvider: z.enum(["REALTIMEKIT", "WEBRTC", "LIVEKIT", "AGORA"]).optional(),
  hidePushMessagePreview: z.boolean().optional(),
});

export const pushTokenRegisterSchema = z.object({
  platform: z.enum(["EXPO_IOS", "EXPO_ANDROID", "FCM_WEB", "WEB_PUSH"]),
  token: z.string().min(10).max(4096),
  endpoint: z.string().url().max(2048).optional().nullable(),
  p256dh: z.string().max(512).optional().nullable(),
  authSecret: z.string().max(512).optional().nullable(),
  deviceLabel: z.string().max(120).optional().nullable(),
});
