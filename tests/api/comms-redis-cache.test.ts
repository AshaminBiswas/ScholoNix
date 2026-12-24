import { describe, expect, it } from "vitest";
import type { CommsMessageDTO } from "@scholonix/comms-contracts";
import {
  COMMS_REDIS_TTL_SECONDS,
  COMMS_REDIS_WINDOW_MS,
  filterCommsMessages48h,
  getCommsRedisStatus,
} from "@/server/school/comms-redis-cache";

function makeMsg(id: string, iso: string): CommsMessageDTO {
  return {
    id,
    roomId: "room-a",
    schoolId: "school-a",
    senderId: "u1",
    senderName: "Teacher",
    senderRole: "TEACHER",
    messageType: "TEXT",
    body: `Hello ${id}`,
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
    editedAt: null,
    deletedAt: null,
    createdAt: iso,
    updatedAt: iso,
  };
}

describe("dedicated Upstash comms Redis 48h cache", () => {
  it("uses a strict 48-hour TTL and disables itself cleanly in test env", () => {
    expect(COMMS_REDIS_TTL_SECONDS).toBe(48 * 60 * 60);
    const status = getCommsRedisStatus();
    expect(status.configured).toBe(false);
    expect(status.ttlHours).toBe(48);
    expect(status.maxMessagesPerRoom).toBe(150);
  });

  it("keeps only the last 48h of messages and marks trimmedOlder", () => {
    const now = Date.parse("2026-12-24T12:00:00.000Z");
    const oldIso = new Date(now - COMMS_REDIS_WINDOW_MS - 120_000).toISOString();
    const recentIso = new Date(now - 60_000).toISOString();
    const res = filterCommsMessages48h(
      [makeMsg("old", oldIso), makeMsg("new", recentIso)],
      now,
    );
    expect(res.kept.map((m) => m.id)).toEqual(["new"]);
    expect(res.trimmedOlder).toBe(true);
  });
});
