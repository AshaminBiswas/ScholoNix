import "server-only";
import { randomUUID } from "crypto";
import { authorize, hasPermission } from "@/server/authorization/permissions";
import { logAuditEvent } from "@/server/security/audit-logger";
import { logger } from "@/lib/logger";
import { AuthorizationError, ConflictError, NotFoundError } from "@/lib/errors";
import { academicsRepository } from "@/server/school/academics-repository";
import { teacherRepository } from "@/server/school/teacher-repository";
import { studentRepository } from "@/server/school/student-repository";
import { parentRepository } from "@/server/school/parent-repository";
import {
  isNoticeLeadershipRole,
  isNoticeVisibleToRecipient,
  normalizeNoticeViewerRole,
  sortSchoolNotices,
  toSchoolNoticeViewItem,
} from "@/modules/communication/notice-utils";
import type {
  AnnouncementHistoryEventRecord,
  CommunicationsWorkspaceSnapshot,
  InAppNotificationFeedItem,
  NoticeAttachmentRecord,
  NoticeAudienceRole,
  SchoolNoticeRecord,
  SchoolNoticeViewItem,
} from "@/modules/communication/types";
import type { CommunicationActionInput } from "@/modules/communication/schemas";
import { communicationStore } from "./communication-store";

export interface CommunicationActorContext {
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

async function resolveViewerClassScopes(
  actor: CommunicationActorContext,
  studentIdFilter?: string,
): Promise<Array<{ className: string; sectionName?: string | null }>> {
  const upperRole = actor.role.toUpperCase();
  if (isNoticeLeadershipRole(upperRole)) return [];

  const actorEmail = (actor.userEmail ?? "").trim().toLowerCase();
  const actorPhone = (actor.userPhone ?? "").trim();

  if (upperRole === "TEACHER") {
    const snap = await teacherRepository.getSnapshot(actor.schoolId).catch(() => null);
    const teacher = snap?.teachers.find(
      (t) =>
        t.userId === actor.userId ||
        (actorEmail && t.email && t.email.trim().toLowerCase() === actorEmail) ||
        (actorPhone && t.phone && t.phone.trim() === actorPhone),
    );
    return (teacher?.allocations ?? []).map((a) => ({
      className: a.className,
      sectionName: a.sectionName || "A",
    }));
  }

  if (upperRole === "STUDENT") {
    const snap = await studentRepository.getSnapshot(actor.schoolId).catch(() => null);
    const stu = snap?.students.find(
      (s) =>
        (actorEmail && s.email && s.email.trim().toLowerCase() === actorEmail) ||
        (actorPhone && s.phone && s.phone.trim() === actorPhone),
    );
    return stu ? [{ className: stu.currentGrade, sectionName: stu.currentSection || "A" }] : [];
  }

  if (upperRole === "PARENT" || upperRole === "GUARDIAN") {
    const [parentSnap, studentSnap] = await Promise.all([
      parentRepository.getSnapshot(actor.schoolId).catch(() => null),
      studentRepository.getSnapshot(actor.schoolId).catch(() => null),
    ]);
    const guardian = parentSnap?.guardians.find(
      (g) =>
        g.userId === actor.userId ||
        (actorEmail && g.email && g.email.trim().toLowerCase() === actorEmail) ||
        (actorPhone && g.phone && g.phone.trim() === actorPhone),
    );
    if (guardian && guardian.wards.length > 0) {
      const matchingWards = studentIdFilter
        ? guardian.wards.filter((w) => w.studentId === studentIdFilter)
        : guardian.wards;
      const effectiveWards = matchingWards.length > 0 ? matchingWards : guardian.wards;
      return effectiveWards.map((w) => ({
        className: w.currentGrade,
        sectionName: w.currentSection || "A",
      }));
    }
    return (studentSnap?.students ?? [])
      .filter(
        (s) =>
          (actorEmail && s.guardianEmail && s.guardianEmail.trim().toLowerCase() === actorEmail) ||
          (actorPhone && s.guardianPhone && s.guardianPhone.trim() === actorPhone),
      )
      .map((s) => ({ className: s.currentGrade, sectionName: s.currentSection || "A" }));
  }

  return [];
}

function isNotificationVisibleToViewer(params: {
  notification: {
    targetScope: "WHOLE_SCHOOL" | "CLASSES";
    targetClasses: string[];
    targetSections: string[];
    audienceRoles: Array<"ALL" | "TEACHER" | "PARENT" | "STUDENT" | "STAFF">;
  };
  viewerRole: string;
  viewerClasses: Array<{ className: string; sectionName?: string | null }>;
}): boolean {
  if (isNoticeLeadershipRole(params.viewerRole)) return true;

  const mappedRole = normalizeNoticeViewerRole(params.viewerRole);
  const audience: NoticeAudienceRole[] =
    params.notification.audienceRoles.length > 0
      ? params.notification.audienceRoles
      : ["ALL"];
  if (!audience.includes("ALL") && !audience.includes(mappedRole)) {
    return false;
  }
  if (params.notification.targetScope === "WHOLE_SCHOOL") return true;

  const targetClassSet = new Set(
    params.notification.targetClasses.map((c) => c.trim().toLowerCase()),
  );
  const targetSectionSet = new Set(
    params.notification.targetSections.map((s) => s.trim().toLowerCase()),
  );
  return params.viewerClasses.some((vc) => {
    if (!targetClassSet.has(vc.className.trim().toLowerCase())) return false;
    if (targetSectionSet.size === 0) return true;
    return targetSectionSet.has((vc.sectionName ?? "A").trim().toLowerCase());
  });
}

function buildCircularNumber(year: string, seq: number): string {
  const shortYear = year.slice(0, 4);
  return `CIR-${shortYear}-${String(seq).padStart(3, "0")}`;
}

export const communicationService = {
  async getPublishedNoticesForPortalViewer(params: {
    schoolId: string;
    userId: string;
    viewerRole: string;
    viewerClasses: Array<{ className: string; sectionName?: string | null }>;
  }): Promise<{
    notices: SchoolNoticeViewItem[];
    inAppNotifications: InAppNotificationFeedItem[];
  }> {
    const state = await communicationStore.getState(params.schoolId);
    const todayIso = new Date().toISOString().slice(0, 10);
    const includeRecipientLists = isNoticeLeadershipRole(params.viewerRole);

    const visibleNotices = sortSchoolNotices(
      state.notices.filter(
        (n) =>
          n.status === "PUBLISHED" &&
          isNoticeVisibleToRecipient({
            notice: n,
            viewerRole: params.viewerRole,
            viewerClasses: params.viewerClasses,
            todayIso,
          }),
      ),
    ).map((n) =>
      toSchoolNoticeViewItem({
        notice: n,
        viewerUserId: params.userId,
        includeRecipientLists,
        todayIso,
      }),
    );

    const inAppNotifications = state.inAppNotifications
      .filter((notif) =>
        isNotificationVisibleToViewer({
          notification: notif,
          viewerRole: params.viewerRole,
          viewerClasses: params.viewerClasses,
        }),
      )
      .slice(0, 20)
      .map((notif) => communicationStore.toInAppFeedItem(notif, params.userId));

    return { notices: visibleNotices.slice(0, 12), inAppNotifications };
  },

  async markInAppNotificationsRead(params: {
    schoolId: string;
    userId: string;
    notificationId?: string | null;
  }): Promise<void> {
    await communicationStore.saveState(params.schoolId, (state) => {
      let changed = false;
      const next = state.inAppNotifications.map((n) => {
        if (
          params.notificationId &&
          params.notificationId !== "ALL" &&
          n.id !== params.notificationId
        ) {
          return n;
        }
        const readList = Array.isArray(n.readByUserIds) ? n.readByUserIds : [];
        if (readList.includes(params.userId)) return n;
        changed = true;
        return { ...n, readByUserIds: [...readList, params.userId] };
      });
      if (!changed) return state;
      return { ...state, inAppNotifications: next };
    });
  },

  async getWorkspace(
    actor: CommunicationActorContext,
    options?: { includeArchived?: boolean; studentId?: string },
  ): Promise<CommunicationsWorkspaceSnapshot> {
    authorize(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "notices:read",
    );

    const canManageNotices =
      isNoticeLeadershipRole(actor.role) &&
      hasPermission({ id: actor.userId, role: actor.role, schoolId: actor.schoolId }, "notices:write");

    const [state, academicsSnap, viewerClasses] = await Promise.all([
      communicationStore.getState(actor.schoolId),
      academicsRepository.getSnapshot(actor.schoolId).catch(() => null),
      resolveViewerClassScopes(actor, options?.studentId),
    ]);

    const todayIso = new Date().toISOString().slice(0, 10);
    const allowArchived = Boolean(options?.includeArchived);
    const userPrefs = state.userNoticePrefsByUserId?.[actor.userId] ?? {
      importantIds: [],
      archivedIds: [],
    };

    const filteredNotices = canManageNotices
      ? state.notices
      : state.notices.filter((n) =>
          isNoticeVisibleToRecipient({
            notice: n,
            viewerRole: actor.role,
            viewerClasses,
            todayIso,
            allowArchived,
          }),
        );

    const notices = sortSchoolNotices(filteredNotices).map((n) =>
      toSchoolNoticeViewItem({
        notice: n,
        viewerUserId: actor.userId,
        includeRecipientLists: canManageNotices,
        todayIso,
        userPrefs,
      }),
    );

    const visibleNoticeIds = new Set(notices.map((n) => n.id));
    const inAppNotifications = state.inAppNotifications
      .filter((notif) =>
        isNotificationVisibleToViewer({
          notification: notif,
          viewerRole: actor.role,
          viewerClasses,
        }),
      )
      .slice(0, 30)
      .map((notif) => communicationStore.toInAppFeedItem(notif, actor.userId));

    const announcementHistory = canManageNotices
      ? state.announcementHistory.slice(0, 50)
      : state.announcementHistory
          .filter(
            (ev) =>
              visibleNoticeIds.has(ev.noticeId) &&
              ev.action !== "ACKNOWLEDGED",
          )
          .slice(0, 20);

    const availableClasses =
      academicsSnap && academicsSnap.classes.length > 0
        ? academicsSnap.classes.map((c) => ({
            name: c.name,
            sections: c.sections.length > 0 ? c.sections.map((s) => s.name) : ["A", "B"],
          }))
        : [
            { name: "Nursery", sections: ["A"] },
            { name: "Class I", sections: ["A", "B"] },
            { name: "Class II", sections: ["A", "B"] },
            { name: "Class III", sections: ["A", "B"] },
            { name: "Class IV", sections: ["A", "B"] },
            { name: "Class V", sections: ["A", "B"] },
            { name: "Class VI", sections: ["A", "B"] },
            { name: "Class VII", sections: ["A", "B"] },
            { name: "Class VIII", sections: ["A", "B"] },
            { name: "Class IX", sections: ["A", "B"] },
            { name: "Class X", sections: ["A", "B"] },
          ];

    logger.info(
      {
        schoolId: actor.schoolId,
        actorId: actor.userId,
        noticesCount: notices.length,
      },
      "Communications & Notice Board workspace loaded",
    );

    return {
      schoolId: actor.schoolId,
      schoolName: actor.schoolName,
      schoolSlug: actor.schoolSlug,
      canManageNotices,
      availableClasses,
      summary: {
        totalNotices: notices.length,
        publishedCount: notices.filter((n) => n.status === "PUBLISHED").length,
        draftCount: notices.filter((n) => n.status === "DRAFT").length,
        archivedCount: notices.filter((n) => n.status === "ARCHIVED").length,
        pinnedCount: notices.filter((n) => n.isPinned && n.status === "PUBLISHED").length,
        unreadInAppCount: inAppNotifications.filter((n) => !n.isRead).length,
        acknowledgementRequiredCount: notices.filter(
          (n) => n.status === "PUBLISHED" && n.requiresAcknowledgement && !n.isAcknowledgedByMe,
        ).length,
      },
      notices,
      inAppNotifications,
      announcementHistory,
    };
  },

  async applyAction(
    actor: CommunicationActorContext,
    input: CommunicationActionInput,
  ): Promise<{ notice?: SchoolNoticeViewItem; deletedId?: string }> {
    const isWriteAction =
      input.action === "CREATE_NOTICE" ||
      input.action === "UPDATE_NOTICE" ||
      input.action === "PUBLISH_NOTICE" ||
      input.action === "ARCHIVE_NOTICE" ||
      input.action === "TOGGLE_PIN_NOTICE" ||
      input.action === "DELETE_NOTICE";

    authorize(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      isWriteAction ? "notices:write" : "notices:read",
    );

    const nowIso = new Date().toISOString();
    const todayIso = nowIso.slice(0, 10);

    if (input.action === "CREATE_NOTICE") {
      let createdNotice!: SchoolNoticeRecord;
      const attachments: NoticeAttachmentRecord[] = input.attachments.map((att) => ({
        id: att.id || randomUUID(),
        name: att.name,
        fileUrl: att.fileUrl?.trim() || null,
        mimeType: att.mimeType?.trim() || null,
        sizeKb: att.sizeKb ?? null,
      }));

      await communicationStore.saveState(actor.schoolId, (state) => {
        const seq = state.nextCircularSequence;
        const circularNumber = buildCircularNumber(input.publishDate || todayIso, seq);
        const status = input.publishImmediately ? "PUBLISHED" : "DRAFT";

        createdNotice = {
          id: randomUUID(),
          schoolId: actor.schoolId,
          circularNumber,
          title: input.title,
          body: input.body,
          category: input.category,
          priority: input.priority,
          status,
          isPinned: input.isPinned,
          requiresAcknowledgement: input.requiresAcknowledgement,
          targetScope: input.targetScope,
          targetClasses:
            input.targetScope === "CLASSES" ? Array.from(new Set(input.targetClasses)) : [],
          targetSections:
            input.targetScope === "CLASSES" ? Array.from(new Set(input.targetSections)) : [],
          audienceRoles: Array.from(new Set(input.audienceRoles)),
          publishDate: input.publishDate,
          expiryDate: input.expiryDate ?? null,
          attachments,
          createdByUserId: actor.userId,
          createdByName: actor.userName,
          publishedAt: status === "PUBLISHED" ? nowIso : null,
          archivedAt: null,
          readReceipts: [],
          acknowledgements: [],
          createdAt: nowIso,
          updatedAt: nowIso,
        };

        const historyEntries: AnnouncementHistoryEventRecord[] = [
          {
            id: randomUUID(),
            noticeId: createdNotice.id,
            circularNumber,
            noticeTitle: createdNotice.title,
            action: status === "PUBLISHED" ? "PUBLISHED" : "CREATED",
            actorUserId: actor.userId,
            actorName: actor.userName,
            actorRole: actor.role,
            summary:
              status === "PUBLISHED"
                ? `Published ${createdNotice.category.toLowerCase()} "${createdNotice.title}" (${circularNumber}).`
                : `Created draft "${createdNotice.title}" (${circularNumber}).`,
            createdAt: nowIso,
          },
        ];

        const nextNotifications =
          status === "PUBLISHED"
            ? [
                {
                  id: randomUUID(),
                  noticeId: createdNotice.id,
                  title: `${createdNotice.isPinned ? "[Pinned] " : ""}${createdNotice.title}`,
                  message: createdNotice.body.slice(0, 180),
                  category: createdNotice.category,
                  targetScope: createdNotice.targetScope,
                  targetClasses: createdNotice.targetClasses,
                  targetSections: createdNotice.targetSections,
                  audienceRoles: createdNotice.audienceRoles,
                  createdAt: nowIso,
                  readByUserIds: [actor.userId],
                },
                ...state.inAppNotifications,
              ].slice(0, 200)
            : state.inAppNotifications;

        return {
          ...state,
          nextCircularSequence: seq + 1,
          notices: [createdNotice, ...state.notices],
          inAppNotifications: nextNotifications,
          announcementHistory: [...historyEntries, ...state.announcementHistory].slice(0, 300),
        };
      });

      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: createdNotice.status === "PUBLISHED" ? "NOTICE_PUBLISHED" : "NOTICE_CREATED",
        entityType: "school_notices",
        entityId: createdNotice.id,
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
        details: {
          circularNumber: createdNotice.circularNumber,
          category: createdNotice.category,
          targetScope: createdNotice.targetScope,
          targetClasses: createdNotice.targetClasses,
        },
      });

      return {
        notice: toSchoolNoticeViewItem({
          notice: createdNotice,
          viewerUserId: actor.userId,
          includeRecipientLists: true,
          todayIso,
        }),
      };
    }

    if (input.action === "UPDATE_NOTICE") {
      let updatedNotice!: SchoolNoticeRecord;
      const attachments: NoticeAttachmentRecord[] = input.attachments.map((att) => ({
        id: att.id || randomUUID(),
        name: att.name,
        fileUrl: att.fileUrl?.trim() || null,
        mimeType: att.mimeType?.trim() || null,
        sizeKb: att.sizeKb ?? null,
      }));

      await communicationStore.saveState(actor.schoolId, (state) => {
        const idx = state.notices.findIndex((n) => n.id === input.noticeId);
        if (idx < 0) throw new NotFoundError("Notice not found.");
        const prev = state.notices[idx]!;
        if (prev.status === "ARCHIVED") {
          throw new ConflictError("Archived notices cannot be edited.");
        }

        updatedNotice = {
          ...prev,
          title: input.title,
          body: input.body,
          category: input.category,
          priority: input.priority,
          isPinned: input.isPinned,
          requiresAcknowledgement: input.requiresAcknowledgement,
          targetScope: input.targetScope,
          targetClasses:
            input.targetScope === "CLASSES" ? Array.from(new Set(input.targetClasses)) : [],
          targetSections:
            input.targetScope === "CLASSES" ? Array.from(new Set(input.targetSections)) : [],
          audienceRoles: Array.from(new Set(input.audienceRoles)),
          publishDate: input.publishDate,
          expiryDate: input.expiryDate ?? null,
          attachments,
          updatedAt: nowIso,
        };

        const nextNotices = [...state.notices];
        nextNotices[idx] = updatedNotice;

        const historyEntry: AnnouncementHistoryEventRecord = {
          id: randomUUID(),
          noticeId: updatedNotice.id,
          circularNumber: updatedNotice.circularNumber,
          noticeTitle: updatedNotice.title,
          action: "EDITED",
          actorUserId: actor.userId,
          actorName: actor.userName,
          actorRole: actor.role,
          summary: `Updated "${updatedNotice.title}" (${updatedNotice.circularNumber}).`,
          createdAt: nowIso,
        };

        return {
          ...state,
          notices: nextNotices,
          announcementHistory: [historyEntry, ...state.announcementHistory].slice(0, 300),
        };
      });

      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "NOTICE_UPDATED",
        entityType: "school_notices",
        entityId: updatedNotice.id,
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
        details: { circularNumber: updatedNotice.circularNumber },
      });

      return {
        notice: toSchoolNoticeViewItem({
          notice: updatedNotice,
          viewerUserId: actor.userId,
          includeRecipientLists: true,
          todayIso,
        }),
      };
    }

    if (input.action === "PUBLISH_NOTICE") {
      let publishedNotice!: SchoolNoticeRecord;
      await communicationStore.saveState(actor.schoolId, (state) => {
        const idx = state.notices.findIndex((n) => n.id === input.noticeId);
        if (idx < 0) throw new NotFoundError("Notice not found.");
        const prev = state.notices[idx]!;
        if (prev.status === "ARCHIVED") {
          throw new ConflictError("Archived notices cannot be re-published directly.");
        }
        publishedNotice = {
          ...prev,
          status: "PUBLISHED",
          publishedAt: prev.publishedAt ?? nowIso,
          updatedAt: nowIso,
        };
        const nextNotices = [...state.notices];
        nextNotices[idx] = publishedNotice;

        const historyEntry: AnnouncementHistoryEventRecord = {
          id: randomUUID(),
          noticeId: publishedNotice.id,
          circularNumber: publishedNotice.circularNumber,
          noticeTitle: publishedNotice.title,
          action: "PUBLISHED",
          actorUserId: actor.userId,
          actorName: actor.userName,
          actorRole: actor.role,
          summary: `Published circular "${publishedNotice.title}" (${publishedNotice.circularNumber}).`,
          createdAt: nowIso,
        };

        const notifEntry = {
          id: randomUUID(),
          noticeId: publishedNotice.id,
          title: `${publishedNotice.isPinned ? "[Pinned] " : ""}${publishedNotice.title}`,
          message: publishedNotice.body.slice(0, 180),
          category: publishedNotice.category,
          targetScope: publishedNotice.targetScope,
          targetClasses: publishedNotice.targetClasses,
          targetSections: publishedNotice.targetSections,
          audienceRoles: publishedNotice.audienceRoles,
          createdAt: nowIso,
          readByUserIds: [actor.userId],
        };

        return {
          ...state,
          notices: nextNotices,
          inAppNotifications: [notifEntry, ...state.inAppNotifications].slice(0, 200),
          announcementHistory: [historyEntry, ...state.announcementHistory].slice(0, 300),
        };
      });

      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "NOTICE_PUBLISHED",
        entityType: "school_notices",
        entityId: publishedNotice.id,
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
        details: { circularNumber: publishedNotice.circularNumber },
      });

      return {
        notice: toSchoolNoticeViewItem({
          notice: publishedNotice,
          viewerUserId: actor.userId,
          includeRecipientLists: true,
          todayIso,
        }),
      };
    }

    if (input.action === "ARCHIVE_NOTICE") {
      let archivedNotice!: SchoolNoticeRecord;
      await communicationStore.saveState(actor.schoolId, (state) => {
        const idx = state.notices.findIndex((n) => n.id === input.noticeId);
        if (idx < 0) throw new NotFoundError("Notice not found.");
        const prev = state.notices[idx]!;
        archivedNotice = {
          ...prev,
          status: "ARCHIVED",
          isPinned: false,
          archivedAt: nowIso,
          updatedAt: nowIso,
        };
        const nextNotices = [...state.notices];
        nextNotices[idx] = archivedNotice;
        const historyEntry: AnnouncementHistoryEventRecord = {
          id: randomUUID(),
          noticeId: archivedNotice.id,
          circularNumber: archivedNotice.circularNumber,
          noticeTitle: archivedNotice.title,
          action: "ARCHIVED",
          actorUserId: actor.userId,
          actorName: actor.userName,
          actorRole: actor.role,
          summary: `Archived "${archivedNotice.title}" (${archivedNotice.circularNumber}).`,
          createdAt: nowIso,
        };
        return {
          ...state,
          notices: nextNotices,
          announcementHistory: [historyEntry, ...state.announcementHistory].slice(0, 300),
        };
      });

      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "NOTICE_ARCHIVED",
        entityType: "school_notices",
        entityId: archivedNotice.id,
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
        details: { circularNumber: archivedNotice.circularNumber },
      });

      return {
        notice: toSchoolNoticeViewItem({
          notice: archivedNotice,
          viewerUserId: actor.userId,
          includeRecipientLists: true,
          todayIso,
        }),
      };
    }

    if (input.action === "TOGGLE_PIN_NOTICE") {
      let updatedNotice!: SchoolNoticeRecord;
      await communicationStore.saveState(actor.schoolId, (state) => {
        const idx = state.notices.findIndex((n) => n.id === input.noticeId);
        if (idx < 0) throw new NotFoundError("Notice not found.");
        const prev = state.notices[idx]!;
        updatedNotice = {
          ...prev,
          isPinned: input.isPinned,
          updatedAt: nowIso,
        };
        const nextNotices = [...state.notices];
        nextNotices[idx] = updatedNotice;
        const historyEntry: AnnouncementHistoryEventRecord = {
          id: randomUUID(),
          noticeId: updatedNotice.id,
          circularNumber: updatedNotice.circularNumber,
          noticeTitle: updatedNotice.title,
          action: input.isPinned ? "PINNED" : "UNPINNED",
          actorUserId: actor.userId,
          actorName: actor.userName,
          actorRole: actor.role,
          summary: `${input.isPinned ? "Pinned" : "Unpinned"} "${updatedNotice.title}".`,
          createdAt: nowIso,
        };
        return {
          ...state,
          notices: nextNotices,
          announcementHistory: [historyEntry, ...state.announcementHistory].slice(0, 300),
        };
      });

      return {
        notice: toSchoolNoticeViewItem({
          notice: updatedNotice,
          viewerUserId: actor.userId,
          includeRecipientLists: true,
          todayIso,
        }),
      };
    }

    if (input.action === "DELETE_NOTICE") {
      await communicationStore.saveState(actor.schoolId, (state) => {
        const idx = state.notices.findIndex((n) => n.id === input.noticeId);
        if (idx < 0) throw new NotFoundError("Notice not found.");
        const prev = state.notices[idx]!;
        if (prev.status !== "DRAFT") {
          throw new ConflictError("Only draft notices can be deleted. Archive published notices instead.");
        }
        return {
          ...state,
          notices: state.notices.filter((n) => n.id !== input.noticeId),
        };
      });
      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "NOTICE_DELETED",
        entityType: "school_notices",
        entityId: input.noticeId,
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
      });
      return { deletedId: input.noticeId };
    }

    if (input.action === "MARK_NOTICE_READ" || input.action === "ACKNOWLEDGE_NOTICE") {
      const canSeeRecipients = isNoticeLeadershipRole(actor.role);
      const viewerClasses = await resolveViewerClassScopes(actor);
      let updatedNotice!: SchoolNoticeRecord;

      await communicationStore.saveState(actor.schoolId, (state) => {
        const idx = state.notices.findIndex((n) => n.id === input.noticeId);
        if (idx < 0) throw new NotFoundError("Notice not found.");
        const prev = state.notices[idx]!;
        if (
          !canSeeRecipients &&
          !isNoticeVisibleToRecipient({
            notice: prev,
            viewerRole: actor.role,
            viewerClasses,
            todayIso,
          })
        ) {
          throw new AuthorizationError("Forbidden: This notice is not targeted to your account.");
        }

        const alreadyRead = prev.readReceipts.some((r) => r.userId === actor.userId);
        const nextReadReceipts = alreadyRead
          ? prev.readReceipts
          : [
              ...prev.readReceipts,
              {
                userId: actor.userId,
                userName: actor.userName,
                role: actor.role,
                readAt: nowIso,
              },
            ];

        const isAck = input.action === "ACKNOWLEDGE_NOTICE";
        const alreadyAck = prev.acknowledgements.some((a) => a.userId === actor.userId);
        const nextAcknowledgements =
          isAck && !alreadyAck
            ? [
                ...prev.acknowledgements,
                {
                  userId: actor.userId,
                  userName: actor.userName,
                  role: actor.role,
                  acknowledgedAt: nowIso,
                  note: input.note?.trim() || null,
                },
              ]
            : prev.acknowledgements;

        updatedNotice = {
          ...prev,
          readReceipts: nextReadReceipts,
          acknowledgements: nextAcknowledgements,
        };
        const nextNotices = [...state.notices];
        nextNotices[idx] = updatedNotice;

        const nextNotifications = state.inAppNotifications.map((n) =>
          n.noticeId === prev.id && !n.readByUserIds.includes(actor.userId)
            ? { ...n, readByUserIds: [...n.readByUserIds, actor.userId] }
            : n,
        );

        const nextHistory =
          isAck && !alreadyAck
            ? [
                {
                  id: randomUUID(),
                  noticeId: prev.id,
                  circularNumber: prev.circularNumber,
                  noticeTitle: prev.title,
                  action: "ACKNOWLEDGED" as const,
                  actorUserId: actor.userId,
                  actorName: actor.userName,
                  actorRole: actor.role,
                  summary: `${actor.userName} acknowledged "${prev.title}".`,
                  createdAt: nowIso,
                },
                ...state.announcementHistory,
              ].slice(0, 300)
            : state.announcementHistory;

        return {
          ...state,
          notices: nextNotices,
          inAppNotifications: nextNotifications,
          announcementHistory: nextHistory,
        };
      });

      if (input.action === "ACKNOWLEDGE_NOTICE") {
        await logAuditEvent({
          schoolId: actor.schoolId,
          actorId: actor.userId,
          action: "NOTICE_ACKNOWLEDGED",
          entityType: "school_notices",
          entityId: updatedNotice.id,
          ipAddress: actor.ipAddress,
          userAgent: actor.userAgent,
          details: { circularNumber: updatedNotice.circularNumber },
        });
      }

      return {
        notice: toSchoolNoticeViewItem({
          notice: updatedNotice,
          viewerUserId: actor.userId,
          includeRecipientLists: canSeeRecipients,
          todayIso,
        }),
      };
    }

    if (input.action === "TOGGLE_NOTICE_IMPORTANT" || input.action === "TOGGLE_NOTICE_ARCHIVE") {
      const canSeeRecipients = isNoticeLeadershipRole(actor.role);
      const viewerClasses = await resolveViewerClassScopes(actor);
      let targetNotice!: SchoolNoticeRecord;
      let nextPrefs = { importantIds: [] as string[], archivedIds: [] as string[] };

      await communicationStore.saveState(actor.schoolId, (state) => {
        const idx = state.notices.findIndex((n) => n.id === input.noticeId);
        if (idx < 0) throw new NotFoundError("Notice not found.");
        const prev = state.notices[idx]!;
        if (
          !canSeeRecipients &&
          !isNoticeVisibleToRecipient({
            notice: prev,
            viewerRole: actor.role,
            viewerClasses,
            todayIso,
            allowArchived: true,
          })
        ) {
          throw new AuthorizationError("Forbidden: This notice is not targeted to your account.");
        }
        targetNotice = prev;

        const existingMap = state.userNoticePrefsByUserId ?? {};
        const prevPrefs = existingMap[actor.userId] ?? {
          importantIds: [],
          archivedIds: [],
        };

        let importantIds = prevPrefs.importantIds;
        let archivedIds = prevPrefs.archivedIds;
        if (input.action === "TOGGLE_NOTICE_IMPORTANT") {
          importantIds = input.important
            ? Array.from(new Set([...importantIds, prev.id]))
            : importantIds.filter((id) => id !== prev.id);
        } else {
          archivedIds = input.archived
            ? Array.from(new Set([...archivedIds, prev.id]))
            : archivedIds.filter((id) => id !== prev.id);
        }

        nextPrefs = { importantIds, archivedIds };
        return {
          ...state,
          userNoticePrefsByUserId: {
            ...existingMap,
            [actor.userId]: nextPrefs,
          },
        };
      });

      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "NOTICE_PREFERENCE_UPDATED",
        entityType: "school_notices",
        entityId: targetNotice.id,
        ipAddress: actor.ipAddress,
        userAgent: actor.userAgent,
        details: {
          preferenceAction: input.action,
          circularNumber: targetNotice.circularNumber,
        },
      });

      return {
        notice: toSchoolNoticeViewItem({
          notice: targetNotice,
          viewerUserId: actor.userId,
          includeRecipientLists: canSeeRecipients,
          todayIso,
          userPrefs: nextPrefs,
        }),
      };
    }

    // MARK_NOTIFICATION_READ
    await communicationService.markInAppNotificationsRead({
      schoolId: actor.schoolId,
      userId: actor.userId,
      notificationId: input.notificationId,
    });

    return {};
  },
};
