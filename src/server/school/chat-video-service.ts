import "server-only";
import { academicsRepository } from "@/server/school/academics-repository";
import { teacherRepository } from "@/server/school/teacher-repository";
import { studentRepository } from "@/server/school/student-repository";
import { parentRepository } from "@/server/school/parent-repository";
import { logAuditEvent } from "@/server/security/audit-logger";
import { chatRealtimeGateway } from "@/server/school/chat-realtime-gateway";
import { clearRoomMeetingCache, issueRealtimeKitRoomSession } from "@/server/school/realtimekit";
import { logger } from "@/lib/logger";
import {
  AuthorizationError,
  ConflictError,
  NotFoundError,
  RateLimitExceededError,
  ValidationError,
} from "@/lib/errors";
import type {
  ChatActionInput,
  VideoActionInput,
} from "@/modules/communication/chat-video-schemas";
import type {
  ChatMemberRole,
  ChatMessageRecord,
  ChatReportRecord,
  ChatRoomRecord,
  ChatRoomView,
  ChatVideoWorkspaceSnapshot,
  EligibleDmContact,
  VideoSessionParticipantRecord,
  VideoSessionRecord,
  VideoSignalRecord,
} from "@/modules/communication/chat-video-types";
import { chatVideoRepository } from "./chat-video-repository";

export interface ChatVideoActorContext {
  userId: string;
  userName: string;
  userEmail?: string | null;
  userPhone?: string | null;
  role: string;
  schoolId: string;
  schoolSlug: string;
  schoolName: string;
  ipAddress?: string;
  userAgent?: string;
}

export function normalizeChatRole(role: string): ChatMemberRole {
  const upper = role.toUpperCase();
  if (
    upper === "SUPER_ADMIN" ||
    upper === "SCHOOL_ADMIN" ||
    upper === "PRINCIPAL" ||
    upper === "VICE_PRINCIPAL" ||
    upper === "ADMIN"
  ) {
    return "ADMIN";
  }
  if (upper === "STUDENT") return "STUDENT";
  if (upper === "PARENT" || upper === "GUARDIAN") return "PARENT";
  return "TEACHER";
}

function makeDmPairKey(userA: string, userB: string): string {
  return [userA, userB].sort().join(":");
}

async function resolveSchoolDirectoryAndScopes(actor: ChatVideoActorContext) {
  const [academicsSnap, teacherSnap, studentSnap, parentSnap, schoolUsers] = await Promise.all([
    academicsRepository.getSnapshot(actor.schoolId).catch(() => null),
    teacherRepository.getSnapshot(actor.schoolId).catch(() => null),
    studentRepository.getSnapshot(actor.schoolId).catch(() => null),
    parentRepository.getSnapshot(actor.schoolId).catch(() => null),
    chatVideoRepository.listSchoolUsers(actor.schoolId).catch(() => []),
  ]);

  const role = normalizeChatRole(actor.role);
  const email = (actor.userEmail ?? "").trim().toLowerCase();
  const phone = (actor.userPhone ?? "").trim();

  const classes = (academicsSnap?.classes ?? []).filter((c) => c.status === "ACTIVE");
  const teachers = teacherSnap?.teachers ?? [];
  const students = studentSnap?.students ?? [];
  const guardians = parentSnap?.guardians ?? [];

  // Determine actor's class IDs for automatic class room membership
  const actorClassIds = new Set<string>();
  const actorTeacherClassNames = new Set<string>();

  if (role === "TEACHER") {
    const me = teachers.find(
      (t) =>
        t.userId === actor.userId ||
        (email && t.email?.toLowerCase() === email) ||
        (phone && t.phone === phone),
    );
    for (const alloc of me?.allocations ?? []) {
      actorTeacherClassNames.add(alloc.className.trim().toLowerCase());
    }
    for (const cls of classes) {
      if (
        actorTeacherClassNames.size === 0 ||
        actorTeacherClassNames.has(cls.name.trim().toLowerCase())
      ) {
        actorClassIds.add(cls.id);
      }
    }
  } else if (role === "STUDENT") {
    const me = students.find(
      (s) =>
        (email && s.email?.toLowerCase() === email) ||
        (phone && s.phone === phone),
    );
    const myClassName = me?.currentGrade?.trim().toLowerCase();
    for (const cls of classes) {
      if (!myClassName || cls.name.trim().toLowerCase() === myClassName) {
        actorClassIds.add(cls.id);
      }
    }
  } else if (role === "ADMIN") {
    for (const cls of classes) {
      actorClassIds.add(cls.id);
    }
  }

  // Build eligible DM contacts based on role policy:
  // - Parents: child's teachers only
  // - Students: own teachers only (Student-to-Student DMs OFF)
  // - Teachers / Admins: any school user
  const userList = schoolUsers.filter((u) => u.id !== actor.userId && u.status !== "SUSPENDED");
  const eligibleDmContacts: EligibleDmContact[] = [];

  if (role === "ADMIN" || role === "TEACHER") {
    for (const u of userList) {
      const r = normalizeChatRole(u.role);
      eligibleDmContacts.push({
        userId: u.id,
        name: u.name,
        role: r,
        subtitle: r === "ADMIN" ? "School Leadership" : r === "TEACHER" ? "Teacher" : r === "STUDENT" ? "Student" : "Parent / Guardian",
      });
    }
  } else if (role === "STUDENT") {
    const myStudent = students.find(
      (s) =>
        (email && s.email?.toLowerCase() === email) ||
        (phone && s.phone === phone),
    );
    const myClass = myStudent?.currentGrade?.trim().toLowerCase();
    const myTeacherUserIds = new Set(
      teachers
        .filter(
          (t) =>
            Boolean(t.userId) &&
            (!myClass ||
              t.allocations.length === 0 ||
              t.allocations.some((a) => a.className.trim().toLowerCase() === myClass)),
        )
        .map((t) => t.userId as string),
    );
    for (const u of userList) {
      const r = normalizeChatRole(u.role);
      if (r === "TEACHER" && (myTeacherUserIds.size === 0 || myTeacherUserIds.has(u.id))) {
        eligibleDmContacts.push({
          userId: u.id,
          name: u.name,
          role: "TEACHER",
          subtitle: "Class / Subject Teacher",
        });
      }
    }
  } else if (role === "PARENT") {
    const myGuardian = guardians.find(
      (g) =>
        g.userId === actor.userId ||
        (email && g.email?.toLowerCase() === email) ||
        (phone && g.phone === phone),
    );
    const childClassNames = new Set(
      (myGuardian?.wards ?? []).map((w) => w.currentGrade.trim().toLowerCase()),
    );
    const childTeacherUserIds = new Set(
      teachers
        .filter(
          (t) =>
            Boolean(t.userId) &&
            (childClassNames.size === 0 ||
              t.allocations.length === 0 ||
              t.allocations.some((a) => childClassNames.has(a.className.trim().toLowerCase()))),
        )
        .map((t) => t.userId as string),
    );
    for (const u of userList) {
      const r = normalizeChatRole(u.role);
      if (r === "TEACHER" && (childTeacherUserIds.size === 0 || childTeacherUserIds.has(u.id))) {
        eligibleDmContacts.push({
          userId: u.id,
          name: u.name,
          role: "TEACHER",
          subtitle: "Child's Teacher",
        });
      }
    }
  }

  return {
    role,
    classes,
    actorClassIds,
    eligibleDmContacts,
    schoolUsers,
  };
}

async function ensureRoomAccess(
  actor: ChatVideoActorContext,
  room: ChatRoomRecord,
): Promise<{ actorRole: ChatMemberRole; isMuted: boolean; mutedUntil: string | null }> {
  const actorRole = normalizeChatRole(actor.role);
  if (actorRole === "ADMIN") {
    const m = await chatVideoRepository.getMember(actor.schoolId, room.id, actor.userId);
    const isMuted = Boolean(m?.mutedUntil && new Date(m.mutedUntil) > new Date());
    return { actorRole, isMuted, mutedUntil: m?.mutedUntil ?? null };
  }

  if (actorRole === "PARENT" && room.type !== "DM") {
    throw new AuthorizationError("Parents can only participate in direct messages with teachers.");
  }

  const member = await chatVideoRepository.getMember(actor.schoolId, room.id, actor.userId);
  if (!member) {
    throw new AuthorizationError("You are not a member of this chat room.");
  }
  const isMuted = Boolean(member.mutedUntil && new Date(member.mutedUntil) > new Date());
  return { actorRole, isMuted, mutedUntil: member.mutedUntil };
}

export const chatVideoService = {
  async getWorkspace(actor: ChatVideoActorContext): Promise<ChatVideoWorkspaceSnapshot> {
    const { role, classes, actorClassIds, eligibleDmContacts } =
      await resolveSchoolDirectoryAndScopes(actor);

    // Ensure class rooms exist and actor is enrolled in their classes (not for parents)
    if (role !== "PARENT") {
      for (const cls of classes) {
        if (role === "ADMIN" || actorClassIds.has(cls.id)) {
          const room = await chatVideoRepository.ensureClassRoom(actor.schoolId, {
            classId: cls.id,
            title: `${cls.name} (${cls.academicYear})`,
            createdByUserId: actor.userId,
          });
          await chatVideoRepository.upsertMember(actor.schoolId, {
            roomId: room.id,
            userId: actor.userId,
            userName: actor.userName,
            role,
          });
        }
      }
    }

    const [allRooms, allMembers, activeSessions] = await Promise.all([
      chatVideoRepository.listRooms(actor.schoolId),
      chatVideoRepository.listMembers(actor.schoolId),
      chatVideoRepository.listActiveVideoSessions(actor.schoolId),
    ]);

    const visibleRooms = allRooms.filter((room) => {
      if (role === "ADMIN") return true;
      if (role === "PARENT" && room.type !== "DM") return false;
      return allMembers.some((m) => m.roomId === room.id && m.userId === actor.userId);
    });

    const roomViews: ChatRoomView[] = await Promise.all(
      visibleRooms.map(async (room) => {
        const members = allMembers.filter((m) => m.roomId === room.id);
        const myMembership = members.find((m) => m.userId === actor.userId);
        const mutedUntil = myMembership?.mutedUntil ?? null;
        const isMutedByMe = Boolean(mutedUntil && new Date(mutedUntil) > new Date());
        const msgs = await chatVideoRepository.listMessages(actor.schoolId, room.id, { limit: 1 });
        const activeSession = activeSessions.find((s) => s.roomId === room.id) ?? null;

        const canModerate = role === "ADMIN" || role === "TEACHER";
        const canPost = !isMutedByMe && (!room.isLocked || canModerate);
        const canStartVideo = role === "TEACHER" && room.type !== "DM";
        const canJoinVideo = role !== "PARENT";

        return {
          ...room,
          memberCount: members.length,
          isMutedByMe,
          mutedUntilForMe: mutedUntil,
          canPost,
          canModerate,
          canStartVideo,
          canJoinVideo,
          activeVideoSession: activeSession,
          lastMessage: msgs[0] ?? null,
        };
      }),
    );

    const reports: ChatReportRecord[] =
      role === "ADMIN" || role === "TEACHER"
        ? await chatVideoRepository.listReports(actor.schoolId)
        : [];

    return {
      actorUserId: actor.userId,
      actorName: actor.userName,
      actorRole: role,
      studentDmEnabled: false,
      rooms: roomViews,
      eligibleDmContacts,
      reports,
      activeVideoSessions: activeSessions.filter((s) =>
        visibleRooms.some((r) => r.id === s.roomId),
      ),
    };
  },

  async listRoomMessages(
    actor: ChatVideoActorContext,
    roomId: string,
    opts?: { before?: string | null; after?: string | null; limit?: number },
  ): Promise<ChatMessageRecord[]> {
    const room = await chatVideoRepository.getRoomById(actor.schoolId, roomId);
    if (!room) throw new NotFoundError("Chat room not found.");
    await ensureRoomAccess(actor, room);
    return chatVideoRepository.listMessages(actor.schoolId, roomId, opts);
  },

  async applyChatAction(actor: ChatVideoActorContext, input: ChatActionInput) {
    const actorRole = normalizeChatRole(actor.role);

    switch (input.action) {
      case "CREATE_DM_ROOM": {
        if (input.targetUserId === actor.userId) {
          throw new ValidationError("Cannot start a direct message with yourself.");
        }
        const { eligibleDmContacts } = await resolveSchoolDirectoryAndScopes(actor);
        const target = eligibleDmContacts.find((c) => c.userId === input.targetUserId);
        if (!target) {
          throw new AuthorizationError(
            actorRole === "STUDENT"
              ? "Students can only direct message their assigned teachers."
              : actorRole === "PARENT"
                ? "Parents can only direct message their child's teachers."
                : "Target user is not eligible for direct messaging in this school.",
          );
        }

        const pairKey = makeDmPairKey(actor.userId, target.userId);
        const room = await chatVideoRepository.upsertDmRoom(actor.schoolId, {
          dmPairKey: pairKey,
          title: `${actor.userName} & ${target.name}`,
          createdByUserId: actor.userId,
        });
        await Promise.all([
          chatVideoRepository.upsertMember(actor.schoolId, {
            roomId: room.id,
            userId: actor.userId,
            userName: actor.userName,
            role: actorRole,
          }),
          chatVideoRepository.upsertMember(actor.schoolId, {
            roomId: room.id,
            userId: target.userId,
            userName: target.name,
            role: target.role,
          }),
        ]);

        await logAuditEvent({
          schoolId: actor.schoolId,
          actorId: actor.userId,
          action: "CHAT_DM_CREATED",
          entityType: "ChatRoom",
          entityId: room.id,
          details: { targetUserId: target.userId, targetRole: target.role },
          ipAddress: actor.ipAddress,
          userAgent: actor.userAgent,
        });

        return { room };
      }

      case "CREATE_GROUP_ROOM": {
        if (actorRole !== "ADMIN" && actorRole !== "TEACHER") {
          throw new AuthorizationError("Only teachers or admins can create group chat rooms.");
        }
        const { schoolUsers } = await resolveSchoolDirectoryAndScopes(actor);
        const room = await chatVideoRepository.createGroupRoom(actor.schoolId, {
          title: input.title,
          createdByUserId: actor.userId,
        });
        await chatVideoRepository.upsertMember(actor.schoolId, {
          roomId: room.id,
          userId: actor.userId,
          userName: actor.userName,
          role: actorRole,
        });
        for (const uid of input.memberUserIds) {
          const u = schoolUsers.find((user) => user.id === uid);
          if (u) {
            await chatVideoRepository.upsertMember(actor.schoolId, {
              roomId: room.id,
              userId: u.id,
              userName: u.name,
              role: normalizeChatRole(u.role),
            });
          }
        }
        await logAuditEvent({
          schoolId: actor.schoolId,
          actorId: actor.userId,
          action: "CHAT_GROUP_CREATED",
          entityType: "ChatRoom",
          entityId: room.id,
          details: { title: room.title, memberCount: input.memberUserIds.length + 1 },
          ipAddress: actor.ipAddress,
          userAgent: actor.userAgent,
        });
        return { room };
      }

      case "SEND_MESSAGE": {
        const room = await chatVideoRepository.getRoomById(actor.schoolId, input.roomId);
        if (!room) throw new NotFoundError("Chat room not found.");
        const { isMuted } = await ensureRoomAccess(actor, room);
        if (isMuted) {
          throw new AuthorizationError("You are currently muted in this chat room.");
        }
        if (room.isLocked && actorRole !== "ADMIN" && actorRole !== "TEACHER") {
          throw new AuthorizationError("This chat room is currently locked by a teacher or admin.");
        }
        if (!chatVideoRepository.checkChatRateLimit(actor.schoolId, actor.userId, 5, 5000)) {
          throw new RateLimitExceededError("Too many messages sent. Please wait a few seconds.");
        }
        const message = await chatVideoRepository.createMessage(actor.schoolId, {
          roomId: room.id,
          senderId: actor.userId,
          senderName: actor.userName,
          senderRole: actorRole,
          body: input.body,
        });
        chatRealtimeGateway.publishRoomMessage(actor.schoolId, room.id, message);
        return { message };
      }

      case "DELETE_MESSAGE": {
        const msg = await chatVideoRepository.getMessageById(actor.schoolId, input.messageId);
        if (!msg) throw new NotFoundError("Message not found.");
        const isModerator = actorRole === "ADMIN" || actorRole === "TEACHER";
        if (!isModerator && msg.senderId !== actor.userId) {
          throw new AuthorizationError("Only teachers, admins, or the sender can delete this message.");
        }
        const deleted = await chatVideoRepository.softDeleteMessage(
          actor.schoolId,
          msg.id,
          actor.userId,
        );
        await logAuditEvent({
          schoolId: actor.schoolId,
          actorId: actor.userId,
          action: "CHAT_MESSAGE_DELETED",
          entityType: "ChatMessage",
          entityId: msg.id,
          details: { roomId: msg.roomId, originalSenderId: msg.senderId },
          ipAddress: actor.ipAddress,
          userAgent: actor.userAgent,
        });
        return { message: deleted };
      }

      case "MUTE_MEMBER": {
        if (actorRole !== "ADMIN" && actorRole !== "TEACHER") {
          throw new AuthorizationError("Only teachers or admins can mute members.");
        }
        const mutedUntil = new Date(Date.now() + input.durationMinutes * 60_000);
        const member = await chatVideoRepository.setMemberMutedUntil(
          actor.schoolId,
          input.roomId,
          input.targetUserId,
          mutedUntil,
        );
        if (!member) throw new NotFoundError("Room member not found.");
        await logAuditEvent({
          schoolId: actor.schoolId,
          actorId: actor.userId,
          action: "CHAT_MEMBER_MUTED",
          entityType: "ChatRoomMember",
          entityId: member.id,
          details: { roomId: input.roomId, targetUserId: input.targetUserId, durationMinutes: input.durationMinutes },
          ipAddress: actor.ipAddress,
          userAgent: actor.userAgent,
        });
        return { member };
      }

      case "UNMUTE_MEMBER": {
        if (actorRole !== "ADMIN" && actorRole !== "TEACHER") {
          throw new AuthorizationError("Only teachers or admins can unmute members.");
        }
        const member = await chatVideoRepository.setMemberMutedUntil(
          actor.schoolId,
          input.roomId,
          input.targetUserId,
          null,
        );
        if (!member) throw new NotFoundError("Room member not found.");
        return { member };
      }

      case "TOGGLE_ROOM_LOCK": {
        if (actorRole !== "ADMIN" && actorRole !== "TEACHER") {
          throw new AuthorizationError("Only teachers or admins can lock or unlock a chat room.");
        }
        const room = await chatVideoRepository.setRoomLocked(
          actor.schoolId,
          input.roomId,
          input.locked,
        );
        if (!room) throw new NotFoundError("Chat room not found.");
        await logAuditEvent({
          schoolId: actor.schoolId,
          actorId: actor.userId,
          action: input.locked ? "CHAT_ROOM_LOCKED" : "CHAT_ROOM_UNLOCKED",
          entityType: "ChatRoom",
          entityId: room.id,
          ipAddress: actor.ipAddress,
          userAgent: actor.userAgent,
        });
        return { room };
      }

      case "REPORT_MESSAGE": {
        const msg = await chatVideoRepository.getMessageById(actor.schoolId, input.messageId);
        if (!msg) throw new NotFoundError("Message not found.");
        const room = await chatVideoRepository.getRoomById(actor.schoolId, msg.roomId);
        if (!room) throw new NotFoundError("Chat room not found.");
        await ensureRoomAccess(actor, room);
        const report = await chatVideoRepository.createReport(actor.schoolId, {
          roomId: room.id,
          messageId: msg.id,
          reportedByUserId: actor.userId,
          reportedByName: actor.userName,
          reason: input.reason,
        });
        await logAuditEvent({
          schoolId: actor.schoolId,
          actorId: actor.userId,
          action: "CHAT_MESSAGE_REPORTED",
          entityType: "ChatReport",
          entityId: report.id,
          details: { roomId: room.id, messageId: msg.id },
          ipAddress: actor.ipAddress,
          userAgent: actor.userAgent,
        });
        return { report };
      }

      case "RESOLVE_REPORT": {
        if (actorRole !== "ADMIN" && actorRole !== "TEACHER") {
          throw new AuthorizationError("Only teachers or admins can resolve reports.");
        }
        const report = await chatVideoRepository.resolveReport(actor.schoolId, input.reportId, {
          status: input.status,
          reviewedByUserId: actor.userId,
          resolutionNote: input.resolutionNote ?? null,
        });
        if (!report) throw new NotFoundError("Report not found.");
        await logAuditEvent({
          schoolId: actor.schoolId,
          actorId: actor.userId,
          action: "CHAT_REPORT_RESOLVED",
          entityType: "ChatReport",
          entityId: report.id,
          details: { status: input.status },
          ipAddress: actor.ipAddress,
          userAgent: actor.userAgent,
        });
        return { report };
      }

      case "MARK_ROOM_READ": {
        await chatVideoRepository.markRoomRead(actor.schoolId, input.roomId, actor.userId);
        return { ok: true };
      }
    }
  },

  async applyVideoAction(actor: ChatVideoActorContext, input: VideoActionInput) {
    const actorRole = normalizeChatRole(actor.role);

    switch (input.action) {
      case "START_SESSION": {
        if (actorRole !== "TEACHER") {
          throw new AuthorizationError("Only teachers can initiate video sessions in class or group rooms.");
        }
        const room = await chatVideoRepository.getRoomById(actor.schoolId, input.roomId);
        if (!room) throw new NotFoundError("Room not found.");
        if (room.type === "DM") {
          throw new ValidationError("Video classes are only supported for class or group rooms.");
        }
        const active = (await chatVideoRepository.listActiveVideoSessions(actor.schoolId)).find(
          (s) => s.roomId === room.id,
        );
        if (active) {
          throw new ConflictError("A live video session is already active for this room.");
        }
        const session = await chatVideoRepository.createVideoSession(actor.schoolId, {
          roomId: room.id,
          title: input.title ?? `${room.title} Live Class`,
          startedByUserId: actor.userId,
          startedByName: actor.userName,
          mode: input.mode,
          maxPublishers: input.maxPublishers,
        });
        const participant = await chatVideoRepository.upsertVideoParticipant(actor.schoolId, {
          sessionId: session.id,
          userId: actor.userId,
          userName: actor.userName,
          userRole: actorRole,
          canPublish: true,
        });
        const rtkSession = await issueRealtimeKitRoomSession({
          schoolId: actor.schoolId,
          roomId: `video:${session.id}`,
          roomType: room.type === "CLASS" ? "CLASS" : "GROUP",
          roomTitle: session.title,
          callType: "VIDEO",
          userId: actor.userId,
          userName: actor.userName,
          role: actorRole,
        }).catch(() => null);
        const rtc =
          rtkSession && rtkSession.configured
            ? {
                provider: "REALTIMEKIT" as const,
                meetingId: rtkSession.meetingId,
                authToken: rtkSession.authToken,
              }
            : null;
        await logAuditEvent({
          schoolId: actor.schoolId,
          actorId: actor.userId,
          action: "VIDEO_SESSION_STARTED",
          entityType: "VideoSession",
          entityId: session.id,
          details: { roomId: room.id, mode: session.mode, provider: rtc ? "REALTIMEKIT" : "LOCAL" },
          ipAddress: actor.ipAddress,
          userAgent: actor.userAgent,
        });
        logger.info(
          { schoolId: actor.schoolId, sessionId: session.id, roomId: room.id },
          "Video session started",
        );
        return { session, participant, rtc };
      }

      case "JOIN_SESSION": {
        if (actorRole === "PARENT") {
          throw new AuthorizationError("Parents cannot join student live video classes.");
        }
        const session = await chatVideoRepository.getVideoSessionById(
          actor.schoolId,
          input.sessionId,
        );
        if (!session || session.status !== "ACTIVE") {
          throw new NotFoundError("Active video session not found.");
        }
        const room = await chatVideoRepository.getRoomById(actor.schoolId, session.roomId);
        if (!room) throw new NotFoundError("Room not found.");
        await ensureRoomAccess(actor, room);

        const isTeacherOrAdmin = actorRole === "ADMIN" || actorRole === "TEACHER";
        if (session.isLocked && !isTeacherOrAdmin) {
          throw new AuthorizationError("This video class is currently locked by the teacher.");
        }

        const participant = await chatVideoRepository.upsertVideoParticipant(actor.schoolId, {
          sessionId: session.id,
          userId: actor.userId,
          userName: actor.userName,
          userRole: actorRole,
          canPublish: isTeacherOrAdmin,
        });
        const [participants, rtkSession] = await Promise.all([
          chatVideoRepository.listVideoParticipants(actor.schoolId, session.id, true),
          issueRealtimeKitRoomSession({
            schoolId: actor.schoolId,
            roomId: `video:${session.id}`,
            roomType: room.type === "CLASS" ? "CLASS" : "GROUP",
            roomTitle: session.title,
            callType: "VIDEO",
            userId: actor.userId,
            userName: actor.userName,
            role: actorRole,
          }).catch(() => null),
        ]);
        const rtc =
          rtkSession && rtkSession.configured
            ? {
                provider: "REALTIMEKIT" as const,
                meetingId: rtkSession.meetingId,
                authToken: rtkSession.authToken,
              }
            : null;
        return { session, participant, participants, rtc };
      }

      case "LEAVE_SESSION": {
        await chatVideoRepository.updateVideoParticipant(
          actor.schoolId,
          input.sessionId,
          actor.userId,
          { leftAt: new Date() },
        );
        return { ok: true };
      }

      case "HEARTBEAT": {
        await chatVideoRepository.updateVideoParticipant(
          actor.schoolId,
          input.sessionId,
          actor.userId,
          { lastSeenAt: new Date() },
        );
        return { ok: true };
      }

      case "SET_HAND_RAISE": {
        const participant = await chatVideoRepository.updateVideoParticipant(
          actor.schoolId,
          input.sessionId,
          actor.userId,
          { handRaised: input.raised, lastSeenAt: new Date() },
        );
        if (!participant) throw new NotFoundError("Participant not found in session.");
        return { participant };
      }

      case "SET_PARTICIPANT_PUBLISH": {
        if (actorRole !== "ADMIN" && actorRole !== "TEACHER") {
          throw new AuthorizationError("Only teachers or admins can grant or revoke publishing.");
        }
        const session = await chatVideoRepository.getVideoSessionById(
          actor.schoolId,
          input.sessionId,
        );
        if (!session) throw new NotFoundError("Video session not found.");

        if (input.canPublish) {
          const active = await chatVideoRepository.listVideoParticipants(
            actor.schoolId,
            session.id,
            true,
          );
          const currentPublishers = active.filter((p) => p.canPublish && p.userId !== input.targetUserId);
          if (currentPublishers.length >= session.maxPublishers) {
            throw new ConflictError(
              `Maximum ${session.maxPublishers} simultaneous publishers reached for P2P call stability.`,
            );
          }
        }

        const participant = await chatVideoRepository.updateVideoParticipant(
          actor.schoolId,
          session.id,
          input.targetUserId,
          { canPublish: input.canPublish, handRaised: false },
        );
        if (!participant) throw new NotFoundError("Participant not found.");
        await chatVideoRepository.pushVideoSignal(actor.schoolId, {
          sessionId: session.id,
          fromUserId: actor.userId,
          toUserId: input.targetUserId,
          type: "HOST_CONTROL",
          payload: { control: input.canPublish ? "GRANT_PUBLISH" : "REVOKE_PUBLISH" },
        });
        await logAuditEvent({
          schoolId: actor.schoolId,
          actorId: actor.userId,
          action: input.canPublish ? "VIDEO_PUBLISH_GRANTED" : "VIDEO_PUBLISH_REVOKED",
          entityType: "VideoSession",
          entityId: session.id,
          details: { targetUserId: input.targetUserId },
          ipAddress: actor.ipAddress,
          userAgent: actor.userAgent,
        });
        return { participant };
      }

      case "MUTE_PARTICIPANT": {
        if (actorRole !== "ADMIN" && actorRole !== "TEACHER") {
          throw new AuthorizationError("Only teachers or admins can mute participants.");
        }
        const participant = await chatVideoRepository.updateVideoParticipant(
          actor.schoolId,
          input.sessionId,
          input.targetUserId,
          { isMutedByHost: input.muted },
        );
        if (!participant) throw new NotFoundError("Participant not found.");
        await chatVideoRepository.pushVideoSignal(actor.schoolId, {
          sessionId: input.sessionId,
          fromUserId: actor.userId,
          toUserId: input.targetUserId,
          type: "HOST_CONTROL",
          payload: { control: input.muted ? "MUTE" : "UNMUTE" },
        });
        return { participant };
      }

      case "REMOVE_PARTICIPANT": {
        if (actorRole !== "ADMIN" && actorRole !== "TEACHER") {
          throw new AuthorizationError("Only teachers or admins can remove participants.");
        }
        const participant = await chatVideoRepository.updateVideoParticipant(
          actor.schoolId,
          input.sessionId,
          input.targetUserId,
          { leftAt: new Date(), canPublish: false },
        );
        if (!participant) throw new NotFoundError("Participant not found.");
        await chatVideoRepository.pushVideoSignal(actor.schoolId, {
          sessionId: input.sessionId,
          fromUserId: actor.userId,
          toUserId: input.targetUserId,
          type: "HOST_CONTROL",
          payload: { control: "REMOVED" },
        });
        await logAuditEvent({
          schoolId: actor.schoolId,
          actorId: actor.userId,
          action: "VIDEO_PARTICIPANT_REMOVED",
          entityType: "VideoSession",
          entityId: input.sessionId,
          details: { targetUserId: input.targetUserId },
          ipAddress: actor.ipAddress,
          userAgent: actor.userAgent,
        });
        return { participant };
      }

      case "SET_SESSION_MODE": {
        if (actorRole !== "ADMIN" && actorRole !== "TEACHER") {
          throw new AuthorizationError("Only teachers or admins can change session mode.");
        }
        const session = await chatVideoRepository.updateVideoSession(
          actor.schoolId,
          input.sessionId,
          { mode: input.mode },
        );
        if (!session) throw new NotFoundError("Video session not found.");
        return { session };
      }

      case "LOCK_SESSION": {
        if (actorRole !== "ADMIN" && actorRole !== "TEACHER") {
          throw new AuthorizationError("Only teachers or admins can lock or unlock a video class.");
        }
        const session = await chatVideoRepository.updateVideoSession(
          actor.schoolId,
          input.sessionId,
          { isLocked: input.locked },
        );
        if (!session) throw new NotFoundError("Video session not found.");
        await logAuditEvent({
          schoolId: actor.schoolId,
          actorId: actor.userId,
          action: input.locked ? "VIDEO_SESSION_LOCKED" : "VIDEO_SESSION_UNLOCKED",
          entityType: "VideoSession",
          entityId: session.id,
          ipAddress: actor.ipAddress,
          userAgent: actor.userAgent,
        });
        return { session };
      }

      case "END_SESSION": {
        if (actorRole !== "ADMIN" && actorRole !== "TEACHER") {
          throw new AuthorizationError("Only teachers or admins can end a video class.");
        }
        const session = await chatVideoRepository.updateVideoSession(
          actor.schoolId,
          input.sessionId,
          { status: "ENDED", endedAt: new Date() },
        );
        if (!session) throw new NotFoundError("Video session not found.");
        await clearRoomMeetingCache(actor.schoolId, `video:${session.id}`).catch(() => {});
        await logAuditEvent({
          schoolId: actor.schoolId,
          actorId: actor.userId,
          action: "VIDEO_SESSION_ENDED",
          entityType: "VideoSession",
          entityId: session.id,
          ipAddress: actor.ipAddress,
          userAgent: actor.userAgent,
        });
        return { session };
      }

      case "SEND_SIGNAL": {
        const session = await chatVideoRepository.getVideoSessionById(
          actor.schoolId,
          input.sessionId,
        );
        if (!session || session.status !== "ACTIVE") {
          throw new NotFoundError("Active video session not found.");
        }
        const active = await chatVideoRepository.listVideoParticipants(
          actor.schoolId,
          session.id,
          true,
        );
        if (!active.some((p) => p.userId === actor.userId)) {
          throw new AuthorizationError("You must be an active participant to signal.");
        }
        if (!active.some((p) => p.userId === input.toUserId)) {
          throw new NotFoundError("Target participant is not active in this session.");
        }
        const signal = await chatVideoRepository.pushVideoSignal(actor.schoolId, {
          sessionId: session.id,
          fromUserId: actor.userId,
          toUserId: input.toUserId,
          type: input.type,
          payload: input.payload,
        });
        return { signal };
      }
    }
  },

  async pollVideoSession(
    actor: ChatVideoActorContext,
    sessionId: string,
  ): Promise<{
    session: VideoSessionRecord;
    participants: VideoSessionParticipantRecord[];
    signals: VideoSignalRecord[];
  }> {
    const session = await chatVideoRepository.getVideoSessionById(actor.schoolId, sessionId);
    if (!session) throw new NotFoundError("Video session not found.");
    await chatVideoRepository.updateVideoParticipant(actor.schoolId, sessionId, actor.userId, {
      lastSeenAt: new Date(),
    });
    const [participants, signals] = await Promise.all([
      chatVideoRepository.listVideoParticipants(actor.schoolId, sessionId, true),
      chatVideoRepository.consumeVideoSignalsForUser(actor.schoolId, sessionId, actor.userId),
    ]);
    return { session, participants, signals };
  },
};
