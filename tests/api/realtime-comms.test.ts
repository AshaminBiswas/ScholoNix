import { randomBytes, randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { io as ioClient } from "socket.io-client";
import { mintSocketTicket, verifySocketTicket } from "@/server/school/comms-ticket";
import { buildIceServers } from "@/server/school/turn-credentials";
import { mintLiveKitGroupCallToken } from "@/server/school/sfu-token";
import {
  dispatchCommsPushNotifications,
  isWithinQuietHours,
  resetPushDedupForTests,
} from "@/server/school/comms-push-service";
import { validateUploadedFilePayload } from "@/server/security/file-upload-guard";
import {
  decryptPushToken,
  encryptPushToken,
  resetCommsMemoryStoreForTests,
} from "@/server/school/comms-repository";
import { commsService } from "@/server/school/comms-service";
import type { CommsActorContext } from "@/server/school/resolve-comms-actor";
import { createRealtimeServer } from "../../apps/realtime/src/server";
import { buildIceServersForUser } from "../../apps/realtime/src/turn";
import { SocketRateLimiter } from "../../apps/realtime/src/rate-limit";

function makeActor(
  schoolId: string,
  role: CommsActorContext["role"],
  commsRole: CommsActorContext["commsRole"],
  name: string,
  userId = randomUUID(),
): CommsActorContext {
  return {
    userId,
    sessionId: randomUUID(),
    userName: name,
    userEmail: `${name.toLowerCase().replace(/\s+/g, ".")}@example.test`,
    userPhone: null,
    role,
    commsRole,
    portal: commsRole === "DRIVER" ? "driver" : "admin",
    schoolId,
    schoolSlug: `school-${schoolId.slice(0, 6)}`,
    schoolName: `School ${schoolId.slice(0, 6)}`,
    ipAddress: "127.0.0.1",
    userAgent: "vitest",
  };
}

describe("Real-Time Communication System", () => {
  const schoolA = randomUUID();
  const schoolB = randomUUID();

  beforeEach(() => {
    resetCommsMemoryStoreForTests();
    resetPushDedupForTests();
  });

  it("mints and verifies HS256 socket handshake tickets and rejects tampering", async () => {
    const ticket = await mintSocketTicket({
      userId: randomUUID(),
      sessionId: randomUUID(),
      surface: "school",
      schoolId: schoolA,
      schoolSlug: "school-a",
      role: "TEACHER",
      portal: "teacher",
      displayName: "Ms. Test",
    });

    const claims = await verifySocketTicket(ticket.token);
    expect(claims.schoolId).toBe(schoolA);
    expect(claims.normalizedRole).toBe("TEACHER");
    await expect(verifySocketTicket(`${ticket.token}tampered`)).rejects.toThrow();
  });

  it("returns default Google STUN ICE servers and appends HMAC-SHA1 coturn credentials when configured", () => {
    const prevStun = process.env.STUN_URLS;
    const prevTurnUrls = process.env.TURN_URLS;
    const prevTurnSecret = process.env.TURN_STATIC_SECRET;
    delete process.env.STUN_URLS;
    delete process.env.TURN_URLS;
    delete process.env.TURN_STATIC_SECRET;
    try {
      const ice = buildIceServers();
      expect(ice).toEqual([
        { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] },
      ]);

      process.env.TURN_URLS = "turn:realtime.example.test:3478?transport=udp";
      process.env.TURN_STATIC_SECRET = randomBytes(24).toString("hex");
      const webIce = buildIceServers("user-123");
      const rtIce = buildIceServersForUser("user-123");
      expect(webIce).toHaveLength(2);
      expect(rtIce).toHaveLength(2);
      expect(webIce[1]?.username).toMatch(/^\d+:user-123$/);
      expect(rtIce[1]?.credential).toBeTruthy();
      expect(webIce[1]?.credential).toBe(rtIce[1]?.credential);
    } finally {
      if (prevStun !== undefined) process.env.STUN_URLS = prevStun;
      if (prevTurnUrls !== undefined) process.env.TURN_URLS = prevTurnUrls;
      else delete process.env.TURN_URLS;
      if (prevTurnSecret !== undefined) process.env.TURN_STATIC_SECRET = prevTurnSecret;
      else delete process.env.TURN_STATIC_SECRET;
    }
  });

  it("throttles socket bursts via SocketRateLimiter", () => {
    const limiter = new SocketRateLimiter();
    expect(limiter.allow("msg:u1", 3, 5000)).toBe(true);
    expect(limiter.allow("msg:u1", 3, 5000)).toBe(true);
    expect(limiter.allow("msg:u1", 3, 5000)).toBe(true);
    expect(limiter.allow("msg:u1", 3, 5000)).toBe(false);
    expect(limiter.allow("msg:u2", 3, 5000)).toBe(true);
    limiter.clear();
  });

  it("mints tenant-scoped LiveKit SFU group call tokens when configured", async () => {
    const prevUrl = process.env.LIVEKIT_URL;
    const prevKey = process.env.LIVEKIT_API_KEY;
    const prevSecret = process.env.LIVEKIT_API_SECRET;
    delete process.env.LIVEKIT_URL;
    delete process.env.LIVEKIT_API_KEY;
    delete process.env.LIVEKIT_API_SECRET;
    try {
      const unconf = await mintLiveKitGroupCallToken({
        schoolId: schoolA,
        roomId: "class-5a",
        userId: "u1",
        userName: "Teacher A",
        role: "TEACHER",
        canPublishAudio: true,
        canPublishVideo: true,
      });
      expect(unconf.configured).toBe(false);

      process.env.LIVEKIT_URL = "wss://demo.livekit.cloud";
      process.env.LIVEKIT_API_KEY = "APIkeydemo";
      process.env.LIVEKIT_API_SECRET = randomBytes(24).toString("hex");
      const ok = await mintLiveKitGroupCallToken({
        schoolId: schoolA,
        roomId: "class-5a",
        userId: "u1",
        userName: "Teacher A",
        role: "TEACHER",
        canPublishAudio: true,
        canPublishVideo: true,
      });
      expect(ok.configured).toBe(true);
      if (ok.configured) {
        expect(ok.roomName).toBe(`scholonix-${schoolA}-class-5a`);
        expect(ok.sfuToken.split(".")).toHaveLength(3);
      }
    } finally {
      if (prevUrl !== undefined) process.env.LIVEKIT_URL = prevUrl;
      else delete process.env.LIVEKIT_URL;
      if (prevKey !== undefined) process.env.LIVEKIT_API_KEY = prevKey;
      else delete process.env.LIVEKIT_API_KEY;
      if (prevSecret !== undefined) process.env.LIVEKIT_API_SECRET = prevSecret;
      else delete process.env.LIVEKIT_API_SECRET;
    }
  });

  it("validates genuine voice note headers and blocks spoofed executables", () => {
    const validWav = Buffer.from([
      0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x41, 0x56, 0x45, 0x66, 0x6d, 0x74,
      0x20,
    ]);
    const ok = validateUploadedFilePayload({
      fileName: "note.wav",
      mimeType: "audio/wav",
      buffer: validWav,
      allowedExtensions: ["wav", "ogg", "mp3", "webm"],
      maxBytes: 1024 * 1024,
    });
    expect(ok.extension).toBe("wav");

    const spoofedExe = Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]);
    expect(() =>
      validateUploadedFilePayload({
        fileName: "fake-voice.wav",
        mimeType: "audio/wav",
        buffer: spoofedExe,
        allowedExtensions: ["wav"],
        maxBytes: 1024 * 1024,
      }),
    ).toThrow(/Windows executable/i);
  });

  it("enforces quiet hours, call bypass, dedup, and encrypted push tokens", async () => {
    expect(
      isWithinQuietHours({
        start: "21:30",
        end: "06:30",
        timeZone: "UTC",
        now: new Date("2026-12-23T23:00:00Z"),
      }),
    ).toBe(true);
    expect(
      isWithinQuietHours({
        start: "21:30",
        end: "06:30",
        timeZone: "UTC",
        now: new Date("2026-12-23T12:00:00Z"),
      }),
    ).toBe(false);

    const enc = encryptPushToken("ExponentPushToken[test-token-value]"); // gitleaks:allow
    expect(enc).not.toContain("ExponentPushToken");
    expect(decryptPushToken(enc)).toBe("ExponentPushToken[test-token-value]");

    const r1 = await dispatchCommsPushNotifications({
      schoolId: schoolA,
      dedupKey: "msg-1",
      kind: "INCOMING_CALL",
      targetUserIds: ["u1"],
      title: "Incoming Call",
      body: "Private body",
      roomId: "r1",
      hidePreview: true,
      tokensByUserId: {
        u1: [
          {
            id: "t1",
            schoolId: schoolA,
            userId: "u1",
            platform: "EXPO_ANDROID",
            token: "ExponentPushToken[demo]",
            isActive: true,
          },
        ],
      },
    });
    expect(r1.sent).toBe(1);

    const r2 = await dispatchCommsPushNotifications({
      schoolId: schoolA,
      dedupKey: "msg-1",
      kind: "INCOMING_CALL",
      targetUserIds: ["u1"],
      title: "Incoming Call",
      body: "Private body",
      roomId: "r1",
    });
    expect(r2.skippedDuplicates).toBe(1);
    expect(r2.sent).toBe(0);
  });

  it("enforces tenant isolation, idempotent send, broadcast-only, reactions, receipts, and soft delete", async () => {
    const adminA = makeActor(schoolA, "SCHOOL_ADMIN", "ADMIN", "Admin A");
    const teacherA = makeActor(schoolA, "TEACHER", "TEACHER", "Teacher A");
    const parentA = makeActor(schoolA, "PARENT", "PARENT", "Parent A");
    const adminB = makeActor(schoolB, "SCHOOL_ADMIN", "ADMIN", "Admin B");

    const group = await commsService.createConversation(adminA, {
      kind: "GROUP",
      title: "Class 5-A Updates",
      memberUserIds: [teacherA.userId, parentA.userId],
      broadcastOnly: true,
    });

    // Broadcast-only blocks parent posting
    await expect(
      commsService.sendMessage(parentA, group.roomId, { body: "Hi!" }),
    ).rejects.toThrow(/moderators/i);

    // Cross-tenant admin B cannot read School A's room
    await expect(commsService.listMessages(adminB, group.roomId)).rejects.toThrow(/not found/i);

    // Idempotent clientTempId
    const m1 = await commsService.sendMessage(teacherA, group.roomId, {
      body: "Homework uploaded",
      clientTempId: "client-idem-001",
    });
    const m1Dup = await commsService.sendMessage(teacherA, group.roomId, {
      body: "Homework uploaded",
      clientTempId: "client-idem-001",
    });
    expect(m1Dup.duplicate).toBe(true);
    expect(m1Dup.message.id).toBe(m1.message.id);

    // Reaction + Read Receipt
    const react = await commsService.toggleReaction(parentA, m1.message.id, "👍");
    expect(react.added).toBe(true);
    await commsService.markReceipts(parentA, group.roomId, [m1.message.id], "READ");

    // Mark conversation back as unread (contextual menu action)
    await commsService.patchConversation(parentA, group.roomId, { markUnread: true });
    const parentList = await commsService.listConversations(parentA);
    const foundRoom = parentList.conversations.find((c) => c.id === group.roomId);
    expect(foundRoom?.unreadCount).toBeGreaterThanOrEqual(1);

    const history = await commsService.listMessages(teacherA, group.roomId);
    expect(history.messages[0]?.reactions[0]?.emoji).toBe("👍");
    expect(history.messages[0]?.receiptStatus).toBe("READ");

    // Soft-delete
    await commsService.deleteMessage(adminA, m1.message.id);
    const afterDelete = await commsService.listMessages(teacherA, group.roomId);
    expect(afterDelete.messages[0]?.deletedAt).not.toBeNull();
  });

  it("isolates Socket.IO rooms across tenants and blocks driver video calls", async () => {
    const rtSecret = randomBytes(24).toString("hex");
    const rt = createRealtimeServer({
      port: 0,
      nodeEnv: "test",
      socketTokenSecret: rtSecret,
    });
    const { port } = await rt.start();
    const url = `http://127.0.0.1:${port}`;

    const prevSecret = process.env.SOCKET_TOKEN_SECRET;
    process.env.SOCKET_TOKEN_SECRET = rtSecret;

    try {
      const driverTicket = await mintSocketTicket({
        userId: randomUUID(),
        sessionId: randomUUID(),
        surface: "school",
        schoolId: schoolA,
        schoolSlug: "school-a",
        role: "DRIVER",
        portal: "driver",
        displayName: "Driver A",
      });
      const schoolBTicket = await mintSocketTicket({
        userId: randomUUID(),
        sessionId: randomUUID(),
        surface: "school",
        schoolId: schoolB,
        schoolSlug: "school-b",
        role: "TEACHER",
        portal: "teacher",
        displayName: "Teacher B",
      });

      const sDriver = ioClient(url, { auth: { token: driverTicket.token }, transports: ["websocket"] });
      const sSchoolB = ioClient(url, { auth: { token: schoolBTicket.token }, transports: ["websocket"] });

      await Promise.all([
        new Promise<void>((res) => sDriver.on("connect", () => res())),
        new Promise<void>((res) => sSchoolB.on("connect", () => res())),
      ]);

      const sharedRoomName = randomUUID();
      sDriver.emit("conversation:join", { roomId: sharedRoomName });
      sSchoolB.emit("conversation:join", { roomId: sharedRoomName });

      let leakedToSchoolB = false;
      sSchoolB.on("message:new", () => {
        leakedToSchoolB = true;
      });

      const sendAck = await new Promise<{ ok: boolean }>((resolve) => {
        sDriver.emit(
          "message:send",
          { roomId: sharedRoomName, body: "Secret A" },
          (res: { ok: boolean }) => resolve(res),
        );
      });
      expect(sendAck.ok).toBe(true);

      await new Promise((r) => setTimeout(r, 80));
      expect(leakedToSchoolB).toBe(false);

      // Driver video call blocked by safety rule
      const videoAck = await new Promise<{ ok: boolean; code?: string }>((resolve) => {
        sDriver.emit(
          "call:initiate",
          { roomId: sharedRoomName, callType: "VIDEO", targetUserIds: [randomUUID()] },
          (res: { ok: boolean; code?: string }) => resolve(res),
        );
      });
      expect(videoAck.ok).toBe(false);
      expect(videoAck.code).toBe("DRIVER_VIDEO_DISABLED");

      // Cross-device unread sync: Device 2 of same user receives receipt:update without joining room
      const sharedUserId = randomUUID();
      const dev1Ticket = await mintSocketTicket({
        userId: sharedUserId,
        sessionId: randomUUID(),
        surface: "school",
        schoolId: schoolA,
        schoolSlug: "school-a",
        role: "PARENT",
        portal: "parent",
        displayName: "Parent A",
      });
      const dev2Ticket = await mintSocketTicket({
        userId: sharedUserId,
        sessionId: randomUUID(),
        surface: "school",
        schoolId: schoolA,
        schoolSlug: "school-a",
        role: "PARENT",
        portal: "parent",
        displayName: "Parent A",
      });
      const sDev1 = ioClient(url, { auth: { token: dev1Ticket.token }, transports: ["websocket"] });
      const sDev2 = ioClient(url, { auth: { token: dev2Ticket.token }, transports: ["websocket"] });
      await Promise.all([
        new Promise<void>((res) => sDev1.on("connect", () => res())),
        new Promise<void>((res) => sDev2.on("connect", () => res())),
      ]);
      const syncPromise = new Promise<{ roomId: string; userId: string; status: string }>((resolve) => {
        sDev2.on("receipt:update", (p) => resolve(p));
      });
      const msgId = randomUUID();
      sDev1.emit("receipt:read", { roomId: sharedRoomName, messageIds: [msgId] });
      const synced = await syncPromise;
      expect(synced.roomId).toBe(sharedRoomName);
      expect(synced.userId).toBe(sharedUserId);
      expect(synced.status).toBe("READ");

      sDev1.disconnect();
      sDev2.disconnect();
      sDriver.disconnect();
      sSchoolB.disconnect();
    } finally {
      process.env.SOCKET_TOKEN_SECRET = prevSecret;
      await rt.close();
    }
  });
});
