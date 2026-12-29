import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { randomUUID, timingSafeEqual } from "node:crypto";
import { Server, type Socket } from "socket.io";
import { createAdapter } from "@socket.io/redis-adapter";
import { Redis } from "ioredis";
import pino from "pino";
import {
  addRealtimeKitParticipant,
  buildPlatformAdminRoom,
  buildPlatformConvRoom,
  buildTenantConvRoom,
  buildTenantSchoolMonitorRoom,
  buildTenantUserRoom,
  COMMS_REDIS_BRIDGE_CHANNEL,
  createRealtimeKitCallSession,
  hasRealtimeKitConfigured,
  PLATFORM_MONITOR_ROOM,
  resolveCommsIceServers,
  resolveRealtimeKitConfig,
  socketCallIdSchema,
  socketCallInitiateSchema,
  socketCallMediaStateSchema,
  socketCallSignalSchema,
  socketDeleteMessageSchema,
  socketEditMessageSchema,
  socketJoinRoomSchema,
  socketPresenceSetSchema,
  socketReactionSchema,
  socketReceiptSchema,
  socketSendMessageSchema,
  socketSyncCatchupSchema,
  socketTypingSchema,
  validateSocketCallInitiation,
  type ClientToServerEvents,
  type CommsAttachmentSummary,
  type CommsBridgeEvent,
  type CommsMessageDTO,
  type CommsRtcProvider,
  type ServerToClientEvents,
  type SocketTicketClaims,
} from "@scholonix/comms-contracts";
import { loadRealtimeConfig, type RealtimeConfig } from "./config.js";
import { verifyHandshakeTicket } from "./auth.js";
import { invalidateCommsRoomCache } from "./comms-cache.js";
import { closeRealtimeDb, getRealtimeDb, hasDatabaseUrl, withTenantTx } from "./db.js";
import { notifyOfflineMembersViaPush } from "./push.js";
import { SocketRateLimiter } from "./rate-limit.js";

const logger = pino({
  level: process.env.LOG_LEVEL || "info",
  name: "scholonix-realtime",
});

interface ActiveCallState {
  callId: string;
  schoolId: string | null;
  surface: "school" | "platform";
  roomId: string;
  callType: "AUDIO" | "VIDEO";
  scope: "DM" | "GROUP" | "CLASS" | "TRIP" | "SUPPORT" | "INTERNAL";
  rtcProvider: CommsRtcProvider;
  tripId: string | null;
  callerUserId: string;
  callerName: string;
  callerRole: string;
  targetUserIds: string[];
  acceptedUserIds: Set<string>;
  meetingId: string;
  participantTokens: Record<string, string>;
  status: "RINGING" | "ACCEPTED" | "ENDED" | "MISSED" | "DECLINED";
  startedAtMs: number;
  answeredAtMs: number | null;
  ringTimer: ReturnType<typeof setTimeout> | null;
}

type TypedSocket = Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  Record<string, never>,
  { actor: SocketTicketClaims }
>;

export interface RealtimeServerHandle {
  httpServer: ReturnType<typeof createServer>;
  io: Server<ClientToServerEvents, ServerToClientEvents>;
  config: RealtimeConfig;
  start: () => Promise<{ port: number; host: string }>;
  close: () => Promise<void>;
}

const ROOM_ACCESS_CACHE_TTL_MS = 60_000;
const roomAccessCache = new Map<
  string,
  {
    expiresAt: number;
    value: {
      allowed: boolean;
      isLocked: boolean;
      canModerate: boolean;
      roomTitle: string;
      roomType: string;
      subtype: string | null;
      broadcastOnly: boolean;
      tripId: string | null;
      memberUserIds: string[];
    };
  }
>();

function invalidateRoomAccessCache(schoolId: string, roomId?: string, userId?: string) {
  for (const key of roomAccessCache.keys()) {
    if (!key.startsWith(`${schoolId}:`)) continue;
    if (roomId && !key.endsWith(`:${roomId}`)) continue;
    if (userId && !key.startsWith(`${schoolId}:${userId}:`)) continue;
    roomAccessCache.delete(key);
  }
}

async function verifyRoomAccess(actor: SocketTicketClaims, roomId: string): Promise<{
  allowed: boolean;
  isLocked: boolean;
  canModerate: boolean;
  roomTitle: string;
  roomType: string;
  subtype: string | null;
  broadcastOnly: boolean;
  tripId: string | null;
  memberUserIds: string[];
}> {
  if (actor.surface === "platform") {
    if (!hasDatabaseUrl()) {
      return {
        allowed: true,
        isLocked: false,
        canModerate: true,
        roomTitle: "Platform Room",
        roomType: "GROUP",
        subtype: "SUPPORT_LINK",
        broadcastOnly: false,
        tripId: null,
        memberUserIds: [actor.sub],
      };
    }
    const prisma = getRealtimeDb();
    if (!prisma) {
      return {
        allowed: false,
        isLocked: true,
        canModerate: false,
        roomTitle: "",
        roomType: "GROUP",
        subtype: null,
        broadcastOnly: false,
        tripId: null,
        memberUserIds: [],
      };
    }
    const platRoom = await prisma.platformCommsRoom
      .findUnique({
        where: { id: roomId },
        include: { members: { select: { adminId: true }, take: 200 } },
      })
      .catch(() => null);
    const isGlobalAdmin =
      actor.normalizedRole === "PLATFORM_SUPER_ADMIN" ||
      actor.normalizedRole === "COMPANY_ADMIN" ||
      actor.normalizedRole === "SUPPORT_AGENT";
    if (!platRoom || (!isGlobalAdmin && !platRoom.members?.some((m: { adminId: string | null }) => m.adminId === actor.sub))) {
      return {
        allowed: false,
        isLocked: true,
        canModerate: false,
        roomTitle: "",
        roomType: "GROUP",
        subtype: null,
        broadcastOnly: false,
        tripId: null,
        memberUserIds: [],
      };
    }
    return {
      allowed: true,
      isLocked: Boolean(platRoom.isLocked),
      canModerate: isGlobalAdmin,
      roomTitle: platRoom.title,
      roomType: "GROUP",
      subtype: platRoom.roomType,
      broadcastOnly: false,
      tripId: null,
      memberUserIds: (platRoom.members ?? [])
        .map((m: { adminId: string | null }) => m.adminId)
        .filter((id): id is string => typeof id === "string"),
    };
  }
  if (!actor.schoolId) {
    return {
      allowed: false,
      isLocked: true,
      canModerate: false,
      roomTitle: "",
      roomType: "DM",
      subtype: null,
      broadcastOnly: false,
      tripId: null,
      memberUserIds: [],
    };
  }
  if (!hasDatabaseUrl()) {
    // Test / unprovisioned dev fallback: room access strictly confined to actor's own schoolId namespace
    return {
      allowed: true,
      isLocked: false,
      canModerate:
        actor.normalizedRole === "ADMIN" ||
        actor.normalizedRole === "PRINCIPAL" ||
        actor.normalizedRole === "PLATFORM_SUPER_ADMIN",
      roomTitle: "Conversation",
      roomType: "DM",
      subtype: null,
      broadcastOnly: false,
      tripId: null,
      memberUserIds: [actor.sub],
    };
  }

  const cacheKey = `${actor.schoolId}:${actor.sub}:${roomId}`;
  const cached = roomAccessCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  const res = await withTenantTx(actor.schoolId, async (tx) => {
    const room = await tx.chatRoom.findFirst({
      where: { id: roomId, schoolId: actor.schoolId },
      include: { members: { select: { userId: true, memberRoleInRoom: true }, take: 200 } },
    });
    if (!room) return null;
    const mem = room.members?.find((m: { userId: string }) => m.userId === actor.sub) ?? null;
    const isAdmin =
      actor.normalizedRole === "ADMIN" ||
      actor.normalizedRole === "PRINCIPAL" ||
      actor.normalizedRole === "PLATFORM_SUPER_ADMIN";
    if (!mem && !isAdmin) return null;

    let tripLocked = false;
    if (room.roomSubtype === "TRIP_CHAT" && room.tripId) {
      const trip = await tx.busTrip.findFirst({
        where: { id: room.tripId, schoolId: actor.schoolId },
        select: { status: true },
      });
      if (!trip || !["IN_PROGRESS", "PAUSED", "SOS_ALERT"].includes(String(trip.status))) {
        tripLocked = true;
      }
    }

    return {
      allowed: true,
      isLocked: Boolean(room.isLocked) || tripLocked,
      canModerate:
        isAdmin ||
        mem?.memberRoleInRoom === "OWNER" ||
        mem?.memberRoleInRoom === "MODERATOR",
      roomTitle: room.title as string,
      roomType: room.type as string,
      subtype: (room.roomSubtype as string | null) ?? null,
      broadcastOnly: Boolean(room.broadcastOnly),
      tripId: (room.tripId as string | null) ?? null,
      memberUserIds: (room.members ?? []).map((m: { userId: string }) => m.userId),
    };
  }).catch(() => null);

  if (!res) {
    return {
      allowed: false,
      isLocked: true,
      canModerate: false,
      roomTitle: "",
      roomType: "DM",
      subtype: null,
      broadcastOnly: false,
      tripId: null,
      memberUserIds: [],
    };
  }
  roomAccessCache.set(cacheKey, {
    value: res,
    expiresAt: Date.now() + ROOM_ACCESS_CACHE_TTL_MS,
  });
  return res;
}

export function createRealtimeServer(overrides?: Partial<RealtimeConfig>): RealtimeServerHandle {
  const config: RealtimeConfig = { ...loadRealtimeConfig(), ...overrides };

  let messagesTotal = 0;
  let callInitiationsTotal = 0;
  const activeCalls = new Map<string, ActiveCallState>();
  const memMessageOwners = new Map<string, { schoolId: string; roomId: string; senderId: string }>();
  const typingTimers = new Map<string, ReturnType<typeof setTimeout>>();
  const onlineSocketsByUser = new Map<string, number>();
  const rateLimiter = new SocketRateLimiter();

  const cachePruneTimer = setInterval(() => {
    const now = Date.now();
    for (const [k, v] of roomAccessCache) {
      if (v.expiresAt <= now) roomAccessCache.delete(k);
    }
  }, 5 * 60_000);
  cachePruneTimer.unref?.();

  const isRedisConfigured = Boolean(config.redisUrl && config.nodeEnv !== "test");
  let pubClient: Redis | null = null;
  let subClient: Redis | null = null;
  let bridgeSub: Redis | null = null;

  const handleHttp = (req: IncomingMessage, res: ServerResponse) => {
    const url = (req.url || "/").split("?")[0];
    if (url === "/") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          ok: true,
          service: "scholonix-realtime",
          message: "ScholoNix Socket.IO Realtime Server is running. Open the web app at http://localhost:3000",
          connections: io.engine.clientsCount,
          activeCalls: activeCalls.size,
          endpoints: {
            health: "/health",
            readiness: "/readiness",
            metrics: "/metrics",
            socketIo: "/socket.io/",
          },
        }),
      );
      return;
    }
    if (url === "/health") {
      res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      res.end(
        JSON.stringify({
          ok: true,
          service: "scholonix-realtime",
          connections: io.engine.clientsCount,
          activeCalls: activeCalls.size,
          redisAdapter: Boolean(pubClient && subClient),
          capabilities: {
            socketAuthReady: config.socketTokenSecret.length >= 16,
            realtimeKitConfigured: hasRealtimeKitConfigured(),
            corsOriginsCount: config.corsOrigins.length,
          },
          uptimeSeconds: Math.floor(process.uptime()),
        }),
      );
      return;
    }
    if (url === "/readiness") {
      const redisReady = !isRedisConfigured || pubClient?.status === "ready";
      const socketAuthReady = config.socketTokenSecret.length >= 16;
      const ready = redisReady && socketAuthReady;
      res.writeHead(ready ? 200 : 503, {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      });
      res.end(
        JSON.stringify({
          ready,
          redis: isRedisConfigured ? pubClient?.status ?? "disconnected" : "disabled",
          dbConfigured: hasDatabaseUrl(),
          capabilities: {
            socketAuthReady,
            realtimeKitConfigured: hasRealtimeKitConfigured(),
            corsOriginsCount: config.corsOrigins.length,
          },
        }),
      );
      return;
    }
    if (url === "/metrics") {
      if (config.metricsToken) {
        const auth = req.headers.authorization || "";
        const expected = `Bearer ${config.metricsToken}`;
        const a = Buffer.from(auth, "utf8");
        const b = Buffer.from(expected, "utf8");
        if (a.length === 0 || a.length !== b.length || !timingSafeEqual(a, b)) {
          res.writeHead(401, { "Content-Type": "text/plain", "Cache-Control": "no-store" });
          res.end("Unauthorized");
          return;
        }
      } else if (config.nodeEnv === "production") {
        res.writeHead(403, { "Content-Type": "text/plain", "Cache-Control": "no-store" });
        res.end("Forbidden: METRICS_TOKEN required in production");
        return;
      }
      res.writeHead(200, { "Content-Type": "text/plain; version=0.0.4" });
      res.end(
        [
          "# HELP scholonix_rt_connections Active Socket.IO client connections",
          "# TYPE scholonix_rt_connections gauge",
          `scholonix_rt_connections ${io.engine.clientsCount}`,
          "# HELP scholonix_rt_active_calls Active ringing or connected calls",
          "# TYPE scholonix_rt_active_calls gauge",
          `scholonix_rt_active_calls ${activeCalls.size}`,
          "# HELP scholonix_rt_messages_total Messages processed via Socket.IO",
          "# TYPE scholonix_rt_messages_total counter",
          `scholonix_rt_messages_total ${messagesTotal}`,
          "# HELP scholonix_rt_call_initiations_total Calls initiated via Socket.IO",
          "# TYPE scholonix_rt_call_initiations_total counter",
          `scholonix_rt_call_initiations_total ${callInitiationsTotal}`,
          "",
        ].join("\n"),
      );
      return;
    }
    res.writeHead(404, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "Not Found" }));
  };

  const httpServer = createServer(handleHttp);
  const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
    cors: {
      origin: (origin, cb) => {
        if (!origin) return cb(null, true);
        const isDevLan =
          config.nodeEnv !== "production" &&
          /^https?:\/\/(192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)(:\d+)?$/i.test(
            origin,
          );
        const isDevTunnel =
          config.nodeEnv !== "production" &&
          /^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/i.test(origin);
        if (
          config.corsOrigins.includes(origin) ||
          /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin) ||
          isDevLan ||
          isDevTunnel ||
          /^https:\/\/([a-z0-9-]+\.)?scholonix\.com$/i.test(origin)
        ) {
          return cb(null, true);
        }
        return cb(new Error("Origin not allowed by Socket.IO CORS policy."));
      },
      credentials: true,
    },
    transports: ["websocket", "polling"],
    pingInterval: 25_000,
    pingTimeout: 20_000,
    maxHttpBufferSize: 1 * 1024 * 1024,
  });

  if (isRedisConfigured && config.redisUrl) {
    pubClient = new Redis(config.redisUrl, { maxRetriesPerRequest: null, lazyConnect: true });
    subClient = pubClient.duplicate();
    bridgeSub = pubClient.duplicate();

    for (const [label, client] of [
      ["pub", pubClient],
      ["sub", subClient],
      ["bridge", bridgeSub],
    ] as const) {
      client.on("error", (err) => {
        logger.warn({ client: label, err: err.message }, "Redis client warning");
      });
    }

    io.adapter(createAdapter(pubClient, subClient));
    bridgeSub.on("message", (_channel, raw) => {
      try {
        const envelope = JSON.parse(raw) as { payload?: CommsBridgeEvent };
        const evt = envelope?.payload;
        if (!evt) return;
        dispatchBridgeEvent(evt);
      } catch {
        // Ignore malformed bridge payloads
      }
    });
  } else if (config.nodeEnv === "production") {
    logger.warn(
      "REDIS_URL not configured in production; Socket.IO running in single-instance memory mode.",
    );
  }

  function dispatchBridgeEvent(evt: CommsBridgeEvent) {
    if (evt.surface === "school") {
      switch (evt.kind) {
        case "ROOM_MESSAGE": {
          const targets = [
            buildTenantConvRoom(evt.schoolId, evt.roomId),
            ...(evt.memberUserIds ?? []).map((uid) => buildTenantUserRoom(evt.schoolId, uid)),
          ];
          io.to(targets).emit("message:new", {
            roomId: evt.roomId,
            message: evt.message,
          });
          break;
        }
        case "ROOM_MESSAGE_UPDATED": {
          const targets = [
            buildTenantConvRoom(evt.schoolId, evt.roomId),
            ...(evt.memberUserIds ?? []).map((uid) => buildTenantUserRoom(evt.schoolId, uid)),
          ];
          io.to(targets).emit("message:updated", {
            roomId: evt.roomId,
            message: evt.message,
          });
          break;
        }
        case "ROOM_MESSAGE_DELETED": {
          const targets = [
            buildTenantConvRoom(evt.schoolId, evt.roomId),
            ...(evt.memberUserIds ?? []).map((uid) => buildTenantUserRoom(evt.schoolId, uid)),
          ];
          io.to(targets).emit("message:deleted", {
            roomId: evt.roomId,
            messageId: evt.messageId,
            deletedByUserId: evt.deletedByUserId,
          });
          break;
        }
        case "ROOM_REACTION": {
          const targets = [
            buildTenantConvRoom(evt.schoolId, evt.roomId),
            ...(evt.memberUserIds ?? []).map((uid) => buildTenantUserRoom(evt.schoolId, uid)),
          ];
          io.to(targets).emit("message:reaction", {
            roomId: evt.roomId,
            messageId: evt.messageId,
            userId: evt.userId,
            emoji: evt.emoji,
            added: evt.added,
          });
          break;
        }
        case "ROOM_RECEIPT": {
          const targets = [
            buildTenantConvRoom(evt.schoolId, evt.roomId),
            ...Array.from(new Set([...(evt.memberUserIds ?? []), evt.receipt.userId])).map(
              (uid) => buildTenantUserRoom(evt.schoolId, uid),
            ),
          ];
          io.to(targets).emit("receipt:update", evt.receipt);
          break;
        }
        case "ROOM_LOCKED":
          invalidateRoomAccessCache(evt.schoolId, evt.roomId);
          io.to(buildTenantConvRoom(evt.schoolId, evt.roomId)).emit("conversation:locked", {
            roomId: evt.roomId,
            isLocked: evt.isLocked,
            reason: evt.reason,
          });
          break;
        case "USER_REVOKED": {
          invalidateRoomAccessCache(evt.schoolId, undefined, evt.userId);
          const userRoom = buildTenantUserRoom(evt.schoolId, evt.userId);
          io.to(userRoom).emit("auth:revoked", { reason: evt.reason });
          io.in(userRoom).disconnectSockets(true);
          break;
        }
        case "CALL_FORCE_END": {
          const call = activeCalls.get(evt.callId);
          if (call) {
            finalizeCall(call, "ENDED", null, evt.reason);
          }
          break;
        }
        case "GROUP_CALL_RING": {
          if (!activeCalls.has(evt.callId)) {
            activeCalls.set(evt.callId, {
              callId: evt.callId,
              schoolId: evt.schoolId,
              surface: "school",
              roomId: evt.roomId,
              callType: evt.callType,
              scope: evt.scope,
              rtcProvider: "REALTIMEKIT",
              tripId: null,
              callerUserId: evt.caller.userId,
              callerName: evt.caller.name,
              callerRole: evt.caller.role,
              targetUserIds: evt.targetUserIds,
              acceptedUserIds: new Set([evt.caller.userId]),
              meetingId: evt.meetingId,
              participantTokens: {},
              status: "RINGING",
              startedAtMs: Date.parse(evt.startedAt) || Date.now(),
              answeredAtMs: Date.now(),
              ringTimer: null,
            });
            broadcastCallStats();
          }
          for (const targetId of evt.targetUserIds) {
            if (targetId === evt.caller.userId) continue;
            io.to(buildTenantUserRoom(evt.schoolId, targetId)).emit("call:incoming", {
              callId: evt.callId,
              roomId: evt.roomId,
              roomTitle: evt.roomTitle,
              callType: evt.callType,
              scope: evt.scope,
              tripId: null,
              caller: evt.caller,
              rtcProvider: "REALTIMEKIT",
              meetingId: evt.meetingId,
              authToken: "",
              ringTimeoutSeconds: config.ringTimeoutSeconds,
              startedAt: evt.startedAt,
            });
          }
          break;
        }
        case "GROUP_CALL_ENDED": {
          const call = activeCalls.get(evt.callId);
          if (call) {
            finalizeCall(call, "ENDED", evt.endedByUserId, evt.reason);
          }
          break;
        }
      }
      return;
    }

    if (evt.kind === "PLATFORM_MESSAGE") {
      io.to(buildPlatformConvRoom(evt.roomId)).emit("message:new", {
        roomId: evt.roomId,
        message: evt.message as unknown as CommsMessageDTO,
      });
    } else if (evt.kind === "ADMIN_REVOKED") {
      const adminRoom = buildPlatformAdminRoom(evt.adminId);
      io.to(adminRoom).emit("auth:revoked", { reason: evt.reason });
      io.in(adminRoom).disconnectSockets(true);
    }
  }

  function broadcastCallStats() {
    const bySchool: Record<string, { activeCalls: number; onlineUsers: number }> = {};
    for (const c of activeCalls.values()) {
      if (c.schoolId && c.status !== "ENDED" && c.status !== "MISSED" && c.status !== "DECLINED") {
        const prev = bySchool[c.schoolId] ?? { activeCalls: 0, onlineUsers: 0 };
        prev.activeCalls += 1;
        bySchool[c.schoolId] = prev;
      }
    }
    io.to(PLATFORM_MONITOR_ROOM).emit("monitor:call_stats", {
      activeCallsCount: activeCalls.size,
      onlineUsersCount: onlineSocketsByUser.size,
      bySchool,
    });
  }

  function finalizeCall(
    call: ActiveCallState,
    status: "ENDED" | "MISSED" | "DECLINED",
    endedByUserId: string | null,
    reason: string,
  ) {
    if (call.status === "ENDED" || call.status === "MISSED" || call.status === "DECLINED") return;
    call.status = status;
    if (call.ringTimer) {
      clearTimeout(call.ringTimer);
      call.ringTimer = null;
    }
    const endedAtMs = Date.now();
    const durationSeconds =
      call.answeredAtMs !== null ? Math.max(0, Math.round((endedAtMs - call.answeredAtMs) / 1000)) : 0;
    activeCalls.delete(call.callId);

    const targets = new Set<string>([call.callerUserId, ...call.targetUserIds]);
    for (const uid of targets) {
      const targetRoom =
        call.surface === "school" && call.schoolId
          ? buildTenantUserRoom(call.schoolId, uid)
          : buildPlatformAdminRoom(uid);
      if (status === "MISSED") {
        io.to(targetRoom).emit("call:missed", {
          callId: call.callId,
          roomId: call.roomId,
          callerUserId: call.callerUserId,
        });
      }
      io.to(targetRoom).emit("call:ended", {
        callId: call.callId,
        roomId: call.roomId,
        endedByUserId,
        reason,
        durationSeconds,
      });
    }

    if (call.surface === "school" && call.schoolId && hasDatabaseUrl()) {
      const schoolId = call.schoolId;
      const callLabel = call.callType === "VIDEO" ? "Video Call" : "Audio Call";
      const durText =
        durationSeconds >= 60
          ? `${Math.floor(durationSeconds / 60)}m ${durationSeconds % 60}s`
          : `${durationSeconds}s`;
      const eventBody =
        status === "MISSED"
          ? `Missed ${callLabel}`
          : status === "DECLINED"
            ? `${callLabel} declined`
            : `${callLabel} • ${durText}`;

      void withTenantTx(schoolId, async (tx) => {
        await tx.callLog.updateMany({
          where: { id: call.callId, schoolId },
          data: {
            status,
            endedAt: new Date(endedAtMs),
            durationSeconds,
            endReason: reason,
          },
        });
        const eventMsg = await tx.chatMessage.create({
          data: {
            schoolId,
            roomId: call.roomId,
            senderId: call.callerUserId,
            senderName: call.callerName,
            senderRole: call.callerRole,
            messageType: "CALL_EVENT",
            body: eventBody,
            metadataJson: { callId: call.callId, callType: call.callType, status, durationSeconds },
          },
        });
        await tx.chatRoom.updateMany({
          where: { id: call.roomId, schoolId },
          data: { lastMessageAt: eventMsg.createdAt, lastMessagePreview: eventBody },
        });
        if (status === "MISSED" && call.targetUserIds.length > 0) {
          await tx.chatRoomMember.updateMany({
            where: {
              schoolId,
              roomId: call.roomId,
              userId: { in: call.targetUserIds },
            },
            data: { unreadCount: { increment: 1 } },
          });
        }
        const callEventTargets = [
          buildTenantConvRoom(schoolId, call.roomId),
          ...Array.from(targets).map((uid) => buildTenantUserRoom(schoolId, uid)),
        ];
        io.to(callEventTargets).emit("message:new", {
          roomId: call.roomId,
          message: {
            id: eventMsg.id,
            roomId: eventMsg.roomId,
            schoolId: eventMsg.schoolId,
            senderId: eventMsg.senderId,
            senderName: eventMsg.senderName,
            senderRole: eventMsg.senderRole,
            messageType: "CALL_EVENT",
            body: eventBody,
            clientTempId: null,
            replyToMessageId: null,
            replyToSnippet: null,
            attachmentId: null,
            attachment: null,
            metadata: { callId: call.callId, callType: call.callType, status, durationSeconds },
            reactions: [],
            receiptStatus: "SENT",
            deliveredCount: 0,
            readCount: 0,
            editedAt: null,
            deletedAt: null,
            createdAt: new Date(eventMsg.createdAt).toISOString(),
            updatedAt: new Date(eventMsg.updatedAt).toISOString(),
          },
        });
      })
        .then(() => {
          void invalidateCommsRoomCache(schoolId, call.roomId, Array.from(targets));
        })
        .catch(() => {});

      if (status === "MISSED") {
        void notifyOfflineMembersViaPush({
          schoolId,
          roomId: call.roomId,
          senderUserId: call.callerUserId,
          kind: "MISSED_CALL",
          title: `Missed ${callLabel}`,
          body: `${call.callerName} tried to call you`,
          callId: call.callId,
          explicitTargetUserIds: call.targetUserIds,
          isUserOnline: (uid) => (onlineSocketsByUser.get(`${schoolId}:${uid}`) ?? 0) > 0,
        }).catch(() => {});
      }
    }
    broadcastCallStats();
  }

  // Handshake authentication middleware — NEVER trusts client-sent schoolId/userId/role
  io.use(async (socket, next) => {
    try {
      const rawToken =
        (typeof socket.handshake.auth?.token === "string" && socket.handshake.auth.token) ||
        (socket.handshake.headers.authorization || "").replace(/^Bearer\s+/i, "").trim();
      const claims = await verifyHandshakeTicket(rawToken, config.socketTokenSecret, pubClient);
      socket.data.actor = claims;
      next();
    } catch (err) {
      next(new Error(err instanceof Error ? err.message : "Unauthorized"));
    }
  });

  io.on("connection", (socket: TypedSocket) => {
    const actor = socket.data.actor;
    const userKey =
      actor.surface === "school" && actor.schoolId
        ? `${actor.schoolId}:${actor.sub}`
        : `platform:${actor.sub}`;

    // Join personal room for incoming calls, notifications, and forced revocation
    if (actor.surface === "school" && actor.schoolId) {
      void socket.join(buildTenantUserRoom(actor.schoolId, actor.sub));
      void socket.join(`tenant:${actor.schoolId}:school`);
      if (actor.normalizedRole === "ADMIN" || actor.normalizedRole === "PRINCIPAL") {
        void socket.join(buildTenantSchoolMonitorRoom(actor.schoolId));
      }
    } else {
      void socket.join(buildPlatformAdminRoom(actor.sub));
      void socket.join(PLATFORM_MONITOR_ROOM);
    }

    const prevCount = onlineSocketsByUser.get(userKey) ?? 0;
    onlineSocketsByUser.set(userKey, prevCount + 1);
    if (actor.surface === "school" && actor.schoolId) {
      const nowIso = new Date().toISOString();
      if (prevCount === 0) {
        socket.to(`tenant:${actor.schoolId}:school`).emit("presence:update", {
          userId: actor.sub,
          schoolId: actor.schoolId,
          status: "online",
          lastSeenAt: nowIso,
        });
        if (pubClient && pubClient.status === "ready") {
          void pubClient.setex(`comms:presence:${actor.schoolId}:${actor.sub}`, 120, "online").catch(() => {});
        }
      }
      // Send initial snapshot of online users inside the same school tenant
      const prefix = `${actor.schoolId}:`;
      for (const [k, count] of onlineSocketsByUser) {
        if (count > 0 && k.startsWith(prefix)) {
          const otherUid = k.slice(prefix.length);
          if (otherUid !== actor.sub) {
            socket.emit("presence:update", {
              userId: otherUid,
              schoolId: actor.schoolId,
              status: "online",
              lastSeenAt: nowIso,
            });
          }
        }
      }
    }
    broadcastCallStats();

    socket.on("conversation:join", async (raw, ack) => {
      const parsed = socketJoinRoomSchema.safeParse(raw);
      if (!parsed.success) {
        return ack?.({ ok: false, code: "INVALID_PAYLOAD", error: "Invalid roomId." });
      }
      const access = await verifyRoomAccess(actor, parsed.data.roomId);
      if (!access.allowed) {
        return ack?.({ ok: false, code: "FORBIDDEN", error: "Access denied to conversation." });
      }
      const socketRoom =
        actor.surface === "school" && actor.schoolId
          ? buildTenantConvRoom(actor.schoolId, parsed.data.roomId)
          : buildPlatformConvRoom(parsed.data.roomId);
      await socket.join(socketRoom);
      ack?.({ ok: true, data: { roomId: parsed.data.roomId, joined: true } });
    });

    socket.on("conversation:leave", (raw) => {
      const parsed = socketJoinRoomSchema.safeParse(raw);
      if (!parsed.success) return;
      const socketRoom =
        actor.surface === "school" && actor.schoolId
          ? buildTenantConvRoom(actor.schoolId, parsed.data.roomId)
          : buildPlatformConvRoom(parsed.data.roomId);
      void socket.leave(socketRoom);
    });

    socket.on("message:send", async (raw, ack) => {
      if (!rateLimiter.allow(`msg:${actor.sub}`, 25, 5000)) {
        return ack?.({ ok: false, code: "RATE_LIMITED", error: "Slow down — too many messages." });
      }
      const parsed = socketSendMessageSchema.safeParse(raw);
      if (!parsed.success) {
        return ack?.({ ok: false, code: "INVALID_PAYLOAD", error: "Invalid message payload." });
      }
      const access = await verifyRoomAccess(actor, parsed.data.roomId);
      if (!access.allowed) {
        return ack?.({ ok: false, code: "FORBIDDEN", error: "Not a member of this conversation." });
      }
      if (access.isLocked) {
        return ack?.({ ok: false, code: "ROOM_LOCKED", error: "This conversation is locked." });
      }
      if (access.broadcastOnly && !access.canModerate && actor.normalizedRole !== "TEACHER") {
        return ack?.({
          ok: false,
          code: "BROADCAST_ONLY",
          error: "Only moderators can post in broadcast channels.",
        });
      }

      const nowIso = new Date().toISOString();
      let message: CommsMessageDTO = {
        id: randomUUID(),
        roomId: parsed.data.roomId,
        schoolId: actor.schoolId || "platform",
        senderId: actor.sub,
        senderName: actor.displayName,
        senderRole: actor.normalizedRole,
        messageType: parsed.data.messageType,
        body: parsed.data.body.trim(),
        clientTempId: parsed.data.clientTempId ?? null,
        replyToMessageId: parsed.data.replyToMessageId ?? null,
        replyToSnippet: parsed.data.replyToSnippet ?? null,
        attachmentId: parsed.data.attachmentId ?? null,
        attachment: null,
        metadata: parsed.data.metadata ?? null,
        reactions: [],
        receiptStatus: "SENT",
        deliveredCount: 0,
        readCount: 0,
        editedAt: null,
        deletedAt: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      let duplicate = false;

      if (actor.surface === "school" && actor.schoolId && hasDatabaseUrl()) {
        // Single-transaction write path; also hydrates attachment metadata when attachmentId is provided
        // so live recipients can immediately render voice notes, images, and files without reload.
        let persisted: {
          row: { id: string; createdAt: Date; updatedAt: Date };
          attachment: CommsAttachmentSummary | null;
          duplicate: boolean;
        } | null = null;
        const mapAtt = (
          att: {
            id: string;
            fileName: string;
            mimeType: string;
            fileSizeBytes: number | bigint;
            storageProvider: string;
            storageKey: string;
          } | null,
        ): CommsAttachmentSummary | null =>
          att
            ? {
                id: att.id,
                fileName: att.fileName,
                mimeType: att.mimeType,
                fileSizeBytes: Number(att.fileSizeBytes ?? 0),
                storageProvider: att.storageProvider,
                downloadUrl: `/api/school/communication-hub/asset?key=${encodeURIComponent(att.storageKey)}&provider=${encodeURIComponent(att.storageProvider)}&download=1`,
              }
            : null;
        try {
          persisted = await withTenantTx(actor.schoolId, async (tx) => {
            const row = await tx.chatMessage.create({
              data: {
                schoolId: actor.schoolId,
                roomId: parsed.data.roomId,
                senderId: actor.sub,
                senderName: actor.displayName,
                senderRole: actor.normalizedRole,
                messageType: parsed.data.messageType,
                body: parsed.data.body.trim(),
                clientTempId: parsed.data.clientTempId ?? null,
                replyToMessageId: parsed.data.replyToMessageId ?? null,
                attachmentId: parsed.data.attachmentId ?? null,
                metadataJson: parsed.data.metadata ?? undefined,
              },
              select: { id: true, createdAt: true, updatedAt: true },
            });
            const attRow = parsed.data.attachmentId
              ? await tx.communicationAttachment.findFirst({
                  where: { id: parsed.data.attachmentId, schoolId: actor.schoolId },
                  select: {
                    id: true,
                    fileName: true,
                    mimeType: true,
                    fileSizeBytes: true,
                    storageProvider: true,
                    storageKey: true,
                  },
                })
              : null;
            return { row, attachment: mapAtt(attRow), duplicate: false };
          });
        } catch (err: unknown) {
          const code = (err as { code?: string })?.code;
          if (code === "P2002" && parsed.data.clientTempId) {
            // Query duplicate in a fresh transaction (Postgres aborts tx on P2002)
            persisted = await withTenantTx(actor.schoolId, async (tx) => {
              const existing = await tx.chatMessage.findFirst({
                where: {
                  schoolId: actor.schoolId,
                  senderId: actor.sub,
                  clientTempId: parsed.data.clientTempId,
                },
                select: { id: true, createdAt: true, updatedAt: true, attachmentId: true },
              });
              if (!existing) return null;
              const attRow = existing.attachmentId
                ? await tx.communicationAttachment.findFirst({
                    where: { id: existing.attachmentId, schoolId: actor.schoolId },
                    select: {
                      id: true,
                      fileName: true,
                      mimeType: true,
                      fileSizeBytes: true,
                      storageProvider: true,
                      storageKey: true,
                    },
                  })
                : null;
              return { row: existing, attachment: mapAtt(attRow), duplicate: true };
            }).catch(() => null);
          }
        }

        if (persisted) {
          duplicate = persisted.duplicate;
          message = {
            ...message,
            id: persisted.row.id,
            attachment: persisted.attachment,
            createdAt: new Date(persisted.row.createdAt).toISOString(),
            updatedAt: new Date(persisted.row.updatedAt).toISOString(),
          };

          if (!duplicate) {
            const previewText =
              parsed.data.messageType === "AUDIO"
                ? "Voice note"
                : parsed.data.messageType === "IMAGE"
                  ? "Photo"
                  : parsed.data.messageType === "PDF"
                    ? "PDF document"
                    : parsed.data.body.trim().slice(0, 120);
            const roomId = parsed.data.roomId;
            const schoolId = actor.schoolId;
            const senderId = actor.sub;
            const createdAt = persisted.row.createdAt;
            // Background metadata bump + cache invalidation so ack & live fan-out return immediately
            void withTenantTx(schoolId, async (tx) => {
              await Promise.all([
                tx.chatRoom.updateMany({
                  where: { id: roomId, schoolId },
                  data: { lastMessageAt: createdAt, lastMessagePreview: previewText },
                }),
                tx.chatRoomMember.updateMany({
                  where: { schoolId, roomId, userId: { not: senderId } },
                  data: { unreadCount: { increment: 1 } },
                }),
              ]);
            })
              .then(() => {
                void invalidateCommsRoomCache(schoolId, roomId, access.memberUserIds);
              })
              .catch(() => {});
          }
        }
      }

      if (!duplicate) {
        if (memMessageOwners.size >= 10_000) {
          const oldest = memMessageOwners.keys().next().value;
          if (oldest) memMessageOwners.delete(oldest);
        }
        memMessageOwners.set(message.id, {
          schoolId: actor.schoolId || "platform",
          roomId: parsed.data.roomId,
          senderId: actor.sub,
        });
      }

      messagesTotal += 1;
      const socketRoom =
        actor.surface === "school" && actor.schoolId
          ? buildTenantConvRoom(actor.schoolId, parsed.data.roomId)
          : buildPlatformConvRoom(parsed.data.roomId);

      if (!duplicate) {
        const msgTargets =
          actor.surface === "school" && actor.schoolId
            ? [
                socketRoom,
                ...access.memberUserIds.map((uid) => buildTenantUserRoom(actor.schoolId!, uid)),
              ]
            : [socketRoom];
        io.to(msgTargets).emit("message:new", { roomId: parsed.data.roomId, message });
        if (actor.surface === "school" && actor.schoolId) {
          const schoolId = actor.schoolId;
          void notifyOfflineMembersViaPush({
            schoolId,
            roomId: parsed.data.roomId,
            senderUserId: actor.sub,
            kind: "NEW_MESSAGE",
            title: access.roomType === "DM" ? actor.displayName : access.roomTitle,
            body: message.messageType === "AUDIO" ? "Sent a voice note" : message.body,
            isUserOnline: (uid) => (onlineSocketsByUser.get(`${schoolId}:${uid}`) ?? 0) > 0,
          }).catch(() => {});
        }
      }
      ack?.({ ok: true, data: { message, duplicate } });
    });

    socket.on("message:edit", async (raw, ack) => {
      const parsed = socketEditMessageSchema.safeParse(raw);
      if (!parsed.success) return ack?.({ ok: false, code: "INVALID_PAYLOAD" });
      const access = await verifyRoomAccess(actor, parsed.data.roomId);
      if (!access.allowed) return ack?.({ ok: false, code: "FORBIDDEN" });
      if (access.isLocked) {
        return ack?.({ ok: false, code: "ROOM_LOCKED", error: "This conversation is locked." });
      }

      const now = new Date();
      let existingMeta: {
        messageType: string;
        attachmentId: string | null;
        createdAt: Date;
      } | null = null;
      if (actor.surface === "school" && actor.schoolId && hasDatabaseUrl()) {
        const res = await withTenantTx(actor.schoolId, async (tx) => {
          const existing = await tx.chatMessage.findFirst({
            where: {
              id: parsed.data.messageId,
              schoolId: actor.schoolId,
              roomId: parsed.data.roomId,
              senderId: actor.sub,
              deletedAt: null,
            },
            select: { id: true, messageType: true, attachmentId: true, createdAt: true },
          });
          if (!existing) return null;
          await tx.chatMessage.update({
            where: { id: existing.id },
            data: { body: parsed.data.body.trim(), editedAt: now },
          });
          return existing;
        }).catch(() => null);
        if (!res) {
          return ack?.({ ok: false, code: "FORBIDDEN", error: "You can only edit your own messages." });
        }
        existingMeta = res;
      } else {
        const memOwner = memMessageOwners.get(parsed.data.messageId);
        if (!memOwner || memOwner.senderId !== actor.sub || memOwner.roomId !== parsed.data.roomId) {
          return ack?.({ ok: false, code: "FORBIDDEN", error: "You can only edit your own messages." });
        }
      }

      const nowIso = now.toISOString();
      const updatedMsg: CommsMessageDTO = {
        id: parsed.data.messageId,
        roomId: parsed.data.roomId,
        schoolId: actor.schoolId || "platform",
        senderId: actor.sub,
        senderName: actor.displayName,
        senderRole: actor.normalizedRole,
        messageType: (existingMeta?.messageType as CommsMessageDTO["messageType"]) || "TEXT",
        body: parsed.data.body.trim(),
        clientTempId: null,
        replyToMessageId: null,
        replyToSnippet: null,
        attachmentId: existingMeta?.attachmentId ?? null,
        attachment: null,
        metadata: null,
        reactions: [],
        receiptStatus: "SENT",
        deliveredCount: 0,
        readCount: 0,
        editedAt: nowIso,
        deletedAt: null,
        createdAt: existingMeta ? new Date(existingMeta.createdAt).toISOString() : nowIso,
        updatedAt: nowIso,
      };
      const socketRoom =
        actor.surface === "school" && actor.schoolId
          ? buildTenantConvRoom(actor.schoolId, parsed.data.roomId)
          : buildPlatformConvRoom(parsed.data.roomId);
      const targets =
        actor.surface === "school" && actor.schoolId
          ? [
              socketRoom,
              ...access.memberUserIds.map((uid) => buildTenantUserRoom(actor.schoolId!, uid)),
            ]
          : [socketRoom];
      io.to(targets).emit("message:updated", { roomId: parsed.data.roomId, message: updatedMsg });
      if (actor.surface === "school" && actor.schoolId) {
        void invalidateCommsRoomCache(actor.schoolId, parsed.data.roomId, access.memberUserIds);
      }
      ack?.({ ok: true, data: { message: updatedMsg } });
    });

    socket.on("message:delete", async (raw, ack) => {
      const parsed = socketDeleteMessageSchema.safeParse(raw);
      if (!parsed.success) return ack?.({ ok: false, code: "INVALID_PAYLOAD" });
      const access = await verifyRoomAccess(actor, parsed.data.roomId);
      if (!access.allowed) return ack?.({ ok: false, code: "FORBIDDEN" });
      if (access.isLocked && !access.canModerate) {
        return ack?.({ ok: false, code: "ROOM_LOCKED", error: "This conversation is locked." });
      }

      if (actor.surface === "school" && actor.schoolId && hasDatabaseUrl()) {
        const count = await withTenantTx(actor.schoolId, async (tx) => {
          const res = await tx.chatMessage.updateMany({
            where: {
              id: parsed.data.messageId,
              schoolId: actor.schoolId,
              roomId: parsed.data.roomId,
              deletedAt: null,
              ...(access.canModerate ? {} : { senderId: actor.sub }),
            },
            data: { deletedAt: new Date(), deletedByUserId: actor.sub },
          });
          return res.count;
        }).catch(() => 0);
        if (count <= 0) {
          return ack?.({
            ok: false,
            code: "FORBIDDEN",
            error: "You cannot delete this message.",
          });
        }
      } else {
        const memOwner = memMessageOwners.get(parsed.data.messageId);
        if (
          !memOwner ||
          memOwner.roomId !== parsed.data.roomId ||
          (!access.canModerate && memOwner.senderId !== actor.sub)
        ) {
          return ack?.({
            ok: false,
            code: "FORBIDDEN",
            error: "You cannot delete this message.",
          });
        }
        memMessageOwners.delete(parsed.data.messageId);
      }

      const socketRoom =
        actor.surface === "school" && actor.schoolId
          ? buildTenantConvRoom(actor.schoolId, parsed.data.roomId)
          : buildPlatformConvRoom(parsed.data.roomId);
      const targets =
        actor.surface === "school" && actor.schoolId
          ? [
              socketRoom,
              ...access.memberUserIds.map((uid) => buildTenantUserRoom(actor.schoolId!, uid)),
            ]
          : [socketRoom];
      io.to(targets).emit("message:deleted", {
        roomId: parsed.data.roomId,
        messageId: parsed.data.messageId,
        deletedByUserId: actor.sub,
      });
      if (actor.surface === "school" && actor.schoolId) {
        void invalidateCommsRoomCache(actor.schoolId, parsed.data.roomId, access.memberUserIds);
      }
      ack?.({ ok: true, data: { messageId: parsed.data.messageId } });
    });

    socket.on("message:react", async (raw, ack) => {
      const parsed = socketReactionSchema.safeParse(raw);
      if (!parsed.success) return ack?.({ ok: false, code: "INVALID_PAYLOAD" });
      const access = await verifyRoomAccess(actor, parsed.data.roomId);
      if (!access.allowed) return ack?.({ ok: false, code: "FORBIDDEN" });

      let added = true;
      if (actor.surface === "school" && actor.schoolId && hasDatabaseUrl()) {
        const res = await withTenantTx(actor.schoolId, async (tx) => {
          const existing = await tx.chatMessageReaction.findFirst({
            where: {
              schoolId: actor.schoolId,
              messageId: parsed.data.messageId,
              userId: actor.sub,
              emoji: parsed.data.emoji,
            },
          });
          if (existing) {
            await tx.chatMessageReaction.delete({ where: { id: existing.id } });
            return false;
          }
          await tx.chatMessageReaction.create({
            data: {
              schoolId: actor.schoolId,
              roomId: parsed.data.roomId,
              messageId: parsed.data.messageId,
              userId: actor.sub,
              emoji: parsed.data.emoji,
            },
          });
          return true;
        }).catch(() => true);
        added = res ?? true;
      }

      const socketRoom =
        actor.surface === "school" && actor.schoolId
          ? buildTenantConvRoom(actor.schoolId, parsed.data.roomId)
          : buildPlatformConvRoom(parsed.data.roomId);
      const targets =
        actor.surface === "school" && actor.schoolId
          ? [
              socketRoom,
              ...access.memberUserIds.map((uid) => buildTenantUserRoom(actor.schoolId!, uid)),
            ]
          : [socketRoom];
      io.to(targets).emit("message:reaction", {
        roomId: parsed.data.roomId,
        messageId: parsed.data.messageId,
        userId: actor.sub,
        emoji: parsed.data.emoji,
        added,
      });
      if (actor.surface === "school" && actor.schoolId) {
        void invalidateCommsRoomCache(actor.schoolId, parsed.data.roomId);
      }
      ack?.({ ok: true, data: { added } });
    });

    for (const [evName, status] of [
      ["receipt:delivered", "DELIVERED"],
      ["receipt:read", "READ"],
    ] as const) {
      socket.on(evName, async (raw) => {
        const parsed = socketReceiptSchema.safeParse({
          roomId: raw?.roomId,
          status,
          messageIds: raw?.messageIds,
        });
        if (!parsed.success) return;
        const access = await verifyRoomAccess(actor, parsed.data.roomId);
        if (!access.allowed) return;

        if (actor.surface === "school" && actor.schoolId && hasDatabaseUrl()) {
          const now = new Date();
          const uniqueMessageIds = Array.from(new Set(parsed.data.messageIds));
          await withTenantTx(actor.schoolId, async (tx) => {
            if (uniqueMessageIds.length > 0) {
              await tx.chatMessageReceipt.createMany({
                data: uniqueMessageIds.map((messageId) => ({
                  schoolId: actor.schoolId,
                  roomId: parsed.data.roomId,
                  messageId,
                  userId: actor.sub,
                  status,
                  deliveredAt: now,
                  readAt: status === "READ" ? now : null,
                })),
                skipDuplicates: true,
              });
              if (status === "READ") {
                await tx.chatMessageReceipt.updateMany({
                  where: {
                    schoolId: actor.schoolId,
                    roomId: parsed.data.roomId,
                    userId: actor.sub,
                    messageId: { in: uniqueMessageIds },
                    status: { not: "READ" },
                  },
                  data: { status: "READ", readAt: now, deliveredAt: now },
                });
              }
            }
            if (status === "READ") {
              await tx.chatRoomMember.updateMany({
                where: {
                  schoolId: actor.schoolId,
                  roomId: parsed.data.roomId,
                  userId: actor.sub,
                },
                data: { lastReadAt: now, lastDeliveredAt: now, unreadCount: 0 },
              });
            }
          })
            .then(() => {
              void invalidateCommsRoomCache(
                actor.schoolId,
                parsed.data.roomId,
                status === "READ" ? [actor.sub] : undefined,
              );
            })
            .catch(() => {});
        }

        const receiptPayload = {
          roomId: parsed.data.roomId,
          userId: actor.sub,
          status,
          messageIds: parsed.data.messageIds,
          upToCreatedAt: new Date().toISOString(),
        };
        const socketRoom =
          actor.surface === "school" && actor.schoolId
            ? buildTenantConvRoom(actor.schoolId, parsed.data.roomId)
            : buildPlatformConvRoom(parsed.data.roomId);
        const receiptTargets =
          actor.surface === "school" && actor.schoolId
            ? [
                socketRoom,
                ...Array.from(new Set([...access.memberUserIds, actor.sub])).map((uid) =>
                  buildTenantUserRoom(actor.schoolId!, uid),
                ),
              ]
            : [socketRoom, buildPlatformAdminRoom(actor.sub)];
        io.to(receiptTargets).emit("receipt:update", receiptPayload);
      });
    }

    socket.on("typing:start", async (raw) => {
      const parsed = socketTypingSchema.safeParse(raw);
      if (!parsed.success) return;
      const access = await verifyRoomAccess(actor, parsed.data.roomId);
      if (!access.allowed) return;

      const socketRoom =
        actor.surface === "school" && actor.schoolId
          ? buildTenantConvRoom(actor.schoolId, parsed.data.roomId)
          : buildPlatformConvRoom(parsed.data.roomId);
      void socket.join(socketRoom);
      const typingTargets =
        actor.surface === "school" && actor.schoolId
          ? [
              socketRoom,
              ...access.memberUserIds
                .filter((uid) => uid !== actor.sub)
                .map((uid) => buildTenantUserRoom(actor.schoolId!, uid)),
            ]
          : [socketRoom];
      socket.to(typingTargets).emit("typing:update", {
        roomId: parsed.data.roomId,
        userId: actor.sub,
        userName: actor.displayName,
        isTyping: true,
      });

      const timerKey = `${socket.id}:${parsed.data.roomId}`;
      const existing = typingTimers.get(timerKey);
      if (existing) clearTimeout(existing);
      typingTimers.set(
        timerKey,
        setTimeout(() => {
          typingTimers.delete(timerKey);
          socket.to(typingTargets).emit("typing:update", {
            roomId: parsed.data.roomId,
            userId: actor.sub,
            userName: actor.displayName,
            isTyping: false,
          });
        }, 4000),
      );
    });

    socket.on("typing:stop", (raw) => {
      const parsed = socketTypingSchema.safeParse(raw);
      if (!parsed.success) return;
      const timerKey = `${socket.id}:${parsed.data.roomId}`;
      const existing = typingTimers.get(timerKey);
      if (existing) {
        clearTimeout(existing);
        typingTimers.delete(timerKey);
      }
      const socketRoom =
        actor.surface === "school" && actor.schoolId
          ? buildTenantConvRoom(actor.schoolId, parsed.data.roomId)
          : buildPlatformConvRoom(parsed.data.roomId);
      socket.to(socketRoom).emit("typing:update", {
        roomId: parsed.data.roomId,
        userId: actor.sub,
        userName: actor.displayName,
        isTyping: false,
      });
    });

    socket.on("presence:set", (raw) => {
      const parsed = socketPresenceSetSchema.safeParse(raw);
      if (!parsed.success || !actor.schoolId) return;
      socket.to(`tenant:${actor.schoolId}:school`).emit("presence:update", {
        userId: actor.sub,
        schoolId: actor.schoolId,
        status: parsed.data.status,
        lastSeenAt: new Date().toISOString(),
      });
    });

    socket.on("sync:catchup", async (raw, ack) => {
      const parsed = socketSyncCatchupSchema.safeParse(raw);
      if (!parsed.success) return ack?.({ ok: false, code: "INVALID_PAYLOAD" });
      const messagesByRoom: Record<string, CommsMessageDTO[]> = {};
      if (actor.surface === "school" && actor.schoolId && hasDatabaseUrl()) {
        for (const item of parsed.data.rooms) {
          const access = await verifyRoomAccess(actor, item.roomId);
          if (!access.allowed) continue;
          const rows = await withTenantTx(actor.schoolId, async (tx) => {
            return tx.chatMessage.findMany({
              where: {
                schoolId: actor.schoolId,
                roomId: item.roomId,
                ...(item.since ? { createdAt: { gt: new Date(item.since) } } : {}),
              },
              orderBy: { createdAt: "asc" },
              take: 100,
            });
          }).catch(() => []);
          messagesByRoom[item.roomId] = (rows ?? []).map((m: any) => ({
            id: m.id,
            roomId: m.roomId,
            schoolId: m.schoolId,
            senderId: m.senderId,
            senderName: m.senderName,
            senderRole: m.senderRole,
            messageType: m.messageType || "TEXT",
            body: m.deletedAt ? "This message was deleted." : m.body,
            clientTempId: m.clientTempId ?? null,
            replyToMessageId: m.replyToMessageId ?? null,
            replyToSnippet: null,
            attachmentId: m.attachmentId ?? null,
            attachment: null,
            metadata: m.metadataJson ?? null,
            reactions: [],
            receiptStatus: "DELIVERED",
            deliveredCount: 0,
            readCount: 0,
            editedAt: m.editedAt ? new Date(m.editedAt).toISOString() : null,
            deletedAt: m.deletedAt ? new Date(m.deletedAt).toISOString() : null,
            createdAt: new Date(m.createdAt).toISOString(),
            updatedAt: new Date(m.updatedAt).toISOString(),
          }));
        }
      }
      ack?.({ ok: true, data: { messagesByRoom } });
    });

    // =========================================================================
    // CLOUDFLARE REALTIMEKIT CALL SIGNALING
    // =========================================================================
    socket.on("call:initiate", async (raw, ack) => {
      if (!rateLimiter.allow(`call:${actor.sub}`, 6, 60_000)) {
        return ack?.({ ok: false, code: "RATE_LIMITED", error: "Too many call attempts. Try again shortly." });
      }
      const parsed = socketCallInitiateSchema.safeParse(raw);
      if (!parsed.success) {
        return ack?.({ ok: false, code: "INVALID_PAYLOAD", error: "Invalid call payload." });
      }
      const access = await verifyRoomAccess(actor, parsed.data.roomId);
      if (!access.allowed) {
        return ack?.({ ok: false, code: "FORBIDDEN", error: "Access denied to call room." });
      }
      const policyCheck = validateSocketCallInitiation({
        actorRole: actor.normalizedRole,
        roomType: access.roomType,
        subtype: access.subtype,
        scope: parsed.data.scope,
        isLocked: access.isLocked,
        callType: parsed.data.callType,
      });
      if (!policyCheck.ok) {
        return ack?.({
          ok: false,
          code: policyCheck.code,
          error: policyCheck.error,
        });
      }

      const targetUserIds = Array.from(
        new Set(parsed.data.targetUserIds.filter((id) => id !== actor.sub)),
      );
      if (targetUserIds.length === 0) {
        return ack?.({ ok: false, code: "NO_TARGETS", error: "No callee specified." });
      }

      let callId = randomUUID();
      const scope =
        parsed.data.scope ??
        (access.subtype === "TRIP_CHAT"
          ? "TRIP"
          : access.roomType === "CLASS"
            ? "CLASS"
            : access.roomType === "GROUP"
              ? "GROUP"
              : "DM");

      const isGroupOrClass =
        scope === "GROUP" ||
        scope === "CLASS" ||
        access.roomType === "GROUP" ||
        access.roomType === "CLASS" ||
        targetUserIds.length > 1;
      const rtcProvider: CommsRtcProvider = isGroupOrClass ? "REALTIMEKIT" : "WEBRTC";

      let meetingId = "";
      let hostAuthToken = "";
      let participantTokens: Record<string, string> = {};

      if (rtcProvider === "REALTIMEKIT") {
        const rtkConfig = resolveRealtimeKitConfig();
        if (!rtkConfig) {
          return ack?.({
            ok: false,
            code: "RTC_NOT_CONFIGURED",
            error:
              "Cloudflare RealtimeKit is not configured for group calls. Set CF_ACCOUNT_ID, CF_REALTIME_APP_ID, and CF_API_TOKEN.",
          });
        }
        try {
          const rtkSession = await createRealtimeKitCallSession({
            config: rtkConfig,
            title: `ScholoNix · ${access.roomTitle || "Call"}`,
            hostUser: { userId: actor.sub, name: actor.displayName },
            participants: targetUserIds.map((uid) => ({ userId: uid, name: "Member" })),
          });
          meetingId = rtkSession.meetingId;
          hostAuthToken = rtkSession.hostAuthToken;
          participantTokens = {
            [actor.sub]: rtkSession.hostAuthToken,
            ...rtkSession.participantTokens,
          };
        } catch (err) {
          logger.error({ err, roomId: parsed.data.roomId }, "Failed to create RealtimeKit call session");
          return ack?.({
            ok: false,
            code: "RTC_UPSTREAM_ERROR",
            error: err instanceof Error ? err.message : "Could not create Cloudflare RealtimeKit call.",
          });
        }
      }

      if (actor.surface === "school" && actor.schoolId && hasDatabaseUrl()) {
        const dbCall = await withTenantTx(actor.schoolId, async (tx) => {
          const settings = await tx.tenantCommsSettings.findUnique({
            where: { schoolId: actor.schoolId },
          });
          if (settings) {
            if (parsed.data.callType === "AUDIO" && !settings.audioCallsEnabled) {
              throw new Error("Audio calls are disabled for this school.");
            }
            if (parsed.data.callType === "VIDEO" && !settings.videoCallsEnabled) {
              throw new Error("Video calls are disabled for this school.");
            }
            if ((scope === "GROUP" || scope === "CLASS") && !settings.groupCallsEnabled) {
              throw new Error("Group/class calls are disabled by your school policy.");
            }
            if (
              actor.normalizedRole === "STUDENT" &&
              settings.studentCallingPolicy === "DISABLED"
            ) {
              throw new Error("Student calling is disabled by school policy.");
            }
          }
          return tx.callLog.create({
            data: {
              schoolId: actor.schoolId,
              roomId: parsed.data.roomId,
              callerUserId: actor.sub,
              callerName: actor.displayName,
              callerRole: actor.normalizedRole,
              calleeUserIds: targetUserIds,
              callType: parsed.data.callType,
              scope,
              tripId: parsed.data.tripId ?? access.tripId,
              status: "RINGING",
            },
          });
        }).catch((err: Error) => {
          ack?.({ ok: false, code: "POLICY_DENIED", error: err.message });
          return null;
        });
        if (!dbCall) return;
        callId = dbCall.id;
      }

      const callerIce =
        rtcProvider === "WEBRTC"
          ? await resolveCommsIceServers({ userId: actor.sub })
          : null;

      const callState: ActiveCallState = {
        callId,
        schoolId: actor.schoolId,
        surface: actor.surface,
        roomId: parsed.data.roomId,
        callType: parsed.data.callType,
        scope,
        rtcProvider,
        tripId: parsed.data.tripId ?? access.tripId,
        callerUserId: actor.sub,
        callerName: actor.displayName,
        callerRole: actor.normalizedRole,
        targetUserIds,
        acceptedUserIds: new Set([actor.sub]),
        meetingId,
        participantTokens,
        status: "RINGING",
        startedAtMs: Date.now(),
        answeredAtMs: null,
        ringTimer: setTimeout(() => {
          finalizeCall(callState, "MISSED", null, "NO_ANSWER_TIMEOUT");
        }, config.ringTimeoutSeconds * 1000),
      };
      activeCalls.set(callId, callState);
      callInitiationsTotal += 1;

      for (const targetId of targetUserIds) {
        const targetRoom =
          actor.surface === "school" && actor.schoolId
            ? buildTenantUserRoom(actor.schoolId, targetId)
            : buildPlatformAdminRoom(targetId);
        const targetToken = participantTokens[targetId] ?? "";
        const targetIce =
          rtcProvider === "WEBRTC"
            ? await resolveCommsIceServers({ userId: targetId })
            : null;
        io.to(targetRoom).emit("call:incoming", {
          callId,
          roomId: parsed.data.roomId,
          roomTitle: access.roomTitle,
          callType: parsed.data.callType,
          scope,
          tripId: callState.tripId,
          caller: {
            userId: actor.sub,
            name: actor.displayName,
            role: actor.normalizedRole,
          },
          rtcProvider,
          meetingId,
          authToken: targetToken,
          ...(targetIce ? { iceServers: targetIce.iceServers } : {}),
          ringTimeoutSeconds: config.ringTimeoutSeconds,
          startedAt: new Date(callState.startedAtMs).toISOString(),
        });
      }

      if (actor.surface === "school" && actor.schoolId) {
        const schoolId = actor.schoolId;
        void notifyOfflineMembersViaPush({
          schoolId,
          roomId: parsed.data.roomId,
          senderUserId: actor.sub,
          kind: "INCOMING_CALL",
          title: `Incoming ${parsed.data.callType === "VIDEO" ? "Video" : "Audio"} Call`,
          body: `${actor.displayName} is calling you`,
          callId,
          explicitTargetUserIds: targetUserIds,
          isUserOnline: (uid) => (onlineSocketsByUser.get(`${schoolId}:${uid}`) ?? 0) > 0,
        }).catch(() => {});
      }

      broadcastCallStats();
      ack?.({
        ok: true,
        data: {
          callId,
          rtcProvider,
          meetingId,
          authToken: hostAuthToken,
          ...(callerIce ? { iceServers: callerIce.iceServers } : {}),
        },
      });
    });

    socket.on("call:ringing", (raw) => {
      const parsed = socketCallIdSchema.safeParse(raw);
      if (!parsed.success) return;
      const call = activeCalls.get(parsed.data.callId);
      if (!call || call.schoolId !== actor.schoolId) return;
      const callerRoom =
        call.surface === "school" && call.schoolId
          ? buildTenantUserRoom(call.schoolId, call.callerUserId)
          : buildPlatformAdminRoom(call.callerUserId);
      io.to(callerRoom).emit("call:ringing", {
        callId: call.callId,
        roomId: call.roomId,
        peerUserId: actor.sub,
      });
    });

    socket.on("call:accept", async (raw, ack) => {
      const parsed = socketCallIdSchema.safeParse(raw);
      if (!parsed.success) return ack?.({ ok: false, code: "INVALID_PAYLOAD" });
      const call = activeCalls.get(parsed.data.callId);
      if (!call || call.schoolId !== actor.schoolId || !call.targetUserIds.includes(actor.sub)) {
        return ack?.({ ok: false, code: "CALL_NOT_FOUND", error: "Call not found or expired." });
      }
      if (call.ringTimer) {
        clearTimeout(call.ringTimer);
        call.ringTimer = null;
      }
      const alreadyAccepted = call.acceptedUserIds.has(actor.sub);
      call.status = "ACCEPTED";
      if (!call.answeredAtMs) call.answeredAtMs = Date.now();
      call.acceptedUserIds.add(actor.sub);

      if (!alreadyAccepted && call.surface === "school" && call.schoolId && hasDatabaseUrl()) {
        await withTenantTx(call.schoolId, async (tx) => {
          await tx.callLog.updateMany({
            where: { id: call.callId, schoolId: call.schoolId },
            data: { status: "ACCEPTED", answeredAt: new Date(call.answeredAtMs!) },
          });
        }).catch(() => {});
      }

      if (!alreadyAccepted) {
        const callerRoom =
          call.surface === "school" && call.schoolId
            ? buildTenantUserRoom(call.schoolId, call.callerUserId)
            : buildPlatformAdminRoom(call.callerUserId);
        io.to(callerRoom).emit("call:accepted", {
          callId: call.callId,
          roomId: call.roomId,
          peerUserId: actor.sub,
        });
      }
      if (call.rtcProvider === "WEBRTC") {
        const ice = await resolveCommsIceServers({ userId: actor.sub });
        return ack?.({
          ok: true,
          data: {
            callId: call.callId,
            rtcProvider: "WEBRTC",
            meetingId: "",
            authToken: "",
            iceServers: ice.iceServers,
          },
        });
      }

      let authToken = call.participantTokens[actor.sub] ?? "";
      if (!authToken) {
        const rtkConfig = resolveRealtimeKitConfig();
        if (rtkConfig && call.meetingId) {
          try {
            const added = await addRealtimeKitParticipant({
              config: rtkConfig,
              meetingId: call.meetingId,
              userId: actor.sub,
              name: actor.displayName,
            });
            authToken = added.authToken;
            call.participantTokens[actor.sub] = authToken;
          } catch {
            // Fall through cleanly below
          }
        }
      }
      if (!authToken || !call.meetingId) {
        return ack?.({
          ok: false,
          code: "RTC_NOT_CONFIGURED",
          error: "Could not issue RealtimeKit participant token for call.",
        });
      }

      ack?.({
        ok: true,
        data: {
          callId: call.callId,
          rtcProvider: "REALTIMEKIT",
          meetingId: call.meetingId,
          authToken,
        },
      });
    });

    socket.on("call:decline", (raw) => {
      const parsed = socketCallIdSchema.safeParse(raw);
      if (!parsed.success) return;
      const call = activeCalls.get(parsed.data.callId);
      if (!call || call.schoolId !== actor.schoolId) return;
      const callerRoom =
        call.surface === "school" && call.schoolId
          ? buildTenantUserRoom(call.schoolId, call.callerUserId)
          : buildPlatformAdminRoom(call.callerUserId);
      io.to(callerRoom).emit("call:declined", {
        callId: call.callId,
        roomId: call.roomId,
        peerUserId: actor.sub,
        reason: parsed.data.reason,
      });
      if (call.targetUserIds.length <= 1 && call.scope !== "GROUP" && call.scope !== "CLASS") {
        finalizeCall(call, "DECLINED", actor.sub, parsed.data.reason || "DECLINED");
      }
    });

    socket.on("call:media-state", (raw) => {
      const parsed = socketCallMediaStateSchema.safeParse(raw);
      if (!parsed.success) return;
      const call = activeCalls.get(parsed.data.callId);
      if (!call || call.schoolId !== actor.schoolId) return;
      const participants = new Set<string>([call.callerUserId, ...call.targetUserIds]);
      participants.delete(actor.sub);
      for (const uid of participants) {
        const destRoom =
          call.surface === "school" && call.schoolId
            ? buildTenantUserRoom(call.schoolId, uid)
            : buildPlatformAdminRoom(uid);
        io.to(destRoom).emit("call:media-state", {
          ...parsed.data,
          userId: actor.sub,
        });
      }
    });

    socket.on("call:signal", (raw) => {
      const parsed = socketCallSignalSchema.safeParse(raw);
      if (!parsed.success) return;
      const call = activeCalls.get(parsed.data.callId);
      if (!call || call.schoolId !== actor.schoolId) return;
      const allParticipants = new Set<string>([call.callerUserId, ...call.targetUserIds]);
      if (!allParticipants.has(actor.sub)) return;

      const recipients: string[] = [];
      if (
        parsed.data.targetUserId &&
        parsed.data.targetUserId !== actor.sub &&
        allParticipants.has(parsed.data.targetUserId)
      ) {
        recipients.push(parsed.data.targetUserId);
      } else {
        for (const uid of allParticipants) {
          if (uid !== actor.sub) recipients.push(uid);
        }
      }

      for (const uid of recipients) {
        const destRoom =
          call.surface === "school" && call.schoolId
            ? buildTenantUserRoom(call.schoolId, uid)
            : buildPlatformAdminRoom(uid);
        io.to(destRoom).emit("call:signal", {
          callId: call.callId,
          roomId: call.roomId,
          fromUserId: actor.sub,
          signal: parsed.data.signal,
        });
      }
    });

    socket.on("call:sync", async (_raw, ack) => {
      const now = Date.now();
      const calls = [];
      const rtkConfig = resolveRealtimeKitConfig();
      for (const call of activeCalls.values()) {
        if (call.status !== "RINGING") continue;
        if (call.surface !== actor.surface || call.schoolId !== actor.schoolId) continue;
        if (!call.targetUserIds.includes(actor.sub)) continue;
        const elapsedSec = Math.floor((now - call.startedAtMs) / 1000);
        const remainingSec = Math.max(1, config.ringTimeoutSeconds - elapsedSec);

        if (call.rtcProvider === "WEBRTC") {
          const ice = await resolveCommsIceServers({ userId: actor.sub });
          const access = await verifyRoomAccess(actor, call.roomId);
          calls.push({
            callId: call.callId,
            roomId: call.roomId,
            roomTitle: access.roomTitle || "Conversation",
            callType: call.callType,
            scope: call.scope,
            tripId: call.tripId,
            caller: {
              userId: call.callerUserId,
              name: call.callerName,
              role: call.callerRole,
            },
            rtcProvider: "WEBRTC" as const,
            meetingId: "",
            authToken: "",
            iceServers: ice.iceServers,
            ringTimeoutSeconds: remainingSec,
            startedAt: new Date(call.startedAtMs).toISOString(),
          });
          continue;
        }

        let authToken = call.participantTokens[actor.sub] ?? "";
        if (!authToken && rtkConfig && call.meetingId) {
          try {
            const added = await addRealtimeKitParticipant({
              config: rtkConfig,
              meetingId: call.meetingId,
              userId: actor.sub,
              name: actor.displayName,
            });
            authToken = added.authToken;
            call.participantTokens[actor.sub] = authToken;
          } catch {
            continue;
          }
        }
        if (!authToken || !call.meetingId) continue;
        const access = await verifyRoomAccess(actor, call.roomId);
        calls.push({
          callId: call.callId,
          roomId: call.roomId,
          roomTitle: access.roomTitle || "Conversation",
          callType: call.callType,
          scope: call.scope,
          tripId: call.tripId,
          caller: {
            userId: call.callerUserId,
            name: call.callerName,
            role: call.callerRole,
          },
          rtcProvider: "REALTIMEKIT" as const,
          meetingId: call.meetingId,
          authToken,
          ringTimeoutSeconds: remainingSec,
          startedAt: new Date(call.startedAtMs).toISOString(),
        });
      }
      ack?.({ ok: true, data: { calls } });
    });

    socket.on("call:end", (raw) => {
      const parsed = socketCallIdSchema.safeParse(raw);
      if (!parsed.success) return;
      const call = activeCalls.get(parsed.data.callId);
      if (!call || call.schoolId !== actor.schoolId) return;
      if (call.callerUserId !== actor.sub && !call.targetUserIds.includes(actor.sub)) return;
      if ((call.scope === "GROUP" || call.scope === "CLASS") && call.callerUserId !== actor.sub) {
        call.acceptedUserIds.delete(actor.sub);
        return;
      }
      const reason = parsed.data.reason?.trim() || "";
      const isTechnicalFailure =
        Boolean(reason) &&
        reason !== "CALLER_CANCELLED" &&
        reason !== "USER_HANGUP" &&
        reason !== "NO_ANSWER_TIMEOUT";
      const isUnansweredCallerCancel =
        call.status === "RINGING" &&
        call.callerUserId === actor.sub &&
        !isTechnicalFailure;
      if (isTechnicalFailure) {
        logger.warn(
          { callId: call.callId, reason, status: call.status },
          "Call ended due to technical failure",
        );
      }
      finalizeCall(
        call,
        isUnansweredCallerCancel ? "MISSED" : "ENDED",
        actor.sub,
        reason || (isUnansweredCallerCancel ? "CALLER_CANCELLED" : "USER_HANGUP"),
      );
    });

    socket.on("disconnect", () => {
      for (const [k, timer] of typingTimers) {
        if (k.startsWith(`${socket.id}:`)) {
          clearTimeout(timer);
          typingTimers.delete(k);
        }
      }
      const count = (onlineSocketsByUser.get(userKey) ?? 1) - 1;
      if (count <= 0) {
        onlineSocketsByUser.delete(userKey);
        if (actor.surface === "school" && actor.schoolId) {
          io.to(`tenant:${actor.schoolId}:school`).emit("presence:update", {
            userId: actor.sub,
            schoolId: actor.schoolId,
            status: "offline",
            lastSeenAt: new Date().toISOString(),
          });
          if (pubClient && pubClient.status === "ready") {
            void pubClient.del(`comms:presence:${actor.schoolId}:${actor.sub}`).catch(() => {});
          }
        }
      } else {
        onlineSocketsByUser.set(userKey, count);
      }
      broadcastCallStats();
    });
  });

  const start = async () => {
    if (pubClient && subClient && bridgeSub) {
      await Promise.all([
        pubClient.connect(),
        subClient.connect(),
        bridgeSub.connect(),
      ]).catch((err) => {
        logger.warn({ err: err.message }, "Redis connection deferred; continuing with retry.");
      });
      await bridgeSub.subscribe(COMMS_REDIS_BRIDGE_CHANNEL).catch(() => {});
    }
    await new Promise<void>((resolve) => {
      httpServer.listen(config.port, config.host, () => resolve());
    });
    const addr = httpServer.address();
    const actualPort = typeof addr === "object" && addr ? addr.port : config.port;
    logger.info({ port: actualPort, host: config.host }, "ScholoNix Realtime Server listening");
    return { port: actualPort, host: config.host };
  };

  const close = async () => {
    clearInterval(cachePruneTimer);
    rateLimiter.clear();
    for (const c of activeCalls.values()) {
      if (c.ringTimer) clearTimeout(c.ringTimer);
    }
    activeCalls.clear();
    for (const t of typingTimers.values()) clearTimeout(t);
    typingTimers.clear();
    await new Promise<void>((resolve) => io.close(() => resolve()));
    await Promise.all([
      pubClient?.quit().catch(() => {}),
      subClient?.quit().catch(() => {}),
      bridgeSub?.quit().catch(() => {}),
    ]);
    await closeRealtimeDb();
  };

  return { httpServer, io, config, start, close };
}
