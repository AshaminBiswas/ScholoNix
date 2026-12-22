import "server-only";
import { AuthorizationError, NotFoundError, ValidationError } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { logAuditEvent } from "@/server/security/audit-logger";
import type { CommHubAction } from "@/modules/communication-hub/schemas";
import type {
  CommHubAttachmentDTO,
  CommHubCircularDTO,
  CommHubEventDTO,
  CommHubMessageDTO,
  CommHubNoticeDTO,
  CommHubRecipientCategory,
  CommHubRecipientDTO,
  CommHubRoomDetailResponse,
  CommHubRoomDTO,
  CommHubWorkspaceResponse,
} from "@/modules/communication-hub/types";
import { chatVideoRepository } from "@/server/school/chat-video-repository";
import { chatVideoService } from "@/server/school/chat-video-service";
import { communicationService } from "@/server/school/communication-service";
import { schoolEventsService } from "@/server/school/school-events-service";
import {
  communicationHubRepository,
  type StoredCircular,
  type StoredCommAttachment,
} from "@/server/school/communication-hub-repository";
import {
  buildCommAssetDownloadUrl,
  communicationHubStorage,
} from "@/server/school/communication-hub-storage";

export interface CommHubActorContext {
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

function isManagerRole(role: string): boolean {
  const r = role.toUpperCase();
  return (
    r === "TEACHER" ||
    r === "SCHOOL_ADMIN" ||
    r === "PRINCIPAL" ||
    r === "VICE_PRINCIPAL" ||
    r === "PLATFORM_SUPER_ADMIN" ||
    r === "SUPER_ADMIN"
  );
}

function isStudentOrParentRole(role: string): boolean {
  const r = role.toUpperCase();
  return r === "STUDENT" || r === "PARENT" || r === "GUARDIAN";
}

function mapAttachmentDto(a: StoredCommAttachment): CommHubAttachmentDTO {
  return {
    id: a.id,
    scope: a.scope,
    storageProvider: a.storageProvider,
    storageKey: a.storageKey,
    fileId: a.fileId,
    fileUrl: a.fileUrl,
    downloadUrl: buildCommAssetDownloadUrl(a.storageKey, a.storageProvider, true),
    fileName: a.fileName,
    mimeType: a.mimeType,
    fileSizeBytes: a.fileSizeBytes,
    createdAt: a.createdAt,
  };
}

function mapCircularDto(c: StoredCircular): CommHubCircularDTO {
  const downloadUrl =
    c.storageKey && c.storageProvider
      ? buildCommAssetDownloadUrl(c.storageKey, c.storageProvider, true)
      : c.fileUrl;
  return {
    id: c.id,
    circularNumber: c.circularNumber,
    title: c.title,
    body: c.body,
    department: c.department,
    applicableTo: c.applicableTo,
    publishDate: c.publishDate,
    validUntil: c.validUntil,
    pageCount: c.pageCount,
    downloadCount: c.downloadCount,
    storageProvider: c.storageProvider,
    storageKey: c.storageKey,
    fileUrl: c.fileUrl,
    downloadUrl,
    fileName: c.fileName,
    mimeType: c.mimeType,
    fileSizeBytes: c.fileSizeBytes,
    audienceRoles: c.audienceRoles,
    createdByName: c.createdByName,
    createdByUserId: c.createdByUserId,
    createdAt: c.createdAt,
  };
}

function inferRoomRoleTags(
  type: "CLASS" | "GROUP" | "DM",
  title: string,
): CommHubRecipientCategory[] {
  const lower = title.toLowerCase();
  const tags: CommHubRecipientCategory[] = [];
  if (type === "CLASS" || type === "GROUP") tags.push("GROUPS");
  if (lower.includes("parent") || lower.includes("guardian")) tags.push("PARENTS");
  if (lower.includes("teacher") || lower.includes("staff") || lower.includes("coordinator")) {
    tags.push("STAFF");
    tags.push("TEACHERS");
  }
  if (lower.includes("student") || type === "CLASS") tags.push("STUDENTS");
  return tags.length > 0 ? Array.from(new Set(tags)) : ["GROUPS"];
}

function mapRoleToRecipientCategory(role: string): CommHubRecipientCategory {
  const upper = role.toUpperCase();
  if (upper === "STUDENT") return "STUDENTS";
  if (upper === "PARENT" || upper === "GUARDIAN") return "PARENTS";
  if (upper === "TEACHER") return "TEACHERS";
  return "STAFF";
}

function formatTargetAudience(
  targetScope: string,
  targetClasses: string[],
  audienceRoles: string[],
): string {
  const roleText =
    audienceRoles.length === 0 || audienceRoles.includes("ALL")
      ? "All Users"
      : audienceRoles.join(", ");
  if (targetScope === "CLASSES" && targetClasses.length > 0) {
    return `${roleText} (${targetClasses.join(", ")})`;
  }
  return roleText;
}

export const communicationHubService = {
  async getWorkspace(
    actor: CommHubActorContext,
    opts?: { studentId?: string },
  ): Promise<CommHubWorkspaceResponse> {
    const isLearner = isStudentOrParentRole(actor.role);
    const primaryPortal = isLearner ? "parent" : actor.role.toUpperCase() === "TEACHER" ? "teacher" : "admin";

    const [chatWs, commWs, eventsSnap, hubState] = await Promise.all([
      chatVideoService.getWorkspace(actor).catch(() => null),
      communicationService
        .getWorkspace(actor, { includeArchived: false, studentId: opts?.studentId })
        .catch(() => null),
      schoolEventsService.getMobileWorkspace(actor, primaryPortal).catch(() => null),
      communicationHubRepository.listHubState(actor.schoolId),
    ]);

    const rooms: CommHubRoomDTO[] = (chatWs?.rooms ?? []).map((r) => ({
      id: r.id,
      type: r.type,
      title: r.title,
      participantCount: r.memberCount,
      roleTags: inferRoomRoleTags(r.type, r.title),
      lastMessagePreview: r.lastMessage
        ? `${r.lastMessage.senderId === actor.userId ? "You: " : `${r.lastMessage.senderName}: `}${r.lastMessage.body}`
        : "No messages yet",
      lastMessageAt: r.lastMessage?.createdAt ?? r.updatedAt ?? null,
      unreadCount: r.lastMessage && r.lastMessage.senderId !== actor.userId ? 1 : 0,
      isMuted: Boolean(r.isMutedByMe),
    }));

    const recipients: CommHubRecipientDTO[] = [];
    for (const r of rooms) {
      if (r.type === "CLASS" || r.type === "GROUP") {
        recipients.push({
          id: `room:${r.id}`,
          category: "GROUPS",
          targetType: "ROOM",
          roomId: r.id,
          userId: null,
          label: r.title,
          subtitle: r.type === "CLASS" ? "Class group" : "School group",
          badgeLabel: String(r.participantCount),
          recipientCount: Math.max(1, r.participantCount),
        });
      }
    }
    for (const c of chatWs?.eligibleDmContacts ?? []) {
      const cat = mapRoleToRecipientCategory(c.role);
      recipients.push({
        id: `user:${c.userId}`,
        category: cat,
        targetType: "USER",
        roomId: null,
        userId: c.userId,
        label: c.name,
        subtitle: c.subtitle || c.role,
        badgeLabel: c.role,
        recipientCount: 1,
      });
    }

    const allNotices = commWs?.notices ?? [];
    const notices: CommHubNoticeDTO[] = allNotices
      .filter((n) => n.category !== "CIRCULAR")
      .map((n) => ({
        id: n.id,
        circularNumber: n.circularNumber,
        category: n.category,
        title: n.title,
        body: n.body,
        publishedBy: n.createdByName || "Principal's Office",
        publishDate: n.publishDate,
        validUntil: n.expiryDate,
        targetAudience: formatTargetAudience(n.targetScope, n.targetClasses, n.audienceRoles),
        requiresAcknowledgement: n.requiresAcknowledgement,
        isReadByMe: n.isReadByMe,
        isAcknowledgedByMe: n.isAcknowledgedByMe,
        attachments: n.attachments ?? [],
      }));

    // Merge official notices marked as CIRCULAR with dedicated SchoolCircular rows
    const noticeCirculars: CommHubCircularDTO[] = allNotices
      .filter((n) => n.category === "CIRCULAR")
      .map((n) => {
        const firstAtt = n.attachments?.[0] ?? null;
        return {
          id: `notice-circ:${n.id}`,
          circularNumber: n.circularNumber,
          title: n.title,
          body: n.body,
          department: n.createdByName || "Administration",
          applicableTo: formatTargetAudience(n.targetScope, n.targetClasses, n.audienceRoles),
          publishDate: n.publishDate,
          validUntil: n.expiryDate,
          pageCount: 1,
          downloadCount: 0,
          storageProvider: null,
          storageKey: null,
          fileUrl: firstAtt?.fileUrl ?? null,
          downloadUrl: firstAtt?.fileUrl ?? null,
          fileName: firstAtt?.name ?? null,
          mimeType: firstAtt?.mimeType ?? "application/pdf",
          fileSizeBytes: firstAtt?.sizeKb ? firstAtt.sizeKb * 1024 : 0,
          audienceRoles: n.audienceRoles,
          createdByName: n.createdByName,
          createdByUserId: "",
          createdAt: n.createdAt,
        };
      });

    const viewerRole = actor.role.toUpperCase();
    const storedCirculars = hubState.circulars
      .filter((c) => {
        if (!isLearner) return true;
        if (!c.audienceRoles || c.audienceRoles.length === 0 || c.audienceRoles.includes("ALL")) {
          return true;
        }
        if (viewerRole === "STUDENT") return c.audienceRoles.includes("STUDENT");
        return c.audienceRoles.includes("PARENT");
      })
      .map(mapCircularDto);

    const circulars = [...storedCirculars, ...noticeCirculars];

    const rsvpMap = new Map<string, { count: number; mine: boolean }>();
    for (const r of hubState.rsvps) {
      const prev = rsvpMap.get(r.eventId) ?? { count: 0, mine: false };
      rsvpMap.set(r.eventId, {
        count: prev.count + 1,
        mine: prev.mine || r.userId === actor.userId,
      });
    }

    const events: CommHubEventDTO[] = (eventsSnap?.events ?? []).map((e) => {
      const meta = rsvpMap.get(e.id) ?? { count: 0, mine: false };
      return {
        id: e.id,
        title: e.title,
        categoryName: e.categoryName,
        status: e.status,
        startDate: e.startDate,
        endDate: e.endDate,
        startTime: e.startTime,
        endTime: e.endTime,
        venueName: e.venueName,
        organizerName: e.organizerName,
        description: e.description,
        isRsvpedByMe: meta.mine,
        rsvpCount: meta.count,
      };
    });

    return {
      canManageCirculars: isManagerRole(actor.role),
      storage: communicationHubStorage.getStorageInfo(),
      stats: {
        messagesCount: rooms.length,
        unreadMessagesCount: rooms.reduce((acc, r) => acc + r.unreadCount, 0),
        noticesCount: notices.length,
        eventsCount: events.length,
        circularsCount: circulars.length,
      },
      rooms,
      recipients,
      notices,
      circulars,
      events,
    };
  },

  async getRoomDetail(
    actor: CommHubActorContext,
    roomId: string,
  ): Promise<CommHubRoomDetailResponse> {
    const [chatWs, rawMessages, members, roomMeta] = await Promise.all([
      chatVideoService.getWorkspace(actor),
      chatVideoService.listRoomMessages(actor, roomId, { limit: 100 }),
      chatVideoRepository.listMembers(actor.schoolId, roomId).catch(() => []),
      communicationHubRepository.listRoomMeta(actor.schoolId, roomId),
    ]);

    const roomView = chatWs.rooms.find((r) => r.id === roomId);
    if (!roomView) {
      throw new NotFoundError("Conversation not found.");
    }

    // Mark room read asynchronously
    void chatVideoService
      .applyChatAction(actor, { action: "MARK_ROOM_READ", roomId })
      .catch(() => undefined);

    const metaByMsg = new Map(roomMeta.metas.map((m) => [m.messageId, m]));
    const messages: CommHubMessageDTO[] = rawMessages
      .filter((m) => !m.deletedAt)
      .map((m) => {
        const meta = metaByMsg.get(m.id);
        const att = meta?.attachmentId ? roomMeta.attachments[meta.attachmentId] ?? null : null;
        return {
          id: m.id,
          roomId: m.roomId,
          senderId: m.senderId,
          senderName: m.senderName,
          senderRole: m.senderRole,
          isMine: m.senderId === actor.userId,
          body: m.body,
          subject: meta?.subject ?? null,
          replyToMessageId: meta?.replyToMessageId ?? null,
          replyToSnippet: meta?.replyToSnippet ?? null,
          attachment: att ? mapAttachmentDto(att) : null,
          createdAt: m.createdAt,
        };
      });

    return {
      room: {
        id: roomView.id,
        type: roomView.type,
        title: roomView.title,
        participantCount: Math.max(roomView.memberCount, members.length),
        roleTags: inferRoomRoleTags(roomView.type, roomView.title),
        lastMessagePreview: roomView.lastMessage?.body ?? "",
        lastMessageAt: roomView.lastMessage?.createdAt ?? roomView.updatedAt ?? null,
        unreadCount: 0,
        isMuted: Boolean(roomView.isMutedByMe),
      },
      participants: members.map((m) => ({
        userId: m.userId,
        userName: m.userName,
        role: m.role,
      })),
      messages,
    };
  },

  async applyAction(actor: CommHubActorContext, input: CommHubAction) {
    if (input.action === "SEND_ROOM_MESSAGE") {
      const att = input.attachmentId
        ? await communicationHubRepository.findAttachmentById(actor.schoolId, input.attachmentId)
        : null;
      const bodyText = input.subject ? `[${input.subject}] ${input.body}` : input.body;
      const res = (await chatVideoService.applyChatAction(actor, {
        action: "SEND_MESSAGE",
        roomId: input.roomId,
        body: bodyText,
      })) as { message: { id: string; roomId: string; senderId: string; senderName: string; senderRole: string; body: string; createdAt: string } };

      if (input.subject || input.replyToMessageId || input.replyToSnippet || att) {
        await communicationHubRepository.saveMessageMeta({
          schoolId: actor.schoolId,
          roomId: input.roomId,
          messageId: res.message.id,
          subject: input.subject ?? null,
          replyToMessageId: input.replyToMessageId ?? null,
          replyToSnippet: input.replyToSnippet ?? null,
          attachmentId: att?.id ?? null,
        });
      }

      const messageDto: CommHubMessageDTO = {
        id: res.message.id,
        roomId: res.message.roomId,
        senderId: res.message.senderId,
        senderName: res.message.senderName,
        senderRole: res.message.senderRole,
        isMine: true,
        body: res.message.body,
        subject: input.subject ?? null,
        replyToMessageId: input.replyToMessageId ?? null,
        replyToSnippet: input.replyToSnippet ?? null,
        attachment: att ? mapAttachmentDto(att) : null,
        createdAt: res.message.createdAt,
      };
      return { statusCode: 201, message: messageDto };
    }

    if (input.action === "COMPOSE_BROADCAST") {
      const att = input.attachmentId
        ? await communicationHubRepository.findAttachmentById(actor.schoolId, input.attachmentId)
        : null;
      const bodyText = input.subject ? `[${input.subject}] ${input.body}` : input.body;
      const deliveredRoomIds: string[] = [];

      for (const target of input.recipients) {
        let roomId = target.roomId ?? null;
        if (target.targetType === "USER") {
          if (!target.userId) continue;
          const dmRes = (await chatVideoService.applyChatAction(actor, {
            action: "CREATE_DM_ROOM",
            targetUserId: target.userId,
          })) as { room: { id: string } };
          roomId = dmRes.room.id;
        }
        if (!roomId) continue;

        const sent = (await chatVideoService.applyChatAction(actor, {
          action: "SEND_MESSAGE",
          roomId,
          body: bodyText,
        })) as { message: { id: string } };

        if (input.subject || att) {
          await communicationHubRepository.saveMessageMeta({
            schoolId: actor.schoolId,
            roomId,
            messageId: sent.message.id,
            subject: input.subject ?? null,
            replyToMessageId: null,
            replyToSnippet: null,
            attachmentId: att?.id ?? null,
          });
        }
        deliveredRoomIds.push(roomId);
      }

      if (deliveredRoomIds.length === 0) {
        throw new ValidationError("Select at least one valid recipient.");
      }

      logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "COMM_HUB_BROADCAST_SENT",
        entityType: "chat_messages",
        details: { roomCount: deliveredRoomIds.length, hasAttachment: Boolean(att) },
      });

      return { statusCode: 201, deliveredCount: deliveredRoomIds.length, roomIds: deliveredRoomIds };
    }

    if (input.action === "TOGGLE_MUTE_ROOM") {
      const mutedUntil = input.muted
        ? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
        : null;
      await chatVideoRepository.setMemberMutedUntil(
        actor.schoolId,
        input.roomId,
        actor.userId,
        mutedUntil,
      );
      return { statusCode: 200, roomId: input.roomId, isMuted: input.muted };
    }

    if (input.action === "CREATE_CIRCULAR") {
      if (!isManagerRole(actor.role)) {
        throw new AuthorizationError("Forbidden: Only teachers or admins can publish circulars.");
      }
      const att = input.attachmentId
        ? await communicationHubRepository.findAttachmentById(actor.schoolId, input.attachmentId)
        : null;

      const created = await communicationHubRepository.createCircular({
        schoolId: actor.schoolId,
        circularNumber: input.circularNumber,
        title: input.title,
        body: input.body,
        department: input.department,
        applicableTo: input.applicableTo,
        publishDate: input.publishDate || new Date().toISOString().slice(0, 10),
        validUntil: input.validUntil ?? null,
        pageCount: input.pageCount,
        storageProvider: att?.storageProvider ?? null,
        storageKey: att?.storageKey ?? null,
        fileId: att?.fileId ?? null,
        fileUrl: att?.fileUrl ?? null,
        fileName: att?.fileName ?? null,
        mimeType: att?.mimeType ?? null,
        fileSizeBytes: att?.fileSizeBytes ?? 0,
        audienceRoles: input.audienceRoles,
        createdByUserId: actor.userId,
        createdByName: actor.userName,
      });

      logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "SCHOOL_CIRCULAR_CREATED",
        entityType: "school_circulars",
        entityId: created.id,
        details: { circularNumber: created.circularNumber, title: created.title },
      });
      logger.info({ schoolId: actor.schoolId, circularId: created.id }, "School circular published");

      return { statusCode: 201, circular: mapCircularDto(created) };
    }

    if (input.action === "DELETE_CIRCULAR") {
      if (!isManagerRole(actor.role)) {
        throw new AuthorizationError("Forbidden: Only teachers or admins can delete circulars.");
      }
      const removed = await communicationHubRepository.deleteCircular(
        actor.schoolId,
        input.circularId,
      );
      if (removed.storageKey) {
        await communicationHubStorage
          .deleteFile({
            schoolId: actor.schoolId,
            storageKey: removed.storageKey,
            provider: removed.storageProvider,
          })
          .catch(() => undefined);
      }
      logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "SCHOOL_CIRCULAR_DELETED",
        entityType: "school_circulars",
        entityId: removed.id,
      });
      return { statusCode: 200, deleted: true };
    }

    if (input.action === "TOGGLE_EVENT_RSVP") {
      const result = await communicationHubRepository.toggleEventRsvp({
        schoolId: actor.schoolId,
        eventId: input.eventId,
        userId: actor.userId,
        userName: actor.userName,
        userRole: actor.role,
      });
      return { statusCode: 200, eventId: input.eventId, ...result };
    }

    if (input.action === "ACK_NOTICE") {
      await communicationService.applyAction(actor, {
        action: "ACKNOWLEDGE_NOTICE",
        noticeId: input.noticeId,
      });
      return { statusCode: 200, acknowledged: true };
    }

    // MARK_NOTICE_READ
    await communicationService.applyAction(actor, {
      action: "MARK_NOTICE_READ",
      noticeId: input.noticeId,
    });
    return { statusCode: 200, read: true };
  },
};
