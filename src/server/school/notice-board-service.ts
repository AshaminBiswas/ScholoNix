import "server-only";
import { AuthorizationError } from "@/lib/errors";
import { logAuditEvent } from "@/server/security/audit-logger";
import type { NoticeBoardAction, NoticeBoardQuery } from "@/modules/notice-board/schemas";
import type {
  NoticeBoardAttachmentDTO,
  NoticeBoardItemDTO,
  NoticeBoardStatusLabel,
  NoticeBoardWorkspaceResponse,
} from "@/modules/notice-board/types";
import { communicationService } from "@/server/school/communication-service";
import { noticeBoardStorage } from "@/server/school/notice-board-storage";
import { teacherRepository } from "@/server/school/teacher-repository";

export interface NoticeBoardActorContext {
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

const g = globalThis as unknown as {
  __scholonixNoticeUnreadOverrides?: Record<string, Set<string>>;
};

function getUnreadSet(schoolId: string, userId: string): Set<string> {
  if (!g.__scholonixNoticeUnreadOverrides) {
    g.__scholonixNoticeUnreadOverrides = {};
  }
  const key = `${schoolId}:${userId}`;
  if (!g.__scholonixNoticeUnreadOverrides[key]) {
    g.__scholonixNoticeUnreadOverrides[key] = new Set();
  }
  return g.__scholonixNoticeUnreadOverrides[key]!;
}

function isAdminPublisher(role: string): boolean {
  const r = role.toUpperCase();
  return r === "SCHOOL_ADMIN" || r === "PRINCIPAL" || r === "PLATFORM_SUPER_ADMIN" || r === "SUPER_ADMIN";
}

function normalizeClassKey(value: string): string {
  return value.toLowerCase().replace(/^class\s+/i, "").replace(/[^a-z0-9]/g, "").trim();
}

function extractExt(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot >= 0 ? name.slice(dot + 1).toLowerCase() : "pdf";
}

function isExpiringWithinDays(expiryDate: string | null, days = 7): boolean {
  if (!expiryDate) return false;
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const exp = new Date(`${expiryDate}T00:00:00Z`);
  if (Number.isNaN(exp.getTime())) return false;
  const diffDays = (exp.getTime() - now.getTime()) / (1000 * 60 * 60 * 24);
  return diffDays >= 0 && diffDays <= days;
}

function resolveStatusLabel(params: {
  archived: boolean;
  expired: boolean;
  expiringSoon: boolean;
  important: boolean;
}): NoticeBoardStatusLabel {
  if (params.archived || params.expired) return "Archived";
  if (params.important) return "Important";
  if (params.expiringSoon) return "Expiring Soon";
  return "Active";
}

function mapAttachment(att: {
  id: string;
  name: string;
  fileUrl: string | null;
  mimeType: string | null;
  sizeKb: number | null;
}): NoticeBoardAttachmentDTO {
  const url = att.fileUrl || null;
  const downloadUrl = url
    ? url.includes("/api/school/notice-board/asset") && !url.includes("download=1")
      ? `${url}&download=1`
      : url
    : null;
  return {
    id: att.id,
    name: att.name,
    fileUrl: url,
    previewUrl: url,
    downloadUrl,
    mimeType: att.mimeType,
    sizeKb: att.sizeKb,
    extension: extractExt(att.name),
  };
}

export const noticeBoardService = {
  async getWorkspace(
    actor: NoticeBoardActorContext,
    query: NoticeBoardQuery,
  ): Promise<NoticeBoardWorkspaceResponse> {
    const [commWs, teacherSnap] = await Promise.all([
      communicationService.getWorkspace(actor, {
        includeArchived: true,
        studentId: query.studentId,
      }),
      actor.role.toUpperCase() === "TEACHER"
        ? teacherRepository.getSnapshot(actor.schoolId).catch(() => null)
        : Promise.resolve(null),
    ]);

    const emailLower = (actor.userEmail ?? "").trim().toLowerCase();
    const phoneDigits = (actor.userPhone ?? "").replace(/\D/g, "");
    const teacherRecord = (teacherSnap?.teachers ?? []).find(
      (t) =>
        t.userId === actor.userId ||
        (emailLower && t.email?.trim().toLowerCase() === emailLower) ||
        (phoneDigits && t.phone?.replace(/\D/g, "") === phoneDigits),
    );
    const teacherClassKeys = new Set(
      (teacherRecord?.allocations ?? []).map((a) => normalizeClassKey(a.className)),
    );

    const unreadOverrides = getUnreadSet(actor.schoolId, actor.userId);

    const allItems: NoticeBoardItemDTO[] = (commWs?.notices ?? []).map((n) => {
      const archived = Boolean(n.isArchivedByMe || n.status === "ARCHIVED");
      const important = Boolean(
        n.isImportantByMe || n.priority === "IMPORTANT" || n.priority === "URGENT",
      );
      const expiringSoon = !archived && !n.isExpired && isExpiringWithinDays(n.expiryDate, 7);
      const statusLabel = resolveStatusLabel({
        archived,
        expired: n.isExpired,
        expiringSoon,
        important,
      });
      const isReadByMe = unreadOverrides.has(n.id) ? false : Boolean(n.isReadByMe);

      return {
        id: n.id,
        circularNumber: n.circularNumber,
        title: n.title,
        body: n.body,
        category: n.category,
        priority: n.priority,
        statusLabel,
        isPinned: n.isPinned,
        isExpiringSoon: expiringSoon,
        isExpired: n.isExpired,
        isReadByMe,
        isImportantByMe: important,
        isArchivedByMe: archived,
        isAcknowledgedByMe: n.isAcknowledgedByMe,
        requiresAcknowledgement: n.requiresAcknowledgement,
        targetScope: n.targetScope,
        targetClasses: n.targetClasses,
        targetSections: n.targetSections,
        targetClassesLabel:
          n.targetScope === "WHOLE_SCHOOL" || n.targetClasses.length === 0
            ? "All Classes"
            : n.targetClasses.join(", "),
        audienceRoles: n.audienceRoles,
        publishedBy: n.createdByName || "Principal's Office",
        publishDate: n.publishDate,
        expiryDate: n.expiryDate,
        updatedAt: n.updatedAt || n.createdAt,
        attachments: (n.attachments ?? []).map(mapAttachment),
      };
    });

    const stats = {
      total: allItems.length,
      active: allItems.filter((n) => !n.isArchivedByMe && !n.isExpired).length,
      expiringSoon: allItems.filter((n) => n.isExpiringSoon).length,
      archived: allItems.filter((n) => n.isArchivedByMe || n.isExpired).length,
      unreadCount: allItems.filter((n) => !n.isReadByMe && !n.isArchivedByMe).length,
    };

    const classFilterNorm =
      query.className && query.className !== "ALL" ? normalizeClassKey(query.className) : "";
    const secFilterNorm =
      query.sectionName && query.sectionName !== "ALL"
        ? query.sectionName.trim().toLowerCase()
        : "";
    const catFilterNorm =
      query.category && query.category !== "ALL" ? query.category.trim().toUpperCase() : "";
    const statusFilterNorm =
      query.status && query.status !== "ALL" ? query.status.trim().toLowerCase() : "";
    const priorityFilterNorm =
      query.priority && query.priority !== "ALL" ? query.priority.trim().toUpperCase() : "";
    const searchLower = (query.search ?? "").trim().toLowerCase();

    const filtered = allItems.filter((n) => {
      if (query.tab === "important" && (!n.isImportantByMe || n.isArchivedByMe)) return false;
      if (query.tab === "archived" && !n.isArchivedByMe && !n.isExpired) return false;
      if (query.tab === "all" && (n.isArchivedByMe || n.isExpired)) return false;
      if (query.tab === "myclass") {
        if (n.isArchivedByMe || n.isExpired) return false;
        if (n.targetScope === "CLASSES") {
          const matchesMyClass =
            teacherClassKeys.size === 0 ||
            n.targetClasses.some((c) => teacherClassKeys.has(normalizeClassKey(c)));
          if (!matchesMyClass) return false;
        }
      }

      if (
        classFilterNorm &&
        n.targetScope === "CLASSES" &&
        !n.targetClasses.some((c) => normalizeClassKey(c) === classFilterNorm)
      ) {
        return false;
      }
      if (
        secFilterNorm &&
        n.targetSections.length > 0 &&
        !n.targetSections.some((s) => s.trim().toLowerCase() === secFilterNorm)
      ) {
        return false;
      }
      if (catFilterNorm && n.category.toUpperCase() !== catFilterNorm) return false;
      if (statusFilterNorm && n.statusLabel.toLowerCase() !== statusFilterNorm) return false;
      if (priorityFilterNorm && n.priority.toUpperCase() !== priorityFilterNorm) return false;
      if (
        searchLower &&
        !`${n.title} ${n.body} ${n.circularNumber} ${n.category} ${n.publishedBy}`
          .toLowerCase()
          .includes(searchLower)
      ) {
        return false;
      }
      return true;
    });

    const classesSet = new Set<string>();
    const sectionsSet = new Set<string>();
    const categoriesSet = new Set<string>(["NOTICE", "CIRCULAR", "ANNOUNCEMENT", "EXAM", "HOLIDAY", "FEE"]);
    for (const n of allItems) {
      n.targetClasses.forEach((c) => classesSet.add(c));
      n.targetSections.forEach((s) => sectionsSet.add(s));
      categoriesSet.add(n.category);
    }
    for (const a of teacherRecord?.allocations ?? []) {
      if (a.className) classesSet.add(a.className);
      if (a.sectionName) sectionsSet.add(a.sectionName);
    }

    return {
      canPublish: isAdminPublisher(actor.role),
      storage: noticeBoardStorage.getStorageInfo(),
      filters: {
        tab: query.tab,
        academicYear: query.academicYear || "2026-2027",
        className: query.className || "ALL",
        sectionName: query.sectionName || "ALL",
        category: query.category || "ALL",
        status: query.status || "ALL",
        priority: query.priority || "ALL",
        search: query.search ?? "",
      },
      filterOptions: {
        academicYears: ["2026-2027", "2025-2026"],
        classes: Array.from(classesSet).sort(),
        sections: Array.from(sectionsSet).sort(),
        categories: Array.from(categoriesSet).sort(),
      },
      stats,
      notices: filtered,
    };
  },

  async applyAction(actor: NoticeBoardActorContext, input: NoticeBoardAction) {
    const unreadOverrides = getUnreadSet(actor.schoolId, actor.userId);

    if (input.action === "MARK_UNREAD") {
      unreadOverrides.add(input.noticeId);
      return { statusCode: 200, noticeId: input.noticeId, isReadByMe: false };
    }

    if (input.action === "MARK_READ") {
      unreadOverrides.delete(input.noticeId);
      await communicationService.applyAction(actor, {
        action: "MARK_NOTICE_READ",
        noticeId: input.noticeId,
      });
      return { statusCode: 200, noticeId: input.noticeId, isReadByMe: true };
    }

    if (input.action === "TOGGLE_IMPORTANT") {
      await communicationService.applyAction(actor, {
        action: "TOGGLE_NOTICE_IMPORTANT",
        noticeId: input.noticeId,
        important: input.important,
      });
      return { statusCode: 200, noticeId: input.noticeId, isImportantByMe: input.important };
    }

    if (input.action === "TOGGLE_ARCHIVE") {
      await communicationService.applyAction(actor, {
        action: "TOGGLE_NOTICE_ARCHIVE",
        noticeId: input.noticeId,
        archived: input.archived,
      });
      return { statusCode: 200, noticeId: input.noticeId, isArchivedByMe: input.archived };
    }

    if (input.action === "ACKNOWLEDGE") {
      unreadOverrides.delete(input.noticeId);
      await communicationService.applyAction(actor, {
        action: "ACKNOWLEDGE_NOTICE",
        noticeId: input.noticeId,
      });
      return { statusCode: 200, noticeId: input.noticeId, isAcknowledgedByMe: true };
    }

    // CREATE_NOTICE — restricted to School Admin / Principal
    if (!isAdminPublisher(actor.role)) {
      throw new AuthorizationError("Forbidden: Admin-published notices are read-only for teachers.");
    }

    const res = await communicationService.applyAction(actor, {
      action: "CREATE_NOTICE",
      publishImmediately: true,
      title: input.title,
      body: input.body,
      category: input.category,
      priority: input.priority,
      isPinned: input.priority === "URGENT",
      requiresAcknowledgement: input.requiresAcknowledgement,
      targetScope: input.targetScope,
      targetClasses: input.targetClasses,
      targetSections: input.targetSections,
      audienceRoles: input.audienceRoles,
      publishDate: input.publishDate,
      expiryDate: input.expiryDate ?? null,
      attachments: input.attachments.map((a) => ({
        name: a.name,
        fileUrl: a.fileUrl ?? null,
        mimeType: a.mimeType ?? null,
        sizeKb: a.sizeKb ?? null,
      })),
    });

    logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "NOTICE_BOARD_PUBLISHED",
      entityType: "notices",
      details: { title: input.title, category: input.category, priority: input.priority },
    });

    return { statusCode: 201, ...res };
  },
};
