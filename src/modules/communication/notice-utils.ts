import type {
  NoticeAudienceRole,
  SchoolNoticeRecord,
  SchoolNoticeViewItem,
} from "./types";

export function isNoticeLeadershipRole(role: string): boolean {
  const upper = role.toUpperCase();
  return (
    upper === "PLATFORM_SUPER_ADMIN" ||
    upper === "SCHOOL_ADMIN" ||
    upper === "PRINCIPAL" ||
    upper === "STAFF"
  );
}

export function normalizeNoticeViewerRole(role: string): NoticeAudienceRole {
  const upper = role.toUpperCase();
  if (upper === "TEACHER") return "TEACHER";
  if (upper === "PARENT" || upper === "GUARDIAN") return "PARENT";
  if (upper === "STUDENT") return "STUDENT";
  if (upper === "STAFF" || upper === "ACCOUNTANT") return "STAFF";
  return "ALL";
}

export function isNoticeExpired(notice: Pick<SchoolNoticeRecord, "expiryDate">, todayIso: string): boolean {
  if (!notice.expiryDate) return false;
  return notice.expiryDate < todayIso;
}

export function isNoticeVisibleToRecipient(params: {
  notice: Pick<
    SchoolNoticeRecord,
    "status" | "publishDate" | "expiryDate" | "targetScope" | "targetClasses" | "targetSections" | "audienceRoles"
  >;
  viewerRole: string;
  viewerClasses?: Array<{ className: string; sectionName?: string | null }>;
  todayIso?: string;
  allowArchived?: boolean;
}): boolean {
  const todayIso = params.todayIso ?? new Date().toISOString().slice(0, 10);
  if (isNoticeLeadershipRole(params.viewerRole)) {
    return true;
  }

  const { notice, allowArchived } = params;
  const isArchivedAllowed = Boolean(allowArchived && notice.status === "ARCHIVED");
  if (notice.status !== "PUBLISHED" && !isArchivedAllowed) return false;
  if (notice.publishDate > todayIso) return false;
  if (!isArchivedAllowed && notice.expiryDate && notice.expiryDate < todayIso) return false;

  const audience = notice.audienceRoles.length > 0 ? notice.audienceRoles : (["ALL"] as NoticeAudienceRole[]);
  const mappedRole = normalizeNoticeViewerRole(params.viewerRole);
  if (!audience.includes("ALL") && !audience.includes(mappedRole)) {
    return false;
  }

  if (notice.targetScope === "WHOLE_SCHOOL") {
    return true;
  }

  const targetClassSet = new Set(notice.targetClasses.map((c) => c.trim().toLowerCase()));
  const targetSectionSet = new Set(notice.targetSections.map((s) => s.trim().toLowerCase()));
  const viewerClasses = params.viewerClasses ?? [];

  if (viewerClasses.length === 0) {
    return false;
  }

  return viewerClasses.some((vc) => {
    const cls = vc.className.trim().toLowerCase();
    if (!targetClassSet.has(cls)) return false;
    if (targetSectionSet.size === 0) return true;
    const sec = (vc.sectionName ?? "A").trim().toLowerCase();
    return targetSectionSet.has(sec);
  });
}

export function sortSchoolNotices<
  T extends Pick<SchoolNoticeRecord, "isPinned" | "publishDate" | "updatedAt" | "status">,
>(items: T[]): T[] {
  const statusRank: Record<SchoolNoticeRecord["status"], number> = {
    PUBLISHED: 0,
    DRAFT: 1,
    ARCHIVED: 2,
  };
  return [...items].sort((a, b) => {
    if (a.status !== b.status) return statusRank[a.status] - statusRank[b.status];
    if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
    if (a.publishDate !== b.publishDate) return b.publishDate.localeCompare(a.publishDate);
    return b.updatedAt.localeCompare(a.updatedAt);
  });
}

export function toSchoolNoticeViewItem(params: {
  notice: SchoolNoticeRecord;
  viewerUserId: string;
  includeRecipientLists: boolean;
  todayIso?: string;
  userPrefs?: { importantIds?: string[]; archivedIds?: string[] } | null;
}): SchoolNoticeViewItem {
  const { notice, viewerUserId, includeRecipientLists, userPrefs } = params;
  const todayIso = params.todayIso ?? new Date().toISOString().slice(0, 10);

  return {
    id: notice.id,
    circularNumber: notice.circularNumber,
    title: notice.title,
    body: notice.body,
    category: notice.category,
    priority: notice.priority,
    status: notice.status,
    isPinned: notice.isPinned,
    requiresAcknowledgement: notice.requiresAcknowledgement,
    targetScope: notice.targetScope,
    targetClasses: notice.targetClasses,
    targetSections: notice.targetSections,
    audienceRoles: notice.audienceRoles,
    publishDate: notice.publishDate,
    expiryDate: notice.expiryDate,
    attachments: notice.attachments,
    createdByName: notice.createdByName,
    publishedAt: notice.publishedAt,
    archivedAt: notice.archivedAt,
    readCount: notice.readReceipts.length,
    acknowledgementCount: notice.acknowledgements.length,
    isReadByMe: notice.readReceipts.some((r) => r.userId === viewerUserId),
    isAcknowledgedByMe: notice.acknowledgements.some((a) => a.userId === viewerUserId),
    isImportantByMe: Boolean(userPrefs?.importantIds?.includes(notice.id)),
    isArchivedByMe: Boolean(userPrefs?.archivedIds?.includes(notice.id)),
    isExpired: isNoticeExpired(notice, todayIso),
    createdAt: notice.createdAt,
    updatedAt: notice.updatedAt,
    readReceipts: includeRecipientLists ? notice.readReceipts : undefined,
    acknowledgements: includeRecipientLists ? notice.acknowledgements : undefined,
  };
}
