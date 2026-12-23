import "server-only";
import { randomUUID } from "node:crypto";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { sanitizePlainText } from "@/lib/validators/input-sanitizer";
import { logAuditEvent } from "@/server/security/audit-logger";
import { publishCommsBridgeEvent } from "@/server/school/comms-bridge";
import { commsRepository } from "@/server/school/comms-repository";
import type { TenantCommsSettingsDTO } from "@scholonix/comms-contracts";

export interface PlatformCommsRoomDTO {
  id: string;
  roomType: "SUPPORT" | "BRANCH_INTERNAL" | "OPS_GROUP";
  schoolId: string | null;
  supportTicketId: string | null;
  branchCode: string | null;
  title: string;
  isLocked: boolean;
  lastMessageAt: string | null;
  memberCount: number;
  createdAt: string;
}

export interface PlatformCommsMessageDTO {
  id: string;
  roomId: string;
  senderType: "PLATFORM_ADMIN" | "SCHOOL_USER" | "SYSTEM";
  senderId: string;
  senderName: string;
  messageType: string;
  body: string;
  createdAt: string;
}

const globalForPlatComms = globalThis as unknown as {
  __scholonixPlatformCommsMem?: {
    rooms: PlatformCommsRoomDTO[];
    messages: PlatformCommsMessageDTO[];
  };
};

function getMem() {
  if (!globalForPlatComms.__scholonixPlatformCommsMem) {
    globalForPlatComms.__scholonixPlatformCommsMem = { rooms: [], messages: [] };
  }
  return globalForPlatComms.__scholonixPlatformCommsMem;
}

function shouldUseMemory(): boolean {
  return process.env.NODE_ENV === "test" || !hasConfiguredDatabaseUrl();
}

export const platformCommsService = {
  async listRooms(filter?: { roomType?: string; schoolId?: string }): Promise<PlatformCommsRoomDTO[]> {
    if (shouldUseMemory()) {
      return getMem().rooms.filter((r) => {
        if (filter?.roomType && r.roomType !== filter.roomType) return false;
        if (filter?.schoolId && r.schoolId !== filter.schoolId) return false;
        return true;
      });
    }
    const rows = await db.platformCommsRoom.findMany({
      where: {
        ...(filter?.roomType ? { roomType: filter.roomType } : {}),
        ...(filter?.schoolId ? { schoolId: filter.schoolId } : {}),
      },
      include: { _count: { select: { members: true } } },
      orderBy: [{ lastMessageAt: "desc" }, { createdAt: "desc" }],
      take: 150,
    });
    return rows.map((r) => ({
      id: r.id,
      roomType: r.roomType as PlatformCommsRoomDTO["roomType"],
      schoolId: r.schoolId ?? null,
      supportTicketId: r.supportTicketId ?? null,
      branchCode: r.branchCode ?? null,
      title: r.title,
      isLocked: Boolean(r.isLocked),
      lastMessageAt: r.lastMessageAt ? new Date(r.lastMessageAt).toISOString() : null,
      memberCount: Number(r._count?.members ?? 0),
      createdAt: new Date(r.createdAt).toISOString(),
    }));
  },

  async createRoom(
    admin: { id: string; name: string; role: string; ipAddress?: string },
    input: {
      roomType: "SUPPORT" | "BRANCH_INTERNAL" | "OPS_GROUP";
      title: string;
      schoolId?: string | null;
      supportTicketId?: string | null;
      branchCode?: string | null;
    },
  ): Promise<PlatformCommsRoomDTO> {
    const cleanTitle = sanitizePlainText(input.title);
    if (cleanTitle.length < 2) throw new ValidationError("Title must be at least 2 characters.");
    const now = new Date().toISOString();

    if (shouldUseMemory()) {
      const room: PlatformCommsRoomDTO = {
        id: randomUUID(),
        roomType: input.roomType,
        schoolId: input.schoolId ?? null,
        supportTicketId: input.supportTicketId ?? null,
        branchCode: input.branchCode ?? null,
        title: cleanTitle,
        isLocked: false,
        lastMessageAt: now,
        memberCount: 1,
        createdAt: now,
      };
      getMem().rooms.unshift(room);
      return room;
    }

    const row = await db.platformCommsRoom.create({
      data: {
        roomType: input.roomType,
        title: cleanTitle,
        schoolId: input.schoolId ?? null,
        supportTicketId: input.supportTicketId ?? null,
        branchCode: input.branchCode ?? null,
        createdByAdminId: admin.id,
        lastMessageAt: new Date(),
        members: {
          create: {
            participantType: "PLATFORM_ADMIN",
            adminId: admin.id,
            displayName: admin.name,
            roleLabel: admin.role,
          },
        },
      },
    });
    await logAuditEvent({
      schoolId: input.schoolId ?? undefined,
      actorId: admin.id,
      action: "PLATFORM_COMMS_ROOM_CREATED",
      entityType: "platform_comms_rooms",
      entityId: row.id,
      details: { roomType: input.roomType, branchCode: input.branchCode },
      ipAddress: admin.ipAddress,
    });
    return {
      id: row.id,
      roomType: row.roomType as PlatformCommsRoomDTO["roomType"],
      schoolId: row.schoolId ?? null,
      supportTicketId: row.supportTicketId ?? null,
      branchCode: row.branchCode ?? null,
      title: row.title,
      isLocked: false,
      lastMessageAt: row.lastMessageAt ? new Date(row.lastMessageAt).toISOString() : null,
      memberCount: 1,
      createdAt: new Date(row.createdAt).toISOString(),
    };
  },

  async listMessages(roomId: string): Promise<PlatformCommsMessageDTO[]> {
    if (shouldUseMemory()) {
      return getMem().messages.filter((m) => m.roomId === roomId);
    }
    const room = await db.platformCommsRoom.findUnique({ where: { id: roomId } });
    if (!room) throw new NotFoundError("Platform room not found.");
    const rows = await db.platformCommsMessage.findMany({
      where: { roomId, deletedAt: null },
      orderBy: { createdAt: "asc" },
      take: 150,
    });
    return rows.map((m) => ({
      id: m.id,
      roomId: m.roomId,
      senderType: m.senderType as PlatformCommsMessageDTO["senderType"],
      senderId: m.senderId,
      senderName: m.senderName,
      messageType: m.messageType,
      body: m.body,
      createdAt: new Date(m.createdAt).toISOString(),
    }));
  },

  async sendMessage(
    admin: { id: string; name: string },
    roomId: string,
    body: string,
  ): Promise<PlatformCommsMessageDTO> {
    const clean = sanitizePlainText(body, { allowNewlines: true });
    if (!clean) throw new ValidationError("Message cannot be empty.");
    const now = new Date().toISOString();

    if (shouldUseMemory()) {
      const msg: PlatformCommsMessageDTO = {
        id: randomUUID(),
        roomId,
        senderType: "PLATFORM_ADMIN",
        senderId: admin.id,
        senderName: admin.name,
        messageType: "TEXT",
        body: clean,
        createdAt: now,
      };
      getMem().messages.push(msg);
      const room = getMem().rooms.find((r) => r.id === roomId);
      if (room) room.lastMessageAt = now;
      return msg;
    }

    const room = await db.platformCommsRoom.findUnique({ where: { id: roomId } });
    if (!room) throw new NotFoundError("Platform room not found.");

    const row = await db.platformCommsMessage.create({
      data: {
        roomId,
        senderType: "PLATFORM_ADMIN",
        senderId: admin.id,
        senderName: admin.name,
        messageType: "TEXT",
        body: clean,
      },
    });
    await db.platformCommsRoom.update({
      where: { id: roomId },
      data: { lastMessageAt: row.createdAt },
    });

    const dto: PlatformCommsMessageDTO = {
      id: row.id,
      roomId: row.roomId,
      senderType: "PLATFORM_ADMIN",
      senderId: row.senderId,
      senderName: row.senderName,
      messageType: row.messageType,
      body: row.body,
      createdAt: new Date(row.createdAt).toISOString(),
    };
    void publishCommsBridgeEvent({
      kind: "PLATFORM_MESSAGE",
      surface: "platform",
      roomId,
      message: dto as unknown as Record<string, unknown>,
    });
    return dto;
  },

  async getMonitorSnapshot(admin: { id: string; ipAddress?: string }) {
    await logAuditEvent({
      schoolId: undefined,
      actorId: admin.id,
      action: "PLATFORM_COMMS_MONITOR_VIEWED",
      entityType: "call_logs",
      ipAddress: admin.ipAddress,
    });

    if (shouldUseMemory()) {
      return {
        realtimeServerUrl: process.env.NEXT_PUBLIC_REALTIME_URL || "http://localhost:4100",
        activeCallsCount: 0,
        callsLast24h: 0,
        missedCallsLast24h: 0,
        supportRoomsCount: getMem().rooms.filter((r) => r.roomType === "SUPPORT").length,
        internalRoomsCount: getMem().rooms.filter((r) => r.roomType !== "SUPPORT").length,
        recentCalls: [] as Array<{
          id: string;
          schoolId: string;
          callType: string;
          scope: string;
          status: string;
          durationSeconds: number;
          startedAt: string;
        }>,
      };
    }

    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    // Strict metadata-only projection (never exposes private DM message bodies)
    const [activeCallsCount, callsLast24h, missedCallsLast24h, supportRoomsCount, internalRoomsCount, recent] =
      await Promise.all([
        db.callLog.count({ where: { status: { in: ["INITIATED", "RINGING", "ACCEPTED"] } } }).catch(() => 0),
        db.callLog.count({ where: { startedAt: { gte: since } } }).catch(() => 0),
        db.callLog.count({ where: { startedAt: { gte: since }, status: "MISSED" } }).catch(() => 0),
        db.platformCommsRoom.count({ where: { roomType: "SUPPORT" } }).catch(() => 0),
        db.platformCommsRoom.count({ where: { roomType: { in: ["BRANCH_INTERNAL", "OPS_GROUP"] } } }).catch(() => 0),
        db.callLog
          .findMany({
            select: {
              id: true,
              schoolId: true,
              callType: true,
              scope: true,
              status: true,
              durationSeconds: true,
              startedAt: true,
            },
            orderBy: { startedAt: "desc" },
            take: 50,
          })
          .catch(() => []),
      ]);

    return {
      realtimeServerUrl: process.env.NEXT_PUBLIC_REALTIME_URL || "http://localhost:4100",
      activeCallsCount,
      callsLast24h,
      missedCallsLast24h,
      supportRoomsCount,
      internalRoomsCount,
      recentCalls: recent.map((c) => ({
        id: c.id,
        schoolId: c.schoolId,
        callType: c.callType,
        scope: c.scope,
        status: c.status,
        durationSeconds: Number(c.durationSeconds ?? 0),
        startedAt: new Date(c.startedAt).toISOString(),
      })),
    };
  },

  async getTenantSettings(schoolId: string): Promise<TenantCommsSettingsDTO> {
    return commsRepository.getSettings(schoolId);
  },

  async updateTenantSettings(
    admin: { id: string; ipAddress?: string },
    schoolId: string,
    patch: Partial<TenantCommsSettingsDTO>,
  ): Promise<TenantCommsSettingsDTO> {
    const updated = await commsRepository.upsertSettings(schoolId, patch, admin.id);
    await logAuditEvent({
      schoolId,
      actorId: admin.id,
      action: "PLATFORM_TENANT_COMMS_SETTINGS_UPDATED",
      entityType: "tenant_comms_settings",
      entityId: schoolId,
      details: patch as Record<string, unknown>,
      ipAddress: admin.ipAddress,
    });
    return updated;
  },
};
