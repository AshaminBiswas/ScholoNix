/* eslint-disable @typescript-eslint/no-explicit-any */
import "server-only";
import { randomUUID } from "crypto";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import type {
  ChatMemberRole,
  ChatMessageRecord,
  ChatReportRecord,
  ChatReportStatus,
  ChatRoomMemberRecord,
  ChatRoomRecord,
  ChatRoomType,
  VideoSessionMode,
  VideoSessionParticipantRecord,
  VideoSessionRecord,
  VideoSignalRecord,
  VideoSignalType,
} from "@/modules/communication/chat-video-types";

interface TenantChatVideoMemoryStore {
  rooms: ChatRoomRecord[];
  members: ChatRoomMemberRecord[];
  messages: ChatMessageRecord[];
  reports: ChatReportRecord[];
  videoSessions: VideoSessionRecord[];
  videoParticipants: VideoSessionParticipantRecord[];
  videoSignals: VideoSignalRecord[];
}

const globalStore = globalThis as unknown as {
  __scholonixChatVideoMemoryStore?: Record<string, TenantChatVideoMemoryStore>;
  __scholonixChatRateLimitStore?: Record<string, number[]>;
};

function getMemoryStore(schoolId: string): TenantChatVideoMemoryStore {
  if (!globalStore.__scholonixChatVideoMemoryStore) {
    globalStore.__scholonixChatVideoMemoryStore = {};
  }
  if (!globalStore.__scholonixChatVideoMemoryStore[schoolId]) {
    globalStore.__scholonixChatVideoMemoryStore[schoolId] = {
      rooms: [],
      members: [],
      messages: [],
      reports: [],
      videoSessions: [],
      videoParticipants: [],
      videoSignals: [],
    };
  }
  return globalStore.__scholonixChatVideoMemoryStore[schoolId];
}

function shouldUseMemoryStore(): boolean {
  return process.env.NODE_ENV === "test" || !hasConfiguredDatabaseUrl();
}

async function withTenantTx<T>(
  schoolId: string,
  fn: (tx: any) => Promise<T>,
): Promise<T> {
  return db.$transaction(async (tx: any) => {
    await tx.$executeRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
    return fn(tx);
  });
}

function toIso(d: Date | string | null | undefined): string {
  if (!d) return new Date().toISOString();
  return d instanceof Date ? d.toISOString() : String(d);
}

function toIsoNullable(d: Date | string | null | undefined): string | null {
  if (!d) return null;
  return d instanceof Date ? d.toISOString() : String(d);
}

function mapRoom(row: any): ChatRoomRecord {
  return {
    id: row.id,
    schoolId: row.schoolId,
    classId: row.classId ?? null,
    sectionId: row.sectionId ?? null,
    type: row.type as ChatRoomType,
    title: row.title,
    dmPairKey: row.dmPairKey ?? null,
    studentDmPolicy: Boolean(row.studentDmPolicy),
    isLocked: Boolean(row.isLocked),
    createdByUserId: row.createdByUserId ?? null,
    createdAt: toIso(row.createdAt),
    updatedAt: toIso(row.updatedAt),
  };
}

function mapMember(row: any): ChatRoomMemberRecord {
  return {
    id: row.id,
    schoolId: row.schoolId,
    roomId: row.roomId,
    userId: row.userId,
    userName: row.userName,
    role: row.role as ChatMemberRole,
    mutedUntil: toIsoNullable(row.mutedUntil),
    lastReadAt: toIsoNullable(row.lastReadAt),
    createdAt: toIso(row.createdAt),
    updatedAt: toIso(row.updatedAt),
  };
}

function mapMessage(row: any): ChatMessageRecord {
  return {
    id: row.id,
    schoolId: row.schoolId,
    roomId: row.roomId,
    senderId: row.senderId,
    senderName: row.senderName,
    senderRole: row.senderRole as ChatMemberRole,
    body: row.body,
    deletedAt: toIsoNullable(row.deletedAt),
    deletedByUserId: row.deletedByUserId ?? null,
    createdAt: toIso(row.createdAt),
    updatedAt: toIso(row.updatedAt),
  };
}

function mapReport(row: any): ChatReportRecord {
  return {
    id: row.id,
    schoolId: row.schoolId,
    roomId: row.roomId,
    roomTitle: row.room?.title,
    messageId: row.messageId,
    messageBody: row.message?.deletedAt ? "[Deleted message]" : row.message?.body,
    messageSenderName: row.message?.senderName,
    reportedByUserId: row.reportedByUserId,
    reportedByName: row.reportedByName,
    reason: row.reason,
    status: row.status as ChatReportStatus,
    reviewedByUserId: row.reviewedByUserId ?? null,
    reviewedAt: toIsoNullable(row.reviewedAt),
    resolutionNote: row.resolutionNote ?? null,
    createdAt: toIso(row.createdAt),
    updatedAt: toIso(row.updatedAt),
  };
}

function mapVideoSession(row: any): VideoSessionRecord {
  return {
    id: row.id,
    schoolId: row.schoolId,
    roomId: row.roomId,
    title: row.title,
    startedByUserId: row.startedByUserId,
    startedByName: row.startedByName,
    mode: row.mode as VideoSessionMode,
    isLocked: Boolean(row.isLocked),
    maxPublishers: Number(row.maxPublishers ?? 6),
    status: row.status,
    startedAt: toIso(row.startedAt),
    endedAt: toIsoNullable(row.endedAt),
    createdAt: toIso(row.createdAt),
    updatedAt: toIso(row.updatedAt),
  };
}

function mapVideoParticipant(row: any): VideoSessionParticipantRecord {
  return {
    id: row.id,
    schoolId: row.schoolId,
    sessionId: row.sessionId,
    userId: row.userId,
    userName: row.userName,
    userRole: row.userRole as ChatMemberRole,
    canPublish: Boolean(row.canPublish),
    handRaised: Boolean(row.handRaised),
    isMutedByHost: Boolean(row.isMutedByHost),
    joinedAt: toIso(row.joinedAt),
    lastSeenAt: toIso(row.lastSeenAt),
    leftAt: toIsoNullable(row.leftAt),
  };
}

function mapVideoSignal(row: any): VideoSignalRecord {
  return {
    id: row.id,
    schoolId: row.schoolId,
    sessionId: row.sessionId,
    fromUserId: row.fromUserId,
    toUserId: row.toUserId,
    type: row.type as VideoSignalType,
    payload: (row.payload ?? {}) as Record<string, unknown>,
    consumedAt: toIsoNullable(row.consumedAt),
    createdAt: toIso(row.createdAt),
  };
}

export const chatVideoRepository = {
  checkChatRateLimit(schoolId: string, userId: string, maxMessages = 5, windowMs = 5000): boolean {
    if (!globalStore.__scholonixChatRateLimitStore) {
      globalStore.__scholonixChatRateLimitStore = {};
    }
    const key = `${schoolId}:${userId}`;
    const now = Date.now();
    const prev = (globalStore.__scholonixChatRateLimitStore[key] ?? []).filter(
      (ts) => now - ts < windowMs,
    );
    if (prev.length >= maxMessages) {
      globalStore.__scholonixChatRateLimitStore[key] = prev;
      return false;
    }
    prev.push(now);
    globalStore.__scholonixChatRateLimitStore[key] = prev;
    return true;
  },

  async listRooms(schoolId: string): Promise<ChatRoomRecord[]> {
    if (shouldUseMemoryStore()) {
      return [...getMemoryStore(schoolId).rooms];
    }
    return withTenantTx(schoolId, async (tx) => {
      const rows = await tx.chatRoom.findMany({
        where: { schoolId },
        orderBy: { updatedAt: "desc" },
      });
      return rows.map(mapRoom);
    });
  },

  async listSchoolUsers(
    schoolId: string,
  ): Promise<Array<{ id: string; name: string; role: string; status: string }>> {
    if (shouldUseMemoryStore()) {
      return [];
    }
    return withTenantTx(schoolId, async (tx) => {
      return tx.user.findMany({
        where: { schoolId, status: { not: "SUSPENDED" } },
        select: { id: true, name: true, role: true, status: true },
        take: 300,
      });
    });
  },

  async getRoomById(schoolId: string, roomId: string): Promise<ChatRoomRecord | null> {
    if (shouldUseMemoryStore()) {
      return getMemoryStore(schoolId).rooms.find((r) => r.id === roomId) ?? null;
    }
    return withTenantTx(schoolId, async (tx) => {
      const row = await tx.chatRoom.findFirst({ where: { id: roomId, schoolId } });
      return row ? mapRoom(row) : null;
    });
  },

  async ensureClassRoom(
    schoolId: string,
    input: { classId: string; title: string; createdByUserId?: string | null },
  ): Promise<ChatRoomRecord> {
    if (shouldUseMemoryStore()) {
      const store = getMemoryStore(schoolId);
      const existing = store.rooms.find(
        (r) => r.type === "CLASS" && r.classId === input.classId,
      );
      if (existing) return existing;
      const now = new Date().toISOString();
      const created: ChatRoomRecord = {
        id: randomUUID(),
        schoolId,
        classId: input.classId,
        sectionId: null,
        type: "CLASS",
        title: input.title,
        dmPairKey: null,
        studentDmPolicy: false,
        isLocked: false,
        createdByUserId: input.createdByUserId ?? null,
        createdAt: now,
        updatedAt: now,
      };
      store.rooms.push(created);
      return created;
    }
    return withTenantTx(schoolId, async (tx) => {
      const existing = await tx.chatRoom.findFirst({
        where: { schoolId, type: "CLASS", classId: input.classId },
      });
      if (existing) return mapRoom(existing);
      const created = await tx.chatRoom.create({
        data: {
          schoolId,
          classId: input.classId,
          type: "CLASS",
          title: input.title,
          createdByUserId: input.createdByUserId ?? null,
        },
      });
      return mapRoom(created);
    });
  },

  async upsertDmRoom(
    schoolId: string,
    input: { dmPairKey: string; title: string; createdByUserId: string },
  ): Promise<ChatRoomRecord> {
    if (shouldUseMemoryStore()) {
      const store = getMemoryStore(schoolId);
      const existing = store.rooms.find((r) => r.dmPairKey === input.dmPairKey);
      if (existing) return existing;
      const now = new Date().toISOString();
      const created: ChatRoomRecord = {
        id: randomUUID(),
        schoolId,
        classId: null,
        sectionId: null,
        type: "DM",
        title: input.title,
        dmPairKey: input.dmPairKey,
        studentDmPolicy: false,
        isLocked: false,
        createdByUserId: input.createdByUserId,
        createdAt: now,
        updatedAt: now,
      };
      store.rooms.push(created);
      return created;
    }
    return withTenantTx(schoolId, async (tx) => {
      const existing = await tx.chatRoom.findFirst({
        where: { schoolId, dmPairKey: input.dmPairKey },
      });
      if (existing) return mapRoom(existing);
      const created = await tx.chatRoom.create({
        data: {
          schoolId,
          type: "DM",
          title: input.title,
          dmPairKey: input.dmPairKey,
          createdByUserId: input.createdByUserId,
        },
      });
      return mapRoom(created);
    });
  },

  async createGroupRoom(
    schoolId: string,
    input: { title: string; createdByUserId: string },
  ): Promise<ChatRoomRecord> {
    if (shouldUseMemoryStore()) {
      const now = new Date().toISOString();
      const created: ChatRoomRecord = {
        id: randomUUID(),
        schoolId,
        classId: null,
        sectionId: null,
        type: "GROUP",
        title: input.title,
        dmPairKey: null,
        studentDmPolicy: false,
        isLocked: false,
        createdByUserId: input.createdByUserId,
        createdAt: now,
        updatedAt: now,
      };
      getMemoryStore(schoolId).rooms.push(created);
      return created;
    }
    return withTenantTx(schoolId, async (tx) => {
      const created = await tx.chatRoom.create({
        data: {
          schoolId,
          type: "GROUP",
          title: input.title,
          createdByUserId: input.createdByUserId,
        },
      });
      return mapRoom(created);
    });
  },

  async setRoomLocked(schoolId: string, roomId: string, isLocked: boolean): Promise<ChatRoomRecord | null> {
    if (shouldUseMemoryStore()) {
      const room = getMemoryStore(schoolId).rooms.find((r) => r.id === roomId);
      if (!room) return null;
      room.isLocked = isLocked;
      room.updatedAt = new Date().toISOString();
      return room;
    }
    return withTenantTx(schoolId, async (tx) => {
      const updated = await tx.chatRoom.updateMany({
        where: { id: roomId, schoolId },
        data: { isLocked },
      });
      if (updated.count === 0) return null;
      const row = await tx.chatRoom.findFirst({ where: { id: roomId, schoolId } });
      return row ? mapRoom(row) : null;
    });
  },

  async listMembers(schoolId: string, roomId?: string): Promise<ChatRoomMemberRecord[]> {
    if (shouldUseMemoryStore()) {
      const all = getMemoryStore(schoolId).members;
      return roomId ? all.filter((m) => m.roomId === roomId) : [...all];
    }
    return withTenantTx(schoolId, async (tx) => {
      const rows = await tx.chatRoomMember.findMany({
        where: roomId ? { schoolId, roomId } : { schoolId },
      });
      return rows.map(mapMember);
    });
  },

  async getMember(schoolId: string, roomId: string, userId: string): Promise<ChatRoomMemberRecord | null> {
    if (shouldUseMemoryStore()) {
      return (
        getMemoryStore(schoolId).members.find(
          (m) => m.roomId === roomId && m.userId === userId,
        ) ?? null
      );
    }
    return withTenantTx(schoolId, async (tx) => {
      const row = await tx.chatRoomMember.findFirst({
        where: { schoolId, roomId, userId },
      });
      return row ? mapMember(row) : null;
    });
  },

  async upsertMember(
    schoolId: string,
    input: { roomId: string; userId: string; userName: string; role: ChatMemberRole },
  ): Promise<ChatRoomMemberRecord> {
    if (shouldUseMemoryStore()) {
      const store = getMemoryStore(schoolId);
      const existing = store.members.find(
        (m) => m.roomId === input.roomId && m.userId === input.userId,
      );
      if (existing) {
        existing.userName = input.userName;
        existing.role = input.role;
        existing.updatedAt = new Date().toISOString();
        return existing;
      }
      const now = new Date().toISOString();
      const created: ChatRoomMemberRecord = {
        id: randomUUID(),
        schoolId,
        roomId: input.roomId,
        userId: input.userId,
        userName: input.userName,
        role: input.role,
        mutedUntil: null,
        lastReadAt: null,
        createdAt: now,
        updatedAt: now,
      };
      store.members.push(created);
      return created;
    }
    return withTenantTx(schoolId, async (tx) => {
      const row = await tx.chatRoomMember.upsert({
        where: { roomId_userId: { roomId: input.roomId, userId: input.userId } },
        update: { userName: input.userName, role: input.role },
        create: {
          schoolId,
          roomId: input.roomId,
          userId: input.userId,
          userName: input.userName,
          role: input.role,
        },
      });
      return mapMember(row);
    });
  },

  async setMemberMutedUntil(
    schoolId: string,
    roomId: string,
    userId: string,
    mutedUntil: Date | null,
  ): Promise<ChatRoomMemberRecord | null> {
    if (shouldUseMemoryStore()) {
      const m = getMemoryStore(schoolId).members.find(
        (item) => item.roomId === roomId && item.userId === userId,
      );
      if (!m) return null;
      m.mutedUntil = mutedUntil ? mutedUntil.toISOString() : null;
      m.updatedAt = new Date().toISOString();
      return m;
    }
    return withTenantTx(schoolId, async (tx) => {
      await tx.chatRoomMember.updateMany({
        where: { schoolId, roomId, userId },
        data: { mutedUntil },
      });
      const row = await tx.chatRoomMember.findFirst({ where: { schoolId, roomId, userId } });
      return row ? mapMember(row) : null;
    });
  },

  async markRoomRead(schoolId: string, roomId: string, userId: string): Promise<void> {
    const now = new Date();
    if (shouldUseMemoryStore()) {
      const m = getMemoryStore(schoolId).members.find(
        (item) => item.roomId === roomId && item.userId === userId,
      );
      if (m) m.lastReadAt = now.toISOString();
      return;
    }
    await withTenantTx(schoolId, async (tx) => {
      await tx.chatRoomMember.updateMany({
        where: { schoolId, roomId, userId },
        data: { lastReadAt: now },
      });
    });
  },

  async listMessages(
    schoolId: string,
    roomId: string,
    opts?: { before?: string | null; after?: string | null; limit?: number },
  ): Promise<ChatMessageRecord[]> {
    const limit = Math.min(Math.max(opts?.limit ?? 50, 1), 100);
    if (shouldUseMemoryStore()) {
      let items = getMemoryStore(schoolId).messages.filter(
        (m) => m.roomId === roomId && !m.deletedAt,
      );
      if (opts?.before) {
        items = items.filter((m) => m.createdAt < opts.before!);
      }
      if (opts?.after) {
        items = items.filter((m) => m.createdAt > opts.after!);
      }
      items.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      return opts?.after ? items.slice(0, limit) : items.slice(-limit);
    }
    return withTenantTx(schoolId, async (tx) => {
      const where: any = { schoolId, roomId, deletedAt: null };
      if (opts?.before || opts?.after) {
        where.createdAt = {};
        if (opts.before) where.createdAt.lt = new Date(opts.before);
        if (opts.after) where.createdAt.gt = new Date(opts.after);
      }
      const rows = await tx.chatMessage.findMany({
        where,
        orderBy: { createdAt: opts?.after ? "asc" : "desc" },
        take: limit,
      });
      const mapped = rows.map(mapMessage);
      return opts?.after ? mapped : mapped.reverse();
    });
  },

  async getMessageById(schoolId: string, messageId: string): Promise<ChatMessageRecord | null> {
    if (shouldUseMemoryStore()) {
      return getMemoryStore(schoolId).messages.find((m) => m.id === messageId) ?? null;
    }
    return withTenantTx(schoolId, async (tx) => {
      const row = await tx.chatMessage.findFirst({ where: { id: messageId, schoolId } });
      return row ? mapMessage(row) : null;
    });
  },

  async createMessage(
    schoolId: string,
    input: {
      roomId: string;
      senderId: string;
      senderName: string;
      senderRole: ChatMemberRole;
      body: string;
    },
  ): Promise<ChatMessageRecord> {
    if (shouldUseMemoryStore()) {
      const now = new Date().toISOString();
      const created: ChatMessageRecord = {
        id: randomUUID(),
        schoolId,
        roomId: input.roomId,
        senderId: input.senderId,
        senderName: input.senderName,
        senderRole: input.senderRole,
        body: input.body,
        deletedAt: null,
        deletedByUserId: null,
        createdAt: now,
        updatedAt: now,
      };
      getMemoryStore(schoolId).messages.push(created);
      return created;
    }
    return withTenantTx(schoolId, async (tx) => {
      const row = await tx.chatMessage.create({
        data: {
          schoolId,
          roomId: input.roomId,
          senderId: input.senderId,
          senderName: input.senderName,
          senderRole: input.senderRole,
          body: input.body,
        },
      });
      await tx.chatRoom.updateMany({
        where: { id: input.roomId, schoolId },
        data: { updatedAt: new Date() },
      });
      return mapMessage(row);
    });
  },

  async softDeleteMessage(
    schoolId: string,
    messageId: string,
    deletedByUserId: string,
  ): Promise<ChatMessageRecord | null> {
    const now = new Date();
    if (shouldUseMemoryStore()) {
      const msg = getMemoryStore(schoolId).messages.find((m) => m.id === messageId);
      if (!msg) return null;
      msg.deletedAt = now.toISOString();
      msg.deletedByUserId = deletedByUserId;
      msg.updatedAt = now.toISOString();
      return msg;
    }
    return withTenantTx(schoolId, async (tx) => {
      await tx.chatMessage.updateMany({
        where: { id: messageId, schoolId },
        data: { deletedAt: now, deletedByUserId },
      });
      const row = await tx.chatMessage.findFirst({ where: { id: messageId, schoolId } });
      return row ? mapMessage(row) : null;
    });
  },

  async listReports(schoolId: string): Promise<ChatReportRecord[]> {
    if (shouldUseMemoryStore()) {
      const store = getMemoryStore(schoolId);
      return store.reports
        .map((r) => {
          const room = store.rooms.find((rm) => rm.id === r.roomId);
          const msg = store.messages.find((m) => m.id === r.messageId);
          return {
            ...r,
            roomTitle: room?.title,
            messageBody: msg?.deletedAt ? "[Deleted message]" : msg?.body,
            messageSenderName: msg?.senderName,
          };
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }
    return withTenantTx(schoolId, async (tx) => {
      const rows = await tx.chatReport.findMany({
        where: { schoolId },
        include: { room: true, message: true },
        orderBy: { createdAt: "desc" },
        take: 100,
      });
      return rows.map(mapReport);
    });
  },

  async createReport(
    schoolId: string,
    input: {
      roomId: string;
      messageId: string;
      reportedByUserId: string;
      reportedByName: string;
      reason: string;
    },
  ): Promise<ChatReportRecord> {
    if (shouldUseMemoryStore()) {
      const now = new Date().toISOString();
      const created: ChatReportRecord = {
        id: randomUUID(),
        schoolId,
        roomId: input.roomId,
        messageId: input.messageId,
        reportedByUserId: input.reportedByUserId,
        reportedByName: input.reportedByName,
        reason: input.reason,
        status: "OPEN",
        reviewedByUserId: null,
        reviewedAt: null,
        resolutionNote: null,
        createdAt: now,
        updatedAt: now,
      };
      getMemoryStore(schoolId).reports.push(created);
      return created;
    }
    return withTenantTx(schoolId, async (tx) => {
      const row = await tx.chatReport.create({
        data: {
          schoolId,
          roomId: input.roomId,
          messageId: input.messageId,
          reportedByUserId: input.reportedByUserId,
          reportedByName: input.reportedByName,
          reason: input.reason,
        },
        include: { room: true, message: true },
      });
      return mapReport(row);
    });
  },

  async resolveReport(
    schoolId: string,
    reportId: string,
    input: {
      status: "REVIEWED" | "DISMISSED";
      reviewedByUserId: string;
      resolutionNote?: string | null;
    },
  ): Promise<ChatReportRecord | null> {
    const now = new Date();
    if (shouldUseMemoryStore()) {
      const r = getMemoryStore(schoolId).reports.find((item) => item.id === reportId);
      if (!r) return null;
      r.status = input.status;
      r.reviewedByUserId = input.reviewedByUserId;
      r.reviewedAt = now.toISOString();
      r.resolutionNote = input.resolutionNote ?? null;
      r.updatedAt = now.toISOString();
      return r;
    }
    return withTenantTx(schoolId, async (tx) => {
      const res = await tx.chatReport.updateMany({
        where: { id: reportId, schoolId },
        data: {
          status: input.status,
          reviewedByUserId: input.reviewedByUserId,
          reviewedAt: now,
          resolutionNote: input.resolutionNote ?? null,
        },
      });
      if (res.count === 0) return null;
      const row = await tx.chatReport.findFirst({
        where: { id: reportId, schoolId },
        include: { room: true, message: true },
      });
      return row ? mapReport(row) : null;
    });
  },

  async listActiveVideoSessions(schoolId: string): Promise<VideoSessionRecord[]> {
    if (shouldUseMemoryStore()) {
      return getMemoryStore(schoolId).videoSessions.filter((s) => s.status === "ACTIVE");
    }
    return withTenantTx(schoolId, async (tx) => {
      const rows = await tx.videoSession.findMany({
        where: { schoolId, status: "ACTIVE" },
        orderBy: { startedAt: "desc" },
      });
      return rows.map(mapVideoSession);
    });
  },

  async getVideoSessionById(
    schoolId: string,
    sessionId: string,
  ): Promise<VideoSessionRecord | null> {
    if (shouldUseMemoryStore()) {
      return getMemoryStore(schoolId).videoSessions.find((s) => s.id === sessionId) ?? null;
    }
    return withTenantTx(schoolId, async (tx) => {
      const row = await tx.videoSession.findFirst({ where: { id: sessionId, schoolId } });
      return row ? mapVideoSession(row) : null;
    });
  },

  async createVideoSession(
    schoolId: string,
    input: {
      roomId: string;
      title: string;
      startedByUserId: string;
      startedByName: string;
      mode: VideoSessionMode;
      maxPublishers: number;
    },
  ): Promise<VideoSessionRecord> {
    if (shouldUseMemoryStore()) {
      const now = new Date().toISOString();
      const created: VideoSessionRecord = {
        id: randomUUID(),
        schoolId,
        roomId: input.roomId,
        title: input.title,
        startedByUserId: input.startedByUserId,
        startedByName: input.startedByName,
        mode: input.mode,
        isLocked: false,
        maxPublishers: input.maxPublishers,
        status: "ACTIVE",
        startedAt: now,
        endedAt: null,
        createdAt: now,
        updatedAt: now,
      };
      getMemoryStore(schoolId).videoSessions.push(created);
      return created;
    }
    return withTenantTx(schoolId, async (tx) => {
      const row = await tx.videoSession.create({
        data: {
          schoolId,
          roomId: input.roomId,
          title: input.title,
          startedByUserId: input.startedByUserId,
          startedByName: input.startedByName,
          mode: input.mode,
          maxPublishers: input.maxPublishers,
          status: "ACTIVE",
        },
      });
      return mapVideoSession(row);
    });
  },

  async updateVideoSession(
    schoolId: string,
    sessionId: string,
    patch: Partial<{
      mode: VideoSessionMode;
      isLocked: boolean;
      status: "ACTIVE" | "ENDED";
      endedAt: Date | null;
    }>,
  ): Promise<VideoSessionRecord | null> {
    if (shouldUseMemoryStore()) {
      const s = getMemoryStore(schoolId).videoSessions.find((item) => item.id === sessionId);
      if (!s) return null;
      if (patch.mode !== undefined) s.mode = patch.mode;
      if (patch.isLocked !== undefined) s.isLocked = patch.isLocked;
      if (patch.status !== undefined) s.status = patch.status;
      if (patch.endedAt !== undefined) s.endedAt = patch.endedAt ? patch.endedAt.toISOString() : null;
      s.updatedAt = new Date().toISOString();
      return s;
    }
    return withTenantTx(schoolId, async (tx) => {
      const res = await tx.videoSession.updateMany({
        where: { id: sessionId, schoolId },
        data: patch,
      });
      if (res.count === 0) return null;
      const row = await tx.videoSession.findFirst({ where: { id: sessionId, schoolId } });
      return row ? mapVideoSession(row) : null;
    });
  },

  async listVideoParticipants(
    schoolId: string,
    sessionId: string,
    activeOnly = true,
  ): Promise<VideoSessionParticipantRecord[]> {
    const staleCutoff = new Date(Date.now() - 45_000);
    if (shouldUseMemoryStore()) {
      return getMemoryStore(schoolId).videoParticipants.filter((p) => {
        if (p.sessionId !== sessionId) return false;
        if (!activeOnly) return true;
        return !p.leftAt && new Date(p.lastSeenAt) >= staleCutoff;
      });
    }
    return withTenantTx(schoolId, async (tx) => {
      const rows = await tx.videoSessionParticipant.findMany({
        where: activeOnly
          ? { schoolId, sessionId, leftAt: null, lastSeenAt: { gte: staleCutoff } }
          : { schoolId, sessionId },
        orderBy: { joinedAt: "asc" },
      });
      return rows.map(mapVideoParticipant);
    });
  },

  async upsertVideoParticipant(
    schoolId: string,
    input: {
      sessionId: string;
      userId: string;
      userName: string;
      userRole: ChatMemberRole;
      canPublish: boolean;
    },
  ): Promise<VideoSessionParticipantRecord> {
    const now = new Date();
    if (shouldUseMemoryStore()) {
      const store = getMemoryStore(schoolId);
      const existing = store.videoParticipants.find(
        (p) => p.sessionId === input.sessionId && p.userId === input.userId,
      );
      if (existing) {
        existing.userName = input.userName;
        existing.userRole = input.userRole;
        existing.canPublish = input.canPublish || existing.canPublish;
        existing.leftAt = null;
        existing.lastSeenAt = now.toISOString();
        return existing;
      }
      const created: VideoSessionParticipantRecord = {
        id: randomUUID(),
        schoolId,
        sessionId: input.sessionId,
        userId: input.userId,
        userName: input.userName,
        userRole: input.userRole,
        canPublish: input.canPublish,
        handRaised: false,
        isMutedByHost: false,
        joinedAt: now.toISOString(),
        lastSeenAt: now.toISOString(),
        leftAt: null,
      };
      store.videoParticipants.push(created);
      return created;
    }
    return withTenantTx(schoolId, async (tx) => {
      const existing = await tx.videoSessionParticipant.findFirst({
        where: { schoolId, sessionId: input.sessionId, userId: input.userId },
      });
      const row = await tx.videoSessionParticipant.upsert({
        where: {
          sessionId_userId: { sessionId: input.sessionId, userId: input.userId },
        },
        update: {
          userName: input.userName,
          userRole: input.userRole,
          canPublish: existing ? Boolean(existing.canPublish) || input.canPublish : input.canPublish,
          leftAt: null,
          lastSeenAt: now,
        },
        create: {
          schoolId,
          sessionId: input.sessionId,
          userId: input.userId,
          userName: input.userName,
          userRole: input.userRole,
          canPublish: input.canPublish,
          lastSeenAt: now,
        },
      });
      return mapVideoParticipant(row);
    });
  },

  async updateVideoParticipant(
    schoolId: string,
    sessionId: string,
    userId: string,
    patch: Partial<{
      canPublish: boolean;
      handRaised: boolean;
      isMutedByHost: boolean;
      lastSeenAt: Date;
      leftAt: Date | null;
    }>,
  ): Promise<VideoSessionParticipantRecord | null> {
    if (shouldUseMemoryStore()) {
      const p = getMemoryStore(schoolId).videoParticipants.find(
        (item) => item.sessionId === sessionId && item.userId === userId,
      );
      if (!p) return null;
      if (patch.canPublish !== undefined) p.canPublish = patch.canPublish;
      if (patch.handRaised !== undefined) p.handRaised = patch.handRaised;
      if (patch.isMutedByHost !== undefined) p.isMutedByHost = patch.isMutedByHost;
      if (patch.lastSeenAt !== undefined) p.lastSeenAt = patch.lastSeenAt.toISOString();
      if (patch.leftAt !== undefined) p.leftAt = patch.leftAt ? patch.leftAt.toISOString() : null;
      return p;
    }
    return withTenantTx(schoolId, async (tx) => {
      const res = await tx.videoSessionParticipant.updateMany({
        where: { schoolId, sessionId, userId },
        data: patch,
      });
      if (res.count === 0) return null;
      const row = await tx.videoSessionParticipant.findFirst({
        where: { schoolId, sessionId, userId },
      });
      return row ? mapVideoParticipant(row) : null;
    });
  },

  async pushVideoSignal(
    schoolId: string,
    input: {
      sessionId: string;
      fromUserId: string;
      toUserId: string;
      type: VideoSignalType;
      payload: Record<string, unknown>;
    },
  ): Promise<VideoSignalRecord> {
    if (shouldUseMemoryStore()) {
      const created: VideoSignalRecord = {
        id: randomUUID(),
        schoolId,
        sessionId: input.sessionId,
        fromUserId: input.fromUserId,
        toUserId: input.toUserId,
        type: input.type,
        payload: input.payload,
        consumedAt: null,
        createdAt: new Date().toISOString(),
      };
      getMemoryStore(schoolId).videoSignals.push(created);
      return created;
    }
    return withTenantTx(schoolId, async (tx) => {
      const row = await tx.videoSignal.create({
        data: {
          schoolId,
          sessionId: input.sessionId,
          fromUserId: input.fromUserId,
          toUserId: input.toUserId,
          type: input.type,
          payload: input.payload,
        },
      });
      return mapVideoSignal(row);
    });
  },

  async consumeVideoSignalsForUser(
    schoolId: string,
    sessionId: string,
    toUserId: string,
  ): Promise<VideoSignalRecord[]> {
    const now = new Date();
    if (shouldUseMemoryStore()) {
      const store = getMemoryStore(schoolId);
      const pending = store.videoSignals.filter(
        (s) => s.sessionId === sessionId && s.toUserId === toUserId && !s.consumedAt,
      );
      for (const s of pending) {
        s.consumedAt = now.toISOString();
      }
      return pending;
    }
    return withTenantTx(schoolId, async (tx) => {
      const rows = await tx.videoSignal.findMany({
        where: { schoolId, sessionId, toUserId, consumedAt: null },
        orderBy: { createdAt: "asc" },
        take: 100,
      });
      if (rows.length > 0) {
        await tx.videoSignal.updateMany({
          where: { id: { in: rows.map((r: any) => r.id) }, schoolId },
          data: { consumedAt: now },
        });
      }
      return rows.map(mapVideoSignal);
    });
  },
};
