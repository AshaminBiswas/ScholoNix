import { randomBytes, randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { io as ioClient } from "socket.io-client";
import {
  evaluateCommsCallPermission,
  validateSocketCallInitiation,
  type TenantCommsSettingsDTO,
} from "@scholonix/comms-contracts";
import { resetCommsMemoryStoreForTests } from "@/server/school/comms-repository";
import { commsService } from "@/server/school/comms-service";
import { resetRealtimeKitCacheForTests } from "@/server/school/realtimekit";
import { mintSocketTicket } from "@/server/school/comms-ticket";
import type { CommsActorContext } from "@/server/school/resolve-comms-actor";
import * as resolveCommsActorMod from "@/server/school/resolve-comms-actor";
import * as commsBridgeMod from "@/server/school/comms-bridge";
import { DELETE as endCallSessionRoute, POST as callSessionRoute } from "@/app/api/school/comms/calls/session/route";
import { createRealtimeServer } from "../../apps/realtime/src/server";

const BASE_SETTINGS: TenantCommsSettingsDTO = {
  schoolId: "school-1",
  chatEnabled: true,
  audioCallsEnabled: true,
  videoCallsEnabled: true,
  screenShareEnabled: true,
  voiceNotesEnabled: true,
  groupCallsEnabled: true,
  studentDmEnabled: true,
  studentCallingPolicy: "CLASS_GROUP",
  parentDriverChatMode: "ACTIVE_TRIP_ONLY",
  maxParticipantsPerCall: 25,
  maxDailyCallMinutes: 500,
  maxAttachmentMb: 10,
  messageRetentionDays: 365,
  quietHoursStart: null,
  quietHoursEnd: null,
  quietHoursTz: "Asia/Kolkata",
  profanityFilterEnabled: false,
  rtcProvider: "REALTIMEKIT",
  hidePushMessagePreview: false,
  updatedAt: new Date().toISOString(),
};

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

describe("Cloudflare RealtimeKit P2P / P2C & Teacher-only Group Calling RBAC", () => {
  const schoolA = randomUUID();
  const schoolB = randomUUID();
  const origAcc = process.env.CF_ACCOUNT_ID;
  const origApp = process.env.CF_REALTIME_APP_ID;
  const origTok = process.env.CF_API_TOKEN;
  const origFetch = globalThis.fetch;

  beforeEach(() => {
    resetCommsMemoryStoreForTests();
    resetRealtimeKitCacheForTests();
    vi.restoreAllMocks();
    process.env.CF_ACCOUNT_ID = "acc_rtk_test";
    process.env.CF_REALTIME_APP_ID = "app_rtk_test";
    process.env.CF_API_TOKEN = "tok_rtk_test";

    let seq = 0;
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith("/meetings")) {
        seq += 1;
        return new Response(JSON.stringify({ success: true, result: { id: `mtg-rtk-${seq}` } }), {
          status: 201,
          headers: { "content-type": "application/json" },
        });
      }
      if (url.includes("/participants")) {
        const body = JSON.parse(String(init?.body || "{}")) as {
          custom_participant_id?: string;
          preset_name?: string;
        };
        return new Response(
          JSON.stringify({
            success: true,
            result: {
              id: `part-${body.custom_participant_id}`,
              token: `rtk-token-${body.custom_participant_id}-${body.preset_name}`,
            },
          }),
          { status: 201, headers: { "content-type": "application/json" } },
        );
      }
      return origFetch(input, init);
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    if (origAcc !== undefined) process.env.CF_ACCOUNT_ID = origAcc;
    else delete process.env.CF_ACCOUNT_ID;
    if (origApp !== undefined) process.env.CF_REALTIME_APP_ID = origApp;
    else delete process.env.CF_REALTIME_APP_ID;
    if (origTok !== undefined) process.env.CF_API_TOKEN = origTok;
    else delete process.env.CF_API_TOKEN;
  });

  it("enforces strict P2P (DM) vs P2C (GROUP/CLASS) Teacher-only call initiation permissions", () => {
    // P2C Group / Class: strictly TEACHER only
    expect(
      evaluateCommsCallPermission({
        actorRole: "TEACHER",
        roomType: "GROUP",
        subtype: "CLASS_GROUP",
        isLocked: false,
        settings: BASE_SETTINGS,
      }),
    ).toMatchObject({ audio: true, video: true, isGroupOrClass: true, canStartInRoom: true });

    for (const blockedRole of [
      "ADMIN",
      "PRINCIPAL",
      "PLATFORM_SUPER_ADMIN",
      "STAFF",
      "STUDENT",
      "PARENT",
      "DRIVER",
    ] as const) {
      expect(
        evaluateCommsCallPermission({
          actorRole: blockedRole,
          roomType: "CLASS",
          subtype: "CLASS_GROUP",
          isLocked: false,
          settings: BASE_SETTINGS,
        }),
      ).toMatchObject({
        audio: false,
        video: false,
        isGroupOrClass: true,
        canStartInRoom: false,
      });
    }

    // P2P DM: Parents, Teachers, Students, Admins can call; Driver gets audio-only
    expect(
      evaluateCommsCallPermission({
        actorRole: "PARENT",
        roomType: "DM",
        subtype: null,
        isLocked: false,
        settings: BASE_SETTINGS,
      }),
    ).toMatchObject({ audio: true, video: true, isGroupOrClass: false });

    expect(
      evaluateCommsCallPermission({
        actorRole: "DRIVER",
        roomType: "DM",
        subtype: "TRIP_CHAT",
        isLocked: false,
        settings: BASE_SETTINGS,
      }),
    ).toMatchObject({ audio: true, video: false, isGroupOrClass: false });

    // Socket policy guard blocks all non-TEACHERs in GROUP / CLASS
    expect(
      validateSocketCallInitiation({
        actorRole: "ADMIN",
        roomType: "GROUP",
        subtype: null,
        scope: "GROUP",
        isLocked: false,
        callType: "VIDEO",
      }),
    ).toEqual({
      ok: false,
      code: "TEACHER_ONLY_GROUP_CALL",
      error: "Only teachers can initiate calls in group or class conversations.",
    });

    expect(
      validateSocketCallInitiation({
        actorRole: "TEACHER",
        roomType: "CLASS",
        subtype: "CLASS_GROUP",
        scope: "CLASS",
        isLocked: false,
        callType: "VIDEO",
      }),
    ).toEqual({ ok: true });
  });

  it("enforces Teacher-only start, active group join, end lifecycle, P2P DM, and cross-tenant isolation via API route", async () => {
    const teacherA = makeActor(schoolA, "TEACHER", "TEACHER", "Ms. Priya");
    const adminA = makeActor(schoolA, "SCHOOL_ADMIN", "ADMIN", "Principal Rao");
    const studentA = makeActor(schoolA, "STUDENT", "STUDENT", "Aarav");
    const parentA = makeActor(schoolA, "PARENT", "PARENT", "Mrs. Verma");
    const teacherB = makeActor(schoolB, "TEACHER", "TEACHER", "Other School Teacher");

    const { roomId: groupRoomId } = await commsService.createConversation(adminA, {
      kind: "GROUP",
      title: "Grade 8 Physics",
      subtype: "CLASS_GROUP",
      memberUserIds: [teacherA.userId, studentA.userId, parentA.userId],
      broadcastOnly: false,
    });
    const { roomId: dmRoomId } = await commsService.createConversation(parentA, {
      kind: "DM",
      targetUserId: teacherA.userId,
    });

    const bridgeSpy = vi.spyOn(commsBridgeMod, "publishCommsBridgeEvent").mockResolvedValue(true);

    const mockActor = (ctx: CommsActorContext) =>
      vi.spyOn(resolveCommsActorMod, "resolveCommsApiActor").mockResolvedValue({ ctx });

    // Conversation capabilities verify Teacher sees call icons while Admin/Student do not
    const adminInbox = await commsService.listConversations(adminA);
    expect(adminInbox.conversations.find((c) => c.id === groupRoomId)).toMatchObject({
      canAudioCall: false,
      canVideoCall: false,
      activeCall: null,
    });
    const teacherInbox = await commsService.listConversations(teacherA);
    expect(teacherInbox.conversations.find((c) => c.id === groupRoomId)).toMatchObject({
      canAudioCall: true,
      canVideoCall: true,
      activeCall: null,
    });

    // 1. Admin & Student CANNOT start a group call when none is active (HTTP 403)
    for (const nonTeacher of [adminA, studentA, parentA]) {
      mockActor(nonTeacher);
      const res = await callSessionRoute(
        new NextRequest("http://localhost:3000/api/school/comms/calls/session", {
          method: "POST",
          body: JSON.stringify({ roomId: groupRoomId, callType: "VIDEO", action: "START" }),
        }),
      );
      expect(res.status).toBe(403);
    }

    // 2. Teacher starts Group Video call -> succeeds (200), host preset, broadcasts GROUP_CALL_RING
    mockActor(teacherA);
    const startRes = await callSessionRoute(
      new NextRequest("http://localhost:3000/api/school/comms/calls/session", {
        method: "POST",
        body: JSON.stringify({ roomId: groupRoomId, callType: "VIDEO", action: "START" }),
      }),
    );
    expect(startRes.status).toBe(200);
    const startJson = (await startRes.json()) as {
      meetingId: string;
      authToken: string;
      callId: string;
      activeCall: { callId: string; meetingId: string; startedByUserId: string };
    };
    expect(startJson.meetingId).toBe("mtg-rtk-1");
    expect(startJson.authToken).toContain("group_call_host");
    expect(bridgeSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: "GROUP_CALL_RING",
        roomId: groupRoomId,
        meetingId: "mtg-rtk-1",
      }),
    );

    // 3. Student sees activeCall in inbox and can JOIN (receives participant preset for same meeting)
    const studentInbox = await commsService.listConversations(studentA);
    expect(studentInbox.conversations.find((c) => c.id === groupRoomId)?.activeCall).toMatchObject({
      meetingId: "mtg-rtk-1",
      startedByUserId: teacherA.userId,
    });

    mockActor(studentA);
    const joinRes = await callSessionRoute(
      new NextRequest("http://localhost:3000/api/school/comms/calls/session", {
        method: "POST",
        body: JSON.stringify({ roomId: groupRoomId, callType: "VIDEO", action: "JOIN" }),
      }),
    );
    expect(joinRes.status).toBe(200);
    const joinJson = (await joinRes.json()) as { meetingId: string; authToken: string };
    expect(joinJson.meetingId).toBe("mtg-rtk-1");
    expect(joinJson.authToken).toContain("group_call_participant");

    // Non-teacher still cannot force a fresh START action even while active
    mockActor(adminA);
    const adminStartAttempt = await callSessionRoute(
      new NextRequest("http://localhost:3000/api/school/comms/calls/session", {
        method: "POST",
        body: JSON.stringify({ roomId: groupRoomId, callType: "AUDIO", action: "START" }),
      }),
    );
    expect(adminStartAttempt.status).toBe(403);

    // 4. Cross-tenant Teacher from School B cannot join School A's room (404)
    mockActor(teacherB);
    const crossRes = await callSessionRoute(
      new NextRequest("http://localhost:3000/api/school/comms/calls/session", {
        method: "POST",
        body: JSON.stringify({ roomId: groupRoomId, callType: "VIDEO", action: "JOIN" }),
      }),
    );
    expect(crossRes.status).toBe(404);

    // 5. Teacher ends the group call -> activeCall clears and subsequent JOIN is rejected (403)
    mockActor(teacherA);
    const endRes = await endCallSessionRoute(
      new NextRequest(
        `http://localhost:3000/api/school/comms/calls/session?roomId=${encodeURIComponent(groupRoomId)}&callId=${encodeURIComponent(startJson.callId)}`,
        { method: "DELETE" },
      ),
    );
    expect(endRes.status).toBe(200);
    expect(bridgeSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: "GROUP_CALL_ENDED",
        roomId: groupRoomId,
      }),
    );

    mockActor(studentA);
    const joinAfterEnd = await callSessionRoute(
      new NextRequest("http://localhost:3000/api/school/comms/calls/session", {
        method: "POST",
        body: JSON.stringify({ roomId: groupRoomId, callType: "VIDEO", action: "JOIN" }),
      }),
    );
    expect(joinAfterEnd.status).toBe(403);

    // 6. P2P DM session still works for Parent <-> Teacher
    mockActor(parentA);
    const dmRes = await callSessionRoute(
      new NextRequest("http://localhost:3000/api/school/comms/calls/session", {
        method: "POST",
        body: JSON.stringify({ roomId: dmRoomId, callType: "AUDIO" }),
      }),
    );
    expect(dmRes.status).toBe(200);
    const dmJson = (await dmRes.json()) as { meetingId: string; authToken: string };
    expect(dmJson.meetingId).toBeTruthy();
    expect(dmJson.authToken).toBeTruthy();
  });

  it("blocks non-TEACHER call:initiate for GROUP/CLASS on Socket.IO and permits TEACHER", async () => {
    const rtSecret = randomBytes(24).toString("hex");
    const prevSecret = process.env.SOCKET_TOKEN_SECRET;
    process.env.SOCKET_TOKEN_SECRET = rtSecret;

    const rt = createRealtimeServer({
      port: 0,
      nodeEnv: "test",
      socketTokenSecret: rtSecret,
    });
    const { port } = await rt.start();
    const url = `http://127.0.0.1:${port}`;

    try {
      const [adminTicket, studentTicket, teacherTicket] = await Promise.all([
        mintSocketTicket({
          userId: randomUUID(),
          sessionId: randomUUID(),
          surface: "school",
          schoolId: schoolA,
          schoolSlug: "school-a",
          role: "SCHOOL_ADMIN",
          portal: "admin",
          displayName: "Admin",
        }),
        mintSocketTicket({
          userId: randomUUID(),
          sessionId: randomUUID(),
          surface: "school",
          schoolId: schoolA,
          schoolSlug: "school-a",
          role: "STUDENT",
          portal: "student",
          displayName: "Student",
        }),
        mintSocketTicket({
          userId: randomUUID(),
          sessionId: randomUUID(),
          surface: "school",
          schoolId: schoolA,
          schoolSlug: "school-a",
          role: "TEACHER",
          portal: "teacher",
          displayName: "Teacher",
        }),
      ]);

      const sAdmin = ioClient(url, { auth: { token: adminTicket.token }, transports: ["websocket"] });
      const sStudent = ioClient(url, { auth: { token: studentTicket.token }, transports: ["websocket"] });
      const sTeacher = ioClient(url, { auth: { token: teacherTicket.token }, transports: ["websocket"] });

      await Promise.all([
        new Promise<void>((r) => sAdmin.on("connect", () => r())),
        new Promise<void>((r) => sStudent.on("connect", () => r())),
        new Promise<void>((r) => sTeacher.on("connect", () => r())),
      ]);

      const roomId = randomUUID();
      const targetId = randomUUID();

      const adminGroupAck = await new Promise<{ ok: boolean; code?: string }>((resolve) => {
        sAdmin.emit(
          "call:initiate",
          { roomId, callType: "VIDEO", targetUserIds: [targetId], scope: "GROUP" },
          resolve,
        );
      });
      expect(adminGroupAck.ok).toBe(false);
      expect(adminGroupAck.code).toBe("TEACHER_ONLY_GROUP_CALL");

      const studentClassAck = await new Promise<{ ok: boolean; code?: string }>((resolve) => {
        sStudent.emit(
          "call:initiate",
          { roomId, callType: "AUDIO", targetUserIds: [targetId], scope: "CLASS" },
          resolve,
        );
      });
      expect(studentClassAck.ok).toBe(false);
      expect(studentClassAck.code).toBe("TEACHER_ONLY_GROUP_CALL");

      const teacherGroupAck = await new Promise<{
        ok: boolean;
        data?: { meetingId: string; authToken: string };
      }>((resolve) => {
        sTeacher.emit(
          "call:initiate",
          { roomId, callType: "VIDEO", targetUserIds: [targetId], scope: "CLASS" },
          resolve,
        );
      });
      expect(teacherGroupAck.ok).toBe(true);
      expect(teacherGroupAck.data?.meetingId).toBeTruthy();
      expect(teacherGroupAck.data?.authToken).toBeTruthy();

      sAdmin.disconnect();
      sStudent.disconnect();
      sTeacher.disconnect();
    } finally {
      if (prevSecret !== undefined) process.env.SOCKET_TOKEN_SECRET = prevSecret;
      else delete process.env.SOCKET_TOKEN_SECRET;
      await rt.close();
    }
  });

  it("forces a fresh RealtimeKit meeting on explicit group START after stale session and returns 502 with error details on upstream failure", async () => {
    const teacher = makeActor(schoolA, "TEACHER", "TEACHER", "Ms. Kavita");
    const student = makeActor(schoolA, "STUDENT", "STUDENT", "Rohan");
    const { roomId } = await commsService.createConversation(teacher, {
      kind: "GROUP",
      title: "Class 10 Chemistry",
      subtype: "CLASS_GROUP",
      memberUserIds: [student.userId],
      broadcastOnly: false,
    });
    const bridgeSpy = vi.spyOn(commsBridgeMod, "publishCommsBridgeEvent").mockResolvedValue(true);
    const mockActor = (ctx: CommsActorContext) =>
      vi.spyOn(resolveCommsActorMod, "resolveCommsApiActor").mockResolvedValue({ ctx });

    mockActor(teacher);
    const first = await callSessionRoute(
      new NextRequest("http://localhost:3000/api/school/comms/calls/session", {
        method: "POST",
        body: JSON.stringify({ roomId, callType: "VIDEO", action: "START" }),
      }),
    );
    expect(first.status).toBe(200);
    const firstJson = (await first.json()) as { meetingId: string };
    expect(firstJson.meetingId).toBe("mtg-rtk-1");

    // Second explicit START without DELETE must clear stale cache, mint fresh meeting, and ring again
    const second = await callSessionRoute(
      new NextRequest("http://localhost:3000/api/school/comms/calls/session", {
        method: "POST",
        body: JSON.stringify({ roomId, callType: "AUDIO", action: "START" }),
      }),
    );
    expect(second.status).toBe(200);
    const secondJson = (await second.json()) as { meetingId: string };
    expect(secondJson.meetingId).toBe("mtg-rtk-2");
    expect(bridgeSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({
        kind: "GROUP_CALL_RING",
        roomId,
        meetingId: "mtg-rtk-2",
        callType: "AUDIO",
      }),
    );

    // Student JOIN gets the fresh meeting ID
    mockActor(student);
    const joinRes = await callSessionRoute(
      new NextRequest("http://localhost:3000/api/school/comms/calls/session", {
        method: "POST",
        body: JSON.stringify({ roomId, callType: "AUDIO", action: "JOIN" }),
      }),
    );
    expect(joinRes.status).toBe(200);
    expect(((await joinRes.json()) as { meetingId: string }).meetingId).toBe("mtg-rtk-2");

    // Upstream Cloudflare RealtimeKit error surfaces clearly as 502
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ success: false, errors: [{ message: "Preset missing" }] }), {
        status: 400,
        headers: { "content-type": "application/json" },
      }),
    );
    mockActor(teacher);
    const failRes = await callSessionRoute(
      new NextRequest("http://localhost:3000/api/school/comms/calls/session", {
        method: "POST",
        body: JSON.stringify({ roomId, callType: "VIDEO", action: "START" }),
      }),
    );
    expect(failRes.status).toBe(502);
    const failJson = (await failRes.json()) as { success: boolean; message: string };
    expect(failJson.success).toBe(false);
    expect(failJson.message).toMatch(/Preset missing/i);
  });
});
