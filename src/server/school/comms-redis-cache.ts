import "server-only";
import { Redis } from "@upstash/redis";
import type { CommsMessageDTO } from "@scholonix/comms-contracts";
import { logger } from "@/lib/logger";

/** Strictly cache only the last 48 hours of messages in the dedicated comms Redis. */
export const COMMS_REDIS_TTL_SECONDS = 48 * 60 * 60;
export const COMMS_REDIS_WINDOW_MS = COMMS_REDIS_TTL_SECONDS * 1000;
const COMMS_REDIS_MAX_MESSAGES = 150;
const COMMS_INBOX_TTL_SECONDS = 120;
const COMMS_REDIS_OP_TIMEOUT_MS = 900;

interface CachedRoomPayload {
  messages: CommsMessageDTO[];
  hasMoreOlder: boolean;
  nextCursor: string | null;
  cachedAt: number;
}

let cachedClient: Redis | null | undefined;
let cachedConfigSig = "";

function getConfig() {
  const url = process.env.UPSTASH_COMMS_REDIS_REST_URL?.trim() || "";
  const token = process.env.UPSTASH_COMMS_REDIS_REST_TOKEN?.trim() || "";
  return { url, token };
}

/**
 * Returns true ONLY when the dedicated messaging Upstash Redis credentials are set.
 * Intentionally never falls back to the main app UPSTASH_REDIS_REST_URL so comms stays isolated.
 */
export function isCommsRedisConfigured(): boolean {
  if (process.env.NODE_ENV === "test") return false;
  const { url, token } = getConfig();
  return Boolean(url && token);
}

function getCommsRedis(): Redis | null {
  if (process.env.NODE_ENV === "test") return null;
  const { url, token } = getConfig();
  if (!url || !token) return null;
  const sig = `${url}|${token.slice(0, 8)}|${token.length}`;
  if (cachedClient && cachedConfigSig === sig) return cachedClient;
  try {
    cachedClient = new Redis({ url, token });
    cachedConfigSig = sig;
    return cachedClient;
  } catch (err) {
    logger.warn({ err }, "[comms-redis] failed to initialize dedicated Upstash client");
    cachedClient = null;
    cachedConfigSig = "";
    return null;
  }
}

async function withTimeout<T>(promise: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("comms-redis timeout")), COMMS_REDIS_OP_TIMEOUT_MS);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function roomKey(schoolId: string, roomId: string): string {
  return `snx:comms:${schoolId}:room:${roomId}:msgs48h`;
}

function inboxKey(schoolId: string, userId: string, includeArchived: boolean): string {
  return `snx:comms:${schoolId}:user:${userId}:inbox:${includeArchived ? "all" : "active"}`;
}

export function filterCommsMessages48h(
  messages: CommsMessageDTO[],
  nowMs = Date.now(),
): { kept: CommsMessageDTO[]; trimmedOlder: boolean } {
  const cutoff = nowMs - COMMS_REDIS_WINDOW_MS;
  const withinWindow = messages.filter((m) => {
    const ts = Date.parse(m.createdAt);
    return Number.isFinite(ts) && ts >= cutoff;
  });
  const sorted = [...withinWindow].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const capped =
    sorted.length > COMMS_REDIS_MAX_MESSAGES
      ? sorted.slice(sorted.length - COMMS_REDIS_MAX_MESSAGES)
      : sorted;
  return {
    kept: capped,
    trimmedOlder: capped.length < messages.length,
  };
}

function projectForViewer(messages: CommsMessageDTO[], viewerUserId: string): CommsMessageDTO[] {
  return messages.map((m) => ({
    ...m,
    reactions: (m.reactions ?? []).map((r) => ({
      ...r,
      reactedByMe: Array.isArray(r.userIds) ? r.userIds.includes(viewerUserId) : false,
    })),
  }));
}

/**
 * Reads the last 48h cached messages for an ALREADY-AUTHORIZED room member.
 * Recomputes per-viewer reaction flags so one shared room cache serves all participants safely.
 */
export async function getCachedRoomMessages48h(
  schoolId: string,
  roomId: string,
  viewerUserId: string,
): Promise<{ messages: CommsMessageDTO[]; nextCursor: string | null } | null> {
  const redis = getCommsRedis();
  if (!redis) return null;
  try {
    const payload = await withTimeout(redis.get<CachedRoomPayload>(roomKey(schoolId, roomId)));
    if (!payload || !Array.isArray(payload.messages)) return null;
    const { kept, trimmedOlder } = filterCommsMessages48h(payload.messages);
    if (kept.length === 0 && payload.messages.length > 0) {
      return null;
    }
    const hasMore = trimmedOlder || payload.hasMoreOlder;
    return {
      messages: projectForViewer(kept, viewerUserId),
      nextCursor: hasMore && kept[0] ? kept[0].createdAt : payload.nextCursor ?? null,
    };
  } catch (err) {
    logger.warn({ err, schoolId, roomId }, "[comms-redis] read room cache failed; falling back to DB");
    return null;
  }
}

export async function setCachedRoomMessages48h(
  schoolId: string,
  roomId: string,
  messages: CommsMessageDTO[],
  nextCursor: string | null,
): Promise<void> {
  const redis = getCommsRedis();
  if (!redis) return;
  try {
    const { kept, trimmedOlder } = filterCommsMessages48h(messages);
    const payload: CachedRoomPayload = {
      messages: kept,
      hasMoreOlder: Boolean(nextCursor) || trimmedOlder,
      nextCursor: nextCursor ?? (trimmedOlder && kept[0] ? kept[0].createdAt : null),
      cachedAt: Date.now(),
    };
    await withTimeout(
      redis.set(roomKey(schoolId, roomId), payload, { ex: COMMS_REDIS_TTL_SECONDS }),
    );
  } catch (err) {
    logger.warn({ err, schoolId, roomId }, "[comms-redis] write room cache failed");
  }
}

export async function appendCachedRoomMessage(
  schoolId: string,
  roomId: string,
  message: CommsMessageDTO,
): Promise<void> {
  const redis = getCommsRedis();
  if (!redis) return;
  try {
    const key = roomKey(schoolId, roomId);
    const existing = await withTimeout(redis.get<CachedRoomPayload>(key));
    if (!existing || !Array.isArray(existing.messages)) return;
    const byId = new Map<string, CommsMessageDTO>();
    for (const m of existing.messages) byId.set(m.id, m);
    byId.set(message.id, message);
    const { kept, trimmedOlder } = filterCommsMessages48h(Array.from(byId.values()));
    const hasMore = existing.hasMoreOlder || trimmedOlder;
    const payload: CachedRoomPayload = {
      messages: kept,
      hasMoreOlder: hasMore,
      nextCursor: hasMore && kept[0] ? kept[0].createdAt : existing.nextCursor,
      cachedAt: Date.now(),
    };
    await withTimeout(redis.set(key, payload, { ex: COMMS_REDIS_TTL_SECONDS }));
  } catch (err) {
    logger.warn({ err, schoolId, roomId }, "[comms-redis] append message failed; invalidating");
    await invalidateRoomMessages(schoolId, roomId);
  }
}

export async function patchCachedRoomMessageBody(
  schoolId: string,
  roomId: string,
  messageId: string,
  body: string,
  editedAt: string,
): Promise<void> {
  const redis = getCommsRedis();
  if (!redis) return;
  try {
    const key = roomKey(schoolId, roomId);
    const existing = await withTimeout(redis.get<CachedRoomPayload>(key));
    if (!existing || !Array.isArray(existing.messages)) return;
    const next = existing.messages.map((m) =>
      m.id === messageId ? { ...m, body, editedAt, updatedAt: editedAt } : m,
    );
    await withTimeout(
      redis.set(key, { ...existing, messages: next, cachedAt: Date.now() }, { ex: COMMS_REDIS_TTL_SECONDS }),
    );
  } catch {
    await invalidateRoomMessages(schoolId, roomId);
  }
}

export async function markCachedRoomMessageDeleted(
  schoolId: string,
  roomId: string,
  messageId: string,
): Promise<void> {
  const redis = getCommsRedis();
  if (!redis) return;
  try {
    const key = roomKey(schoolId, roomId);
    const existing = await withTimeout(redis.get<CachedRoomPayload>(key));
    if (!existing || !Array.isArray(existing.messages)) return;
    const nowIso = new Date().toISOString();
    const next = existing.messages.map((m) =>
      m.id === messageId
        ? { ...m, body: "This message was deleted.", deletedAt: nowIso, updatedAt: nowIso }
        : m,
    );
    await withTimeout(
      redis.set(key, { ...existing, messages: next, cachedAt: Date.now() }, { ex: COMMS_REDIS_TTL_SECONDS }),
    );
  } catch {
    await invalidateRoomMessages(schoolId, roomId);
  }
}

export async function invalidateRoomMessages(schoolId: string, roomId: string): Promise<void> {
  const redis = getCommsRedis();
  if (!redis) return;
  try {
    await withTimeout(redis.del(roomKey(schoolId, roomId)));
  } catch {
    // Non-fatal
  }
}

export async function getCachedInboxMeta<T>(
  schoolId: string,
  userId: string,
  includeArchived: boolean,
): Promise<T | null> {
  const redis = getCommsRedis();
  if (!redis) return null;
  try {
    return await withTimeout(redis.get<T>(inboxKey(schoolId, userId, includeArchived)));
  } catch {
    return null;
  }
}

export async function setCachedInboxMeta<T>(
  schoolId: string,
  userId: string,
  includeArchived: boolean,
  data: T,
): Promise<void> {
  const redis = getCommsRedis();
  if (!redis) return;
  try {
    await withTimeout(
      redis.set(inboxKey(schoolId, userId, includeArchived), data, { ex: COMMS_INBOX_TTL_SECONDS }),
    );
  } catch {
    // Non-fatal
  }
}

export async function invalidateInboxForUsers(
  schoolId: string,
  userIds: string[],
): Promise<void> {
  const redis = getCommsRedis();
  if (!redis || userIds.length === 0) return;
  try {
    const unique = Array.from(new Set(userIds.filter(Boolean))).slice(0, 120);
    const keys: string[] = [];
    for (const uid of unique) {
      keys.push(inboxKey(schoolId, uid, false));
      keys.push(inboxKey(schoolId, uid, true));
    }
    if (keys.length > 0) {
      await withTimeout(redis.del(...keys));
    }
  } catch {
    // Non-fatal
  }
}

export function getCommsRedisStatus(): {
  configured: boolean;
  ttlHours: number;
  maxMessagesPerRoom: number;
} {
  return {
    configured: isCommsRedisConfigured(),
    ttlHours: COMMS_REDIS_TTL_SECONDS / 3600,
    maxMessagesPerRoom: COMMS_REDIS_MAX_MESSAGES,
  };
}

function realtimeKitRoomKey(schoolId: string, roomId: string): string {
  return `snx:comms:${schoolId}:rtk:room:${roomId}:meeting`;
}

export async function getCachedRealtimeKitMeetingId(
  schoolId: string,
  roomId: string,
): Promise<string | null> {
  const redis = getCommsRedis();
  if (!redis) return null;
  try {
    const val = await withTimeout(redis.get<string>(realtimeKitRoomKey(schoolId, roomId)));
    return typeof val === "string" && val.trim() ? val.trim() : null;
  } catch {
    return null;
  }
}

export async function setCachedRealtimeKitMeetingId(
  schoolId: string,
  roomId: string,
  meetingId: string,
  ttlSeconds = 7200,
): Promise<void> {
  const redis = getCommsRedis();
  if (!redis) return;
  try {
    await withTimeout(
      redis.set(realtimeKitRoomKey(schoolId, roomId), meetingId, { ex: ttlSeconds }),
    );
  } catch {
    // Non-fatal
  }
}

export async function clearCachedRealtimeKitMeetingId(
  schoolId: string,
  roomId: string,
): Promise<void> {
  const redis = getCommsRedis();
  if (!redis) return;
  try {
    await withTimeout(redis.del(realtimeKitRoomKey(schoolId, roomId)));
  } catch {
    // Non-fatal
  }
}

export interface CachedActiveGroupCall {
  callId: string;
  meetingId: string;
  callType: "AUDIO" | "VIDEO";
  startedByUserId: string;
  startedByName: string;
  startedAt: string;
}

function activeGroupCallKey(schoolId: string, roomId: string): string {
  return `snx:comms:${schoolId}:rtk:room:${roomId}:active-call`;
}

export async function getCachedActiveGroupCall(
  schoolId: string,
  roomId: string,
): Promise<CachedActiveGroupCall | null> {
  const redis = getCommsRedis();
  if (!redis) return null;
  try {
    const val = await withTimeout(
      redis.get<CachedActiveGroupCall | string>(activeGroupCallKey(schoolId, roomId)),
    );
    if (!val) return null;
    if (typeof val === "string") {
      return JSON.parse(val) as CachedActiveGroupCall;
    }
    return val;
  } catch {
    return null;
  }
}

export async function setCachedActiveGroupCall(
  schoolId: string,
  roomId: string,
  value: CachedActiveGroupCall,
  ttlSeconds = 7200,
): Promise<void> {
  const redis = getCommsRedis();
  if (!redis) return;
  try {
    await withTimeout(
      redis.set(activeGroupCallKey(schoolId, roomId), JSON.stringify(value), { ex: ttlSeconds }),
    );
  } catch {
    // Non-fatal
  }
}

export async function clearCachedActiveGroupCall(
  schoolId: string,
  roomId: string,
): Promise<void> {
  const redis = getCommsRedis();
  if (!redis) return;
  try {
    await withTimeout(redis.del(activeGroupCallKey(schoolId, roomId)));
  } catch {
    // Non-fatal
  }
}
