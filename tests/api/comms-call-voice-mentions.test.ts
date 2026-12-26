import { randomBytes, randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { io as ioClient, type Socket } from "socket.io-client";
import {
  assignUniqueUsernames,
  deriveUsernameHandle,
  extractActiveMentionQuery,
  extractMentionedUsernames,
  insertMentionAtQuery,
  parseTextWithMentions,
} from "@scholonix/comms-contracts";
import {
  clearPendingIncomingCall,
  consumePendingIncomingCall,
  setPendingIncomingCall,
} from "../../packages/mobile-ui/src/comms/messaging/pending-call";
import { mintSocketTicket } from "@/server/school/comms-ticket";
import { resetCommsMemoryStoreForTests } from "@/server/school/comms-repository";
import * as commsBridge from "@/server/school/comms-bridge";
import { commsService } from "@/server/school/comms-service";
import { validateUploadedFilePayload } from "@/server/security/file-upload-guard";
import type { CommsActorContext } from "@/server/school/resolve-comms-actor";
import { createRealtimeServer } from "../../apps/realtime/src/server";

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

function connectSocket(url: string, token: string): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const s = ioClient(url, {
      auth: { token },
      transports: ["websocket"],
      reconnection: false,
    });
    s.once("connect", () => resolve(s));
    s.once("connect_error", reject);
  });
}

describe("Voice notes, group members, @username mentions, and call sync", () => {
  const schoolId = randomUUID();

  beforeEach(() => {
    resetCommsMemoryStoreForTests();
    clearPendingIncomingCall();
  });

  it("derives unique @username handles, detects active @queries, and parses mentions cleanly", () => {
    expect(deriveUsernameHandle({ loginId: "TCH-101", name: "Rahul Sharma" })).toBe("tch-101");
    expect(deriveUsernameHandle({ name: "Rahul Sharma" })).toBe("rahul_sharma");

    const unique = assignUniqueUsernames([
      { userId: "u1", userName: "Rahul Sharma" },
      { userId: "u2", userName: "Rahul Sharma" },
      { userId: "u3", userName: "Priya Das", loginId: "priya.d" },
    ]);
    expect(unique.map((u) => u.username)).toEqual(["rahul_sharma", "rahul_sharma_2", "priya.d"]);

    expect(extractActiveMentionQuery("Hello @rah")).toEqual({
      query: "rah",
      startIndex: 6,
      endIndex: 10,
    });
    expect(extractActiveMentionQuery("Email me test@example.com")).toBeNull();
    expect(extractActiveMentionQuery("Start @")).toEqual({
      query: "",
      startIndex: 6,
      endIndex: 7,
    });

    const match = extractActiveMentionQuery("Hi @ra")!;
    expect(insertMentionAtQuery("Hi @ra", match, "rahul_sharma")).toBe("Hi @rahul_sharma ");

    const segments = parseTextWithMentions("Hey @rahul_sharma, email info@school.edu or @priya.d!");
    expect(segments.filter((s) => s.kind === "mention").map((s) => s.username)).toEqual([
      "rahul_sharma",
      "priya.d",
    ]);

    expect(
      extractMentionedUsernames("Ping @rahul_sharma and @ghost_user", new Set(["rahul_sharma"])),
    ).toEqual(["rahul_sharma"]);
  });

  it("returns enriched group participants with unique usernames for group chats", async () => {
    const teacher = makeActor(schoolId, "TEACHER", "TEACHER", "Anita Verma");
    const studentA = makeActor(schoolId, "STUDENT", "STUDENT", "Member");
    const studentB = makeActor(schoolId, "STUDENT", "STUDENT", "Member");

    const created = await commsService.createConversation(teacher, {
      kind: "GROUP",
      title: "Class 6A Science",
      memberUserIds: [studentA.userId, studentB.userId],
      subtype: "CLASS_GROUP",
    });

    const detail = await commsService.getConversationDetail(teacher, created.roomId);
    expect(detail.participants).toHaveLength(3);
    const usernames = detail.participants.map((p) => p.username);
    expect(usernames.every((u) => typeof u === "string" && u.length >= 2)).toBe(true);
    expect(new Set(usernames).size).toBe(3);
    expect(detail.participants.find((p) => p.userId === teacher.userId)?.username).toBe(
      "anita_verma",
    );
  });

  it("accepts valid mobile voice note MIME variants and blocks spoofed audio uploads", () => {
    // Minimal ISO BMFF ftyp header for M4A voice notes
    const m4aBuf = Buffer.from([
      0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x4d, 0x34, 0x41, 0x20, 0x00, 0x00, 0x00,
      0x00,
    ]);
    for (const mime of ["audio/mp4", "audio/x-m4a", "audio/m4a", "audio/mp4a-latm"]) {
      const ok = validateUploadedFilePayload({
        fileName: "voice-note-123.m4a",
        mimeType: mime,
        buffer: m4aBuf,
        allowedExtensions: ["m4a", "webm", "ogg", "mp3", "wav", "aac"],
        maxBytes: 10 * 1024 * 1024,
      });
      expect(ok.extension).toBe("m4a");
      expect(ok.canonicalMimeType).toBe("audio/mp4");
    }

    // Minimal WebM EBML header with codecs suffix
    const webmBuf = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x01, 0x00, 0x00, 0x00]);
    const webmOk = validateUploadedFilePayload({
      fileName: "voice-note-456.webm",
      mimeType: "audio/webm;codecs=opus",
      buffer: webmBuf,
      allowedExtensions: ["m4a", "webm", "ogg", "mp3", "wav", "aac"],
      maxBytes: 10 * 1024 * 1024,
    });
    expect(webmOk.extension).toBe("webm");

    // Windows PE executable renamed to .m4a must be blocked
    const fakeExe = Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00, 0x04, 0x00, 0x00, 0x00]);
    expect(() =>
      validateUploadedFilePayload({
        fileName: "voice-note.m4a",
        mimeType: "audio/mp4",
        buffer: fakeExe,
        allowedExtensions: ["m4a", "webm", "ogg"],
        maxBytes: 10 * 1024 * 1024,
      }),
    ).toThrow(/signature|executable/i);
  });

  it("hands off pending incoming calls between GlobalCommsNotifier and MessagingScreen", () => {
    const sample = {
      callId: randomUUID(),
      roomId: randomUUID(),
      roomTitle: "Math Teacher",
      callType: "AUDIO" as const,
      scope: "DM" as const,
      tripId: null,
      caller: { userId: randomUUID(), name: "Ms. Roy", role: "TEACHER" },
      rtcProvider: "REALTIMEKIT" as const,
      meetingId: "mtg-handoff-1",
      authToken: `handoff-${randomUUID()}`,
      ringTimeoutSeconds: 45,
      startedAt: new Date().toISOString(),
    };
    setPendingIncomingCall(sample, true);
    const consumed = consumePendingIncomingCall();
    expect(consumed?.autoAccept).toBe(true);
    expect(consumed?.payload.callId).toBe(sample.callId);
    // Consumed once only
    expect(consumePendingIncomingCall()).toBeNull();
  });

  it("replays active RINGING calls with RealtimeKit tokens on call:sync and does not mark technical failures as MISSED", async () => {
    const testTicketKey = randomBytes(24).toString("hex");
    const rt = createRealtimeServer({
      port: 0,
      host: "127.0.0.1",
      nodeEnv: "test",
      socketTokenSecret: testTicketKey,
      redisUrl: null,
      ringTimeoutSeconds: 45,
    });
    const prevSecret = process.env.SOCKET_TOKEN_SECRET;
    const prevAcc = process.env.CF_ACCOUNT_ID;
    const prevApp = process.env.CF_REALTIME_APP_ID;
    const prevTok = process.env.CF_API_TOKEN;
    process.env.SOCKET_TOKEN_SECRET = testTicketKey;
    process.env.CF_ACCOUNT_ID = "acc_rtk_sync";
    process.env.CF_REALTIME_APP_ID = "app_rtk_sync";
    process.env.CF_API_TOKEN = "tok_rtk_sync";

    const origFetch = globalThis.fetch;
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      if (url.startsWith("https://api.cloudflare.com/client/v4/accounts/")) {
        if (url.endsWith("/meetings")) {
          return new Response(
            JSON.stringify({ success: true, result: { id: "mtg-live-sync-1" } }),
            { status: 201 },
          );
        }
        const body = JSON.parse(String(init?.body || "{}")) as { custom_participant_id?: string };
        return new Response(
          JSON.stringify({
            success: true,
            result: {
              id: `p-${body.custom_participant_id}`,
              token: `rtk-token-${body.custom_participant_id}`,
            },
          }),
          { status: 201 },
        );
      }
      return origFetch(input, init);
    });

    const { port } = await rt.start();
    const url = `http://127.0.0.1:${port}`;
    const callerId = randomUUID();
    const calleeId = randomUUID();
    const roomId = randomUUID();
    let callerSock: Socket | null = null;
    let calleeSock: Socket | null = null;

    try {
      const callerTok = await mintSocketTicket({
        userId: callerId,
        sessionId: randomUUID(),
        surface: "school",
        schoolId,
        schoolSlug: "demo",
        role: "TEACHER",
        portal: "teacher",
        displayName: "Caller",
      });
      callerSock = await connectSocket(url, callerTok.token);

      const initRes = await new Promise<{
        ok: boolean;
        data?: { callId: string; meetingId: string; authToken: string; rtcProvider: string };
      }>((resolve) => {
        callerSock!.emit(
          "call:initiate",
          { roomId, callType: "AUDIO", targetUserIds: [calleeId] },
          resolve,
        );
      });
      expect(initRes.ok).toBe(true);
      expect(initRes.data?.rtcProvider).toBe("REALTIMEKIT");
      expect(initRes.data?.meetingId).toBe("mtg-live-sync-1");
      expect(initRes.data?.authToken).toBe(`rtk-token-${callerId}`);
      const callId = initRes.data!.callId;

      // Callee reconnects AFTER call:initiate — call:sync must return the live RINGING call + callee JWT!
      const calleeTok = await mintSocketTicket({
        userId: calleeId,
        sessionId: randomUUID(),
        surface: "school",
        schoolId,
        schoolSlug: "demo",
        role: "PARENT",
        portal: "parent",
        displayName: "Callee",
      });
      calleeSock = await connectSocket(url, calleeTok.token);

      const syncRes = await new Promise<{
        ok: boolean;
        data?: { calls: Array<{ callId: string; meetingId: string; authToken: string }> };
      }>((resolve) => {
        calleeSock!.emit("call:sync", {}, resolve);
      });
      expect(syncRes.ok).toBe(true);
      const synced = syncRes.data?.calls.find((c) => c.callId === callId);
      expect(synced?.meetingId).toBe("mtg-live-sync-1");
      expect(synced?.authToken).toBe(`rtk-token-${calleeId}`);

      // Technical failure reason must emit call:ended WITHOUT falsely emitting call:missed
      let sawMissed = false;
      calleeSock.on("call:missed", () => {
        sawMissed = true;
      });
      const endedPromise = new Promise<{ reason: string }>((resolve) => {
        calleeSock!.once("call:ended", resolve);
      });
      callerSock.emit("call:end", { callId, roomId, reason: "MEDIA_INIT_FAILED" });
      const ended = await endedPromise;
      expect(ended.reason).toBe("MEDIA_INIT_FAILED");
      expect(sawMissed).toBe(false);
    } finally {
      fetchSpy.mockRestore();
      callerSock?.disconnect();
      calleeSock?.disconnect();
      await rt.close();
      if (prevSecret !== undefined) process.env.SOCKET_TOKEN_SECRET = prevSecret;
      else delete process.env.SOCKET_TOKEN_SECRET;
      if (prevAcc !== undefined) process.env.CF_ACCOUNT_ID = prevAcc;
      else delete process.env.CF_ACCOUNT_ID;
      if (prevApp !== undefined) process.env.CF_REALTIME_APP_ID = prevApp;
      else delete process.env.CF_REALTIME_APP_ID;
      if (prevTok !== undefined) process.env.CF_API_TOKEN = prevTok;
      else delete process.env.CF_API_TOKEN;
    }
  });

  it("blocks spoofed Socket.IO message:edit and message:delete while allowing original sender", async () => {
    const testTicketKey = randomBytes(24).toString("hex");
    const rt = createRealtimeServer({
      port: 0,
      host: "127.0.0.1",
      nodeEnv: "test",
      socketTokenSecret: testTicketKey,
      redisUrl: null,
    });
    const prevSecret = process.env.SOCKET_TOKEN_SECRET;
    process.env.SOCKET_TOKEN_SECRET = testTicketKey;
    const { port } = await rt.start();
    const url = `http://127.0.0.1:${port}`;
    const senderId = randomUUID();
    const attackerId = randomUUID();
    const roomId = randomUUID();
    let sSender: Socket | null = null;
    let sAttacker: Socket | null = null;

    try {
      const [senderTok, attackerTok] = await Promise.all([
        mintSocketTicket({
          userId: senderId,
          sessionId: randomUUID(),
          surface: "school",
          schoolId,
          schoolSlug: "demo",
          role: "TEACHER",
          portal: "teacher",
          displayName: "Teacher A",
        }),
        mintSocketTicket({
          userId: attackerId,
          sessionId: randomUUID(),
          surface: "school",
          schoolId,
          schoolSlug: "demo",
          role: "PARENT",
          portal: "parent",
          displayName: "Parent B",
        }),
      ]);
      [sSender, sAttacker] = await Promise.all([
        connectSocket(url, senderTok.token),
        connectSocket(url, attackerTok.token),
      ]);
      sSender.emit("conversation:join", { roomId });
      sAttacker.emit("conversation:join", { roomId });
      await new Promise((r) => setTimeout(r, 40));

      const sendAck = await new Promise<{ ok: boolean; data?: { message: { id: string } } }>((res) => {
        sSender!.emit("message:send", { roomId, body: "Original text" }, res);
      });
      expect(sendAck.ok).toBe(true);
      const msgId = sendAck.data!.message.id;

      let spoofBroadcast = false;
      sSender.on("message:updated", () => {
        spoofBroadcast = true;
      });
      sSender.on("message:deleted", () => {
        spoofBroadcast = true;
      });

      const spoofEdit = await new Promise<{ ok: boolean; code?: string }>((res) => {
        sAttacker!.emit("message:edit", { roomId, messageId: msgId, body: "Hacked" }, res);
      });
      expect(spoofEdit.ok).toBe(false);
      expect(spoofEdit.code).toBe("FORBIDDEN");

      const spoofDel = await new Promise<{ ok: boolean; code?: string }>((res) => {
        sAttacker!.emit("message:delete", { roomId, messageId: msgId }, res);
      });
      expect(spoofDel.ok).toBe(false);
      expect(spoofDel.code).toBe("FORBIDDEN");
      await new Promise((r) => setTimeout(r, 50));
      expect(spoofBroadcast).toBe(false);

      // Original sender can edit and delete cleanly
      const realEdit = await new Promise<{ ok: boolean; data?: { message: { body: string } } }>((res) => {
        sSender!.emit("message:edit", { roomId, messageId: msgId, body: "Edited text" }, res);
      });
      expect(realEdit.ok).toBe(true);
      expect(realEdit.data?.message.body).toBe("Edited text");

      const realDel = await new Promise<{ ok: boolean }>((res) => {
        sSender!.emit("message:delete", { roomId, messageId: msgId }, res);
      });
      expect(realDel.ok).toBe(true);
    } finally {
      sSender?.disconnect();
      sAttacker?.disconnect();
      await rt.close();
      if (prevSecret !== undefined) process.env.SOCKET_TOKEN_SECRET = prevSecret;
      else delete process.env.SOCKET_TOKEN_SECRET;
    }
  });

  it("populates audienceRoles on BROADCAST channels and bridges REST editMessage updates", async () => {
    const admin = makeActor(schoolId, "SCHOOL_ADMIN", "ADMIN", "Principal Rao");
    const parent = makeActor(schoolId, "PARENT", "PARENT", "Parent Priya");
    const spy = vi.spyOn(commsBridge, "publishCommsBridgeEvent").mockResolvedValue(true);

    try {
      // Seed parent presence in school comms store with PARENT role
      await commsService.createConversation(parent, {
        kind: "DM",
        targetUserId: admin.userId,
      });

      const broadcast = await commsService.createConversation(admin, {
        kind: "BROADCAST",
        title: "School Circular",
        audienceRoles: ["PARENT"],
        initialBody: "Annual day on Friday",
      });

      const detail = await commsService.getConversationDetail(admin, broadcast.roomId);
      expect(detail.participants.some((p) => p.userId === parent.userId)).toBe(true);

      const parentInbox = await commsService.listConversations(parent, { filter: "all" });
      expect(parentInbox.conversations.some((c) => c.id === broadcast.roomId)).toBe(true);

      const sent = await commsService.sendMessage(admin, broadcast.roomId, {
        body: "Updated circular time",
      });
      await commsService.editMessage(admin, sent.message.id, "Updated circular: 10 AM");
      expect(spy).toHaveBeenCalledWith(
        expect.objectContaining({
          kind: "ROOM_MESSAGE_UPDATED",
          roomId: broadcast.roomId,
          message: expect.objectContaining({
            id: sent.message.id,
            body: "Updated circular: 10 AM",
          }),
        }),
      );

      // Locking room blocks subsequent edits
      await commsService.patchConversation(admin, broadcast.roomId, { isLocked: true });
      await expect(
        commsService.editMessage(admin, sent.message.id, "Should fail"),
      ).rejects.toThrow(/locked/i);
    } finally {
      spy.mockRestore();
    }
  });

  it("persists READ receipts and emits ROOM_RECEIPT bridge events with memberUserIds", async () => {
    const teacher = makeActor(schoolId, "TEACHER", "TEACHER", "Meera Teacher");
    const parent = makeActor(schoolId, "PARENT", "PARENT", "Asha Parent");
    const spy = vi.spyOn(commsBridge, "publishCommsBridgeEvent").mockResolvedValue(true);

    try {
      const dm = await commsService.createConversation(teacher, {
        kind: "DM",
        targetUserId: parent.userId,
      });
      const sent = await commsService.sendMessage(teacher, dm.roomId, {
        body: "Please check homework",
      });
      expect(sent.message.receiptStatus).toBe("SENT");

      await commsService.markReceipts(parent, dm.roomId, [sent.message.id], "READ");

      expect(spy).toHaveBeenCalledWith(
        expect.objectContaining({
          kind: "ROOM_RECEIPT",
          roomId: dm.roomId,
          memberUserIds: expect.arrayContaining([teacher.userId, parent.userId]),
          receipt: expect.objectContaining({
            roomId: dm.roomId,
            userId: parent.userId,
            status: "READ",
            messageIds: [sent.message.id],
          }),
        }),
      );

      const refreshed = await commsService.listMessages(teacher, dm.roomId, { limit: 20 });
      const msg = refreshed.messages.find((m) => m.id === sent.message.id);
      expect(msg?.receiptStatus).toBe("READ");
    } finally {
      spy.mockRestore();
    }
  });
});
