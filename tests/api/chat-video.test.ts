import { describe, expect, it } from "vitest";
import { randomUUID } from "crypto";
import { chatVideoService } from "@/server/school/chat-video-service";
import { chatVideoRepository } from "@/server/school/chat-video-repository";
import {
  chatActionSchema,
  videoActionSchema,
} from "@/modules/communication/chat-video-schemas";

function makeActor(overrides: Partial<Parameters<typeof chatVideoService.getWorkspace>[0]> = {}) {
  return {
    userId: randomUUID(),
    userName: "Test User",
    userEmail: "test@school.local",
    userPhone: "+919876543210",
    role: "TEACHER",
    schoolId: randomUUID(),
    schoolSlug: "demo-school",
    schoolName: "Demo School",
    ...overrides,
  };
}

describe("Chat & Built-in P2P WebRTC Video Service", () => {
  it("validates Zod schemas for chat and video actions", () => {
    const validMsg = chatActionSchema.safeParse({
      action: "SEND_MESSAGE",
      roomId: randomUUID(),
      body: "Hello class!",
    });
    expect(validMsg.success).toBe(true);

    const emptyMsg = chatActionSchema.safeParse({
      action: "SEND_MESSAGE",
      roomId: randomUUID(),
      body: "   ",
    });
    expect(emptyMsg.success).toBe(false);

    const invalidMaxPub = videoActionSchema.safeParse({
      action: "START_SESSION",
      roomId: randomUUID(),
      mode: "LECTURE",
      maxPublishers: 20, // Exceeds P2P mesh cap of 6
    });
    expect(invalidMaxPub.success).toBe(false);
  });

  it("enforces tenant isolation across different schoolId values", async () => {
    const schoolA = randomUUID();
    const schoolB = randomUUID();
    const teacherA = makeActor({ schoolId: schoolA, role: "TEACHER", userName: "Teacher A" });
    const adminB = makeActor({ schoolId: schoolB, role: "SCHOOL_ADMIN", userName: "Admin B" });

    const { room } = await chatVideoService.applyChatAction(teacherA, {
      action: "CREATE_GROUP_ROOM",
      title: "School A Science Club",
      memberUserIds: [],
    });
    expect(room).toBeDefined();

    await expect(
      chatVideoService.applyChatAction(adminB, {
        action: "SEND_MESSAGE",
        roomId: room!.id,
        body: "Cross-tenant probe",
      }),
    ).rejects.toThrow(/not found/i);
  });

  it("enforces parent and student messaging policies and moderation controls", async () => {
    const schoolId = randomUUID();
    const teacher = makeActor({ schoolId, role: "TEACHER", userName: "Ms. Verma" });
    const student = makeActor({ schoolId, role: "STUDENT", userName: "Aarav" });
    const otherStudent = makeActor({ schoolId, role: "STUDENT", userName: "Rohan" });
    const parent = makeActor({ schoolId, role: "PARENT", userName: "Mrs. Sharma" });

    // Teacher creates a class/group room and adds student
    const { room } = await chatVideoService.applyChatAction(teacher, {
      action: "CREATE_GROUP_ROOM",
      title: "Class X - Math",
      memberUserIds: [student.userId],
    });
    expect(room).toBeDefined();
    const roomId = room!.id;
    await chatVideoRepository.upsertMember(schoolId, {
      roomId,
      userId: student.userId,
      userName: student.userName,
      role: "STUDENT",
    });

    // Parent cannot join class/group room
    await expect(
      chatVideoService.applyChatAction(parent, {
        action: "SEND_MESSAGE",
        roomId,
        body: "Parent trying to post in class room",
      }),
    ).rejects.toThrow(/direct messages/i);

    // Student cannot DM another student (Student-to-Student DMs OFF)
    await expect(
      chatVideoService.applyChatAction(student, {
        action: "CREATE_DM_ROOM",
        targetUserId: otherStudent.userId,
      }),
    ).rejects.toThrow(/assigned teachers/i);

    // Student sends a message, teacher mutes student, subsequent send is blocked
    const { message } = await chatVideoService.applyChatAction(student, {
      action: "SEND_MESSAGE",
      roomId,
      body: "Good morning ma'am!",
    });
    expect(message?.body).toBe("Good morning ma'am!");

    await chatVideoService.applyChatAction(teacher, {
      action: "MUTE_MEMBER",
      roomId,
      targetUserId: student.userId,
      durationMinutes: 15,
    });

    await expect(
      chatVideoService.applyChatAction(student, {
        action: "SEND_MESSAGE",
        roomId,
        body: "Muted message attempt",
      }),
    ).rejects.toThrow(/muted/i);

    // Report and resolve flow
    await chatVideoService.applyChatAction(teacher, {
      action: "UNMUTE_MEMBER",
      roomId,
      targetUserId: student.userId,
    });
    const { report } = await chatVideoService.applyChatAction(student, {
      action: "REPORT_MESSAGE",
      messageId: message!.id,
      reason: "Test safeguarding report",
    });
    expect(report?.status).toBe("OPEN");

    const resolved = await chatVideoService.applyChatAction(teacher, {
      action: "RESOLVE_REPORT",
      reportId: report!.id,
      status: "REVIEWED",
      resolutionNote: "Checked and cleared.",
    });
    expect(resolved.report?.status).toBe("REVIEWED");
  });

  it("supports P2P WebRTC video session lifecycle, lecture mode, hand-raise, and signaling", async () => {
    const schoolId = randomUUID();
    const teacher = makeActor({ schoolId, role: "TEACHER", userName: "Mr. Kumar" });
    const student = makeActor({ schoolId, role: "STUDENT", userName: "Ananya" });
    const parent = makeActor({ schoolId, role: "PARENT", userName: "Mr. Gupta" });

    const { room } = await chatVideoService.applyChatAction(teacher, {
      action: "CREATE_GROUP_ROOM",
      title: "Physics Live",
      memberUserIds: [],
    });
    expect(room).toBeDefined();
    const roomId = room!.id;
    await chatVideoRepository.upsertMember(schoolId, {
      roomId,
      userId: student.userId,
      userName: student.userName,
      role: "STUDENT",
    });

    const admin = makeActor({ schoolId, role: "SCHOOL_ADMIN", userName: "Principal Rao" });

    // Student cannot start a video class
    await expect(
      chatVideoService.applyVideoAction(student, {
        action: "START_SESSION",
        roomId,
        mode: "LECTURE",
        maxPublishers: 6,
      }),
    ).rejects.toThrow(/Only teachers can initiate/i);

    // Admin cannot start a group/class video session either (strictly TEACHER only)
    await expect(
      chatVideoService.applyVideoAction(admin, {
        action: "START_SESSION",
        roomId,
        mode: "LECTURE",
        maxPublishers: 6,
      }),
    ).rejects.toThrow(/Only teachers can initiate/i);

    // Teacher starts lecture session
    const started = await chatVideoService.applyVideoAction(teacher, {
      action: "START_SESSION",
      roomId,
      mode: "LECTURE",
      maxPublishers: 6,
    });
    const session = started.session!;
    expect(session.status).toBe("ACTIVE");

    // Parent cannot join student video class
    await expect(
      chatVideoService.applyVideoAction(parent, {
        action: "JOIN_SESSION",
        sessionId: session.id,
      }),
    ).rejects.toThrow(/Parents cannot join/i);

    // Student joins in lecture mode -> canPublish = false
    const joined = await chatVideoService.applyVideoAction(student, {
      action: "JOIN_SESSION",
      sessionId: session.id,
    });
    expect(joined.participant?.canPublish).toBe(false);

    // Student raises hand, teacher grants publish
    await chatVideoService.applyVideoAction(student, {
      action: "SET_HAND_RAISE",
      sessionId: session.id,
      raised: true,
    });
    const granted = await chatVideoService.applyVideoAction(teacher, {
      action: "SET_PARTICIPANT_PUBLISH",
      sessionId: session.id,
      targetUserId: student.userId,
      canPublish: true,
    });
    expect(granted.participant?.canPublish).toBe(true);

    // Teacher sends WebRTC OFFER signal to student, student polls & consumes it
    await chatVideoService.applyVideoAction(teacher, {
      action: "SEND_SIGNAL",
      sessionId: session.id,
      toUserId: student.userId,
      type: "OFFER",
      payload: { sdp: { type: "offer", sdp: "v=0..." } },
    });
    const polled = await chatVideoService.pollVideoSession(student, session.id);
    expect(polled.signals.some((s) => s.type === "OFFER")).toBe(true);

    // Lock blocks new student joins; End closes session
    await chatVideoService.applyVideoAction(teacher, {
      action: "LOCK_SESSION",
      sessionId: session.id,
      locked: true,
    });
    const ended = await chatVideoService.applyVideoAction(teacher, {
      action: "END_SESSION",
      sessionId: session.id,
    });
    expect(ended.session?.status).toBe("ENDED");
  });
});
