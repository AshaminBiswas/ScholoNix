import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID } from "node:crypto";
import type {
  CommsCallLogDTO,
  CommsCallScope,
  CommsCallStatus,
  CommsCallType,
  CommsConversationDTO,
  CommsConversationType,
  CommsMessageDTO,
  CommsMessageType,
  CommsParticipantDTO,
  CommsReactionSummary,
  CommsRoomSubtype,
  TenantCommsSettingsDTO,
} from "@scholonix/comms-contracts";
import { Prisma } from "@prisma/client";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import { communicationHubRepository } from "@/server/school/communication-hub-repository";

function toCommsAttachmentSummary(att: {
  id: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  storageProvider: string;
  storageKey: string;
}) {
  return {
    id: att.id,
    fileName: att.fileName,
    mimeType: att.mimeType,
    fileSizeBytes: Number(att.fileSizeBytes ?? 0),
    storageProvider: att.storageProvider,
    downloadUrl: `/api/school/communication-hub/asset?key=${encodeURIComponent(att.storageKey)}&provider=${encodeURIComponent(att.storageProvider)}&download=1`,
  };
}

async function resolveMemoryAttachment(schoolId: string, attachmentId: string | null | undefined) {
  if (!attachmentId) return null;
  const att = await communicationHubRepository.findAttachmentById(schoolId, attachmentId);
  return att ? toCommsAttachmentSummary(att) : null;
}

function shouldUseMemoryStore(): boolean {
  return process.env.NODE_ENV === "test" || !hasConfiguredDatabaseUrl();
}

async function withTenantTx<T>(
  schoolId: string,
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
    return fn(tx);
  });
}

function getPushEncryptionKey(): Buffer {
  const secret =
    process.env.SOCKET_TOKEN_SECRET?.trim() ||
    process.env.AUTH_SECRET?.trim() ||
    "dev-only-push-key-rotate-in-production";
  return createHash("sha256").update(`scholonix-push:${secret}`).digest();
}

export function hashPushToken(token: string): string {
  return createHash("sha256").update(token.trim()).digest("hex");
}

export function encryptPushToken(token: string): string {
  const key = getPushEncryptionKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const enc = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64")}:${tag.toString("base64")}:${enc.toString("base64")}`;
}

export function decryptPushToken(ciphertext: string): string | null {
  try {
    const [ivB64, tagB64, dataB64] = ciphertext.split(":");
    if (!ivB64 || !tagB64 || !dataB64) return null;
    const decipher = createDecipheriv(
      "aes-256-gcm",
      getPushEncryptionKey(),
      Buffer.from(ivB64, "base64"),
    );
    decipher.setAuthTag(Buffer.from(tagB64, "base64"));
    return Buffer.concat([
      decipher.update(Buffer.from(dataB64, "base64")),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    return null;
  }
}

export function defaultTenantSettings(schoolId: string): TenantCommsSettingsDTO {
  return {
    schoolId,
    chatEnabled: true,
    audioCallsEnabled: true,
    videoCallsEnabled: true,
    screenShareEnabled: true,
    voiceNotesEnabled: true,
    groupCallsEnabled: true,
    studentDmEnabled: false,
    studentCallingPolicy: "DISABLED",
    parentDriverChatMode: "ACTIVE_TRIP_ONLY",
    maxParticipantsPerCall: 6,
    maxDailyCallMinutes: 600,
    maxAttachmentMb: 100,
    messageRetentionDays: 365,
    quietHoursStart: "21:30",
    quietHoursEnd: "06:30",
    quietHoursTz: "Asia/Kolkata",
    profanityFilterEnabled: false,
    rtcProvider: "REALTIMEKIT",
    hidePushMessagePreview: true,
    updatedAt: new Date().toISOString(),
  };
}

interface MemRoom {
  id: string;
  schoolId: string;
  type: CommsConversationType;
  roomSubtype: CommsRoomSubtype | null;
  title: string;
  description: string | null;
  avatarUrl: string | null;
  classId: string | null;
  sectionId: string | null;
  branchId: string | null;
  tripId: string | null;
  routeId: string | null;
  dmPairKey: string | null;
  studentDmPolicy: boolean;
  broadcastOnly: boolean;
  isLocked: boolean;
  lastMessageAt: string | null;
  lastMessagePreview: string | null;
  archivedAt: string | null;
  createdByUserId: string | null;
  createdAt: string;
  updatedAt: string;
}

interface MemMember {
  id: string;
  schoolId: string;
  roomId: string;
  userId: string;
  userName: string;
  role: string;
  memberRoleInRoom: "OWNER" | "MODERATOR" | "MEMBER" | "OBSERVER";
  mutedUntil: string | null;
  notificationsMuted: boolean;
  lastDeliveredAt: string | null;
  lastReadAt: string | null;
  unreadCount: number;
  createdAt: string;
  updatedAt: string;
}

interface MemMessage {
  id: string;
  schoolId: string;
  roomId: string;
  senderId: string;
  senderName: string;
  senderRole: string;
  messageType: CommsMessageType;
  body: string;
  clientTempId: string | null;
  replyToMessageId: string | null;
  replyToSnippet: string | null;
  attachmentId: string | null;
  metadataJson: Record<string, unknown> | null;
  editedAt: string | null;
  deletedAt: string | null;
  deletedByUserId: string | null;
  createdAt: string;
  updatedAt: string;
}

interface MemReaction {
  id: string;
  schoolId: string;
  roomId: string;
  messageId: string;
  userId: string;
  emoji: string;
  createdAt: string;
}

interface MemReceipt {
  id: string;
  schoolId: string;
  roomId: string;
  messageId: string;
  userId: string;
  status: "DELIVERED" | "READ";
  deliveredAt: string | null;
  readAt: string | null;
}

interface MemPushToken {
  id: string;
  schoolId: string;
  userId: string;
  platform: "EXPO_IOS" | "EXPO_ANDROID" | "FCM_WEB" | "WEB_PUSH";
  tokenHash: string;
  tokenCiphertext: string;
  endpoint: string | null;
  p256dh: string | null;
  authSecret: string | null;
  deviceLabel: string | null;
  isActive: boolean;
  lastSeenAt: string;
}

interface MemSchoolStore {
  rooms: MemRoom[];
  members: MemMember[];
  messages: MemMessage[];
  reactions: MemReaction[];
  receipts: MemReceipt[];
  callLogs: CommsCallLogDTO[];
  settings: TenantCommsSettingsDTO;
  pushTokens: MemPushToken[];
}

const globalForCommsMem = globalThis as unknown as {
  __scholonixCommsMem?: Record<string, MemSchoolStore>;
};

function getMem(schoolId: string): MemSchoolStore {
  if (!globalForCommsMem.__scholonixCommsMem) {
    globalForCommsMem.__scholonixCommsMem = {};
  }
  if (!globalForCommsMem.__scholonixCommsMem[schoolId]) {
    globalForCommsMem.__scholonixCommsMem[schoolId] = {
      rooms: [],
      members: [],
      messages: [],
      reactions: [],
      receipts: [],
      callLogs: [],
      settings: defaultTenantSettings(schoolId),
      pushTokens: [],
    };
  }
  return globalForCommsMem.__scholonixCommsMem[schoolId]!;
}

export function resetCommsMemoryStoreForTests(): void {
  globalForCommsMem.__scholonixCommsMem = {};
}

function buildReactionsSummary(
  reactions: Array<{ userId: string; emoji: string }>,
  viewerUserId: string,
): CommsReactionSummary[] {
  const map = new Map<string, string[]>();
  for (const r of reactions) {
    const arr = map.get(r.emoji) ?? [];
    arr.push(r.userId);
    map.set(r.emoji, arr);
  }
  return Array.from(map.entries()).map(([emoji, userIds]) => ({
    emoji,
    count: userIds.length,
    reactedByMe: userIds.includes(viewerUserId),
    userIds,
  }));
}

function computeReceiptStatus(
  senderId: string,
  receipts: Array<{ userId: string; status: string }>,
): { status: "SENT" | "DELIVERED" | "READ"; deliveredCount: number; readCount: number } {
  const others = receipts.filter((r) => r.userId !== senderId);
  const readCount = others.filter((r) => r.status === "READ").length;
  const deliveredCount = others.length;
  if (readCount > 0) return { status: "READ", deliveredCount, readCount };
  if (deliveredCount > 0) return { status: "DELIVERED", deliveredCount, readCount };
  return { status: "SENT", deliveredCount: 0, readCount: 0 };
}

function mapSettingsRow(
  schoolId: string,
  row: {
    schoolId: string;
    chatEnabled: boolean;
    audioCallsEnabled: boolean;
    videoCallsEnabled: boolean;
    screenShareEnabled: boolean;
    voiceNotesEnabled: boolean;
    groupCallsEnabled: boolean;
    studentDmEnabled: boolean;
    studentCallingPolicy: string;
    parentDriverChatMode: string;
    maxParticipantsPerCall: number;
    maxDailyCallMinutes: number;
    maxAttachmentMb: number;
    messageRetentionDays: number;
    quietHoursStart: string | null;
    quietHoursEnd: string | null;
    quietHoursTz: string;
    profanityFilterEnabled: boolean;
    rtcProvider: string;
    hidePushMessagePreview: boolean;
    updatedAt: Date;
  } | null,
): TenantCommsSettingsDTO {
  if (!row) return defaultTenantSettings(schoolId);
  return {
    schoolId: row.schoolId,
    chatEnabled: Boolean(row.chatEnabled),
    audioCallsEnabled: Boolean(row.audioCallsEnabled),
    videoCallsEnabled: Boolean(row.videoCallsEnabled),
    screenShareEnabled: Boolean(row.screenShareEnabled),
    voiceNotesEnabled: Boolean(row.voiceNotesEnabled),
    groupCallsEnabled: Boolean(row.groupCallsEnabled),
    studentDmEnabled: Boolean(row.studentDmEnabled),
    studentCallingPolicy: row.studentCallingPolicy as TenantCommsSettingsDTO["studentCallingPolicy"],
    parentDriverChatMode: row.parentDriverChatMode as TenantCommsSettingsDTO["parentDriverChatMode"],
    maxParticipantsPerCall: Number(row.maxParticipantsPerCall ?? 6),
    maxDailyCallMinutes: Number(row.maxDailyCallMinutes ?? 600),
    maxAttachmentMb: Number(row.maxAttachmentMb ?? 10),
    messageRetentionDays: Number(row.messageRetentionDays ?? 365),
    quietHoursStart: row.quietHoursStart ?? null,
    quietHoursEnd: row.quietHoursEnd ?? null,
    quietHoursTz: row.quietHoursTz || "Asia/Kolkata",
    profanityFilterEnabled: Boolean(row.profanityFilterEnabled),
    rtcProvider: (row.rtcProvider || "REALTIMEKIT") as TenantCommsSettingsDTO["rtcProvider"],
    hidePushMessagePreview: Boolean(row.hidePushMessagePreview),
    updatedAt: new Date(row.updatedAt).toISOString(),
  };
}

function mapCallLogRow(row: {
  id: string;
  schoolId: string;
  roomId: string;
  room?: { title: string } | null;
  videoSessionId: string | null;
  callerUserId: string;
  callerName: string;
  callerRole: string;
  calleeUserIds: Prisma.JsonValue;
  callType: string;
  scope: string;
  tripId: string | null;
  status: string;
  startedAt: Date;
  answeredAt: Date | null;
  endedAt: Date | null;
  durationSeconds: number;
  endReason: string | null;
  qualityMetrics: Prisma.JsonValue | null;
}): CommsCallLogDTO {
  return {
    id: row.id,
    schoolId: row.schoolId,
    roomId: row.roomId,
    roomTitle: row.room?.title ?? null,
    videoSessionId: row.videoSessionId ?? null,
    callerUserId: row.callerUserId,
    callerName: row.callerName,
    callerRole: row.callerRole,
    calleeUserIds: Array.isArray(row.calleeUserIds) ? row.calleeUserIds.map(String) : [],
    callType: row.callType as CommsCallType,
    scope: row.scope as CommsCallScope,
    tripId: row.tripId ?? null,
    status: row.status as CommsCallStatus,
    startedAt: new Date(row.startedAt).toISOString(),
    answeredAt: row.answeredAt ? new Date(row.answeredAt).toISOString() : null,
    endedAt: row.endedAt ? new Date(row.endedAt).toISOString() : null,
    durationSeconds: Number(row.durationSeconds ?? 0),
    endReason: row.endReason ?? null,
    qualityMetrics:
      row.qualityMetrics && typeof row.qualityMetrics === "object" && !Array.isArray(row.qualityMetrics)
        ? (row.qualityMetrics as Record<string, unknown>)
        : null,
  };
}

export const commsRepository = {
  async getSettings(schoolId: string): Promise<TenantCommsSettingsDTO> {
    if (shouldUseMemoryStore()) {
      return { ...getMem(schoolId).settings };
    }
    return withTenantTx(schoolId, async (tx) => {
      const row = await tx.tenantCommsSettings.findUnique({ where: { schoolId } });
      return mapSettingsRow(schoolId, row);
    });
  },

  async upsertSettings(
    schoolId: string,
    patch: Partial<TenantCommsSettingsDTO>,
    updatedByUserId: string,
  ): Promise<TenantCommsSettingsDTO> {
    if (shouldUseMemoryStore()) {
      const store = getMem(schoolId);
      store.settings = {
        ...store.settings,
        ...patch,
        schoolId,
        updatedAt: new Date().toISOString(),
      };
      return { ...store.settings };
    }
    return withTenantTx(schoolId, async (tx) => {
      const { schoolId: _s, updatedAt: _u, ...safePatch } = patch;
      void _s;
      void _u;
      const row = await tx.tenantCommsSettings.upsert({
        where: { schoolId },
        update: { ...safePatch, updatedByUserId },
        create: { schoolId, ...safePatch, updatedByUserId },
      });
      return mapSettingsRow(schoolId, row);
    });
  },

  async listConversationsForUser(
    schoolId: string,
    userId: string,
    opts?: { includeArchived?: boolean; includeAllForAdmin?: boolean },
  ): Promise<{
    rooms: Array<
      Omit<
        CommsConversationDTO,
        "canPost" | "canModerate" | "canAudioCall" | "canVideoCall" | "otherParticipant"
      >
    >;
    membersByRoom: Record<string, CommsParticipantDTO[]>;
  }> {
    if (shouldUseMemoryStore()) {
      const store = getMem(schoolId);
      const userRoomIds = new Set(
        store.members.filter((m) => m.userId === userId).map((m) => m.roomId),
      );
      const filtered = store.rooms
        .filter((r) => {
          if (!opts?.includeArchived && r.archivedAt) return false;
          if (opts?.includeAllForAdmin) return true;
          return userRoomIds.has(r.id);
        })
        .sort((a, b) =>
          (b.lastMessageAt ?? b.updatedAt).localeCompare(a.lastMessageAt ?? a.updatedAt),
        );

      const membersByRoom: Record<string, CommsParticipantDTO[]> = {};
      const rooms = filtered.map((r) => {
        const mems = store.members.filter((m) => m.roomId === r.id);
        membersByRoom[r.id] = mems.map((m) => ({
          userId: m.userId,
          userName: m.userName,
          role: m.role,
          memberRoleInRoom: m.memberRoleInRoom,
          isMutedByHost: Boolean(m.mutedUntil && new Date(m.mutedUntil) > new Date()),
          mutedUntil: m.mutedUntil,
          notificationsMuted: m.notificationsMuted,
          lastDeliveredAt: m.lastDeliveredAt,
          lastReadAt: m.lastReadAt,
          presence: "offline",
          lastSeenAt: null,
        }));
        const mine = mems.find((m) => m.userId === userId);
        return {
          id: r.id,
          schoolId: r.schoolId,
          type: r.type,
          subtype: r.roomSubtype,
          title: r.title,
          description: r.description,
          avatarUrl: r.avatarUrl,
          classId: r.classId,
          sectionId: r.sectionId,
          branchId: r.branchId,
          tripId: r.tripId,
          routeId: r.routeId,
          broadcastOnly: r.broadcastOnly,
          isLocked: r.isLocked,
          archivedAt: r.archivedAt,
          memberCount: mems.length,
          unreadCount: mine?.unreadCount ?? 0,
          isMutedByMe: Boolean(
            mine?.notificationsMuted ||
              (mine?.mutedUntil && new Date(mine.mutedUntil) > new Date()),
          ),
          lastMessageAt: r.lastMessageAt,
          lastMessagePreview: r.lastMessagePreview,
          updatedAt: r.updatedAt,
        };
      });
      return { rooms, membersByRoom };
    }

    return withTenantTx(schoolId, async (tx) => {
      const dbRooms = await tx.chatRoom.findMany({
        where: {
          schoolId,
          ...(opts?.includeArchived ? {} : { archivedAt: null }),
          ...(opts?.includeAllForAdmin
            ? {}
            : { members: { some: { schoolId, userId } } }),
        },
        include: { members: true },
        orderBy: [{ lastMessageAt: "desc" }, { updatedAt: "desc" }],
        take: 200,
      });

      const membersByRoom: Record<string, CommsParticipantDTO[]> = {};
      const rooms = dbRooms.map((r) => {
        const mems = r.members ?? [];
        membersByRoom[r.id] = mems.map((m) => ({
          userId: m.userId,
          userName: m.userName,
          role: m.role,
          memberRoleInRoom: (m.memberRoleInRoom || "MEMBER") as MemMember["memberRoleInRoom"],
          isMutedByHost: Boolean(m.mutedUntil && new Date(m.mutedUntil) > new Date()),
          mutedUntil: m.mutedUntil ? new Date(m.mutedUntil).toISOString() : null,
          notificationsMuted: Boolean(m.notificationsMuted),
          lastDeliveredAt: m.lastDeliveredAt ? new Date(m.lastDeliveredAt).toISOString() : null,
          lastReadAt: m.lastReadAt ? new Date(m.lastReadAt).toISOString() : null,
          presence: "offline",
          lastSeenAt: null,
        }));
        const mine = mems.find((m) => m.userId === userId);
        return {
          id: r.id,
          schoolId: r.schoolId,
          type: r.type as CommsConversationType,
          subtype: (r.roomSubtype as CommsRoomSubtype | null) ?? null,
          title: r.title,
          description: r.description ?? null,
          avatarUrl: r.avatarUrl ?? null,
          classId: r.classId ?? null,
          sectionId: r.sectionId ?? null,
          branchId: r.branchId ?? null,
          tripId: r.tripId ?? null,
          routeId: r.routeId ?? null,
          broadcastOnly: Boolean(r.broadcastOnly),
          isLocked: Boolean(r.isLocked),
          archivedAt: r.archivedAt ? new Date(r.archivedAt).toISOString() : null,
          memberCount: mems.length,
          unreadCount: Number(mine?.unreadCount ?? 0),
          isMutedByMe: Boolean(
            mine?.notificationsMuted ||
              (mine?.mutedUntil && new Date(mine.mutedUntil) > new Date()),
          ),
          lastMessageAt: r.lastMessageAt ? new Date(r.lastMessageAt).toISOString() : null,
          lastMessagePreview: r.lastMessagePreview ?? null,
          updatedAt: new Date(r.updatedAt).toISOString(),
        };
      });
      return { rooms, membersByRoom };
    });
  },

  async findRoomWithMembers(
    schoolId: string,
    roomId: string,
  ): Promise<{ room: MemRoom; members: MemMember[] } | null> {
    if (shouldUseMemoryStore()) {
      const store = getMem(schoolId);
      const room = store.rooms.find((r) => r.id === roomId);
      if (!room) return null;
      const members = store.members.filter((m) => m.roomId === roomId);
      return { room, members };
    }
    return withTenantTx(schoolId, async (tx) => {
      const room = await tx.chatRoom.findFirst({
        where: { id: roomId, schoolId },
        include: { members: true },
      });
      if (!room) return null;
      return {
        room: {
          id: room.id,
          schoolId: room.schoolId,
          type: room.type as CommsConversationType,
          roomSubtype: (room.roomSubtype as CommsRoomSubtype | null) ?? null,
          title: room.title,
          description: room.description ?? null,
          avatarUrl: room.avatarUrl ?? null,
          classId: room.classId ?? null,
          sectionId: room.sectionId ?? null,
          branchId: room.branchId ?? null,
          tripId: room.tripId ?? null,
          routeId: room.routeId ?? null,
          dmPairKey: room.dmPairKey ?? null,
          studentDmPolicy: Boolean(room.studentDmPolicy),
          broadcastOnly: Boolean(room.broadcastOnly),
          isLocked: Boolean(room.isLocked),
          lastMessageAt: room.lastMessageAt ? new Date(room.lastMessageAt).toISOString() : null,
          lastMessagePreview: room.lastMessagePreview ?? null,
          archivedAt: room.archivedAt ? new Date(room.archivedAt).toISOString() : null,
          createdByUserId: room.createdByUserId ?? null,
          createdAt: new Date(room.createdAt).toISOString(),
          updatedAt: new Date(room.updatedAt).toISOString(),
        },
        members: (room.members ?? []).map((m) => ({
          id: m.id,
          schoolId: m.schoolId,
          roomId: m.roomId,
          userId: m.userId,
          userName: m.userName,
          role: m.role,
          memberRoleInRoom: (m.memberRoleInRoom || "MEMBER") as MemMember["memberRoleInRoom"],
          mutedUntil: m.mutedUntil ? new Date(m.mutedUntil).toISOString() : null,
          notificationsMuted: Boolean(m.notificationsMuted),
          lastDeliveredAt: m.lastDeliveredAt ? new Date(m.lastDeliveredAt).toISOString() : null,
          lastReadAt: m.lastReadAt ? new Date(m.lastReadAt).toISOString() : null,
          unreadCount: Number(m.unreadCount ?? 0),
          createdAt: new Date(m.createdAt).toISOString(),
          updatedAt: new Date(m.updatedAt).toISOString(),
        })),
      };
    });
  },

  async findOrCreateRoom(
    schoolId: string,
    input: {
      type: CommsConversationType;
      subtype?: CommsRoomSubtype | null;
      title: string;
      description?: string | null;
      dmPairKey?: string | null;
      tripId?: string | null;
      routeId?: string | null;
      broadcastOnly?: boolean;
      createdByUserId: string;
      members: Array<{
        userId: string;
        userName: string;
        role: string;
        memberRoleInRoom?: "OWNER" | "MODERATOR" | "MEMBER" | "OBSERVER";
      }>;
    },
  ): Promise<{ roomId: string; created: boolean }> {
    const now = new Date().toISOString();
    if (shouldUseMemoryStore()) {
      const store = getMem(schoolId);
      if (input.dmPairKey) {
        const existing = store.rooms.find((r) => r.dmPairKey === input.dmPairKey);
        if (existing) {
          if (existing.archivedAt) {
            existing.archivedAt = null;
            if (!input.tripId) existing.isLocked = false;
          }
          for (const m of input.members) {
            const existsMem = store.members.find(
              (item) => item.roomId === existing.id && item.userId === m.userId,
            );
            if (!existsMem) {
              store.members.push({
                id: randomUUID(),
                schoolId,
                roomId: existing.id,
                userId: m.userId,
                userName: m.userName,
                role: m.role,
                memberRoleInRoom: m.memberRoleInRoom ?? "MEMBER",
                mutedUntil: null,
                notificationsMuted: false,
                lastDeliveredAt: null,
                lastReadAt: null,
                unreadCount: 0,
                createdAt: now,
                updatedAt: now,
              });
            }
          }
          return { roomId: existing.id, created: false };
        }
      }
      const roomId = randomUUID();
      store.rooms.push({
        id: roomId,
        schoolId,
        type: input.type,
        roomSubtype: input.subtype ?? null,
        title: input.title,
        description: input.description ?? null,
        avatarUrl: null,
        classId: null,
        sectionId: null,
        branchId: null,
        tripId: input.tripId ?? null,
        routeId: input.routeId ?? null,
        dmPairKey: input.dmPairKey ?? null,
        studentDmPolicy: false,
        broadcastOnly: Boolean(input.broadcastOnly),
        isLocked: false,
        lastMessageAt: now,
        lastMessagePreview: null,
        archivedAt: null,
        createdByUserId: input.createdByUserId,
        createdAt: now,
        updatedAt: now,
      });
      for (const m of input.members) {
        store.members.push({
          id: randomUUID(),
          schoolId,
          roomId,
          userId: m.userId,
          userName: m.userName,
          role: m.role,
          memberRoleInRoom: m.memberRoleInRoom ?? "MEMBER",
          mutedUntil: null,
          notificationsMuted: false,
          lastDeliveredAt: null,
          lastReadAt: null,
          unreadCount: 0,
          createdAt: now,
          updatedAt: now,
        });
      }
      return { roomId, created: true };
    }

    if (input.dmPairKey) {
      const dmPairKey = input.dmPairKey;
      try {
        return await withTenantTx(schoolId, async (tx) => {
          const existing = await tx.chatRoom.findUnique({
            where: { schoolId_dmPairKey: { schoolId, dmPairKey } },
            select: { id: true, archivedAt: true },
          });
          const room = existing
            ? existing.archivedAt
              ? await tx.chatRoom.update({
                  where: { id: existing.id },
                  data: { archivedAt: null, ...(!input.tripId ? { isLocked: false } : {}) },
                  select: { id: true },
                })
              : existing
            : await tx.chatRoom.upsert({
                where: { schoolId_dmPairKey: { schoolId, dmPairKey } },
                update: { archivedAt: null, ...(!input.tripId ? { isLocked: false } : {}) },
                create: {
                  schoolId,
                  type: input.type,
                  roomSubtype: input.subtype ?? null,
                  title: input.title,
                  description: input.description ?? null,
                  dmPairKey,
                  tripId: input.tripId ?? null,
                  routeId: input.routeId ?? null,
                  broadcastOnly: Boolean(input.broadcastOnly),
                  createdByUserId: input.createdByUserId,
                  lastMessageAt: new Date(),
                },
                select: { id: true },
              });

          for (const m of input.members) {
            await tx.chatRoomMember.upsert({
              where: { roomId_userId: { roomId: room.id, userId: m.userId } },
              update: { userName: m.userName, role: m.role },
              create: {
                schoolId,
                roomId: room.id,
                userId: m.userId,
                userName: m.userName,
                role: m.role,
                memberRoleInRoom: m.memberRoleInRoom ?? "MEMBER",
              },
            });
          }
          return { roomId: room.id, created: !existing };
        });
      } catch (err: unknown) {
        // Concurrent double-tap race guard: retry read in a fresh transaction
        const code = (err as { code?: string })?.code;
        if (code === "P2002") {
          return withTenantTx(schoolId, async (tx) => {
            const existing = await tx.chatRoom.findUnique({
              where: { schoolId_dmPairKey: { schoolId, dmPairKey } },
              select: { id: true },
            });
            if (!existing) throw err;
            for (const m of input.members) {
              await tx.chatRoomMember.upsert({
                where: { roomId_userId: { roomId: existing.id, userId: m.userId } },
                update: { userName: m.userName, role: m.role },
                create: {
                  schoolId,
                  roomId: existing.id,
                  userId: m.userId,
                  userName: m.userName,
                  role: m.role,
                  memberRoleInRoom: m.memberRoleInRoom ?? "MEMBER",
                },
              });
            }
            return { roomId: existing.id, created: false };
          });
        }
        throw err;
      }
    }

    return withTenantTx(schoolId, async (tx) => {
      const room = await tx.chatRoom.create({
        data: {
          schoolId,
          type: input.type,
          roomSubtype: input.subtype ?? null,
          title: input.title,
          description: input.description ?? null,
          dmPairKey: null,
          tripId: input.tripId ?? null,
          routeId: input.routeId ?? null,
          broadcastOnly: Boolean(input.broadcastOnly),
          createdByUserId: input.createdByUserId,
          lastMessageAt: new Date(),
        },
      });
      if (input.members.length > 0) {
        await tx.chatRoomMember.createMany({
          data: input.members.map((m) => ({
            schoolId,
            roomId: room.id,
            userId: m.userId,
            userName: m.userName,
            role: m.role,
            memberRoleInRoom: m.memberRoleInRoom ?? "MEMBER",
          })),
          skipDuplicates: true,
        });
      }
      return { roomId: room.id, created: true };
    });
  },

  async patchRoom(
    schoolId: string,
    roomId: string,
    patch: {
      title?: string;
      description?: string | null;
      isLocked?: boolean;
      broadcastOnly?: boolean;
      archivedAt?: Date | null;
    },
  ): Promise<boolean> {
    if (shouldUseMemoryStore()) {
      const r = getMem(schoolId).rooms.find((item) => item.id === roomId);
      if (!r) return false;
      if (patch.title !== undefined) r.title = patch.title;
      if (patch.description !== undefined) r.description = patch.description;
      if (patch.isLocked !== undefined) r.isLocked = patch.isLocked;
      if (patch.broadcastOnly !== undefined) r.broadcastOnly = patch.broadcastOnly;
      if (patch.archivedAt !== undefined) {
        r.archivedAt = patch.archivedAt ? patch.archivedAt.toISOString() : null;
      }
      r.updatedAt = new Date().toISOString();
      return true;
    }
    return withTenantTx(schoolId, async (tx) => {
      const res = await tx.chatRoom.updateMany({ where: { id: roomId, schoolId }, data: patch });
      return res.count > 0;
    });
  },

  async patchMemberPrefs(
    schoolId: string,
    roomId: string,
    userId: string,
    patch: { notificationsMuted?: boolean; mutedUntil?: Date | null; markUnread?: boolean },
  ): Promise<boolean> {
    if (shouldUseMemoryStore()) {
      const m = getMem(schoolId).members.find(
        (item) => item.roomId === roomId && item.userId === userId,
      );
      if (!m) return false;
      if (patch.notificationsMuted !== undefined) m.notificationsMuted = patch.notificationsMuted;
      if (patch.mutedUntil !== undefined) {
        m.mutedUntil = patch.mutedUntil ? patch.mutedUntil.toISOString() : null;
      }
      if (patch.markUnread) {
        m.unreadCount = Math.max(1, m.unreadCount);
      }
      m.updatedAt = new Date().toISOString();
      return true;
    }
    return withTenantTx(schoolId, async (tx) => {
      const data: Prisma.ChatRoomMemberUpdateManyMutationInput = {};
      if (patch.notificationsMuted !== undefined) {
        data.notificationsMuted = patch.notificationsMuted;
      }
      if (patch.mutedUntil !== undefined) {
        data.mutedUntil = patch.mutedUntil;
      }
      if (patch.markUnread) {
        data.unreadCount = 1;
      }
      const res = await tx.chatRoomMember.updateMany({
        where: { schoolId, roomId, userId },
        data,
      });
      return res.count > 0;
    });
  },

  async lockRoomsByTripId(schoolId: string, tripId: string): Promise<string[]> {
    if (shouldUseMemoryStore()) {
      const lockedIds: string[] = [];
      for (const r of getMem(schoolId).rooms) {
        if (r.tripId === tripId && !r.isLocked) {
          r.isLocked = true;
          r.updatedAt = new Date().toISOString();
          lockedIds.push(r.id);
        }
      }
      return lockedIds;
    }
    return withTenantTx(schoolId, async (tx) => {
      const rooms = await tx.chatRoom.findMany({
        where: { schoolId, tripId, isLocked: false },
        select: { id: true },
      });
      if (rooms.length === 0) return [];
      const ids = rooms.map((r) => r.id);
      await tx.chatRoom.updateMany({
        where: { schoolId, id: { in: ids } },
        data: { isLocked: true },
      });
      return ids;
    });
  },

  async listMessages(
    schoolId: string,
    roomId: string,
    viewerUserId: string,
    opts?: { limit?: number; before?: string | null; after?: string | null },
  ): Promise<{ messages: CommsMessageDTO[]; nextCursor: string | null }> {
    const limit = Math.min(100, Math.max(1, opts?.limit ?? 40));
    if (shouldUseMemoryStore()) {
      const store = getMem(schoolId);
      let rows = store.messages.filter((m) => m.roomId === roomId);
      if (opts?.before) {
        rows = rows.filter((m) => m.createdAt < opts.before!);
      }
      if (opts?.after) {
        rows = rows.filter((m) => m.createdAt > opts.after!);
      }
      rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      const hasMore = rows.length > limit;
      const sliced = opts?.after ? rows.slice(0, limit) : rows.slice(Math.max(0, rows.length - limit));
      const nextCursor = hasMore && sliced[0] ? sliced[0].createdAt : null;

      const messages: CommsMessageDTO[] = await Promise.all(
        sliced.map(async (m) => {
          const reacts = store.reactions.filter((r) => r.messageId === m.id);
          const rcpts = store.receipts.filter((r) => r.messageId === m.id);
          const rec = computeReceiptStatus(m.senderId, rcpts);
          const attachment = await resolveMemoryAttachment(schoolId, m.attachmentId);
          return {
            id: m.id,
            roomId: m.roomId,
            schoolId: m.schoolId,
            senderId: m.senderId,
            senderName: m.senderName,
            senderRole: m.senderRole,
            messageType: m.messageType,
            body: m.deletedAt ? "This message was deleted." : m.body,
            clientTempId: m.clientTempId,
            replyToMessageId: m.replyToMessageId,
            replyToSnippet: m.replyToSnippet,
            attachmentId: m.attachmentId,
            attachment,
            metadata: m.metadataJson,
            reactions: buildReactionsSummary(reacts, viewerUserId),
            receiptStatus: rec.status,
            deliveredCount: rec.deliveredCount,
            readCount: rec.readCount,
            editedAt: m.editedAt,
            deletedAt: m.deletedAt,
            createdAt: m.createdAt,
            updatedAt: m.updatedAt,
          };
        }),
      );
      return { messages, nextCursor };
    }

    return withTenantTx(schoolId, async (tx) => {
      const where: Record<string, unknown> = { schoolId, roomId };
      if (opts?.before) {
        where.createdAt = { lt: new Date(opts.before) };
      } else if (opts?.after) {
        where.createdAt = { gt: new Date(opts.after) };
      }
      const rows = await tx.chatMessage.findMany({
        where,
        include: { reactions: true, receipts: true },
        orderBy: { createdAt: opts?.after ? "asc" : "desc" },
        take: limit + 1,
      });
      const hasMore = rows.length > limit;
      const trimmed = hasMore ? rows.slice(0, limit) : rows;
      const ordered = opts?.after ? trimmed : trimmed.reverse();

      const attachmentIds = ordered
        .map((r) => r.attachmentId)
        .filter((id): id is string => typeof id === "string" && id.length > 0);
      const attachments =
        attachmentIds.length > 0
          ? await tx.communicationAttachment.findMany({
              where: { schoolId, id: { in: attachmentIds } },
            })
          : [];
      const attMap = new Map(attachments.map((a) => [a.id, a]));

      const messages: CommsMessageDTO[] = ordered.map((m) => {
        const rec = computeReceiptStatus(m.senderId, m.receipts ?? []);
        const att = m.attachmentId ? attMap.get(m.attachmentId) : null;
        return {
          id: m.id,
          roomId: m.roomId,
          schoolId: m.schoolId,
          senderId: m.senderId,
          senderName: m.senderName,
          senderRole: m.senderRole,
          messageType: (m.messageType || "TEXT") as CommsMessageType,
          body: m.deletedAt ? "This message was deleted." : m.body,
          clientTempId: m.clientTempId ?? null,
          replyToMessageId: m.replyToMessageId ?? null,
          replyToSnippet: null,
          attachmentId: m.attachmentId ?? null,
          attachment: att
            ? {
                id: att.id,
                fileName: att.fileName,
                mimeType: att.mimeType,
                fileSizeBytes: Number(att.fileSizeBytes ?? 0),
                storageProvider: att.storageProvider,
                downloadUrl: `/api/school/communication-hub/asset?key=${encodeURIComponent(att.storageKey)}&provider=${encodeURIComponent(att.storageProvider)}&download=1`,
              }
            : null,
          metadata:
            m.metadataJson && typeof m.metadataJson === "object" && !Array.isArray(m.metadataJson)
              ? (m.metadataJson as Record<string, unknown>)
              : null,
          reactions: buildReactionsSummary(m.reactions ?? [], viewerUserId),
          receiptStatus: rec.status,
          deliveredCount: rec.deliveredCount,
          readCount: rec.readCount,
          editedAt: m.editedAt ? new Date(m.editedAt).toISOString() : null,
          deletedAt: m.deletedAt ? new Date(m.deletedAt).toISOString() : null,
          createdAt: new Date(m.createdAt).toISOString(),
          updatedAt: new Date(m.updatedAt).toISOString(),
        };
      });
      const nextCursor = hasMore && messages[0] ? messages[0].createdAt : null;
      return { messages, nextCursor };
    });
  },

  async createMessageIdempotent(
    schoolId: string,
    input: {
      roomId: string;
      senderId: string;
      senderName: string;
      senderRole: string;
      messageType: CommsMessageType;
      body: string;
      clientTempId?: string;
      replyToMessageId?: string | null;
      replyToSnippet?: string | null;
      attachmentId?: string | null;
      metadata?: Record<string, unknown> | null;
    },
  ): Promise<{ message: CommsMessageDTO; duplicate: boolean }> {
    const now = new Date().toISOString();
    const preview =
      input.messageType === "AUDIO"
        ? "Voice note"
        : input.messageType === "IMAGE"
          ? "Photo"
          : input.messageType === "PDF"
            ? "PDF document"
            : input.messageType === "DOC"
              ? "Document"
              : input.body.slice(0, 120);

    if (shouldUseMemoryStore()) {
      const store = getMem(schoolId);
      if (input.clientTempId) {
        const existing = store.messages.find(
          (m) => m.senderId === input.senderId && m.clientTempId === input.clientTempId,
        );
        if (existing) {
          const attachment = await resolveMemoryAttachment(schoolId, existing.attachmentId);
          return {
            duplicate: true,
            message: {
              id: existing.id,
              roomId: existing.roomId,
              schoolId: existing.schoolId,
              senderId: existing.senderId,
              senderName: existing.senderName,
              senderRole: existing.senderRole,
              messageType: existing.messageType,
              body: existing.body,
              clientTempId: existing.clientTempId,
              replyToMessageId: existing.replyToMessageId,
              replyToSnippet: existing.replyToSnippet,
              attachmentId: existing.attachmentId,
              attachment,
              metadata: existing.metadataJson,
              reactions: [],
              receiptStatus: "SENT",
              deliveredCount: 0,
              readCount: 0,
              editedAt: existing.editedAt,
              deletedAt: existing.deletedAt,
              createdAt: existing.createdAt,
              updatedAt: existing.updatedAt,
            },
          };
        }
      }
      const created: MemMessage = {
        id: randomUUID(),
        schoolId,
        roomId: input.roomId,
        senderId: input.senderId,
        senderName: input.senderName,
        senderRole: input.senderRole,
        messageType: input.messageType,
        body: input.body,
        clientTempId: input.clientTempId ?? null,
        replyToMessageId: input.replyToMessageId ?? null,
        replyToSnippet: input.replyToSnippet ?? null,
        attachmentId: input.attachmentId ?? null,
        metadataJson: input.metadata ?? null,
        editedAt: null,
        deletedAt: null,
        deletedByUserId: null,
        createdAt: now,
        updatedAt: now,
      };
      store.messages.push(created);
      const room = store.rooms.find((r) => r.id === input.roomId);
      if (room) {
        room.lastMessageAt = now;
        room.lastMessagePreview = preview;
        room.updatedAt = now;
      }
      for (const m of store.members) {
        if (m.roomId === input.roomId && m.userId !== input.senderId) {
          m.unreadCount += 1;
        }
      }
      const memAttachment = await resolveMemoryAttachment(schoolId, created.attachmentId);
      return {
        duplicate: false,
        message: {
          id: created.id,
          roomId: created.roomId,
          schoolId: created.schoolId,
          senderId: created.senderId,
          senderName: created.senderName,
          senderRole: created.senderRole,
          messageType: created.messageType,
          body: created.body,
          clientTempId: created.clientTempId,
          replyToMessageId: created.replyToMessageId,
          replyToSnippet: created.replyToSnippet,
          attachmentId: created.attachmentId,
          attachment: memAttachment,
          metadata: created.metadataJson,
          reactions: [],
          receiptStatus: "SENT",
          deliveredCount: 0,
          readCount: 0,
          editedAt: null,
          deletedAt: null,
          createdAt: created.createdAt,
          updatedAt: created.updatedAt,
        },
      };
    }

    return withTenantTx(schoolId, async (tx) => {
      if (input.clientTempId) {
        const existing = await tx.chatMessage.findFirst({
          where: {
            schoolId,
            senderId: input.senderId,
            clientTempId: input.clientTempId,
          },
        });
        if (existing) {
          const existingAtt = existing.attachmentId
            ? await tx.communicationAttachment.findFirst({
                where: { id: existing.attachmentId, schoolId },
              })
            : null;
          return {
            duplicate: true,
            message: {
              id: existing.id,
              roomId: existing.roomId,
              schoolId: existing.schoolId,
              senderId: existing.senderId,
              senderName: existing.senderName,
              senderRole: existing.senderRole,
              messageType: existing.messageType as CommsMessageType,
              body: existing.body,
              clientTempId: existing.clientTempId ?? null,
              replyToMessageId: existing.replyToMessageId ?? null,
              replyToSnippet: null,
              attachmentId: existing.attachmentId ?? null,
              attachment: existingAtt ? toCommsAttachmentSummary(existingAtt) : null,
              metadata:
                existing.metadataJson &&
                typeof existing.metadataJson === "object" &&
                !Array.isArray(existing.metadataJson)
                  ? (existing.metadataJson as Record<string, unknown>)
                  : null,
              reactions: [],
              receiptStatus: "SENT",
              deliveredCount: 0,
              readCount: 0,
              editedAt: existing.editedAt ? new Date(existing.editedAt).toISOString() : null,
              deletedAt: existing.deletedAt ? new Date(existing.deletedAt).toISOString() : null,
              createdAt: new Date(existing.createdAt).toISOString(),
              updatedAt: new Date(existing.updatedAt).toISOString(),
            },
          };
        }
      }

      const row = await tx.chatMessage.create({
        data: {
          schoolId,
          roomId: input.roomId,
          senderId: input.senderId,
          senderName: input.senderName,
          senderRole: input.senderRole,
          messageType: input.messageType,
          body: input.body,
          clientTempId: input.clientTempId ?? null,
          replyToMessageId: input.replyToMessageId ?? null,
          attachmentId: input.attachmentId ?? null,
          metadataJson: input.metadata
            ? (input.metadata as Prisma.InputJsonValue)
            : undefined,
        },
      });

      await tx.chatRoom.updateMany({
        where: { id: input.roomId, schoolId },
        data: { lastMessageAt: row.createdAt, lastMessagePreview: preview },
      });

      await tx.chatRoomMember.updateMany({
        where: { schoolId, roomId: input.roomId, userId: { not: input.senderId } },
        data: { unreadCount: { increment: 1 } },
      });

      const hydratedAtt = input.attachmentId
        ? await tx.communicationAttachment.findFirst({
            where: { id: input.attachmentId, schoolId },
          })
        : null;

      return {
        duplicate: false,
        message: {
          id: row.id,
          roomId: row.roomId,
          schoolId: row.schoolId,
          senderId: row.senderId,
          senderName: row.senderName,
          senderRole: row.senderRole,
          messageType: row.messageType as CommsMessageType,
          body: row.body,
          clientTempId: row.clientTempId ?? null,
          replyToMessageId: row.replyToMessageId ?? null,
          replyToSnippet: input.replyToSnippet ?? null,
          attachmentId: row.attachmentId ?? null,
          attachment: hydratedAtt
            ? {
                id: hydratedAtt.id,
                fileName: hydratedAtt.fileName,
                mimeType: hydratedAtt.mimeType,
                fileSizeBytes: Number(hydratedAtt.fileSizeBytes ?? 0),
                storageProvider: hydratedAtt.storageProvider,
                downloadUrl: `/api/school/communication-hub/asset?key=${encodeURIComponent(hydratedAtt.storageKey)}&provider=${encodeURIComponent(hydratedAtt.storageProvider)}&download=1`,
              }
            : null,
          metadata:
            row.metadataJson &&
            typeof row.metadataJson === "object" &&
            !Array.isArray(row.metadataJson)
              ? (row.metadataJson as Record<string, unknown>)
              : null,
          reactions: [],
          receiptStatus: "SENT",
          deliveredCount: 0,
          readCount: 0,
          editedAt: null,
          deletedAt: null,
          createdAt: new Date(row.createdAt).toISOString(),
          updatedAt: new Date(row.updatedAt).toISOString(),
        },
      };
    });
  },

  async getUserProfilesMap(
    schoolId: string,
    userIds: string[],
  ): Promise<Map<string, { id: string; name: string; role: string; loginId: string | null }>> {
    const out = new Map<string, { id: string; name: string; role: string; loginId: string | null }>();
    const unique = Array.from(new Set(userIds.filter(Boolean)));
    if (unique.length === 0 || shouldUseMemoryStore()) {
      return out;
    }
    const rows = await db.user
      .findMany({
        where: { schoolId, id: { in: unique } },
        select: { id: true, name: true, role: true, loginId: true },
      })
      .catch(() => []);
    for (const r of rows) {
      out.set(r.id, {
        id: r.id,
        name: r.name || "Member",
        role: String(r.role || "MEMBER").toUpperCase(),
        loginId: r.loginId ?? null,
      });
    }
    return out;
  },

  async findMessage(schoolId: string, messageId: string) {
    if (shouldUseMemoryStore()) {
      return getMem(schoolId).messages.find((m) => m.id === messageId) ?? null;
    }
    return withTenantTx(schoolId, async (tx) => {
      return tx.chatMessage.findFirst({ where: { id: messageId, schoolId } });
    });
  },

  async getMessageDto(
    schoolId: string,
    messageId: string,
    viewerUserId: string,
  ): Promise<CommsMessageDTO | null> {
    if (shouldUseMemoryStore()) {
      const store = getMem(schoolId);
      const m = store.messages.find((item) => item.id === messageId);
      if (!m) return null;
      const reacts = store.reactions.filter((r) => r.messageId === m.id);
      const rcpts = store.receipts.filter((r) => r.messageId === m.id);
      const rec = computeReceiptStatus(m.senderId, rcpts);
      const memDtoAtt = await resolveMemoryAttachment(schoolId, m.attachmentId);
      return {
        id: m.id,
        roomId: m.roomId,
        schoolId: m.schoolId,
        senderId: m.senderId,
        senderName: m.senderName,
        senderRole: m.senderRole,
        messageType: m.messageType,
        body: m.deletedAt ? "This message was deleted." : m.body,
        clientTempId: m.clientTempId,
        replyToMessageId: m.replyToMessageId,
        replyToSnippet: m.replyToSnippet,
        attachmentId: m.attachmentId,
        attachment: memDtoAtt,
        metadata: m.metadataJson,
        reactions: buildReactionsSummary(reacts, viewerUserId),
        receiptStatus: rec.status,
        deliveredCount: rec.deliveredCount,
        readCount: rec.readCount,
        editedAt: m.editedAt,
        deletedAt: m.deletedAt,
        createdAt: m.createdAt,
        updatedAt: m.updatedAt,
      };
    }
    return withTenantTx(schoolId, async (tx) => {
      const m = await tx.chatMessage.findFirst({
        where: { id: messageId, schoolId },
        include: { reactions: true, receipts: true },
      });
      if (!m) return null;
      const att = m.attachmentId
        ? await tx.communicationAttachment.findFirst({
            where: { id: m.attachmentId, schoolId },
          })
        : null;
      const rec = computeReceiptStatus(m.senderId, m.receipts ?? []);
      return {
        id: m.id,
        roomId: m.roomId,
        schoolId: m.schoolId,
        senderId: m.senderId,
        senderName: m.senderName,
        senderRole: m.senderRole,
        messageType: (m.messageType || "TEXT") as CommsMessageType,
        body: m.deletedAt ? "This message was deleted." : m.body,
        clientTempId: m.clientTempId ?? null,
        replyToMessageId: m.replyToMessageId ?? null,
        replyToSnippet: null,
        attachmentId: m.attachmentId ?? null,
        attachment: att
          ? {
              id: att.id,
              fileName: att.fileName,
              mimeType: att.mimeType,
              fileSizeBytes: Number(att.fileSizeBytes ?? 0),
              storageProvider: att.storageProvider,
              downloadUrl: `/api/school/communication-hub/asset?key=${encodeURIComponent(att.storageKey)}&provider=${encodeURIComponent(att.storageProvider)}&download=1`,
            }
          : null,
        metadata:
          m.metadataJson && typeof m.metadataJson === "object" && !Array.isArray(m.metadataJson)
            ? (m.metadataJson as Record<string, unknown>)
            : null,
        reactions: buildReactionsSummary(m.reactions ?? [], viewerUserId),
        receiptStatus: rec.status,
        deliveredCount: rec.deliveredCount,
        readCount: rec.readCount,
        editedAt: m.editedAt ? new Date(m.editedAt).toISOString() : null,
        deletedAt: m.deletedAt ? new Date(m.deletedAt).toISOString() : null,
        createdAt: new Date(m.createdAt).toISOString(),
        updatedAt: new Date(m.updatedAt).toISOString(),
      };
    });
  },

  async listActiveUsersByAudienceRoles(
    schoolId: string,
    audienceRoles: string[],
  ): Promise<Array<{ userId: string; userName: string; role: string }>> {
    const targetSet = new Set(audienceRoles.map((r) => r.trim().toUpperCase()));
    const mapRole = (rawRole: string): { normalizedAudience: string; commsRole: string } => {
      const upper = rawRole.trim().toUpperCase();
      if (upper === "PARENT" || upper === "GUARDIAN") {
        return { normalizedAudience: "PARENT", commsRole: "PARENT" };
      }
      if (upper === "TEACHER") {
        return { normalizedAudience: "TEACHER", commsRole: "TEACHER" };
      }
      if (upper === "STUDENT") {
        return { normalizedAudience: "STUDENT", commsRole: "STUDENT" };
      }
      if (upper === "DRIVER") {
        return { normalizedAudience: "DRIVER", commsRole: "DRIVER" };
      }
      if (upper === "SCHOOL_ADMIN" || upper === "ADMIN") {
        return { normalizedAudience: "STAFF", commsRole: "ADMIN" };
      }
      if (upper === "PRINCIPAL" || upper === "VICE_PRINCIPAL") {
        return { normalizedAudience: "STAFF", commsRole: "PRINCIPAL" };
      }
      return { normalizedAudience: "STAFF", commsRole: "STAFF" };
    };

    if (shouldUseMemoryStore()) {
      const seen = new Map<string, { userId: string; userName: string; role: string }>();
      for (const m of getMem(schoolId).members) {
        if (seen.has(m.userId)) continue;
        const { normalizedAudience, commsRole } = mapRole(m.role);
        if (targetSet.has(normalizedAudience)) {
          seen.set(m.userId, { userId: m.userId, userName: m.userName, role: commsRole });
        }
      }
      return Array.from(seen.values());
    }

    const rows = await db.user
      .findMany({
        where: { schoolId, status: "ACTIVE" },
        select: { id: true, name: true, role: true },
        orderBy: { name: "asc" },
        take: 1000,
      })
      .catch(() => []);

    const result: Array<{ userId: string; userName: string; role: string }> = [];
    for (const u of rows) {
      const { normalizedAudience, commsRole } = mapRole(String(u.role || "STAFF"));
      if (targetSet.has(normalizedAudience)) {
        result.push({
          userId: u.id,
          userName: u.name || "Member",
          role: commsRole,
        });
      }
    }
    return result;
  },

  async editMessage(schoolId: string, messageId: string, newBody: string): Promise<boolean> {
    const now = new Date();
    if (shouldUseMemoryStore()) {
      const m = getMem(schoolId).messages.find((item) => item.id === messageId);
      if (!m || m.deletedAt) return false;
      m.body = newBody;
      m.editedAt = now.toISOString();
      m.updatedAt = now.toISOString();
      return true;
    }
    return withTenantTx(schoolId, async (tx) => {
      const res = await tx.chatMessage.updateMany({
        where: { id: messageId, schoolId, deletedAt: null },
        data: { body: newBody, editedAt: now },
      });
      return res.count > 0;
    });
  },

  async removeMemberFromRoom(
    schoolId: string,
    roomId: string,
    userId: string,
  ): Promise<boolean> {
    if (shouldUseMemoryStore()) {
      const store = getMem(schoolId);
      const before = store.members.length;
      store.members = store.members.filter(
        (m) => !(m.roomId === roomId && m.userId === userId),
      );
      return store.members.length < before;
    }
    return withTenantTx(schoolId, async (tx) => {
      const res = await tx.chatRoomMember.deleteMany({
        where: { schoolId, roomId, userId },
      });
      return res.count > 0;
    });
  },

  async clearRoomMessages(
    schoolId: string,
    roomId: string,
    deletedByUserId: string,
  ): Promise<{ clearedCount: number; messageIds: string[] }> {
    const now = new Date();
    if (shouldUseMemoryStore()) {
      const store = getMem(schoolId);
      const messageIds: string[] = [];
      for (const m of store.messages) {
        if (m.roomId === roomId && !m.deletedAt) {
          m.deletedAt = now.toISOString();
          m.deletedByUserId = deletedByUserId;
          m.updatedAt = now.toISOString();
          messageIds.push(m.id);
        }
      }
      const room = store.rooms.find((r) => r.id === roomId);
      if (room) {
        room.lastMessagePreview = "Chat cleared";
        room.updatedAt = now.toISOString();
      }
      return { clearedCount: messageIds.length, messageIds: messageIds.slice(-50) };
    }
    return withTenantTx(schoolId, async (tx) => {
      const recent = await tx.chatMessage.findMany({
        where: { schoolId, roomId, deletedAt: null },
        select: { id: true },
        orderBy: { createdAt: "desc" },
        take: 50,
      });
      const res = await tx.chatMessage.updateMany({
        where: { schoolId, roomId, deletedAt: null },
        data: { deletedAt: now, deletedByUserId },
      });
      await tx.chatRoom.updateMany({
        where: { id: roomId, schoolId },
        data: { lastMessagePreview: "Chat cleared" },
      });
      return {
        clearedCount: res.count,
        messageIds: recent.map((r) => r.id),
      };
    });
  },

  async deleteConversationForEveryone(
    schoolId: string,
    roomId: string,
    deletedByUserId: string,
  ): Promise<{ clearedCount: number }> {
    const now = new Date();
    if (shouldUseMemoryStore()) {
      const store = getMem(schoolId);
      const room = store.rooms.find((r) => r.id === roomId);
      if (!room) return { clearedCount: 0 };
      let clearedCount = 0;
      for (const m of store.messages) {
        if (m.roomId === roomId && !m.deletedAt) {
          m.deletedAt = now.toISOString();
          m.deletedByUserId = deletedByUserId;
          m.updatedAt = now.toISOString();
          clearedCount += 1;
        }
      }
      room.archivedAt = now.toISOString();
      room.isLocked = true;
      room.lastMessagePreview = null;
      room.updatedAt = now.toISOString();
      return { clearedCount };
    }
    return withTenantTx(schoolId, async (tx) => {
      const res = await tx.chatMessage.updateMany({
        where: { schoolId, roomId, deletedAt: null },
        data: { deletedAt: now, deletedByUserId },
      });
      await tx.chatRoom.updateMany({
        where: { id: roomId, schoolId },
        data: { archivedAt: now, isLocked: true, lastMessagePreview: null },
      });
      return { clearedCount: res.count };
    });
  },

  async softDeleteMessage(schoolId: string, messageId: string, deletedByUserId: string): Promise<boolean> {
    const now = new Date();
    if (shouldUseMemoryStore()) {
      const m = getMem(schoolId).messages.find((item) => item.id === messageId);
      if (!m) return false;
      m.deletedAt = now.toISOString();
      m.deletedByUserId = deletedByUserId;
      m.updatedAt = now.toISOString();
      return true;
    }
    return withTenantTx(schoolId, async (tx) => {
      const res = await tx.chatMessage.updateMany({
        where: { id: messageId, schoolId },
        data: { deletedAt: now, deletedByUserId },
      });
      return res.count > 0;
    });
  },

  async toggleReaction(
    schoolId: string,
    roomId: string,
    messageId: string,
    userId: string,
    emoji: string,
  ): Promise<{ added: boolean }> {
    if (shouldUseMemoryStore()) {
      const store = getMem(schoolId);
      const idx = store.reactions.findIndex(
        (r) => r.messageId === messageId && r.userId === userId && r.emoji === emoji,
      );
      if (idx >= 0) {
        store.reactions.splice(idx, 1);
        return { added: false };
      }
      store.reactions.push({
        id: randomUUID(),
        schoolId,
        roomId,
        messageId,
        userId,
        emoji,
        createdAt: new Date().toISOString(),
      });
      return { added: true };
    }
    return withTenantTx(schoolId, async (tx) => {
      const existing = await tx.chatMessageReaction.findFirst({
        where: { schoolId, messageId, userId, emoji },
        select: { id: true },
      });
      if (existing) {
        await tx.chatMessageReaction.delete({ where: { id: existing.id } });
        return { added: false };
      }
      await tx.chatMessageReaction.create({
        data: { schoolId, roomId, messageId, userId, emoji },
      });
      return { added: true };
    });
  },

  async upsertReceipts(
    schoolId: string,
    roomId: string,
    userId: string,
    messageIds: string[],
    status: "DELIVERED" | "READ",
  ): Promise<void> {
    const now = new Date();
    if (shouldUseMemoryStore()) {
      const store = getMem(schoolId);
      for (const messageId of messageIds) {
        const existing = store.receipts.find(
          (r) => r.messageId === messageId && r.userId === userId,
        );
        if (existing) {
          if (status === "READ") {
            existing.status = "READ";
            existing.readAt = now.toISOString();
          }
          if (!existing.deliveredAt) existing.deliveredAt = now.toISOString();
        } else {
          store.receipts.push({
            id: randomUUID(),
            schoolId,
            roomId,
            messageId,
            userId,
            status,
            deliveredAt: now.toISOString(),
            readAt: status === "READ" ? now.toISOString() : null,
          });
        }
      }
      const member = store.members.find((m) => m.roomId === roomId && m.userId === userId);
      if (member) {
        member.lastDeliveredAt = now.toISOString();
        if (status === "READ") {
          member.lastReadAt = now.toISOString();
          member.unreadCount = 0;
        }
      }
      return;
    }

    const uniqueIds = Array.from(new Set(messageIds));
    await withTenantTx(schoolId, async (tx) => {
      if (uniqueIds.length > 0) {
        await tx.chatMessageReceipt.createMany({
          data: uniqueIds.map((messageId) => ({
            schoolId,
            roomId,
            messageId,
            userId,
            status,
            deliveredAt: now,
            readAt: status === "READ" ? now : null,
          })),
          skipDuplicates: true,
        });
        if (status === "READ") {
          await tx.chatMessageReceipt.updateMany({
            where: {
              schoolId,
              roomId,
              userId,
              messageId: { in: uniqueIds },
              status: { not: "READ" },
            },
            data: { status: "READ", readAt: now, deliveredAt: now },
          });
        }
      }
      await tx.chatRoomMember.updateMany({
        where: { schoolId, roomId, userId },
        data:
          status === "READ"
            ? { lastReadAt: now, lastDeliveredAt: now, unreadCount: 0 }
            : { lastDeliveredAt: now },
      });
    });
  },

  async createCallLog(
    schoolId: string,
    input: {
      roomId: string;
      callerUserId: string;
      callerName: string;
      callerRole: string;
      calleeUserIds: string[];
      callType: CommsCallType;
      scope: CommsCallScope;
      tripId?: string | null;
      status?: CommsCallStatus;
    },
  ): Promise<CommsCallLogDTO> {
    const now = new Date().toISOString();
    if (shouldUseMemoryStore()) {
      const log: CommsCallLogDTO = {
        id: randomUUID(),
        schoolId,
        roomId: input.roomId,
        videoSessionId: null,
        callerUserId: input.callerUserId,
        callerName: input.callerName,
        callerRole: input.callerRole,
        calleeUserIds: input.calleeUserIds,
        callType: input.callType,
        scope: input.scope,
        tripId: input.tripId ?? null,
        status: input.status ?? "INITIATED",
        startedAt: now,
        answeredAt: null,
        endedAt: null,
        durationSeconds: 0,
        endReason: null,
        qualityMetrics: null,
      };
      getMem(schoolId).callLogs.unshift(log);
      return log;
    }
    return withTenantTx(schoolId, async (tx) => {
      const row = await tx.callLog.create({
        data: {
          schoolId,
          roomId: input.roomId,
          callerUserId: input.callerUserId,
          callerName: input.callerName,
          callerRole: input.callerRole,
          calleeUserIds: input.calleeUserIds,
          callType: input.callType,
          scope: input.scope,
          tripId: input.tripId ?? null,
          status: input.status ?? "INITIATED",
        },
        include: { room: { select: { title: true } } },
      });
      return mapCallLogRow(row);
    });
  },

  async listCallLogs(
    schoolId: string,
    opts?: { userId?: string; roomId?: string; status?: string; limit?: number },
  ): Promise<CommsCallLogDTO[]> {
    const limit = Math.min(200, Math.max(1, opts?.limit ?? 50));
    if (shouldUseMemoryStore()) {
      return getMem(schoolId)
        .callLogs.filter((c) => {
          if (opts?.roomId && c.roomId !== opts.roomId) return false;
          if (opts?.status && c.status !== opts.status) return false;
          if (opts?.userId) {
            return c.callerUserId === opts.userId || c.calleeUserIds.includes(opts.userId);
          }
          return true;
        })
        .slice(0, limit);
    }
    return withTenantTx(schoolId, async (tx) => {
      const rows = await tx.callLog.findMany({
        where: {
          schoolId,
          ...(opts?.roomId ? { roomId: opts.roomId } : {}),
          ...(opts?.status ? { status: opts.status } : {}),
        },
        include: { room: { select: { title: true } } },
        orderBy: { startedAt: "desc" },
        take: opts?.userId ? Math.min(500, limit * 4) : limit,
      });
      const mapped = rows.map(mapCallLogRow);
      if (opts?.userId) {
        return mapped
          .filter(
            (c: CommsCallLogDTO) =>
              c.callerUserId === opts.userId || c.calleeUserIds.includes(opts.userId!),
          )
          .slice(0, limit);
      }
      return mapped;
    });
  },

  async getCallLogById(schoolId: string, callId: string): Promise<CommsCallLogDTO | null> {
    if (shouldUseMemoryStore()) {
      return getMem(schoolId).callLogs.find((c) => c.id === callId) ?? null;
    }
    return withTenantTx(schoolId, async (tx) => {
      const row = await tx.callLog.findFirst({
        where: { id: callId, schoolId },
        include: { room: { select: { title: true } } },
      });
      return row ? mapCallLogRow(row) : null;
    });
  },

  async endCallLog(
    schoolId: string,
    callId: string,
    endReason = "USER_HANGUP",
  ): Promise<void> {
    const nowIso = new Date().toISOString();
    if (shouldUseMemoryStore()) {
      const found = getMem(schoolId).callLogs.find((c) => c.id === callId);
      if (found && found.status !== "ENDED") {
        found.status = "ENDED";
        found.endedAt = nowIso;
        found.endReason = endReason;
        found.durationSeconds = Math.max(
          0,
          Math.round((Date.now() - Date.parse(found.answeredAt || found.startedAt)) / 1000),
        );
      }
      return;
    }
    await withTenantTx(schoolId, async (tx) => {
      const row = await tx.callLog.findFirst({
        where: { id: callId, schoolId },
        select: { startedAt: true, answeredAt: true, status: true },
      });
      if (!row || row.status === "ENDED") return;
      const baseMs = (row.answeredAt ?? row.startedAt).getTime();
      const durationSeconds = Math.max(0, Math.round((Date.now() - baseMs) / 1000));
      await tx.callLog.updateMany({
        where: { id: callId, schoolId },
        data: {
          status: "ENDED",
          endedAt: new Date(nowIso),
          endReason,
          durationSeconds,
        },
      });
    });
  },

  async getDailyCallMinutesUsed(schoolId: string): Promise<number> {
    const startOfDay = new Date();
    startOfDay.setUTCHours(0, 0, 0, 0);
    if (shouldUseMemoryStore()) {
      const totalSec = getMem(schoolId)
        .callLogs.filter((c) => new Date(c.startedAt) >= startOfDay)
        .reduce((acc, c) => acc + c.durationSeconds, 0);
      return Math.ceil(totalSec / 60);
    }
    return withTenantTx(schoolId, async (tx) => {
      const agg = await tx.callLog.aggregate({
        where: { schoolId, startedAt: { gte: startOfDay } },
        _sum: { durationSeconds: true },
      });
      return Math.ceil(Number(agg._sum.durationSeconds ?? 0) / 60);
    });
  },

  async upsertPushToken(
    schoolId: string,
    userId: string,
    input: {
      platform: "EXPO_IOS" | "EXPO_ANDROID" | "FCM_WEB" | "WEB_PUSH";
      token: string;
      endpoint?: string | null;
      p256dh?: string | null;
      authSecret?: string | null;
      deviceLabel?: string | null;
    },
  ): Promise<{ id: string }> {
    const tokenHash = hashPushToken(input.token);
    const tokenCiphertext = encryptPushToken(input.token);
    if (shouldUseMemoryStore()) {
      const store = getMem(schoolId);
      const existing = store.pushTokens.find((t) => t.tokenHash === tokenHash);
      if (existing) {
        existing.userId = userId;
        existing.isActive = true;
        existing.lastSeenAt = new Date().toISOString();
        return { id: existing.id };
      }
      const id = randomUUID();
      store.pushTokens.push({
        id,
        schoolId,
        userId,
        platform: input.platform,
        tokenHash,
        tokenCiphertext,
        endpoint: input.endpoint ?? null,
        p256dh: input.p256dh ?? null,
        authSecret: input.authSecret ?? null,
        deviceLabel: input.deviceLabel ?? null,
        isActive: true,
        lastSeenAt: new Date().toISOString(),
      });
      return { id };
    }
    return withTenantTx(schoolId, async (tx) => {
      const row = await tx.pushDeviceToken.upsert({
        where: { schoolId_tokenHash: { schoolId, tokenHash } },
        update: {
          userId,
          platform: input.platform,
          tokenCiphertext,
          endpoint: input.endpoint ?? null,
          p256dh: input.p256dh ?? null,
          authSecret: input.authSecret ?? null,
          deviceLabel: input.deviceLabel ?? null,
          isActive: true,
          lastSeenAt: new Date(),
        },
        create: {
          schoolId,
          userId,
          platform: input.platform,
          tokenHash,
          tokenCiphertext,
          endpoint: input.endpoint ?? null,
          p256dh: input.p256dh ?? null,
          authSecret: input.authSecret ?? null,
          deviceLabel: input.deviceLabel ?? null,
          isActive: true,
        },
      });
      return { id: row.id };
    });
  },

  async deactivatePushToken(schoolId: string, userId: string, token: string): Promise<void> {
    const tokenHash = hashPushToken(token);
    if (shouldUseMemoryStore()) {
      const found = getMem(schoolId).pushTokens.find(
        (t) => t.userId === userId && t.tokenHash === tokenHash,
      );
      if (found) found.isActive = false;
      return;
    }
    await withTenantTx(schoolId, async (tx) => {
      await tx.pushDeviceToken.updateMany({
        where: { schoolId, userId, tokenHash },
        data: { isActive: false },
      });
    });
  },

  async listActivePushTokensForUsers(
    schoolId: string,
    userIds: string[],
  ): Promise<
    Record<
      string,
      Array<{
        id: string;
        schoolId: string;
        userId: string;
        platform: "EXPO_IOS" | "EXPO_ANDROID" | "FCM_WEB" | "WEB_PUSH";
        token: string;
        isActive: boolean;
      }>
    >
  > {
    const out: Record<
      string,
      Array<{
        id: string;
        schoolId: string;
        userId: string;
        platform: "EXPO_IOS" | "EXPO_ANDROID" | "FCM_WEB" | "WEB_PUSH";
        token: string;
        isActive: boolean;
      }>
    > = {};
    if (userIds.length === 0) return out;

    const rows = shouldUseMemoryStore()
      ? getMem(schoolId).pushTokens.filter((t) => t.isActive && userIds.includes(t.userId))
      : await withTenantTx(schoolId, async (tx) =>
          tx.pushDeviceToken.findMany({
            where: {
              schoolId,
              userId: { in: userIds },
              isActive: true,
            },
          }),
        );

    for (const r of rows) {
      const token = decryptPushToken(r.tokenCiphertext);
      if (!token) continue;
      const list = out[r.userId] ?? [];
      list.push({
        id: r.id,
        schoolId: r.schoolId,
        userId: r.userId,
        platform: r.platform as "EXPO_IOS" | "EXPO_ANDROID" | "FCM_WEB" | "WEB_PUSH",
        token,
        isActive: r.isActive,
      });
      out[r.userId] = list;
    }
    return out;
  },
};
