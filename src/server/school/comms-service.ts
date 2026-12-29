import "server-only";
import {
  assignUniqueUsernames,
  deriveUsernameHandle,
  evaluateCommsCallPermission,
  type CommsCallLogDTO,
  type CommsConversationDTO,
  type CommsMessageDTO,
  type CommsMessageType,
  type CommsParticipantDTO,
  type CommsRole,
  type TenantCommsSettingsDTO,
} from "@scholonix/comms-contracts";
import {
  getActiveGroupRoomCall,
  listActiveGroupRoomCallsForRooms,
} from "@/server/school/realtimekit";
import {
  AuthorizationError,
  NotFoundError,
  ValidationError,
} from "@/lib/errors";
import { logger } from "@/lib/logger";
import { sanitizePlainText } from "@/lib/validators/input-sanitizer";
import { logAuditEvent } from "@/server/security/audit-logger";
import { authRepository } from "@/server/auth/auth-repository";
import { parentRepository } from "@/server/school/parent-repository";
import { studentRepository } from "@/server/school/student-repository";
import { transportStore } from "@/server/school/transport-store";
import { liveBusRepository } from "@/server/school/live-bus-repository";
import { publishCommsBridgeEvent } from "@/server/school/comms-bridge";
import { dispatchCommsPushNotifications } from "@/server/school/comms-push-service";
import {
  appendCachedRoomMessage,
  getCachedInboxMeta,
  getCachedRoomMessages48h,
  invalidateInboxForUsers,
  invalidateRoomMessages,
  markCachedRoomMessageDeleted,
  patchCachedRoomMessageBody,
  setCachedInboxMeta,
  setCachedRoomMessages48h,
} from "@/server/school/comms-redis-cache";
import { commsRepository } from "@/server/school/comms-repository";
import type { CommsActorContext } from "@/server/school/resolve-comms-actor";

const ACTIVE_TRIP_STATUSES = new Set(["IN_PROGRESS", "PAUSED", "SOS_ALERT"]);

function isSchoolAdmin(role: CommsRole): boolean {
  return role === "ADMIN" || role === "PRINCIPAL" || role === "PLATFORM_SUPER_ADMIN";
}

function isStaffOrTeacher(role: CommsRole): boolean {
  return isSchoolAdmin(role) || role === "TEACHER" || role === "STAFF";
}

function makeDmPairKey(userA: string, userB: string): string {
  return [userA, userB].sort().join(":");
}

async function resolveParentRouteIds(actor: CommsActorContext): Promise<Set<string>> {
  const [transportSnap, studentSnap, parentSnap] = await Promise.all([
    transportStore.getState(actor.schoolId).catch(() => null),
    studentRepository.getSnapshot(actor.schoolId).catch(() => null),
    parentRepository.getSnapshot(actor.schoolId).catch(() => null),
  ]);
  const email = (actor.userEmail ?? "").trim().toLowerCase();
  const phone = (actor.userPhone ?? "").trim();
  const studentIds = new Set<string>();

  for (const g of parentSnap?.guardians ?? []) {
    if (
      g.userId === actor.userId ||
      (email && g.email?.trim().toLowerCase() === email) ||
      (phone && g.phone?.trim() === phone)
    ) {
      for (const w of g.wards) studentIds.add(w.studentId);
    }
  }
  if (studentIds.size === 0) {
    for (const st of studentSnap?.students ?? []) {
      if (
        (email && st.guardianEmail?.trim().toLowerCase() === email) ||
        (phone && st.guardianPhone?.trim() === phone)
      ) {
        studentIds.add(st.id);
      }
    }
  }

  const routeIds = new Set<string>();
  for (const alloc of transportSnap?.allocations ?? []) {
    if (alloc.status === "ACTIVE" && studentIds.has(alloc.studentId)) {
      routeIds.add(alloc.routeId);
    }
  }
  return routeIds;
}

async function assertTripChatAccess(params: {
  actor: CommsActorContext;
  tripId: string;
  targetParentUserId?: string;
  settings: TenantCommsSettingsDTO;
}): Promise<{ tripId: string; routeId: string; driverUserId: string; routeName: string }> {
  if (params.settings.parentDriverChatMode === "DISABLED") {
    throw new AuthorizationError("Parent-driver messaging is disabled by school policy.");
  }

  const trips = await liveBusRepository.listTrips(params.actor.schoolId).catch(() => []);
  const trip = trips.find((t) => t.id === params.tripId);
  if (!trip) {
    throw new NotFoundError("Bus trip not found in your school.");
  }
  if (
    params.settings.parentDriverChatMode === "ACTIVE_TRIP_ONLY" &&
    !ACTIVE_TRIP_STATUSES.has(String(trip.status).toUpperCase())
  ) {
    throw new AuthorizationError(
      "Driver chat and calls are only available while the bus trip is active.",
    );
  }
  if (!trip.driverUserId) {
    throw new ValidationError("No driver account is assigned to this trip.");
  }

  const role = params.actor.commsRole;
  if (role === "DRIVER") {
    if (trip.driverUserId !== params.actor.userId) {
      throw new AuthorizationError("Drivers can only message parents on their own assigned trip.");
    }
  } else if (role === "PARENT") {
    const routes = await resolveParentRouteIds(params.actor);
    if (!routes.has(trip.routeId)) {
      throw new AuthorizationError("You can only contact the driver assigned to your ward's route.");
    }
  } else if (!isSchoolAdmin(role) && role !== "STAFF") {
    throw new AuthorizationError("Only assigned parents, the trip driver, or school admins can open trip chat.");
  }

  return {
    tripId: trip.id,
    routeId: trip.routeId,
    driverUserId: trip.driverUserId,
    routeName: trip.routeName,
  };
}

function canCallInRoom(params: {
  actorRole: CommsRole;
  roomType: "CLASS" | "GROUP" | "DM";
  subtype: string | null;
  isLocked: boolean;
  settings: TenantCommsSettingsDTO;
}): { audio: boolean; video: boolean } {
  const res = evaluateCommsCallPermission(params);
  return { audio: res.audio, video: res.video };
}

export const commsService = {
  async getSettings(actor: CommsActorContext): Promise<TenantCommsSettingsDTO> {
    return commsRepository.getSettings(actor.schoolId);
  },

  async updateSettings(
    actor: CommsActorContext,
    patch: Partial<TenantCommsSettingsDTO>,
  ): Promise<TenantCommsSettingsDTO> {
    if (!isSchoolAdmin(actor.commsRole)) {
      throw new AuthorizationError("Only school administrators can update communication settings.");
    }
    const updated = await commsRepository.upsertSettings(actor.schoolId, patch, actor.userId);
    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "COMMS_SETTINGS_UPDATED",
      entityType: "tenant_comms_settings",
      entityId: actor.schoolId,
      details: patch as Record<string, unknown>,
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
    });
    return updated;
  },

  async listConversations(
    actor: CommsActorContext,
    opts?: { includeArchived?: boolean; filter?: string; search?: string },
  ): Promise<{ conversations: CommsConversationDTO[]; settings: TenantCommsSettingsDTO }> {
    const canUseInboxCache =
      !opts?.search?.trim() && (!opts?.filter || opts.filter.toLowerCase() === "all");
    const includeArchived = Boolean(opts?.includeArchived);
    if (canUseInboxCache) {
      const cached = await getCachedInboxMeta<{
        conversations: CommsConversationDTO[];
        settings: TenantCommsSettingsDTO;
      }>(actor.schoolId, actor.userId, includeArchived);
      if (cached) {
        const groupIds = cached.conversations
          .filter((c) => c.type === "GROUP" || c.type === "CLASS")
          .map((c) => c.id);
        const activeCallsMap =
          groupIds.length > 0
            ? await listActiveGroupRoomCallsForRooms(actor.schoolId, groupIds)
            : {};
        return {
          settings: cached.settings,
          conversations: cached.conversations.map((c) => {
            const callCaps = canCallInRoom({
              actorRole: actor.commsRole,
              roomType: c.type,
              subtype: c.subtype,
              isLocked: c.isLocked,
              settings: cached.settings,
            });
            return {
              ...c,
              canAudioCall: callCaps.audio,
              canVideoCall: callCaps.video,
              activeCall: activeCallsMap[c.id] ?? null,
            };
          }),
        };
      }
    }

    const [settings, data] = await Promise.all([
      commsRepository.getSettings(actor.schoolId),
      commsRepository.listConversationsForUser(actor.schoolId, actor.userId, {
        includeArchived: opts?.includeArchived,
        includeAllForAdmin: isSchoolAdmin(actor.commsRole) && opts?.filter === "oversight",
      }),
    ]);

    const otherIds = Array.from(
      new Set(
        data.rooms
          .filter((r) => r.type === "DM")
          .map((r) => (data.membersByRoom[r.id] ?? []).find((m) => m.userId !== actor.userId)?.userId)
          .filter((id): id is string => Boolean(id)),
      ),
    );
    const otherProfiles = await commsRepository.getUserProfilesMap(actor.schoolId, otherIds);

    let conversations: CommsConversationDTO[] = data.rooms.map((r) => {
      const mems = data.membersByRoom[r.id] ?? [];
      const myMem = mems.find((m) => m.userId === actor.userId);
      const other = r.type === "DM" ? mems.find((m) => m.userId !== actor.userId) ?? null : null;
      const otherProf = other ? otherProfiles.get(other.userId) : undefined;
      const callCaps = canCallInRoom({
        actorRole: actor.commsRole,
        roomType: r.type,
        subtype: r.subtype,
        isLocked: r.isLocked,
        settings,
      });
      const canModerate =
        isSchoolAdmin(actor.commsRole) ||
        myMem?.memberRoleInRoom === "OWNER" ||
        myMem?.memberRoleInRoom === "MODERATOR";
      const canPost =
        settings.chatEnabled &&
        !r.isLocked &&
        !myMem?.isMutedByHost &&
        (!r.broadcastOnly || canModerate || actor.commsRole === "TEACHER");

      return {
        ...r,
        canPost,
        canModerate,
        canAudioCall: callCaps.audio,
        canVideoCall: callCaps.video,
        otherParticipant: other
          ? {
              userId: other.userId,
              name: otherProf?.name || other.userName,
              username: deriveUsernameHandle({
                loginId: otherProf?.loginId,
                name: otherProf?.name || other.userName,
                fallbackId: other.userId,
              }),
              role: other.role,
              subtitle: other.role,
              presence: other.presence,
              lastSeenAt: other.lastSeenAt,
            }
          : null,
      };
    });

    if (opts?.search?.trim()) {
      const q = opts.search.trim().toLowerCase();
      conversations = conversations.filter(
        (c) =>
          c.title.toLowerCase().includes(q) ||
          (c.lastMessagePreview || "").toLowerCase().includes(q) ||
          (c.otherParticipant?.name || "").toLowerCase().includes(q),
      );
    }

    const filter = (opts?.filter || "all").toLowerCase();
    if (filter === "teachers") {
      conversations = conversations.filter(
        (c) => c.otherParticipant?.role === "TEACHER" || c.subtype === "CLASS_GROUP",
      );
    } else if (filter === "parents") {
      conversations = conversations.filter((c) => c.otherParticipant?.role === "PARENT");
    } else if (filter === "students") {
      conversations = conversations.filter((c) => c.otherParticipant?.role === "STUDENT");
    } else if (filter === "drivers") {
      conversations = conversations.filter(
        (c) => c.subtype === "TRIP_CHAT" || c.otherParticipant?.role === "DRIVER",
      );
    } else if (filter === "admin") {
      conversations = conversations.filter(
        (c) =>
          c.subtype === "ADMIN_DESK" ||
          c.otherParticipant?.role === "ADMIN" ||
          c.otherParticipant?.role === "PRINCIPAL",
      );
    } else if (filter === "groups") {
      conversations = conversations.filter((c) => c.type === "GROUP" || c.type === "CLASS");
    } else if (filter === "broadcasts") {
      conversations = conversations.filter((c) => c.broadcastOnly || c.subtype === "ANNOUNCEMENT");
    }

    const payload = { conversations, settings };
    if (canUseInboxCache) {
      void setCachedInboxMeta(actor.schoolId, actor.userId, includeArchived, payload);
    }

    const groupRoomIds = conversations
      .filter((c) => c.type === "GROUP" || c.type === "CLASS")
      .map((c) => c.id);
    const activeCallsMap =
      groupRoomIds.length > 0
        ? await listActiveGroupRoomCallsForRooms(actor.schoolId, groupRoomIds)
        : {};

    return {
      conversations: conversations.map((c) => ({
        ...c,
        activeCall: activeCallsMap[c.id] ?? null,
      })),
      settings,
    };
  },

  async createConversation(
    actor: CommsActorContext,
    input:
      | { kind: "DM"; targetUserId: string; tripId?: string | null }
      | {
          kind: "GROUP";
          title: string;
          description?: string | null;
          memberUserIds: string[];
          subtype?: "CLASS_GROUP" | "STAFF_GROUP" | "ADMIN_DESK" | "ANNOUNCEMENT" | "BRANCH_INTERNAL";
          broadcastOnly?: boolean;
        }
      | {
          kind: "BROADCAST";
          title: string;
          description?: string | null;
          audienceRoles: Array<"TEACHER" | "STAFF" | "PARENT" | "STUDENT" | "DRIVER">;
          initialBody?: string;
          attachmentId?: string | null;
        }
      | { kind: "TRIP"; tripId: string; targetParentUserId?: string },
  ): Promise<{ roomId: string; created: boolean }> {
    const settings = await commsRepository.getSettings(actor.schoolId);
    if (!settings.chatEnabled) {
      throw new AuthorizationError("Chat is currently disabled for your school.");
    }

    if (input.kind === "TRIP") {
      const tripInfo = await assertTripChatAccess({
        actor,
        tripId: input.tripId,
        targetParentUserId: input.targetParentUserId,
        settings,
      });
      const targetUserId =
        actor.commsRole === "DRIVER"
          ? input.targetParentUserId
          : tripInfo.driverUserId;
      if (!targetUserId) {
        throw new ValidationError("Select a parent on this route to start trip chat.");
      }
      const targetUser = await authRepository.findUserById(targetUserId).catch(() => null);
      if (targetUser && targetUser.schoolId && targetUser.schoolId !== actor.schoolId) {
        throw new AuthorizationError("Cross-tenant messaging is forbidden.");
      }
      const pairKey = `${makeDmPairKey(actor.userId, targetUserId)}:trip:${tripInfo.tripId}`;
      return commsRepository.findOrCreateRoom(actor.schoolId, {
        type: "DM",
        subtype: "TRIP_CHAT",
        title: `${tripInfo.routeName} • Trip Chat`,
        dmPairKey: pairKey,
        tripId: tripInfo.tripId,
        routeId: tripInfo.routeId,
        createdByUserId: actor.userId,
        members: [
          {
            userId: actor.userId,
            userName: actor.userName,
            role: actor.commsRole,
            memberRoleInRoom: "MEMBER",
          },
          {
            userId: targetUserId,
            userName: targetUser?.name || "Trip Contact",
            role: actor.commsRole === "DRIVER" ? "PARENT" : "DRIVER",
            memberRoleInRoom: "MEMBER",
          },
        ],
      });
    }

    if (input.kind === "DM") {
      if (input.targetUserId === actor.userId) {
        throw new ValidationError("Cannot start a direct chat with yourself.");
      }
      const target = await authRepository.findUserById(input.targetUserId).catch(() => null);
      if (target && target.schoolId && target.schoolId !== actor.schoolId) {
        throw new AuthorizationError("Cross-tenant messaging is forbidden.");
      }
      const targetRole = String(target?.role || "TEACHER").toUpperCase();
      if (actor.commsRole === "STUDENT" && targetRole === "STUDENT" && !settings.studentDmEnabled) {
        throw new AuthorizationError("Student-to-student direct messaging is disabled by school policy.");
      }
      if (
        (actor.commsRole === "PARENT" && targetRole === "DRIVER") ||
        (actor.commsRole === "DRIVER" && targetRole === "PARENT")
      ) {
        if (!input.tripId) {
          throw new AuthorizationError("Parent-driver chat requires an active bus trip reference.");
        }
        await assertTripChatAccess({ actor, tripId: input.tripId, settings });
      }
      const pairKey = makeDmPairKey(actor.userId, input.targetUserId);
      return commsRepository.findOrCreateRoom(actor.schoolId, {
        type: "DM",
        subtype: targetRole === "SCHOOL_ADMIN" || targetRole === "PRINCIPAL" ? "ADMIN_DESK" : null,
        title: target?.name || "Direct Message",
        dmPairKey: pairKey,
        tripId: input.tripId ?? null,
        createdByUserId: actor.userId,
        members: [
          { userId: actor.userId, userName: actor.userName, role: actor.commsRole, memberRoleInRoom: "MEMBER" },
          {
            userId: input.targetUserId,
            userName: target?.name || "Member",
            role: targetRole === "SCHOOL_ADMIN" ? "ADMIN" : targetRole,
            memberRoleInRoom: "MEMBER",
          },
        ],
      });
    }

    if (input.kind === "BROADCAST") {
      if (!isSchoolAdmin(actor.commsRole)) {
        throw new AuthorizationError("Only school admins can create broadcast channels.");
      }
      const audienceUsers = await commsRepository.listActiveUsersByAudienceRoles(
        actor.schoolId,
        input.audienceRoles,
      );
      const targetRoleSet = new Set(input.audienceRoles.map((r) => r.trim().toUpperCase()));
      const memAuthUsers = authRepository
        .listUsersBySchoolInMemory(actor.schoolId)
        .filter((u) => {
          if (u.status && String(u.status).toUpperCase() !== "ACTIVE") return false;
          const upper = String(u.role || "").toUpperCase();
          const aud =
            upper === "GUARDIAN" || upper === "PARENT"
              ? "PARENT"
              : upper === "TEACHER" || upper === "STUDENT" || upper === "DRIVER"
                ? upper
                : "STAFF";
          return targetRoleSet.has(aud);
        })
        .map((u) => ({
          userId: u.id,
          userName: u.name || "Member",
          role:
            String(u.role || "").toUpperCase() === "SCHOOL_ADMIN"
              ? "ADMIN"
              : String(u.role || "").toUpperCase() === "GUARDIAN"
                ? "PARENT"
                : String(u.role || "STAFF").toUpperCase(),
        }));

      const membersMap = new Map<
        string,
        { userId: string; userName: string; role: string; memberRoleInRoom: "OWNER" | "MEMBER" }
      >();
      membersMap.set(actor.userId, {
        userId: actor.userId,
        userName: actor.userName,
        role: actor.commsRole,
        memberRoleInRoom: "OWNER",
      });
      for (const u of [...audienceUsers, ...memAuthUsers]) {
        if (!membersMap.has(u.userId)) {
          membersMap.set(u.userId, {
            userId: u.userId,
            userName: u.userName,
            role: u.role,
            memberRoleInRoom: "MEMBER",
          });
        }
      }

      const members = Array.from(membersMap.values());
      const created = await commsRepository.findOrCreateRoom(actor.schoolId, {
        type: "GROUP",
        subtype: "ANNOUNCEMENT",
        title: sanitizePlainText(input.title),
        description: input.description ? sanitizePlainText(input.description) : null,
        broadcastOnly: true,
        createdByUserId: actor.userId,
        members,
      });
      void invalidateInboxForUsers(
        actor.schoolId,
        members.map((m) => m.userId),
      );
      if (input.initialBody?.trim()) {
        await this.sendMessage(actor, created.roomId, {
          body: input.initialBody,
          messageType: input.attachmentId ? "PDF" : "TEXT",
          attachmentId: input.attachmentId ?? null,
        });
      }
      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "COMMS_BROADCAST_CREATED",
        entityType: "chat_rooms",
        entityId: created.roomId,
        details: { audienceRoles: input.audienceRoles, memberCount: members.length },
      });
      return created;
    }

    // GROUP
    if (!isStaffOrTeacher(actor.commsRole)) {
      throw new AuthorizationError("Only teachers, staff, or admins can create group conversations.");
    }
    const uniqueMemberIds = Array.from(new Set([actor.userId, ...input.memberUserIds]));
    const memberProfiles = await commsRepository.getUserProfilesMap(actor.schoolId, uniqueMemberIds);
    return commsRepository.findOrCreateRoom(actor.schoolId, {
      type: "GROUP",
      subtype: input.subtype ?? "STAFF_GROUP",
      title: sanitizePlainText(input.title),
      description: input.description ? sanitizePlainText(input.description) : null,
      broadcastOnly: Boolean(input.broadcastOnly && isSchoolAdmin(actor.commsRole)),
      createdByUserId: actor.userId,
      members: uniqueMemberIds.map((uid) => {
        const profile = memberProfiles.get(uid);
        const mappedRole = profile
          ? profile.role === "SCHOOL_ADMIN"
            ? "ADMIN"
            : profile.role === "GUARDIAN"
              ? "PARENT"
              : profile.role
          : "MEMBER";
        return {
          userId: uid,
          userName: uid === actor.userId ? actor.userName : profile?.name || "Member",
          role: uid === actor.userId ? actor.commsRole : mappedRole,
          memberRoleInRoom: uid === actor.userId ? "OWNER" : "MEMBER",
        };
      }),
    });
  },

  async getConversationDetail(
    actor: CommsActorContext,
    roomId: string,
  ): Promise<{ room: CommsConversationDTO; participants: CommsParticipantDTO[] }> {
    const found = await commsRepository.findRoomWithMembers(actor.schoolId, roomId);
    if (!found) throw new NotFoundError("Conversation not found.");

    const myMem = found.members.find((m) => m.userId === actor.userId);
    if (!myMem && !isSchoolAdmin(actor.commsRole)) {
      throw new AuthorizationError("You are not a member of this conversation.");
    }

    const [settings, profileMap] = await Promise.all([
      commsRepository.getSettings(actor.schoolId),
      commsRepository.getUserProfilesMap(
        actor.schoolId,
        found.members.map((m) => m.userId),
      ),
    ]);
    const callCaps = canCallInRoom({
      actorRole: actor.commsRole,
      roomType: found.room.type,
      subtype: found.room.roomSubtype,
      isLocked: found.room.isLocked,
      settings,
    });
    const canModerate =
      isSchoolAdmin(actor.commsRole) ||
      myMem?.memberRoleInRoom === "OWNER" ||
      myMem?.memberRoleInRoom === "MODERATOR";

    const enrichedMembers = assignUniqueUsernames(
      found.members.map((m) => {
        const profile = profileMap.get(m.userId);
        const displayName =
          profile?.name && (m.userName === "Member" || !m.userName.trim())
            ? profile.name
            : profile?.name || m.userName;
        const displayRole =
          m.role === "MEMBER" && profile?.role
            ? profile.role === "SCHOOL_ADMIN"
              ? "ADMIN"
              : profile.role === "GUARDIAN"
                ? "PARENT"
                : profile.role
            : m.role;
        return {
          userId: m.userId,
          userName: displayName,
          loginId: profile?.loginId ?? null,
          role: displayRole,
          memberRoleInRoom: m.memberRoleInRoom,
          isMutedByHost: Boolean(m.mutedUntil && new Date(m.mutedUntil) > new Date()),
          mutedUntil: m.mutedUntil,
          notificationsMuted: m.notificationsMuted,
          lastDeliveredAt: m.lastDeliveredAt,
          lastReadAt: m.lastReadAt,
          presence: "offline" as const,
          lastSeenAt: null,
        };
      }),
    );

    const isGroupRoom = found.room.type === "GROUP" || found.room.type === "CLASS";
    const activeCall = isGroupRoom
      ? await getActiveGroupRoomCall(actor.schoolId, roomId)
      : null;

    return {
      room: {
        id: found.room.id,
        schoolId: found.room.schoolId,
        type: found.room.type,
        subtype: found.room.roomSubtype,
        title: found.room.title,
        description: found.room.description,
        avatarUrl: found.room.avatarUrl,
        classId: found.room.classId,
        sectionId: found.room.sectionId,
        branchId: found.room.branchId,
        tripId: found.room.tripId,
        routeId: found.room.routeId,
        broadcastOnly: found.room.broadcastOnly,
        isLocked: found.room.isLocked,
        archivedAt: found.room.archivedAt,
        memberCount: found.members.length,
        unreadCount: myMem?.unreadCount ?? 0,
        isMutedByMe: Boolean(myMem?.notificationsMuted),
        canPost:
          settings.chatEnabled &&
          !found.room.isLocked &&
          (!found.room.broadcastOnly || canModerate || actor.commsRole === "TEACHER"),
        canModerate,
        canAudioCall: callCaps.audio,
        canVideoCall: callCaps.video,
        activeCall,
        lastMessageAt: found.room.lastMessageAt,
        lastMessagePreview: found.room.lastMessagePreview,
        updatedAt: found.room.updatedAt,
      },
      participants: enrichedMembers.map(({ loginId: _loginId, ...rest }) => {
        void _loginId;
        return rest;
      }),
    };
  },

  async patchConversation(
    actor: CommsActorContext,
    roomId: string,
    patch: {
      title?: string;
      description?: string | null;
      isLocked?: boolean;
      broadcastOnly?: boolean;
      archived?: boolean;
      notificationsMuted?: boolean;
      markUnread?: boolean;
      mutedUntil?: string | null;
    },
  ) {
    const found = await commsRepository.findRoomWithMembers(actor.schoolId, roomId);
    if (!found) throw new NotFoundError("Conversation not found.");
    const myMem = found.members.find((m) => m.userId === actor.userId);
    const isMod =
      isSchoolAdmin(actor.commsRole) ||
      myMem?.memberRoleInRoom === "OWNER" ||
      myMem?.memberRoleInRoom === "MODERATOR";

    if (
      patch.notificationsMuted !== undefined ||
      patch.mutedUntil !== undefined ||
      patch.markUnread !== undefined
    ) {
      if (!myMem) throw new AuthorizationError("You are not a member of this conversation.");
      await commsRepository.patchMemberPrefs(actor.schoolId, roomId, actor.userId, {
        notificationsMuted: patch.notificationsMuted,
        markUnread: patch.markUnread,
        mutedUntil: patch.mutedUntil ? new Date(patch.mutedUntil) : patch.mutedUntil === null ? null : undefined,
      });
    }

    const roomLevelRequested =
      patch.title !== undefined ||
      patch.description !== undefined ||
      patch.isLocked !== undefined ||
      patch.broadcastOnly !== undefined ||
      patch.archived !== undefined;

    if (roomLevelRequested) {
      if (!isMod) throw new AuthorizationError("Moderator or admin permission required.");
      await commsRepository.patchRoom(actor.schoolId, roomId, {
        title: patch.title ? sanitizePlainText(patch.title) : undefined,
        description: patch.description === null ? null : patch.description ? sanitizePlainText(patch.description) : undefined,
        isLocked: patch.isLocked,
        broadcastOnly: patch.broadcastOnly,
        archivedAt: patch.archived === undefined ? undefined : patch.archived ? new Date() : null,
      });
      if (patch.isLocked !== undefined) {
        void publishCommsBridgeEvent({
          kind: "ROOM_LOCKED",
          surface: "school",
          schoolId: actor.schoolId,
          roomId,
          isLocked: patch.isLocked,
        });
      }
      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: patch.isLocked ? "COMMS_ROOM_LOCKED" : "COMMS_ROOM_UPDATED",
        entityType: "chat_rooms",
        entityId: roomId,
      });
    }
    void invalidateInboxForUsers(
      actor.schoolId,
      found.members.map((m) => m.userId),
    );
    return { updated: true };
  },

  async deleteConversation(
    actor: CommsActorContext,
    roomId: string,
    mode: "me" | "clear" | "everyone" = "me",
  ): Promise<{ deleted: true; mode: "me" | "clear" | "everyone"; clearedCount?: number }> {
    const found = await commsRepository.findRoomWithMembers(actor.schoolId, roomId);
    if (!found) throw new NotFoundError("Conversation not found.");

    const myMem = found.members.find((m) => m.userId === actor.userId);
    const isAdmin = isSchoolAdmin(actor.commsRole);
    const isMod =
      isAdmin ||
      myMem?.memberRoleInRoom === "OWNER" ||
      myMem?.memberRoleInRoom === "MODERATOR";

    if (!myMem && !isAdmin) {
      throw new AuthorizationError("You are not a member of this conversation.");
    }

    const memberIds = found.members.map((m) => m.userId);

    if (mode === "me") {
      await commsRepository.removeMemberFromRoom(actor.schoolId, roomId, actor.userId);
      void invalidateInboxForUsers(actor.schoolId, [actor.userId]);
      return { deleted: true, mode: "me" };
    }

    const canAffectRoom = found.room.type === "DM" ? Boolean(myMem || isAdmin) : isMod;
    if (!canAffectRoom) {
      throw new AuthorizationError(
        "Only moderators or admins can clear or delete group conversations.",
      );
    }

    if (mode === "clear") {
      const res = await commsRepository.clearRoomMessages(actor.schoolId, roomId, actor.userId);
      void invalidateRoomMessages(actor.schoolId, roomId);
      void invalidateInboxForUsers(actor.schoolId, memberIds);
      for (const messageId of res.messageIds) {
        void publishCommsBridgeEvent({
          kind: "ROOM_MESSAGE_DELETED",
          surface: "school",
          schoolId: actor.schoolId,
          roomId,
          messageId,
          deletedByUserId: actor.userId,
        });
      }
      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "COMMS_ROOM_CLEARED",
        entityType: "chat_rooms",
        entityId: roomId,
        details: { clearedCount: res.clearedCount },
      });
      return { deleted: true, mode: "clear", clearedCount: res.clearedCount };
    }

    const res = await commsRepository.deleteConversationForEveryone(
      actor.schoolId,
      roomId,
      actor.userId,
    );
    void invalidateRoomMessages(actor.schoolId, roomId);
    void invalidateInboxForUsers(actor.schoolId, memberIds);
    void publishCommsBridgeEvent({
      kind: "ROOM_LOCKED",
      surface: "school",
      schoolId: actor.schoolId,
      roomId,
      isLocked: true,
      reason: "CONVERSATION_DELETED",
    });
    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "COMMS_ROOM_DELETED",
      entityType: "chat_rooms",
      entityId: roomId,
      details: { clearedCount: res.clearedCount },
    });
    return { deleted: true, mode: "everyone", clearedCount: res.clearedCount };
  },

  async listMessages(
    actor: CommsActorContext,
    roomId: string,
    opts?: { limit?: number; before?: string | null; after?: string | null },
  ): Promise<{ messages: CommsMessageDTO[]; nextCursor: string | null }> {
    const found = await commsRepository.findRoomWithMembers(actor.schoolId, roomId);
    if (!found) throw new NotFoundError("Conversation not found.");
    const isMember = found.members.some((m) => m.userId === actor.userId);
    if (!isMember && !isSchoolAdmin(actor.commsRole)) {
      throw new AuthorizationError("You do not have access to this conversation.");
    }
    // Serve latest 48h window AND delta ?after= syncs inside 48h from dedicated Upstash Comms Redis when authorized
    const isInitialLatestPage = !opts?.before && !opts?.after;
    const afterMs = opts?.after ? Date.parse(opts.after) : NaN;
    const isRecentDeltaSync =
      !opts?.before &&
      Boolean(opts?.after) &&
      Number.isFinite(afterMs) &&
      afterMs >= Date.now() - 48 * 60 * 60 * 1000;

    if (isInitialLatestPage || isRecentDeltaSync) {
      const cached = await getCachedRoomMessages48h(actor.schoolId, roomId, actor.userId);
      if (cached) {
        const limit = Math.min(100, Math.max(1, opts?.limit ?? 40));
        if (isRecentDeltaSync && opts?.after) {
          const newer = cached.messages
            .filter((m) => m.createdAt > opts.after!)
            .slice(0, limit);
          return { messages: newer, nextCursor: null };
        }
        const sliced =
          cached.messages.length > limit
            ? cached.messages.slice(cached.messages.length - limit)
            : cached.messages;
        return {
          messages: sliced,
          nextCursor:
            cached.messages.length > limit && sliced[0]
              ? sliced[0].createdAt
              : cached.nextCursor,
        };
      }
    }
    const result = await commsRepository.listMessages(actor.schoolId, roomId, actor.userId, opts);
    if (isInitialLatestPage) {
      void setCachedRoomMessages48h(actor.schoolId, roomId, result.messages, result.nextCursor);
    }
    return result;
  },

  async sendMessage(
    actor: CommsActorContext,
    roomId: string,
    input: {
      body: string;
      messageType?: CommsMessageType;
      clientTempId?: string;
      replyToMessageId?: string | null;
      replyToSnippet?: string | null;
      attachmentId?: string | null;
      metadata?: Record<string, unknown> | null;
    },
  ): Promise<{ message: CommsMessageDTO; duplicate: boolean }> {
    const [settings, found] = await Promise.all([
      commsRepository.getSettings(actor.schoolId),
      commsRepository.findRoomWithMembers(actor.schoolId, roomId),
    ]);
    if (!settings.chatEnabled) {
      throw new AuthorizationError("Messaging is disabled by school policy.");
    }
    if (!found) throw new NotFoundError("Conversation not found.");
    const myMem = found.members.find((m) => m.userId === actor.userId);
    if (!myMem && !isSchoolAdmin(actor.commsRole)) {
      throw new AuthorizationError("You are not a member of this conversation.");
    }
    if (found.room.isLocked) {
      throw new AuthorizationError("This conversation is locked.");
    }
    if (myMem?.mutedUntil && new Date(myMem.mutedUntil) > new Date()) {
      throw new AuthorizationError("You are temporarily muted in this conversation.");
    }
    const isMod =
      isSchoolAdmin(actor.commsRole) ||
      myMem?.memberRoleInRoom === "OWNER" ||
      myMem?.memberRoleInRoom === "MODERATOR";
    if (found.room.broadcastOnly && !isMod && actor.commsRole !== "TEACHER") {
      throw new AuthorizationError("Only moderators can post in broadcast channels.");
    }
    if (found.room.roomSubtype === "TRIP_CHAT" && found.room.tripId) {
      await assertTripChatAccess({ actor, tripId: found.room.tripId, settings });
    }
    const messageType = input.messageType ?? "TEXT";
    if (messageType === "AUDIO" && !settings.voiceNotesEnabled) {
      throw new AuthorizationError("Voice notes are disabled by school policy.");
    }

    const sanitizedBody = sanitizePlainText(input.body || "", { allowNewlines: true });
    if (!sanitizedBody && !input.attachmentId) {
      throw new ValidationError("Message cannot be empty.");
    }

    const res = await commsRepository.createMessageIdempotent(actor.schoolId, {
      roomId,
      senderId: actor.userId,
      senderName: actor.userName,
      senderRole: actor.commsRole,
      messageType,
      body: sanitizedBody,
      clientTempId: input.clientTempId,
      replyToMessageId: input.replyToMessageId ?? null,
      replyToSnippet: input.replyToSnippet ? sanitizePlainText(input.replyToSnippet).slice(0, 240) : null,
      attachmentId: input.attachmentId ?? null,
      metadata: input.metadata ?? null,
    });

    if (!res.duplicate) {
      void appendCachedRoomMessage(actor.schoolId, roomId, res.message);
      void invalidateInboxForUsers(
        actor.schoolId,
        found.members.map((m) => m.userId),
      );
      void publishCommsBridgeEvent({
        kind: "ROOM_MESSAGE",
        surface: "school",
        schoolId: actor.schoolId,
        roomId,
        message: res.message,
        memberUserIds: found.members.map((m) => m.userId),
      });
      const pushTargets = found.members
        .filter((m) => !m.notificationsMuted && m.userId !== actor.userId)
        .map((m) => m.userId);
      if (pushTargets.length > 0 && res.message.messageType !== "CALL_EVENT") {
        void (async () => {
          const tokensByUserId = await commsRepository.listActivePushTokensForUsers(
            actor.schoolId,
            pushTargets,
          );
          if (Object.keys(tokensByUserId).length === 0) return;
          await dispatchCommsPushNotifications({
            schoolId: actor.schoolId,
            dedupKey: res.message.id,
            kind: "NEW_MESSAGE",
            targetUserIds: pushTargets,
            title: found.room.type === "DM" ? actor.userName : found.room.title,
            body: res.message.messageType === "AUDIO" ? "Sent a voice note" : res.message.body,
            roomId,
            hidePreview: Boolean(settings.hidePushMessagePreview),
            quietHoursStart: settings.quietHoursStart,
            quietHoursEnd: settings.quietHoursEnd,
            quietHoursTz: settings.quietHoursTz,
            tokensByUserId,
          });
        })().catch(() => {});
      }
    }
    return res;
  },

  async editMessage(actor: CommsActorContext, messageId: string, body: string) {
    const msg = await commsRepository.findMessage(actor.schoolId, messageId);
    if (!msg) throw new NotFoundError("Message not found.");
    if (msg.senderId !== actor.userId) {
      throw new AuthorizationError("You can only edit your own messages.");
    }
    const found = await commsRepository.findRoomWithMembers(actor.schoolId, msg.roomId);
    if (found?.room.isLocked) {
      throw new AuthorizationError("This conversation is locked.");
    }
    const clean = sanitizePlainText(body, { allowNewlines: true });
    if (!clean) throw new ValidationError("Message cannot be empty.");
    const ok = await commsRepository.editMessage(actor.schoolId, messageId, clean);
    if (!ok) throw new NotFoundError("Message cannot be edited.");
    void patchCachedRoomMessageBody(
      actor.schoolId,
      msg.roomId,
      messageId,
      clean,
      new Date().toISOString(),
    );
    const updatedDto = await commsRepository.getMessageDto(
      actor.schoolId,
      messageId,
      actor.userId,
    );
    if (updatedDto) {
      void publishCommsBridgeEvent({
        kind: "ROOM_MESSAGE_UPDATED",
        surface: "school",
        schoolId: actor.schoolId,
        roomId: msg.roomId,
        message: updatedDto,
        memberUserIds: found?.members.map((m) => m.userId),
      });
    }
    return { updated: true, body: clean };
  },

  async deleteMessage(actor: CommsActorContext, messageId: string) {
    const msg = await commsRepository.findMessage(actor.schoolId, messageId);
    if (!msg) throw new NotFoundError("Message not found.");
    if (msg.senderId !== actor.userId && !isSchoolAdmin(actor.commsRole)) {
      throw new AuthorizationError("You can only delete your own messages unless you are an admin.");
    }
    const found = await commsRepository.findRoomWithMembers(actor.schoolId, msg.roomId);
    if (found?.room.isLocked && !isSchoolAdmin(actor.commsRole)) {
      throw new AuthorizationError("This conversation is locked.");
    }
    await commsRepository.softDeleteMessage(actor.schoolId, messageId, actor.userId);
    void markCachedRoomMessageDeleted(actor.schoolId, msg.roomId, messageId);
    const memberUserIds = found?.members.map((m) => m.userId);
    if (memberUserIds && memberUserIds.length > 0) {
      void invalidateInboxForUsers(actor.schoolId, memberUserIds);
    }
    void publishCommsBridgeEvent({
      kind: "ROOM_MESSAGE_DELETED",
      surface: "school",
      schoolId: actor.schoolId,
      roomId: msg.roomId,
      messageId,
      deletedByUserId: actor.userId,
      memberUserIds,
    });
    if (msg.senderId !== actor.userId) {
      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "COMMS_MESSAGE_MODERATED_DELETE",
        entityType: "chat_messages",
        entityId: messageId,
      });
    }
    return { deleted: true };
  },

  async toggleReaction(actor: CommsActorContext, messageId: string, emoji: string) {
    const msg = await commsRepository.findMessage(actor.schoolId, messageId);
    if (!msg) throw new NotFoundError("Message not found.");
    const found = await commsRepository.findRoomWithMembers(actor.schoolId, msg.roomId);
    if (!found?.members.some((m) => m.userId === actor.userId) && !isSchoolAdmin(actor.commsRole)) {
      throw new AuthorizationError("You are not a member of this conversation.");
    }
    const res = await commsRepository.toggleReaction(
      actor.schoolId,
      msg.roomId,
      messageId,
      actor.userId,
      emoji.slice(0, 16),
    );
    void invalidateRoomMessages(actor.schoolId, msg.roomId);
    void publishCommsBridgeEvent({
      kind: "ROOM_REACTION",
      surface: "school",
      schoolId: actor.schoolId,
      roomId: msg.roomId,
      messageId,
      userId: actor.userId,
      emoji: emoji.slice(0, 16),
      added: res.added,
      memberUserIds: found?.members.map((m) => m.userId),
    });
    return res;
  },

  async markReceipts(
    actor: CommsActorContext,
    roomId: string,
    messageIds: string[],
    status: "DELIVERED" | "READ",
  ) {
    const found = await commsRepository.findRoomWithMembers(actor.schoolId, roomId);
    if (!found?.members.some((m) => m.userId === actor.userId)) {
      throw new AuthorizationError("You are not a member of this conversation.");
    }
    await commsRepository.upsertReceipts(actor.schoolId, roomId, actor.userId, messageIds, status);
    await Promise.all([
      invalidateRoomMessages(actor.schoolId, roomId),
      invalidateInboxForUsers(actor.schoolId, [actor.userId]),
      publishCommsBridgeEvent({
        kind: "ROOM_RECEIPT",
        surface: "school",
        schoolId: actor.schoolId,
        roomId,
        receipt: {
          roomId,
          userId: actor.userId,
          status,
          messageIds,
          upToCreatedAt: new Date().toISOString(),
        },
        memberUserIds: found.members.map((m) => m.userId),
      }),
    ]);
    return { ok: true };
  },

  async listCalls(
    actor: CommsActorContext,
    opts?: { roomId?: string; status?: string; limit?: number },
  ): Promise<CommsCallLogDTO[]> {
    const isAdmin = isSchoolAdmin(actor.commsRole);
    return commsRepository.listCallLogs(actor.schoolId, {
      userId: isAdmin ? undefined : actor.userId,
      roomId: opts?.roomId,
      status: opts?.status,
      limit: opts?.limit,
    });
  },

  async getOversightLogs(
    actor: CommsActorContext,
    opts?: { status?: string; limit?: number },
  ) {
    if (!isSchoolAdmin(actor.commsRole)) {
      throw new AuthorizationError("Only school admins can access oversight logs.");
    }
    const [calls, settings, usedMinutesToday] = await Promise.all([
      commsRepository.listCallLogs(actor.schoolId, { status: opts?.status, limit: opts?.limit ?? 100 }),
      commsRepository.getSettings(actor.schoolId),
      commsRepository.getDailyCallMinutesUsed(actor.schoolId),
    ]);
    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "COMMS_OVERSIGHT_VIEWED",
      entityType: "call_logs",
      details: { count: calls.length },
      ipAddress: actor.ipAddress,
    });
    return {
      calls,
      quota: {
        usedMinutesToday,
        maxDailyCallMinutes: settings.maxDailyCallMinutes,
        maxParticipantsPerCall: settings.maxParticipantsPerCall,
        maxAttachmentMb: settings.maxAttachmentMb,
      },
      settings,
    };
  },

  async onBusTripClosed(schoolId: string, tripId: string, reason: string) {
    const lockedIds = await commsRepository.lockRoomsByTripId(schoolId, tripId);
    for (const roomId of lockedIds) {
      void invalidateRoomMessages(schoolId, roomId);
      void publishCommsBridgeEvent({
        kind: "ROOM_LOCKED",
        surface: "school",
        schoolId,
        roomId,
        isLocked: true,
        reason,
      });
    }
    logger.info({ schoolId, tripId, lockedCount: lockedIds.length }, "[comms] locked ended trip rooms");
    return lockedIds;
  },

  async registerPushToken(
    actor: CommsActorContext,
    input: {
      platform: "EXPO_IOS" | "EXPO_ANDROID" | "FCM_WEB" | "WEB_PUSH";
      token: string;
      endpoint?: string | null;
      p256dh?: string | null;
      authSecret?: string | null;
      deviceLabel?: string | null;
    },
  ) {
    return commsRepository.upsertPushToken(actor.schoolId, actor.userId, input);
  },

  async unregisterPushToken(actor: CommsActorContext, token: string) {
    await commsRepository.deactivatePushToken(actor.schoolId, actor.userId, token);
    return { removed: true };
  },
};
