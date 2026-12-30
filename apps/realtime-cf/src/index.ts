import { DurableObject } from "cloudflare:workers";
import {
  addRealtimeKitParticipant,
  createRealtimeKitCallSession,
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
  socketTypingSchema,
  validateSocketCallInitiation,
  type CommsAttachmentSummary,
  type CommsBridgeEvent,
  type CommsMessageDTO,
  type CommsRole,
  type CommsRtcProvider,
  type CommsSurface,
  type RealtimeKitBindingLike,
  type SocketTicketClaims,
} from "@scholonix/comms-contracts";
import {
  signInternalPayload,
  verifyInternalSignature,
  verifySocketTicketWebCrypto,
} from "./auth";
import { isOriginAllowed } from "./origin";
import { buildCfWorkerHealthResponse } from "./health";

type RuntimeEnv = Env & {
  SOCKET_TOKEN_SECRET?: string;
  CF_ACCOUNT_ID?: string;
  CLOUDFLARE_ACCOUNT_ID?: string;
  CF_REALTIME_APP_ID?: string;
  CF_REALTIMEKIT_APP_ID?: string;
  CF_API_TOKEN?: string;
  CF_REALTIME_API_TOKEN?: string;
  CF_REALTIME_PRESET_HOST?: string;
  CF_REALTIME_PRESET_PARTICIPANT?: string;
  CF_TURN_TOKEN_ID?: string;
  CF_TURN_KEY_ID?: string;
  CF_TURN_API_TOKEN?: string;
  TURN_URLS?: string;
  TURN_SHARED_SECRET?: string;
  TURN_USERNAME?: string;
  TURN_CREDENTIAL?: string;
  TURN_PASSWORD?: string;
  STUN_URLS?: string;
  ALLOW_DEV_ORIGINS?: string;
  REALTIMEKIT?: RealtimeKitBindingLike;
};

interface SocketAttachment {
  userId: string;
  displayName: string;
  normalizedRole: CommsRole;
  surface: CommsSurface;
  schoolId: string | null;
  rooms: string[];
}

type RoomAccessRow = {
  allowed: number;
  is_locked: number;
  can_moderate: number;
  room_title: string;
  room_type: string;
  subtype: string | null;
  broadcast_only: number;
  trip_id: string | null;
  member_user_ids: string | null;
  expires_at: number;
};

type ActiveCallRow = {
  call_id: string;
  room_id: string;
  school_id: string | null;
  surface: string;
  call_type: "AUDIO" | "VIDEO";
  scope: "DM" | "GROUP" | "CLASS" | "TRIP" | "SUPPORT" | "INTERNAL";
  trip_id: string | null;
  caller_user_id: string;
  caller_name: string;
  caller_role: string;
  target_user_ids: string;
  accepted_user_ids: string;
  status: string;
  started_at_ms: number;
  answered_at_ms: number | null;
  ring_expires_at_ms: number;
  rtc_provider?: CommsRtcProvider | null;
  meeting_id?: string | null;
  participant_tokens?: string | null;
};

interface IncomingWireEnvelope {
  type: "event";
  event?: string;
  payload?: unknown;
  ackId?: string;
}

const ROOM_CACHE_TTL_MS = 15 * 60_000;
const ROOM_STALE_MAX_MS = 60 * 60_000;
const MAX_MESSAGE_BYTES = 256 * 1024;

function corsHeaders(origin: string | null): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": origin || "*",
    "Access-Control-Allow-Credentials": "true",
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type,Authorization,x-comms-ts,x-comms-sig",
  };
}

function sendJsonEvent(ws: WebSocket, event: string, payload: unknown): void {
  try {
    ws.send(JSON.stringify({ type: "event", event, payload }));
  } catch {
    // Ignore closed sockets
  }
}

function sendAck(ws: WebSocket, ackId: string | undefined, res: unknown): void {
  if (!ackId) return;
  try {
    ws.send(JSON.stringify({ type: "ack", ackId, res }));
  } catch {
    // Ignore closed sockets
  }
}

function getAttachment(ws: WebSocket): SocketAttachment | null {
  try {
    const raw = ws.deserializeAttachment() as SocketAttachment | null;
    if (!raw || typeof raw.userId !== "string") return null;
    return raw;
  } catch {
    return null;
  }
}

function isMonitorRole(role: CommsRole): boolean {
  return (
    role === "ADMIN" ||
    role === "PRINCIPAL" ||
    role === "PLATFORM_SUPER_ADMIN" ||
    role === "COMPANY_ADMIN" ||
    role === "SUPPORT_AGENT"
  );
}

/**
 * SQLite-backed Durable Object using the WebSocket Hibernation API.
 * One instance per school tenant (`tenant:<schoolId>`) or platform (`platform:global`),
 * providing hardware-enforced tenant isolation and 0 GB-s idle heartbeat cost.
 */
export class CommsHubDO extends DurableObject<RuntimeEnv> {
  private pendingSessionInits = new Map<string, Promise<void>>();
  private pendingRoomRefreshes = new Map<string, Promise<unknown>>();

  constructor(ctx: DurableObjectState, env: RuntimeEnv) {
    super(ctx, env);
    this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
    this.ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS room_access_cache (
          cache_key TEXT PRIMARY KEY,
          allowed INTEGER NOT NULL,
          is_locked INTEGER NOT NULL,
          can_moderate INTEGER NOT NULL,
          room_title TEXT NOT NULL,
          room_type TEXT NOT NULL,
          subtype TEXT,
          broadcast_only INTEGER NOT NULL,
          trip_id TEXT,
          member_user_ids TEXT,
          expires_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS active_calls (
          call_id TEXT PRIMARY KEY,
          room_id TEXT NOT NULL,
          school_id TEXT,
          surface TEXT NOT NULL,
          call_type TEXT NOT NULL,
          scope TEXT NOT NULL,
          trip_id TEXT,
          caller_user_id TEXT NOT NULL,
          caller_name TEXT NOT NULL,
          caller_role TEXT NOT NULL,
          target_user_ids TEXT NOT NULL,
          accepted_user_ids TEXT NOT NULL,
          status TEXT NOT NULL,
          started_at_ms INTEGER NOT NULL,
          answered_at_ms INTEGER,
          ring_expires_at_ms INTEGER NOT NULL,
          rtc_provider TEXT,
          meeting_id TEXT,
          participant_tokens TEXT
        );
        CREATE TABLE IF NOT EXISTS rate_limits (
          bucket_key TEXT PRIMARY KEY,
          count INTEGER NOT NULL,
          reset_at_ms INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS message_owners (
          message_id TEXT PRIMARY KEY,
          room_id TEXT NOT NULL,
          sender_id TEXT NOT NULL,
          created_at_ms INTEGER NOT NULL
        );
      `);
      // Safe idempotent column migration for existing SQLite Durable Objects
      try {
        this.ctx.storage.sql.exec("ALTER TABLE room_access_cache ADD COLUMN member_user_ids TEXT");
      } catch {
        // Column already exists
      }
      try {
        this.ctx.storage.sql.exec("ALTER TABLE active_calls ADD COLUMN meeting_id TEXT");
      } catch {
        // Column already exists
      }
      try {
        this.ctx.storage.sql.exec("ALTER TABLE active_calls ADD COLUMN participant_tokens TEXT");
      } catch {
        // Column already exists
      }
      try {
        this.ctx.storage.sql.exec("ALTER TABLE active_calls ADD COLUMN rtc_provider TEXT");
      } catch {
        // Column already exists
      }
    });
  }

  private getIceEnvRecord(): Record<string, string | undefined> {
    return {
      CF_TURN_TOKEN_ID: this.env.CF_TURN_TOKEN_ID,
      CF_TURN_KEY_ID: this.env.CF_TURN_KEY_ID,
      CF_TURN_API_TOKEN: this.env.CF_TURN_API_TOKEN,
      TURN_URLS: this.env.TURN_URLS,
      TURN_SHARED_SECRET: this.env.TURN_SHARED_SECRET,
      TURN_USERNAME: this.env.TURN_USERNAME,
      TURN_CREDENTIAL: this.env.TURN_CREDENTIAL,
      TURN_PASSWORD: this.env.TURN_PASSWORD,
      STUN_URLS: this.env.STUN_URLS,
    };
  }

  private getSecret(): string {
    return this.env.SOCKET_TOKEN_SECRET?.trim() || "";
  }

  private getBackendUrl(): string {
    return (this.env.BACKEND_API_URL || "").trim().replace(/\/+$/, "");
  }

  private getRingTimeoutMs(): number {
    const sec = Number(this.env.COMMS_RING_TIMEOUT_SECONDS || "45");
    return (Number.isFinite(sec) && sec >= 15 && sec <= 120 ? sec : 45) * 1000;
  }

  private checkRateLimit(bucketKey: string, maxRequests: number, windowMs: number): boolean {
    const now = Date.now();
    const row = this.ctx.storage.sql
      .exec<{ count: number; reset_at_ms: number }>(
        "SELECT count, reset_at_ms FROM rate_limits WHERE bucket_key = ?",
        bucketKey,
      )
      .toArray()[0];

    if (!row || row.reset_at_ms <= now) {
      this.ctx.storage.sql.exec(
        "INSERT OR REPLACE INTO rate_limits (bucket_key, count, reset_at_ms) VALUES (?, ?, ?)",
        bucketKey,
        1,
        now + windowMs,
      );
      return true;
    }
    if (row.count >= maxRequests) return false;
    this.ctx.storage.sql.exec(
      "UPDATE rate_limits SET count = ? WHERE bucket_key = ?",
      row.count + 1,
      bucketKey,
    );
    return true;
  }

  private async postSignedBackend<T>(path: string, bodyObj: unknown): Promise<T | null> {
    const base = this.getBackendUrl();
    const secret = this.getSecret();
    if (!base || !secret) return null;
    const rawBody = JSON.stringify(bodyObj);
    const { ts, sig } = await signInternalPayload(rawBody, secret);
    try {
      const res = await fetch(`${base}${path}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-comms-ts": ts,
          "x-comms-sig": sig,
        },
        body: rawBody,
      });
      if (!res.ok) {
        console.error(
          JSON.stringify({
            level: "error",
            event: "backend_sync_http_error",
            path,
            status: res.status,
          }),
        );
        return null;
      }
      return (await res.json()) as T;
    } catch (err) {
      console.error(
        JSON.stringify({
          level: "error",
          event: "backend_sync_failed",
          path,
          error: err instanceof Error ? err.message : String(err),
        }),
      );
      return null;
    }
  }

  private persistAsync(bodyObj: Record<string, unknown>): void {
    this.ctx.waitUntil(this.postSignedBackend("/api/internal/comms/event", bodyObj).then(() => {}));
  }

  private async verifyRoomAccess(
    att: SocketAttachment,
    roomId: string,
  ): Promise<{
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
    const cacheKey = `${att.surface}:${att.schoolId ?? "platform"}:${att.userId}:${roomId}`;
    const now = Date.now();
    const cached = this.ctx.storage.sql
      .exec<RoomAccessRow>(
        "SELECT * FROM room_access_cache WHERE cache_key = ?",
        cacheKey,
      )
      .toArray()[0];

    if (cached && (cached.expires_at > now || (cached.allowed === 1 && now - cached.expires_at <= ROOM_STALE_MAX_MS))) {
      let cachedMembers: string[] = [];
      if (cached.member_user_ids) {
        try {
          const parsed = JSON.parse(cached.member_user_ids) as unknown;
          if (Array.isArray(parsed)) {
            cachedMembers = parsed.filter((id): id is string => typeof id === "string");
          }
        } catch {
          cachedMembers = [];
        }
      }
      if (cached.expires_at <= now && !this.pendingRoomRefreshes.has(cacheKey)) {
        const refreshPromise = this.fetchAndCacheRoomAccess(att, roomId, cacheKey).finally(() => {
          this.pendingRoomRefreshes.delete(cacheKey);
        });
        this.pendingRoomRefreshes.set(cacheKey, refreshPromise);
        this.ctx.waitUntil(refreshPromise.catch(() => {}));
      }
      return {
        allowed: cached.allowed === 1,
        isLocked: cached.is_locked === 1,
        canModerate: cached.can_moderate === 1,
        roomTitle: cached.room_title,
        roomType: cached.room_type,
        subtype: cached.subtype,
        broadcastOnly: cached.broadcast_only === 1,
        tripId: cached.trip_id,
        memberUserIds: cachedMembers,
      };
    }

    return this.fetchAndCacheRoomAccess(att, roomId, cacheKey);
  }

  private async fetchAndCacheRoomAccess(
    att: SocketAttachment,
    roomId: string,
    cacheKey: string,
  ): Promise<{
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
    const now = Date.now();
    const verified = await this.postSignedBackend<{
      allowed: boolean;
      isLocked: boolean;
      canModerate: boolean;
      roomTitle: string;
      roomType: string;
      subtype: string | null;
      broadcastOnly: boolean;
      tripId: string | null;
      memberUserIds?: string[];
    }>("/api/internal/comms/verify-room", {
      surface: att.surface,
      schoolId: att.schoolId,
      userId: att.userId,
      normalizedRole: att.normalizedRole,
      roomId,
    });

    if (!verified) {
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

    const memberUserIds = Array.isArray(verified.memberUserIds)
      ? verified.memberUserIds.filter((id): id is string => typeof id === "string").slice(0, 200)
      : [];

    this.ctx.storage.sql.exec(
      `INSERT OR REPLACE INTO room_access_cache
        (cache_key, allowed, is_locked, can_moderate, room_title, room_type, subtype, broadcast_only, trip_id, member_user_ids, expires_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      cacheKey,
      verified.allowed ? 1 : 0,
      verified.isLocked ? 1 : 0,
      verified.canModerate ? 1 : 0,
      verified.roomTitle || "Conversation",
      verified.roomType || "DM",
      verified.subtype ?? null,
      verified.broadcastOnly ? 1 : 0,
      verified.tripId ?? null,
      JSON.stringify(memberUserIds),
      now + ROOM_CACHE_TTL_MS,
    );
    return { ...verified, memberUserIds };
  }

  private getCachedRoomMemberIds(roomId: string): string[] {
    const rows = this.ctx.storage.sql
      .exec<{ member_user_ids: string | null }>(
        "SELECT member_user_ids FROM room_access_cache WHERE cache_key LIKE ? AND allowed = 1 LIMIT 5",
        `%:${roomId}`,
      )
      .toArray();
    const out = new Set<string>();
    for (const r of rows) {
      if (!r.member_user_ids) continue;
      try {
        const parsed = JSON.parse(r.member_user_ids) as unknown;
        if (Array.isArray(parsed)) {
          for (const id of parsed) {
            if (typeof id === "string") out.add(id);
          }
        }
      } catch {
        // Ignore malformed cache rows
      }
    }
    return Array.from(out);
  }

  private invalidateRoomCache(roomId?: string, userId?: string): void {
    if (!roomId && !userId) {
      this.ctx.storage.sql.exec("DELETE FROM room_access_cache");
      return;
    }
    const rows = this.ctx.storage.sql
      .exec<{ cache_key: string }>("SELECT cache_key FROM room_access_cache")
      .toArray();
    for (const r of rows) {
      const matchRoom = roomId ? r.cache_key.endsWith(`:${roomId}`) : true;
      const matchUser = userId ? r.cache_key.includes(`:${userId}:`) : true;
      if (matchRoom && matchUser) {
        this.ctx.storage.sql.exec("DELETE FROM room_access_cache WHERE cache_key = ?", r.cache_key);
      }
    }
  }

  private broadcastToRoom(roomId: string, event: string, payload: unknown, exclude?: WebSocket): void {
    for (const client of this.ctx.getWebSockets()) {
      if (exclude && client === exclude) continue;
      const att = getAttachment(client);
      if (att && att.rooms.includes(roomId)) {
        sendJsonEvent(client, event, payload);
      }
    }
  }

  /**
   * Delivers room events to every socket currently inside `roomId` AND to every online socket
   * belonging to `memberUserIds` (deduplicated per socket), so users sitting on the Inbox
   * or inside another chat room still receive instant messages, unread badges, and banners.
   */
  private broadcastToRoomAndMembers(
    roomId: string,
    memberUserIds: string[],
    event: string,
    payload: unknown,
    exclude?: WebSocket,
  ): void {
    const memberSet = new Set(memberUserIds);
    const sent = new Set<WebSocket>();
    for (const client of this.ctx.getWebSockets()) {
      if ((exclude && client === exclude) || sent.has(client)) continue;
      const att = getAttachment(client);
      if (!att) continue;
      if (att.rooms.includes(roomId) || memberSet.has(att.userId)) {
        sent.add(client);
        sendJsonEvent(client, event, payload);
      }
    }
  }

  private broadcastToUser(userId: string, event: string, payload: unknown): void {
    for (const client of this.ctx.getWebSockets()) {
      const att = getAttachment(client);
      if (att && att.userId === userId) {
        sendJsonEvent(client, event, payload);
      }
    }
  }

  private broadcastToSchool(event: string, payload: unknown, exclude?: WebSocket): void {
    for (const client of this.ctx.getWebSockets()) {
      if (exclude && client === exclude) continue;
      const att = getAttachment(client);
      if (att && att.surface === "school") {
        sendJsonEvent(client, event, payload);
      }
    }
  }

  private broadcastToMonitors(event: string, payload: unknown): void {
    for (const client of this.ctx.getWebSockets()) {
      const att = getAttachment(client);
      if (att && isMonitorRole(att.normalizedRole)) {
        sendJsonEvent(client, event, payload);
      }
    }
  }

  private countUniqueUsers(): number {
    const users = new Set<string>();
    for (const ws of this.ctx.getWebSockets()) {
      const att = getAttachment(ws);
      if (att) users.add(att.userId);
    }
    return users.size;
  }

  private broadcastCallStats(): void {
    const activeRows = this.ctx.storage.sql
      .exec<{ call_id: string }>(
        "SELECT call_id FROM active_calls WHERE status IN ('RINGING', 'ACCEPTED')",
      )
      .toArray();
    this.broadcastToMonitors("monitor:call_stats", {
      activeCallsCount: activeRows.length,
      onlineUsersCount: this.countUniqueUsers(),
      bySchool: {},
    });
  }

  private isUserOnline(userId: string, exclude?: WebSocket): boolean {
    for (const ws of this.ctx.getWebSockets()) {
      if (exclude && ws === exclude) continue;
      const att = getAttachment(ws);
      if (att && att.userId === userId) return true;
    }
    return false;
  }

  private getOnlineUserIds(): string[] {
    const set = new Set<string>();
    for (const ws of this.ctx.getWebSockets()) {
      const att = getAttachment(ws);
      if (att) set.add(att.userId);
    }
    return Array.from(set);
  }

  private async rescheduleNextAlarm(): Promise<void> {
    const next = this.ctx.storage.sql
      .exec<{ min_exp: number | null }>(
        "SELECT MIN(ring_expires_at_ms) AS min_exp FROM active_calls WHERE status = 'RINGING'",
      )
      .one();
    if (next?.min_exp && Number.isFinite(next.min_exp)) {
      await this.ctx.storage.setAlarm(Math.max(Date.now() + 1000, next.min_exp));
    }
  }

  private finalizeCallRow(
    call: ActiveCallRow,
    status: "ENDED" | "MISSED" | "DECLINED",
    endedByUserId: string | null,
    reason: string,
  ): void {
    if (call.status === "ENDED" || call.status === "MISSED" || call.status === "DECLINED") {
      return;
    }
    const endedAtMs = Date.now();
    const durationSeconds =
      call.answered_at_ms !== null
        ? Math.max(0, Math.round((endedAtMs - call.answered_at_ms) / 1000))
        : 0;
    this.ctx.storage.sql.exec("DELETE FROM active_calls WHERE call_id = ?", call.call_id);

    const targetIds = JSON.parse(call.target_user_ids) as string[];
    const allUsers = new Set<string>([call.caller_user_id, ...targetIds]);
    for (const uid of allUsers) {
      if (status === "MISSED") {
        this.broadcastToUser(uid, "call:missed", {
          callId: call.call_id,
          roomId: call.room_id,
          callerUserId: call.caller_user_id,
        });
      }
      this.broadcastToUser(uid, "call:ended", {
        callId: call.call_id,
        roomId: call.room_id,
        endedByUserId,
        reason,
        durationSeconds,
      });
    }

    if (call.surface === "school" && call.school_id) {
      const label = call.call_type === "VIDEO" ? "Video Call" : "Audio Call";
      const durText =
        durationSeconds >= 60
          ? `${Math.floor(durationSeconds / 60)}m ${durationSeconds % 60}s`
          : `${durationSeconds}s`;
      const eventBody =
        status === "MISSED"
          ? `Missed ${label}`
          : status === "DECLINED"
            ? `${label} declined`
            : `${label} • ${durText}`;
      const eventMsg: CommsMessageDTO = {
        id: crypto.randomUUID(),
        roomId: call.room_id,
        schoolId: call.school_id,
        senderId: call.caller_user_id,
        senderName: call.caller_name,
        senderRole: call.caller_role,
        messageType: "CALL_EVENT",
        body: eventBody,
        clientTempId: null,
        replyToMessageId: null,
        replyToSnippet: null,
        attachmentId: null,
        attachment: null,
        metadata: { callId: call.call_id, callType: call.call_type, status, durationSeconds },
        reactions: [],
        receiptStatus: "SENT",
        deliveredCount: 0,
        readCount: 0,
        editedAt: null,
        deletedAt: null,
        createdAt: new Date(endedAtMs).toISOString(),
        updatedAt: new Date(endedAtMs).toISOString(),
      };
      this.broadcastToRoomAndMembers(
        call.room_id,
        Array.from(allUsers),
        "message:new",
        {
          roomId: call.room_id,
          message: eventMsg,
        },
      );
      this.persistAsync({
        kind: "CALL_FINALIZE",
        schoolId: call.school_id,
        callId: call.call_id,
        roomId: call.room_id,
        callerUserId: call.caller_user_id,
        callerName: call.caller_name,
        callerRole: call.caller_role,
        targetUserIds: targetIds,
        callType: call.call_type,
        status,
        durationSeconds,
        endedAtIso: new Date(endedAtMs).toISOString(),
        endReason: reason,
        eventMessageId: eventMsg.id,
        eventBody,
        onlineUserIds: this.getOnlineUserIds(),
      });
    }
    this.broadcastCallStats();
  }

  /** Called via Durable Object HTTP upgrade from the Worker entrypoint only. */
  async fetch(request: Request): Promise<Response> {
    const claimsHeader = request.headers.get("x-comms-claims");
    if (!claimsHeader) {
      return new Response("Missing verified claims", { status: 401 });
    }
    const claims = JSON.parse(claimsHeader) as SocketTicketClaims;
    const pair = new WebSocketPair();
    const [client, server] = [pair[0], pair[1]];

    this.ctx.acceptWebSocket(server);
    const attachment: SocketAttachment = {
      userId: claims.sub,
      displayName: claims.displayName,
      normalizedRole: claims.normalizedRole,
      surface: claims.surface,
      schoolId: claims.schoolId,
      rooms: [],
    };
    server.serializeAttachment(attachment);

    if (claims.surface === "school" && claims.schoolId) {
      const nowIso = new Date().toISOString();
      // Broadcast online status to all members in the SAME tenant Durable Object
      this.broadcastToSchool(
        "presence:update",
        {
          userId: claims.sub,
          schoolId: claims.schoolId,
          status: "online",
          lastSeenAt: nowIso,
        },
        server,
      );
      // Send snapshot of already-online users in this tenant to the newly connected socket
      const seenOnline = new Set<string>();
      for (const existing of this.ctx.getWebSockets()) {
        if (existing === server) continue;
        const other = getAttachment(existing);
        if (
          other &&
          other.surface === "school" &&
          other.userId !== claims.sub &&
          !seenOnline.has(other.userId)
        ) {
          seenOnline.add(other.userId);
          sendJsonEvent(server, "presence:update", {
            userId: other.userId,
            schoolId: claims.schoolId,
            status: "online",
            lastSeenAt: nowIso,
          });
        }
      }
    }
    this.broadcastCallStats();

    return new Response(null, { status: 101, webSocket: client });
  }

  /** RPC endpoint invoked by the Worker `/bridge` route when Next.js REST APIs mutate state. */
  async dispatchBridge(evt: CommsBridgeEvent): Promise<void> {
    if (evt.surface === "school") {
      switch (evt.kind) {
        case "ROOM_MESSAGE": {
          const members =
            evt.memberUserIds && evt.memberUserIds.length > 0
              ? evt.memberUserIds
              : this.getCachedRoomMemberIds(evt.roomId);
          this.broadcastToRoomAndMembers(evt.roomId, members, "message:new", {
            roomId: evt.roomId,
            message: evt.message,
          });
          break;
        }
        case "ROOM_MESSAGE_UPDATED": {
          const members =
            evt.memberUserIds && evt.memberUserIds.length > 0
              ? evt.memberUserIds
              : this.getCachedRoomMemberIds(evt.roomId);
          this.broadcastToRoomAndMembers(evt.roomId, members, "message:updated", {
            roomId: evt.roomId,
            message: evt.message,
          });
          break;
        }
        case "ROOM_MESSAGE_DELETED": {
          const members =
            evt.memberUserIds && evt.memberUserIds.length > 0
              ? evt.memberUserIds
              : this.getCachedRoomMemberIds(evt.roomId);
          this.broadcastToRoomAndMembers(evt.roomId, members, "message:deleted", {
            roomId: evt.roomId,
            messageId: evt.messageId,
            deletedByUserId: evt.deletedByUserId,
          });
          break;
        }
        case "ROOM_REACTION": {
          const members =
            evt.memberUserIds && evt.memberUserIds.length > 0
              ? evt.memberUserIds
              : this.getCachedRoomMemberIds(evt.roomId);
          this.broadcastToRoomAndMembers(evt.roomId, members, "message:reaction", {
            roomId: evt.roomId,
            messageId: evt.messageId,
            userId: evt.userId,
            emoji: evt.emoji,
            added: evt.added,
          });
          break;
        }
        case "ROOM_RECEIPT": {
          const members =
            evt.memberUserIds && evt.memberUserIds.length > 0
              ? evt.memberUserIds
              : this.getCachedRoomMemberIds(evt.roomId);
          this.broadcastToRoomAndMembers(
            evt.roomId,
            Array.from(new Set([...members, evt.receipt.userId])),
            "receipt:update",
            evt.receipt,
          );
          break;
        }
        case "ROOM_LOCKED":
          this.invalidateRoomCache(evt.roomId);
          this.broadcastToRoom(evt.roomId, "conversation:locked", {
            roomId: evt.roomId,
            isLocked: evt.isLocked,
            reason: evt.reason,
          });
          break;
        case "USER_REVOKED":
          this.invalidateRoomCache(undefined, evt.userId);
          for (const ws of this.ctx.getWebSockets()) {
            const att = getAttachment(ws);
            if (att && att.userId === evt.userId) {
              sendJsonEvent(ws, "auth:revoked", { reason: evt.reason });
              ws.close(4001, evt.reason);
            }
          }
          break;
        case "CALL_FORCE_END": {
          const row = this.ctx.storage.sql
            .exec<ActiveCallRow>("SELECT * FROM active_calls WHERE call_id = ?", evt.callId)
            .toArray()[0];
          if (row) this.finalizeCallRow(row, "ENDED", null, evt.reason);
          break;
        }
        case "GROUP_CALL_RING": {
          const startedAtMs = Date.parse(evt.startedAt) || Date.now();
          const existing = this.ctx.storage.sql
            .exec<ActiveCallRow>("SELECT * FROM active_calls WHERE call_id = ?", evt.callId)
            .toArray()[0];
          if (!existing) {
            this.ctx.storage.sql.exec(
              `INSERT INTO active_calls
                (call_id, room_id, school_id, surface, call_type, scope, trip_id, caller_user_id, caller_name, caller_role, target_user_ids, accepted_user_ids, status, started_at_ms, answered_at_ms, ring_expires_at_ms, rtc_provider, meeting_id, participant_tokens)
               VALUES (?, ?, ?, 'school', ?, ?, NULL, ?, ?, ?, ?, ?, 'RINGING', ?, ?, ?, 'REALTIMEKIT', ?, NULL)`,
              evt.callId,
              evt.roomId,
              evt.schoolId,
              evt.callType,
              evt.scope,
              evt.caller.userId,
              evt.caller.name,
              evt.caller.role,
              JSON.stringify(evt.targetUserIds),
              JSON.stringify([evt.caller.userId]),
              startedAtMs,
              startedAtMs,
              startedAtMs + 2 * 60 * 60 * 1000,
              evt.meetingId,
            );
            this.broadcastCallStats();
          }
          const onlineIds = this.getOnlineUserIds();
          let onlineTargetCount = 0;
          for (const targetId of evt.targetUserIds) {
            if (targetId === evt.caller.userId) continue;
            if (onlineIds.includes(targetId)) onlineTargetCount += 1;
            this.broadcastToUser(targetId, "call:incoming", {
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
              ringTimeoutSeconds: Math.round(this.getRingTimeoutMs() / 1000),
              startedAt: evt.startedAt,
            });
          }
          console.log(
            JSON.stringify({
              level: onlineTargetCount > 0 ? "info" : "warn",
              event: "group_call_ring_dispatched",
              callId: evt.callId,
              roomId: evt.roomId,
              targetCount: evt.targetUserIds.length,
              onlineTargetCount,
            }),
          );
          break;
        }
        case "GROUP_CALL_ENDED": {
          const row = this.ctx.storage.sql
            .exec<ActiveCallRow>("SELECT * FROM active_calls WHERE call_id = ?", evt.callId)
            .toArray()[0];
          if (row) this.finalizeCallRow(row, "ENDED", evt.endedByUserId, evt.reason);
          break;
        }
      }
      return;
    }

    if (evt.kind === "PLATFORM_MESSAGE") {
      this.broadcastToRoom(evt.roomId, "message:new", {
        roomId: evt.roomId,
        message: evt.message,
      });
    } else if (evt.kind === "ADMIN_REVOKED") {
      for (const ws of this.ctx.getWebSockets()) {
        const att = getAttachment(ws);
        if (att && att.userId === evt.adminId) {
          sendJsonEvent(ws, "auth:revoked", { reason: evt.reason });
          ws.close(4001, evt.reason);
        }
      }
    }
  }

  async alarm(): Promise<void> {
    const now = Date.now();
    const expired = this.ctx.storage.sql
      .exec<ActiveCallRow>(
        "SELECT * FROM active_calls WHERE status = 'RINGING' AND ring_expires_at_ms <= ?",
        now,
      )
      .toArray();
    for (const call of expired) {
      this.finalizeCallRow(call, "MISSED", null, "NO_ANSWER_TIMEOUT");
    }
    await this.rescheduleNextAlarm();
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    if (typeof message !== "string" || message === "ping") return;
    if (message.length > MAX_MESSAGE_BYTES) return;
    const att = getAttachment(ws);
    if (!att) {
      ws.close(4001, "missing_session");
      return;
    }

    let env: IncomingWireEnvelope;
    try {
      env = JSON.parse(message) as IncomingWireEnvelope;
    } catch {
      return;
    }
    if (env.type !== "event" || !env.event) return;
    const { event, payload, ackId } = env;

    switch (event) {
      case "conversation:join": {
        const parsed = socketJoinRoomSchema.safeParse(payload);
        if (!parsed.success) {
          sendAck(ws, ackId, { ok: false, code: "INVALID_PAYLOAD", error: "Invalid roomId." });
          return;
        }
        const access = await this.verifyRoomAccess(att, parsed.data.roomId);
        if (!access.allowed) {
          sendAck(ws, ackId, { ok: false, code: "FORBIDDEN", error: "Access denied." });
          return;
        }
        if (!att.rooms.includes(parsed.data.roomId)) {
          const nextRooms = [...att.rooms.slice(-49), parsed.data.roomId];
          ws.serializeAttachment({ ...att, rooms: nextRooms });
        }
        sendAck(ws, ackId, { ok: true, data: { roomId: parsed.data.roomId, joined: true } });
        return;
      }

      case "conversation:leave": {
        const parsed = socketJoinRoomSchema.safeParse(payload);
        if (!parsed.success) return;
        const nextRooms = att.rooms.filter((r) => r !== parsed.data.roomId);
        ws.serializeAttachment({ ...att, rooms: nextRooms });
        return;
      }

      case "message:send": {
        if (!this.checkRateLimit(`msg:${att.userId}`, 25, 5000)) {
          sendAck(ws, ackId, { ok: false, code: "RATE_LIMITED", error: "Too many messages." });
          return;
        }
        const parsed = socketSendMessageSchema.safeParse(payload);
        if (!parsed.success) {
          sendAck(ws, ackId, { ok: false, code: "INVALID_PAYLOAD", error: "Invalid message." });
          return;
        }
        const access = await this.verifyRoomAccess(att, parsed.data.roomId);
        if (!access.allowed) {
          sendAck(ws, ackId, { ok: false, code: "FORBIDDEN", error: "Not a member." });
          return;
        }
        if (access.isLocked) {
          sendAck(ws, ackId, { ok: false, code: "ROOM_LOCKED", error: "Conversation is locked." });
          return;
        }
        if (access.broadcastOnly && !access.canModerate && att.normalizedRole !== "TEACHER") {
          sendAck(ws, ackId, {
            ok: false,
            code: "BROADCAST_ONLY",
            error: "Only moderators can post in broadcast channels.",
          });
          return;
        }
        const nowIso = new Date().toISOString();
        const msgId = crypto.randomUUID();
        const msg: CommsMessageDTO = {
          id: msgId,
          roomId: parsed.data.roomId,
          schoolId: att.schoolId || "platform",
          senderId: att.userId,
          senderName: att.displayName,
          senderRole: att.normalizedRole,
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
        this.ctx.storage.sql.exec(
          "INSERT OR REPLACE INTO message_owners (message_id, room_id, sender_id, created_at_ms) VALUES (?, ?, ?, ?)",
          msgId,
          parsed.data.roomId,
          att.userId,
          Date.now(),
        );
        const canPersistToBackend =
          att.surface === "school" &&
          Boolean(att.schoolId) &&
          Boolean(this.getBackendUrl() && this.getSecret());
        if (parsed.data.attachmentId && canPersistToBackend) {
          const eventPayload = {
            kind: "MESSAGE_SEND",
            schoolId: att.schoolId,
            roomId: parsed.data.roomId,
            roomTitle: access.roomTitle,
            roomType: access.roomType,
            senderId: att.userId,
            senderName: att.displayName,
            senderRole: att.normalizedRole,
            message: msg,
            onlineUserIds: this.getOnlineUserIds(),
          };
          let persisted = await this.postSignedBackend<{
            ok?: boolean;
            attachment?: CommsAttachmentSummary | null;
          }>("/api/internal/comms/event", eventPayload);
          if (!persisted?.attachment) {
            // Retry once on transient cold-start/replication lag so sender & receiver get hydrated media immediately.
            persisted = await this.postSignedBackend<{
              ok?: boolean;
              attachment?: CommsAttachmentSummary | null;
            }>("/api/internal/comms/event", eventPayload);
          }
          if (persisted?.attachment) {
            msg.attachment = persisted.attachment;
          } else {
            console.error(
              JSON.stringify({
                level: "error",
                event: "message_attachment_hydration_missing",
                roomId: parsed.data.roomId,
                messageId: msg.id,
                attachmentId: parsed.data.attachmentId,
                persistedOk: Boolean(persisted?.ok),
              }),
            );
          }
          this.broadcastToRoomAndMembers(
            parsed.data.roomId,
            access.memberUserIds,
            "message:new",
            {
              roomId: parsed.data.roomId,
              message: msg,
            },
          );
          sendAck(ws, ackId, { ok: true, data: { message: msg, duplicate: false } });
          return;
        }
        this.broadcastToRoomAndMembers(
          parsed.data.roomId,
          access.memberUserIds,
          "message:new",
          {
            roomId: parsed.data.roomId,
            message: msg,
          },
        );
        sendAck(ws, ackId, { ok: true, data: { message: msg, duplicate: false } });
        if (att.surface === "school" && att.schoolId) {
          this.persistAsync({
            kind: "MESSAGE_SEND",
            schoolId: att.schoolId,
            roomId: parsed.data.roomId,
            roomTitle: access.roomTitle,
            roomType: access.roomType,
            senderId: att.userId,
            senderName: att.displayName,
            senderRole: att.normalizedRole,
            message: msg,
            onlineUserIds: this.getOnlineUserIds(),
          });
        }
        return;
      }

      case "message:edit": {
        const parsed = socketEditMessageSchema.safeParse(payload);
        if (!parsed.success) {
          sendAck(ws, ackId, { ok: false, code: "INVALID_PAYLOAD" });
          return;
        }
        const access = await this.verifyRoomAccess(att, parsed.data.roomId);
        if (!access.allowed) {
          sendAck(ws, ackId, { ok: false, code: "FORBIDDEN" });
          return;
        }
        if (access.isLocked) {
          sendAck(ws, ackId, { ok: false, code: "ROOM_LOCKED", error: "Conversation is locked." });
          return;
        }
        const ownerRow = this.ctx.storage.sql
          .exec<{ room_id: string; sender_id: string }>(
            "SELECT room_id, sender_id FROM message_owners WHERE message_id = ?",
            parsed.data.messageId,
          )
          .toArray()[0];
        if (ownerRow && (ownerRow.sender_id !== att.userId || ownerRow.room_id !== parsed.data.roomId)) {
          sendAck(ws, ackId, { ok: false, code: "FORBIDDEN", error: "You can only edit your own messages." });
          return;
        }
        const canVerifyBackend =
          att.surface === "school" &&
          Boolean(att.schoolId) &&
          Boolean(this.getBackendUrl() && this.getSecret());
        if (canVerifyBackend) {
          const persisted = await this.postSignedBackend<{ ok?: boolean; error?: string }>(
            "/api/internal/comms/event",
            {
              kind: "MESSAGE_EDIT",
              schoolId: att.schoolId,
              roomId: parsed.data.roomId,
              messageId: parsed.data.messageId,
              senderId: att.userId,
              body: parsed.data.body.trim(),
            },
          );
          if (!persisted?.ok) {
            sendAck(ws, ackId, {
              ok: false,
              code: "FORBIDDEN",
              error: persisted?.error || "You can only edit your own messages.",
            });
            return;
          }
        } else if (!ownerRow) {
          sendAck(ws, ackId, { ok: false, code: "FORBIDDEN", error: "Message not found or unauthorized." });
          return;
        }
        const nowIso = new Date().toISOString();
        const updatedMsg: CommsMessageDTO = {
          id: parsed.data.messageId,
          roomId: parsed.data.roomId,
          schoolId: att.schoolId || "platform",
          senderId: att.userId,
          senderName: att.displayName,
          senderRole: att.normalizedRole,
          messageType: "TEXT",
          body: parsed.data.body.trim(),
          clientTempId: null,
          replyToMessageId: null,
          replyToSnippet: null,
          attachmentId: null,
          attachment: null,
          metadata: null,
          reactions: [],
          receiptStatus: "SENT",
          deliveredCount: 0,
          readCount: 0,
          editedAt: nowIso,
          deletedAt: null,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        this.broadcastToRoomAndMembers(
          parsed.data.roomId,
          access.memberUserIds,
          "message:updated",
          {
            roomId: parsed.data.roomId,
            message: updatedMsg,
          },
        );
        sendAck(ws, ackId, { ok: true, data: { message: updatedMsg } });
        return;
      }

      case "message:delete": {
        const parsed = socketDeleteMessageSchema.safeParse(payload);
        if (!parsed.success) {
          sendAck(ws, ackId, { ok: false, code: "INVALID_PAYLOAD" });
          return;
        }
        const access = await this.verifyRoomAccess(att, parsed.data.roomId);
        if (!access.allowed) {
          sendAck(ws, ackId, { ok: false, code: "FORBIDDEN" });
          return;
        }
        if (access.isLocked && !access.canModerate) {
          sendAck(ws, ackId, { ok: false, code: "ROOM_LOCKED", error: "Conversation is locked." });
          return;
        }
        const ownerRow = this.ctx.storage.sql
          .exec<{ room_id: string; sender_id: string }>(
            "SELECT room_id, sender_id FROM message_owners WHERE message_id = ?",
            parsed.data.messageId,
          )
          .toArray()[0];
        if (
          ownerRow &&
          (ownerRow.room_id !== parsed.data.roomId ||
            (!access.canModerate && ownerRow.sender_id !== att.userId))
        ) {
          sendAck(ws, ackId, { ok: false, code: "FORBIDDEN", error: "You cannot delete this message." });
          return;
        }
        const canVerifyBackend =
          att.surface === "school" &&
          Boolean(att.schoolId) &&
          Boolean(this.getBackendUrl() && this.getSecret());
        if (canVerifyBackend) {
          const persisted = await this.postSignedBackend<{ ok?: boolean; error?: string }>(
            "/api/internal/comms/event",
            {
              kind: "MESSAGE_DELETE",
              schoolId: att.schoolId,
              roomId: parsed.data.roomId,
              messageId: parsed.data.messageId,
              actorId: att.userId,
              canModerate: access.canModerate,
            },
          );
          if (!persisted?.ok) {
            sendAck(ws, ackId, {
              ok: false,
              code: "FORBIDDEN",
              error: persisted?.error || "You cannot delete this message.",
            });
            return;
          }
        } else if (!ownerRow) {
          sendAck(ws, ackId, { ok: false, code: "FORBIDDEN", error: "Message not found or unauthorized." });
          return;
        }
        if (ownerRow) {
          this.ctx.storage.sql.exec(
            "DELETE FROM message_owners WHERE message_id = ?",
            parsed.data.messageId,
          );
        }
        this.broadcastToRoomAndMembers(
          parsed.data.roomId,
          access.memberUserIds,
          "message:deleted",
          {
            roomId: parsed.data.roomId,
            messageId: parsed.data.messageId,
            deletedByUserId: att.userId,
          },
        );
        sendAck(ws, ackId, { ok: true, data: { messageId: parsed.data.messageId } });
        return;
      }

      case "message:react": {
        const parsed = socketReactionSchema.safeParse(payload);
        if (!parsed.success) {
          sendAck(ws, ackId, { ok: false, code: "INVALID_PAYLOAD" });
          return;
        }
        const access = await this.verifyRoomAccess(att, parsed.data.roomId);
        if (!access.allowed) {
          sendAck(ws, ackId, { ok: false, code: "FORBIDDEN" });
          return;
        }
        this.broadcastToRoomAndMembers(
          parsed.data.roomId,
          access.memberUserIds,
          "message:reaction",
          {
            roomId: parsed.data.roomId,
            messageId: parsed.data.messageId,
            userId: att.userId,
            emoji: parsed.data.emoji,
            added: true,
          },
        );
        sendAck(ws, ackId, { ok: true, data: { added: true } });
        if (att.surface === "school" && att.schoolId) {
          this.persistAsync({
            kind: "MESSAGE_REACT",
            schoolId: att.schoolId,
            roomId: parsed.data.roomId,
            messageId: parsed.data.messageId,
            userId: att.userId,
            emoji: parsed.data.emoji,
          });
        }
        return;
      }

      case "receipt:delivered":
      case "receipt:read": {
        const status = event === "receipt:read" ? "READ" : "DELIVERED";
        const parsed = socketReceiptSchema.safeParse({
          ...(typeof payload === "object" && payload ? payload : {}),
          status,
        });
        if (!parsed.success) return;
        const access = await this.verifyRoomAccess(att, parsed.data.roomId);
        if (!access.allowed) return;
        const receiptPayload = {
          roomId: parsed.data.roomId,
          userId: att.userId,
          status,
          messageIds: parsed.data.messageIds,
          upToCreatedAt: new Date().toISOString(),
        };
        this.broadcastToRoomAndMembers(
          parsed.data.roomId,
          Array.from(new Set([...access.memberUserIds, att.userId])),
          "receipt:update",
          receiptPayload,
        );
        if (att.surface === "school" && att.schoolId) {
          this.persistAsync({
            kind: "RECEIPT",
            schoolId: att.schoolId,
            roomId: parsed.data.roomId,
            userId: att.userId,
            status,
            messageIds: parsed.data.messageIds,
          });
        }
        return;
      }

      case "typing:start":
      case "typing:stop": {
        const parsed = socketTypingSchema.safeParse(payload);
        if (!parsed.success) return;
        const access = await this.verifyRoomAccess(att, parsed.data.roomId);
        if (!access.allowed) return;
        if (!att.rooms.includes(parsed.data.roomId)) {
          const nextRooms = [...att.rooms.slice(-49), parsed.data.roomId];
          ws.serializeAttachment({ ...att, rooms: nextRooms });
        }
        this.broadcastToRoomAndMembers(
          parsed.data.roomId,
          access.memberUserIds,
          "typing:update",
          {
            roomId: parsed.data.roomId,
            userId: att.userId,
            userName: att.displayName,
            isTyping: event === "typing:start",
          },
          ws,
        );
        return;
      }

      case "presence:set": {
        const parsed = socketPresenceSetSchema.safeParse(payload);
        if (!parsed.success || !att.schoolId) return;
        this.broadcastToSchool(
          "presence:update",
          {
            userId: att.userId,
            schoolId: att.schoolId,
            status: parsed.data.status,
            lastSeenAt: new Date().toISOString(),
          },
          ws,
        );
        return;
      }

      // =========================================================================
      // WEBRTC CALL SIGNALING (SQLite state + DO Alarm ring timeouts)
      // =========================================================================
      case "call:initiate": {
        if (!this.checkRateLimit(`call:${att.userId}`, 6, 60_000)) {
          sendAck(ws, ackId, {
            ok: false,
            code: "RATE_LIMITED",
            error: "Too many call attempts. Try again shortly.",
          });
          return;
        }
        const parsed = socketCallInitiateSchema.safeParse(payload);
        if (!parsed.success) {
          sendAck(ws, ackId, { ok: false, code: "INVALID_PAYLOAD", error: "Invalid call payload." });
          return;
        }
        const access = await this.verifyRoomAccess(att, parsed.data.roomId);
        if (!access.allowed) {
          sendAck(ws, ackId, { ok: false, code: "FORBIDDEN", error: "Access denied to call room." });
          return;
        }
        const policyCheck = validateSocketCallInitiation({
          actorRole: att.normalizedRole,
          roomType: access.roomType,
          subtype: access.subtype,
          scope: parsed.data.scope,
          isLocked: access.isLocked,
          callType: parsed.data.callType,
        });
        if (!policyCheck.ok) {
          sendAck(ws, ackId, {
            ok: false,
            code: policyCheck.code,
            error: policyCheck.error,
          });
          return;
        }
        const targetUserIds = Array.from(
          new Set(parsed.data.targetUserIds.filter((id) => id !== att.userId)),
        );
        if (targetUserIds.length === 0) {
          sendAck(ws, ackId, { ok: false, code: "NO_TARGETS", error: "No callee specified." });
          return;
        }

        const callId = crypto.randomUUID();
        const startedAtMs = Date.now();
        const ringTimeoutMs = this.getRingTimeoutMs();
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

        const rtkEnvRecord: Record<string, string | undefined> = {
          CF_ACCOUNT_ID: this.env.CF_ACCOUNT_ID,
          CLOUDFLARE_ACCOUNT_ID: this.env.CLOUDFLARE_ACCOUNT_ID,
          CF_REALTIME_APP_ID: this.env.CF_REALTIME_APP_ID,
          CF_REALTIMEKIT_APP_ID: this.env.CF_REALTIMEKIT_APP_ID,
          CF_API_TOKEN: this.env.CF_API_TOKEN,
          CF_REALTIME_API_TOKEN: this.env.CF_REALTIME_API_TOKEN,
          CF_REALTIME_PRESET_HOST: this.env.CF_REALTIME_PRESET_HOST,
          CF_REALTIME_PRESET_PARTICIPANT: this.env.CF_REALTIME_PRESET_PARTICIPANT,
        };
        const rtkConfig = resolveRealtimeKitConfig(rtkEnvRecord);
        const rtkBinding = this.env.REALTIMEKIT ?? null;
        if (rtcProvider === "REALTIMEKIT" && !rtkConfig && !rtkBinding) {
          sendAck(ws, ackId, {
            ok: false,
            code: "RTC_NOT_CONFIGURED",
            error:
              "Cloudflare RealtimeKit is not configured for group calls. Set CF_ACCOUNT_ID, CF_REALTIME_APP_ID, and CF_API_TOKEN.",
          });
          return;
        }

        this.ctx.storage.sql.exec(
          `INSERT INTO active_calls
            (call_id, room_id, school_id, surface, call_type, scope, trip_id, caller_user_id, caller_name, caller_role, target_user_ids, accepted_user_ids, status, started_at_ms, answered_at_ms, ring_expires_at_ms, rtc_provider, meeting_id, participant_tokens)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'RINGING', ?, NULL, ?, ?, NULL, NULL)`,
          callId,
          parsed.data.roomId,
          att.schoolId,
          att.surface,
          parsed.data.callType,
          scope,
          parsed.data.tripId ?? access.tripId ?? null,
          att.userId,
          att.displayName,
          att.normalizedRole,
          JSON.stringify(targetUserIds),
          JSON.stringify([att.userId]),
          startedAtMs,
          startedAtMs + ringTimeoutMs,
          rtcProvider,
        );
        await this.rescheduleNextAlarm();

        if (rtcProvider === "WEBRTC") {
          const iceEnv = this.getIceEnvRecord();
          const callerIce = await resolveCommsIceServers({ env: iceEnv, userId: att.userId });
          const onlineIds = this.getOnlineUserIds();
          let onlineTargetCount = 0;
          for (const targetId of targetUserIds) {
            if (onlineIds.includes(targetId)) onlineTargetCount += 1;
            const targetIce = await resolveCommsIceServers({ env: iceEnv, userId: targetId });
            this.broadcastToUser(targetId, "call:incoming", {
              callId,
              roomId: parsed.data.roomId,
              roomTitle: access.roomTitle,
              callType: parsed.data.callType,
              scope,
              tripId: parsed.data.tripId ?? access.tripId ?? null,
              caller: {
                userId: att.userId,
                name: att.displayName,
                role: att.normalizedRole,
              },
              rtcProvider: "WEBRTC",
              meetingId: "",
              authToken: "",
              iceServers: targetIce.iceServers,
              ringTimeoutSeconds: Math.round(ringTimeoutMs / 1000),
              startedAt: new Date(startedAtMs).toISOString(),
            });
          }
          console.log(
            JSON.stringify({
              level: onlineTargetCount > 0 ? "info" : "warn",
              event: "call_incoming_dispatched",
              callId,
              rtcProvider: "WEBRTC",
              targetCount: targetUserIds.length,
              onlineTargetCount,
              connectedUsersCount: onlineIds.length,
            }),
          );

          if (att.surface === "school" && att.schoolId) {
            this.persistAsync({
              kind: "CALL_INIT",
              schoolId: att.schoolId,
              callId,
              roomId: parsed.data.roomId,
              callerUserId: att.userId,
              callerName: att.displayName,
              callerRole: att.normalizedRole,
              targetUserIds,
              callType: parsed.data.callType,
              scope,
              tripId: parsed.data.tripId ?? access.tripId ?? null,
              onlineUserIds: this.getOnlineUserIds(),
            });
          }
          this.broadcastCallStats();

          sendAck(ws, ackId, {
            ok: true,
            data: {
              callId,
              rtcProvider: "WEBRTC",
              meetingId: "",
              authToken: "",
              iceServers: callerIce.iceServers,
            },
          });
          return;
        }

        let createdSession: Awaited<ReturnType<typeof createRealtimeKitCallSession>> | null = null;
        let createErr: unknown = null;
        const sessionPromise = (async () => {
          try {
            const s = await createRealtimeKitCallSession({
              config: rtkConfig,
              binding: rtkBinding,
              title: `ScholoNix · ${access.roomTitle || "Call"}`,
              hostUser: { userId: att.userId, name: att.displayName },
              participants: targetUserIds.map((uid) => ({ userId: uid, name: "Member" })),
            });
            createdSession = s;
            const tokens: Record<string, string> = {
              [att.userId]: s.hostAuthToken,
              ...s.participantTokens,
            };
            this.ctx.storage.sql.exec(
              "UPDATE active_calls SET meeting_id = ?, participant_tokens = ? WHERE call_id = ?",
              s.meetingId,
              JSON.stringify(tokens),
              callId,
            );
          } catch (err) {
            createErr = err;
          } finally {
            this.pendingSessionInits.delete(callId);
          }
        })();
        this.pendingSessionInits.set(callId, sessionPromise);

        // Ring the callee immediately (< 50ms) without waiting on REST meeting provisioning
        for (const targetId of targetUserIds) {
          this.broadcastToUser(targetId, "call:incoming", {
            callId,
            roomId: parsed.data.roomId,
            roomTitle: access.roomTitle,
            callType: parsed.data.callType,
            scope,
            tripId: parsed.data.tripId ?? access.tripId ?? null,
            caller: {
              userId: att.userId,
              name: att.displayName,
              role: att.normalizedRole,
            },
            rtcProvider: "REALTIMEKIT",
            meetingId: "",
            authToken: "",
            ringTimeoutSeconds: Math.round(ringTimeoutMs / 1000),
            startedAt: new Date(startedAtMs).toISOString(),
          });
        }

        if (att.surface === "school" && att.schoolId) {
          this.persistAsync({
            kind: "CALL_INIT",
            schoolId: att.schoolId,
            callId,
            roomId: parsed.data.roomId,
            callerUserId: att.userId,
            callerName: att.displayName,
            callerRole: att.normalizedRole,
            targetUserIds,
            callType: parsed.data.callType,
            scope,
            tripId: parsed.data.tripId ?? access.tripId ?? null,
            onlineUserIds: this.getOnlineUserIds(),
          });
        }
        this.broadcastCallStats();

        await sessionPromise;
        if (createErr || !createdSession) {
          const liveRow = this.ctx.storage.sql
            .exec<ActiveCallRow>("SELECT * FROM active_calls WHERE call_id = ?", callId)
            .toArray()[0];
          if (liveRow) {
            this.finalizeCallRow(liveRow, "ENDED", att.userId, "MEDIA_INIT_FAILED");
          }
          sendAck(ws, ackId, {
            ok: false,
            code: "RTC_UPSTREAM_ERROR",
            error: createErr instanceof Error ? createErr.message : "Could not create call session.",
          });
          return;
        }
        const resolvedSession = createdSession as Awaited<
          ReturnType<typeof createRealtimeKitCallSession>
        >;
        sendAck(ws, ackId, {
          ok: true,
          data: {
            callId,
            rtcProvider: "REALTIMEKIT",
            meetingId: resolvedSession.meetingId,
            authToken: resolvedSession.hostAuthToken,
          },
        });
        return;
      }

      case "call:ringing": {
        const parsed = socketCallIdSchema.safeParse(payload);
        if (!parsed.success) return;
        const call = this.ctx.storage.sql
          .exec<ActiveCallRow>("SELECT * FROM active_calls WHERE call_id = ?", parsed.data.callId)
          .toArray()[0];
        if (!call) return;
        this.broadcastToUser(call.caller_user_id, "call:ringing", {
          callId: call.call_id,
          roomId: call.room_id,
          peerUserId: att.userId,
        });
        return;
      }

      case "call:accept": {
        const parsed = socketCallIdSchema.safeParse(payload);
        if (!parsed.success) {
          sendAck(ws, ackId, { ok: false, code: "INVALID_PAYLOAD" });
          return;
        }
        let call = this.ctx.storage.sql
          .exec<ActiveCallRow>("SELECT * FROM active_calls WHERE call_id = ?", parsed.data.callId)
          .toArray()[0];
        const targets = call ? (JSON.parse(call.target_user_ids) as string[]) : [];
        if (!call || !targets.includes(att.userId)) {
          sendAck(ws, ackId, { ok: false, code: "CALL_NOT_FOUND", error: "Call expired." });
          return;
        }
        const pendingInit = this.pendingSessionInits.get(call.call_id);
        if (pendingInit) {
          await pendingInit;
          call =
            this.ctx.storage.sql
              .exec<ActiveCallRow>("SELECT * FROM active_calls WHERE call_id = ?", parsed.data.callId)
              .toArray()[0] ?? call;
        }
        const accepted = new Set<string>(JSON.parse(call.accepted_user_ids) as string[]);
        const alreadyAccepted = accepted.has(att.userId);
        accepted.add(att.userId);
        const answeredAtMs = call.answered_at_ms ?? Date.now();
        this.ctx.storage.sql.exec(
          "UPDATE active_calls SET status = 'ACCEPTED', answered_at_ms = ?, accepted_user_ids = ? WHERE call_id = ?",
          answeredAtMs,
          JSON.stringify(Array.from(accepted)),
          call.call_id,
        );
        if (!alreadyAccepted) {
          this.broadcastToUser(call.caller_user_id, "call:accepted", {
            callId: call.call_id,
            roomId: call.room_id,
            peerUserId: att.userId,
          });
          if (call.surface === "school" && call.school_id) {
            this.persistAsync({
              kind: "CALL_ACCEPT",
              schoolId: call.school_id,
              callId: call.call_id,
              answeredAtIso: new Date(answeredAtMs).toISOString(),
            });
          }
        }
        const callRtcProvider: CommsRtcProvider =
          call.rtc_provider === "WEBRTC" ||
          (!call.rtc_provider && !call.meeting_id && call.scope !== "GROUP" && call.scope !== "CLASS")
            ? "WEBRTC"
            : "REALTIMEKIT";
        if (callRtcProvider === "WEBRTC") {
          const ice = await resolveCommsIceServers({
            env: this.getIceEnvRecord(),
            userId: att.userId,
          });
          sendAck(ws, ackId, {
            ok: true,
            data: {
              callId: call.call_id,
              rtcProvider: "WEBRTC",
              meetingId: "",
              authToken: "",
              iceServers: ice.iceServers,
            },
          });
          return;
        }

        const tokenMap = call.participant_tokens
          ? (JSON.parse(call.participant_tokens) as Record<string, string>)
          : {};
        let authToken = tokenMap[att.userId] ?? "";
        const meetingId = call.meeting_id ?? "";
        if (!authToken && meetingId) {
          const rtkConfig = resolveRealtimeKitConfig({
            CF_ACCOUNT_ID: this.env.CF_ACCOUNT_ID,
            CLOUDFLARE_ACCOUNT_ID: this.env.CLOUDFLARE_ACCOUNT_ID,
            CF_REALTIME_APP_ID: this.env.CF_REALTIME_APP_ID,
            CF_REALTIMEKIT_APP_ID: this.env.CF_REALTIMEKIT_APP_ID,
            CF_API_TOKEN: this.env.CF_API_TOKEN,
            CF_REALTIME_API_TOKEN: this.env.CF_REALTIME_API_TOKEN,
            CF_REALTIME_PRESET_HOST: this.env.CF_REALTIME_PRESET_HOST,
            CF_REALTIME_PRESET_PARTICIPANT: this.env.CF_REALTIME_PRESET_PARTICIPANT,
          });
          if (rtkConfig) {
            try {
              const added = await addRealtimeKitParticipant({
                config: rtkConfig,
                meetingId,
                userId: att.userId,
                name: att.displayName,
              });
              authToken = added.authToken;
              tokenMap[att.userId] = authToken;
              this.ctx.storage.sql.exec(
                "UPDATE active_calls SET participant_tokens = ? WHERE call_id = ?",
                JSON.stringify(tokenMap),
                call.call_id,
              );
            } catch {
              // Handled below
            }
          }
        }
        if (!authToken || !meetingId) {
          sendAck(ws, ackId, {
            ok: false,
            code: "RTC_NOT_CONFIGURED",
            error: "Could not issue RealtimeKit participant token for call.",
          });
          return;
        }
        sendAck(ws, ackId, {
          ok: true,
          data: {
            callId: call.call_id,
            rtcProvider: "REALTIMEKIT",
            meetingId,
            authToken,
          },
        });
        return;
      }

      case "call:decline": {
        const parsed = socketCallIdSchema.safeParse(payload);
        if (!parsed.success) return;
        const call = this.ctx.storage.sql
          .exec<ActiveCallRow>("SELECT * FROM active_calls WHERE call_id = ?", parsed.data.callId)
          .toArray()[0];
        if (!call) return;
        this.broadcastToUser(call.caller_user_id, "call:declined", {
          callId: call.call_id,
          roomId: call.room_id,
          peerUserId: att.userId,
          reason: parsed.data.reason,
        });
        const targets = JSON.parse(call.target_user_ids) as string[];
        if (targets.length <= 1 && call.scope !== "GROUP" && call.scope !== "CLASS") {
          this.finalizeCallRow(call, "DECLINED", att.userId, parsed.data.reason || "DECLINED");
        }
        return;
      }

      case "call:media-state": {
        const parsed = socketCallMediaStateSchema.safeParse(payload);
        if (!parsed.success) return;
        const call = this.ctx.storage.sql
          .exec<ActiveCallRow>("SELECT * FROM active_calls WHERE call_id = ?", parsed.data.callId)
          .toArray()[0];
        if (!call) return;
        const targets = new Set<string>([
          call.caller_user_id,
          ...(JSON.parse(call.target_user_ids) as string[]),
        ]);
        targets.delete(att.userId);
        for (const uid of targets) {
          this.broadcastToUser(uid, "call:media-state", {
            ...parsed.data,
            userId: att.userId,
          });
        }
        return;
      }

      case "call:signal": {
        const parsed = socketCallSignalSchema.safeParse(payload);
        if (!parsed.success) return;
        const call = this.ctx.storage.sql
          .exec<ActiveCallRow>("SELECT * FROM active_calls WHERE call_id = ?", parsed.data.callId)
          .toArray()[0];
        if (!call) return;
        if (call.surface !== att.surface) return;
        if (att.surface === "school" && call.school_id !== att.schoolId) return;
        const allParticipants = new Set<string>([
          call.caller_user_id,
          ...(JSON.parse(call.target_user_ids) as string[]),
        ]);
        if (!allParticipants.has(att.userId)) return;

        const recipients: string[] = [];
        if (
          parsed.data.targetUserId &&
          parsed.data.targetUserId !== att.userId &&
          allParticipants.has(parsed.data.targetUserId)
        ) {
          recipients.push(parsed.data.targetUserId);
        } else {
          for (const uid of allParticipants) {
            if (uid !== att.userId) recipients.push(uid);
          }
        }

        for (const uid of recipients) {
          this.broadcastToUser(uid, "call:signal", {
            callId: call.call_id,
            roomId: call.room_id,
            fromUserId: att.userId,
            signal: parsed.data.signal,
          });
        }
        return;
      }

      case "call:sync": {
        const now = Date.now();
        const ringingRows = this.ctx.storage.sql
          .exec<ActiveCallRow>(
            "SELECT * FROM active_calls WHERE status = 'RINGING' AND ring_expires_at_ms > ?",
            now,
          )
          .toArray();
        const calls = [];
        for (const rawCall of ringingRows) {
          if (rawCall.surface !== att.surface) continue;
          if (att.surface === "school" && rawCall.school_id !== att.schoolId) continue;
          const targets = JSON.parse(rawCall.target_user_ids) as string[];
          if (!targets.includes(att.userId)) continue;
          const pendingSyncInit = this.pendingSessionInits.get(rawCall.call_id);
          if (pendingSyncInit) {
            await pendingSyncInit;
          }
          const call =
            this.ctx.storage.sql
              .exec<ActiveCallRow>("SELECT * FROM active_calls WHERE call_id = ?", rawCall.call_id)
              .toArray()[0] ?? rawCall;

          const callRtcProvider: CommsRtcProvider =
            call.rtc_provider === "WEBRTC" ||
            (!call.rtc_provider && !call.meeting_id && call.scope !== "GROUP" && call.scope !== "CLASS")
              ? "WEBRTC"
              : "REALTIMEKIT";

          if (callRtcProvider === "WEBRTC") {
            const ice = await resolveCommsIceServers({
              env: this.getIceEnvRecord(),
              userId: att.userId,
            });
            const access = await this.verifyRoomAccess(att, call.room_id);
            calls.push({
              callId: call.call_id,
              roomId: call.room_id,
              roomTitle: access.roomTitle || "Conversation",
              callType: call.call_type,
              scope: call.scope,
              tripId: call.trip_id ?? null,
              caller: {
                userId: call.caller_user_id,
                name: call.caller_name,
                role: call.caller_role,
              },
              rtcProvider: "WEBRTC" as const,
              meetingId: "",
              authToken: "",
              iceServers: ice.iceServers,
              ringTimeoutSeconds: Math.max(
                1,
                Math.round((call.ring_expires_at_ms - now) / 1000),
              ),
              startedAt: new Date(call.started_at_ms).toISOString(),
            });
            continue;
          }

          const tokenMap = call.participant_tokens
            ? (JSON.parse(call.participant_tokens) as Record<string, string>)
            : {};
          const meetingId = call.meeting_id ?? "";
          let authToken = tokenMap[att.userId] ?? "";
          if (!authToken && meetingId) {
            const rtkConfig = resolveRealtimeKitConfig({
              CF_ACCOUNT_ID: this.env.CF_ACCOUNT_ID,
              CLOUDFLARE_ACCOUNT_ID: this.env.CLOUDFLARE_ACCOUNT_ID,
              CF_REALTIME_APP_ID: this.env.CF_REALTIME_APP_ID,
              CF_REALTIMEKIT_APP_ID: this.env.CF_REALTIMEKIT_APP_ID,
              CF_API_TOKEN: this.env.CF_API_TOKEN,
              CF_REALTIME_API_TOKEN: this.env.CF_REALTIME_API_TOKEN,
            });
            if (rtkConfig) {
              try {
                const added = await addRealtimeKitParticipant({
                  config: rtkConfig,
                  meetingId,
                  userId: att.userId,
                  name: att.displayName,
                });
                authToken = added.authToken;
                tokenMap[att.userId] = authToken;
                this.ctx.storage.sql.exec(
                  "UPDATE active_calls SET participant_tokens = ? WHERE call_id = ?",
                  JSON.stringify(tokenMap),
                  call.call_id,
                );
              } catch {
                continue;
              }
            }
          }
          if (!meetingId || !authToken) continue;
          const access = await this.verifyRoomAccess(att, call.room_id);
          calls.push({
            callId: call.call_id,
            roomId: call.room_id,
            roomTitle: access.roomTitle || "Conversation",
            callType: call.call_type,
            scope: call.scope,
            tripId: call.trip_id ?? null,
            caller: {
              userId: call.caller_user_id,
              name: call.caller_name,
              role: call.caller_role,
            },
            rtcProvider: "REALTIMEKIT" as const,
            meetingId,
            authToken,
            ringTimeoutSeconds: Math.max(
              1,
              Math.round((call.ring_expires_at_ms - now) / 1000),
            ),
            startedAt: new Date(call.started_at_ms).toISOString(),
          });
        }
        sendAck(ws, ackId, { ok: true, data: { calls } });
        return;
      }

      case "call:end": {
        const parsed = socketCallIdSchema.safeParse(payload);
        if (!parsed.success) return;
        const call = this.ctx.storage.sql
          .exec<ActiveCallRow>("SELECT * FROM active_calls WHERE call_id = ?", parsed.data.callId)
          .toArray()[0];
        if (!call) return;
        const targets = JSON.parse(call.target_user_ids) as string[];
        if (call.caller_user_id !== att.userId && !targets.includes(att.userId)) return;
        if ((call.scope === "GROUP" || call.scope === "CLASS") && call.caller_user_id !== att.userId) {
          const accepted = new Set<string>(JSON.parse(call.accepted_user_ids) as string[]);
          accepted.delete(att.userId);
          this.ctx.storage.sql.exec(
            "UPDATE active_calls SET accepted_user_ids = ? WHERE call_id = ?",
            JSON.stringify(Array.from(accepted)),
            call.call_id,
          );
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
          call.caller_user_id === att.userId &&
          !isTechnicalFailure;
        this.finalizeCallRow(
          call,
          isUnansweredCallerCancel ? "MISSED" : "ENDED",
          att.userId,
          reason || (isUnansweredCallerCancel ? "CALLER_CANCELLED" : "USER_HANGUP"),
        );
        return;
      }
    }
  }

  async webSocketClose(ws: WebSocket): Promise<void> {
    const att = getAttachment(ws);
    if (!att) return;
    if (att.surface === "school" && att.schoolId && !this.isUserOnline(att.userId, ws)) {
      this.broadcastToSchool(
        "presence:update",
        {
          userId: att.userId,
          schoolId: att.schoolId,
          status: "offline",
          lastSeenAt: new Date().toISOString(),
        },
        ws,
      );
    }
    this.broadcastCallStats();
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    try {
      ws.close(1011, "websocket_error");
    } catch {
      // Ignore close error
    }
  }
}

export default {
  async fetch(request: Request, env: RuntimeEnv): Promise<Response> {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin");

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }

    if (url.pathname === "/" || url.pathname === "/health" || url.pathname === "/readiness") {
      return buildCfWorkerHealthResponse(url.pathname, env, corsHeaders(origin));
    }

    if (url.pathname === "/ws") {
      if ((request.headers.get("Upgrade") || "").toLowerCase() !== "websocket") {
        return Response.json(
          { error: "Expected WebSocket upgrade." },
          { status: 426, headers: corsHeaders(origin) },
        );
      }
      if (!isOriginAllowed(origin, env.CORS_ORIGINS, url, env.ALLOW_DEV_ORIGINS === "true")) {
        console.log(
          JSON.stringify({
            level: "warn",
            event: "ws_origin_rejected",
            origin,
          }),
        );
        return Response.json(
          { error: "Origin not allowed." },
          { status: 403, headers: corsHeaders(origin) },
        );
      }
      const token =
        url.searchParams.get("token") ||
        (request.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "").trim();
      const secret = env.SOCKET_TOKEN_SECRET?.trim() || "";
      let claims: SocketTicketClaims;
      try {
        claims = await verifySocketTicketWebCrypto(token, secret);
      } catch (err) {
        console.log(
          JSON.stringify({
            level: "warn",
            event: "ws_auth_rejected",
            reason: err instanceof Error ? err.message : String(err),
          }),
        );
        return Response.json(
          { error: err instanceof Error ? err.message : "Unauthorized" },
          { status: 401, headers: corsHeaders(origin) },
        );
      }
      if (claims.surface === "school" && !claims.schoolId) {
        return Response.json(
          { error: "School ticket missing schoolId." },
          { status: 403, headers: corsHeaders(origin) },
        );
      }
      const hubKey =
        claims.surface === "platform" ? "platform:global" : `tenant:${claims.schoolId}`;
      const stub = env.COMMS_HUB.getByName(hubKey);
      const forwardHeaders = new Headers(request.headers);
      forwardHeaders.set("x-comms-claims", JSON.stringify(claims));
      return stub.fetch(new Request(request.url, { headers: forwardHeaders }));
    }

    if (url.pathname === "/bridge" && request.method === "POST") {
      const secret = env.SOCKET_TOKEN_SECRET?.trim() || "";
      const rawBody = await request.text();
      const ok = await verifyInternalSignature(
        rawBody,
        request.headers.get("x-comms-ts"),
        request.headers.get("x-comms-sig"),
        secret,
      );
      if (!ok) {
        return Response.json({ error: "Invalid bridge signature." }, { status: 401 });
      }
      const evt = JSON.parse(rawBody) as CommsBridgeEvent;
      const hubKey =
        evt.surface === "platform" ? "platform:global" : `tenant:${evt.schoolId}`;
      const stub = env.COMMS_HUB.getByName(hubKey);
      await stub.dispatchBridge(evt);
      return Response.json({ ok: true });
    }

    return Response.json({ error: "Not Found" }, { status: 404, headers: corsHeaders(origin) });
  },
} satisfies ExportedHandler<RuntimeEnv>;
