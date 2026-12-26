/**
 * Lightweight Upstash Comms Redis invalidation helper for Socket.IO realtime server.
 * Uses the dedicated UPSTASH_COMMS_REDIS_REST_URL so reads in comms-service.ts never
 * serve stale cached message windows or inbox badges after Socket.IO writes.
 */

const COMMS_REDIS_TIMEOUT_MS = 900;

function roomKey(schoolId: string, roomId: string): string {
  return `snx:comms:${schoolId}:room:${roomId}:msgs48h`;
}

function inboxKey(schoolId: string, userId: string, includeArchived: boolean): string {
  return `snx:comms:${schoolId}:user:${userId}:inbox:${includeArchived ? "all" : "active"}`;
}

export async function invalidateCommsRoomCache(
  schoolId: string | null | undefined,
  roomId: string,
  memberUserIds?: string[],
): Promise<void> {
  if (!schoolId || process.env.NODE_ENV === "test") return;
  const url = process.env.UPSTASH_COMMS_REDIS_REST_URL?.trim() || "";
  const token = process.env.UPSTASH_COMMS_REDIS_REST_TOKEN?.trim() || "";
  if (!url || !token) return;

  const keys = [roomKey(schoolId, roomId)];
  if (memberUserIds && memberUserIds.length > 0) {
    const unique = Array.from(new Set(memberUserIds.filter(Boolean)));
    for (const uid of unique) {
      keys.push(inboxKey(schoolId, uid, false), inboxKey(schoolId, uid, true));
    }
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), COMMS_REDIS_TIMEOUT_MS);
  try {
    await fetch(url.replace(/\/+$/, ""), {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(["DEL", ...keys]),
      signal: controller.signal,
    });
  } catch {
    // Non-fatal: TTL / next invalidation clears cache naturally
  } finally {
    clearTimeout(timer);
  }
}
