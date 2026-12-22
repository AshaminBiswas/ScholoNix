import "server-only";
import { AuthorizationError } from "@/lib/errors";
import { logAuditEvent } from "@/server/security/audit-logger";
import type { CircularsAction, CircularsQuery } from "@/modules/circulars/schemas";
import type {
  CircularItemDTO,
  CircularStatusLabel,
  CircularsWorkspaceResponse,
} from "@/modules/circulars/types";
import { communicationHubRepository } from "@/server/school/communication-hub-repository";
import { communicationService } from "@/server/school/communication-service";
import { buildCircularAssetUrl, circularsStorage } from "@/server/school/circulars-storage";

export interface CircularsActorContext {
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
  __scholonixCircularReceipts?: Record<string, { read: Set<string>; ack: Set<string> }>;
};

function getReceiptState(schoolId: string, userId: string) {
  if (!g.__scholonixCircularReceipts) g.__scholonixCircularReceipts = {};
  const key = `${schoolId}:${userId}`;
  if (!g.__scholonixCircularReceipts[key]) {
    g.__scholonixCircularReceipts[key] = { read: new Set(), ack: new Set() };
  }
  return g.__scholonixCircularReceipts[key]!;
}

function isPublisherRole(role: string): boolean {
  const r = role.toUpperCase();
  return (
    r === "SCHOOL_ADMIN" ||
    r === "PRINCIPAL" ||
    r === "VICE_PRINCIPAL" ||
    r === "TEACHER" ||
    r === "PLATFORM_SUPER_ADMIN" ||
    r === "SUPER_ADMIN"
  );
}

function isStudentOrParent(role: string): boolean {
  const r = role.toUpperCase();
  return r === "STUDENT" || r === "PARENT" || r === "GUARDIAN";
}

function extractExt(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot >= 0 ? name.slice(dot + 1).toLowerCase() : "pdf";
}

function isDateExpired(validUntil: string | null): boolean {
  if (!validUntil) return false;
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const d = new Date(`${validUntil}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.getTime() < now.getTime();
}

function isExpiringWithinDays(validUntil: string | null, days = 10): boolean {
  if (!validUntil) return false;
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const d = new Date(`${validUntil}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return false;
  const diff = (d.getTime() - now.getTime()) / (1000 * 60 * 60 * 24);
  return diff >= 0 && diff <= days;
}

function resolveStatusLabel(
  archived: boolean,
  expiringSoon: boolean,
  priority: "NORMAL" | "IMPORTANT" | "URGENT",
): CircularStatusLabel {
  if (archived) return "Archived";
  if (expiringSoon) return "Expiring Soon";
  if (priority === "IMPORTANT" || priority === "URGENT") return "Important";
  return "Active";
}

const DEFAULT_DEPARTMENTS = [
  "Academic",
  "Accounts",
  "Administration",
  "Transport",
  "Examination",
  "Events",
  "Human Resources",
];

export const circularsService = {
  async getWorkspace(
    actor: CircularsActorContext,
    query: CircularsQuery,
  ): Promise<CircularsWorkspaceResponse> {
    const isLearner = isStudentOrParent(actor.role);
    const viewerRole = actor.role.toUpperCase();
    const receipts = getReceiptState(actor.schoolId, actor.userId);

    const [hubState, commWs] = await Promise.all([
      communicationHubRepository.listHubState(actor.schoolId),
      communicationService
        .getWorkspace(actor, { includeArchived: true, studentId: query.studentId })
        .catch(() => null),
    ]);

    const fromDb: CircularItemDTO[] = hubState.circulars
      .filter((c) => {
        if (!isLearner) return true;
        if (!c.audienceRoles || c.audienceRoles.length === 0 || c.audienceRoles.includes("ALL")) {
          return true;
        }
        if (viewerRole === "STUDENT") return c.audienceRoles.includes("STUDENT");
        return c.audienceRoles.includes("PARENT");
      })
      .map((c) => {
        const archived = isDateExpired(c.validUntil);
        const expiringSoon = !archived && isExpiringWithinDays(c.validUntil, 10);
        const priority: "NORMAL" | "IMPORTANT" | "URGENT" = "IMPORTANT";
        const previewUrl =
          c.storageKey && c.storageProvider
            ? buildCircularAssetUrl(c.storageKey, c.storageProvider, false)
            : c.fileUrl;
        const downloadUrl =
          c.storageKey && c.storageProvider
            ? buildCircularAssetUrl(c.storageKey, c.storageProvider, true)
            : c.fileUrl;
        return {
          id: c.id,
          source: "school_circular",
          circularNumber: c.circularNumber,
          title: c.title,
          body: c.body,
          department: c.department,
          applicableTo: c.applicableTo,
          priority,
          statusLabel: resolveStatusLabel(archived, expiringSoon, priority),
          isExpiringSoon: expiringSoon,
          isArchived: archived,
          isReadByMe: receipts.read.has(c.id) || receipts.ack.has(c.id),
          isAcknowledgedByMe: receipts.ack.has(c.id),
          publishDate: c.publishDate,
          validUntil: c.validUntil,
          pageCount: c.pageCount,
          downloadCount: c.downloadCount,
          publishedBy: c.createdByName,
          audienceRoles: c.audienceRoles,
          attachments:
            c.fileName || previewUrl
              ? [
                  {
                    id: `att-${c.id}`,
                    name: c.fileName || `${c.circularNumber.replace(/[^a-z0-9]/gi, "_")}.pdf`,
                    fileUrl: c.fileUrl,
                    previewUrl,
                    downloadUrl,
                    mimeType: c.mimeType || "application/pdf",
                    sizeKb: c.fileSizeBytes ? Math.max(1, Math.round(c.fileSizeBytes / 1024)) : null,
                    extension: extractExt(c.fileName || "document.pdf"),
                  },
                ]
              : [],
          createdAt: c.createdAt,
        };
      });

    const fromNotices: CircularItemDTO[] = (commWs?.notices ?? [])
      .filter((n) => n.category === "CIRCULAR")
      .map((n) => {
        const archived = Boolean(n.isArchivedByMe || n.status === "ARCHIVED" || n.isExpired);
        const expiringSoon = !archived && isExpiringWithinDays(n.expiryDate, 10);
        return {
          id: `notice-circ:${n.id}`,
          source: "notice_circular",
          circularNumber: n.circularNumber,
          title: n.title,
          body: n.body,
          department: "Administration",
          applicableTo:
            n.audienceRoles.includes("ALL") ? "All Faculty & Parents" : n.audienceRoles.join(", "),
          priority: n.priority,
          statusLabel: resolveStatusLabel(archived, expiringSoon, n.priority),
          isExpiringSoon: expiringSoon,
          isArchived: archived,
          isReadByMe: n.isReadByMe || receipts.read.has(`notice-circ:${n.id}`),
          isAcknowledgedByMe: n.isAcknowledgedByMe || receipts.ack.has(`notice-circ:${n.id}`),
          publishDate: n.publishDate,
          validUntil: n.expiryDate,
          pageCount: 1,
          downloadCount: 0,
          publishedBy: n.createdByName || "Principal's Office",
          audienceRoles: n.audienceRoles,
          attachments: (n.attachments ?? []).map((a) => ({
            id: a.id,
            name: a.name,
            fileUrl: a.fileUrl,
            previewUrl: a.fileUrl,
            downloadUrl: a.fileUrl,
            mimeType: a.mimeType,
            sizeKb: a.sizeKb,
            extension: extractExt(a.name),
          })),
          createdAt: n.createdAt,
        };
      });

    const all = [...fromDb, ...fromNotices].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const stats = {
      total: all.length,
      active: all.filter((c) => !c.isArchived).length,
      expiringSoon: all.filter((c) => c.isExpiringSoon).length,
      archived: all.filter((c) => c.isArchived).length,
    };

    const deptNorm =
      query.department && query.department !== "ALL" ? query.department.trim().toLowerCase() : "";
    const statusNorm =
      query.status && query.status !== "ALL" ? query.status.trim().toLowerCase() : "";
    const priorityNorm =
      query.priority && query.priority !== "ALL" ? query.priority.trim().toUpperCase() : "";
    const searchLower = (query.search ?? "").trim().toLowerCase();

    const filtered = all.filter((c) => {
      if (query.tab === "active" && c.isArchived) return false;
      if (query.tab === "expiring" && !c.isExpiringSoon) return false;
      if (query.tab === "archived" && !c.isArchived) return false;
      if (deptNorm && c.department.trim().toLowerCase() !== deptNorm) return false;
      if (statusNorm && c.statusLabel.toLowerCase() !== statusNorm) return false;
      if (priorityNorm && c.priority.toUpperCase() !== priorityNorm) return false;
      if (
        searchLower &&
        !`${c.circularNumber} ${c.title} ${c.department} ${c.body}`
          .toLowerCase()
          .includes(searchLower)
      ) {
        return false;
      }
      return true;
    });

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / query.pageSize));
    const page = Math.min(query.page, totalPages);
    const start = (page - 1) * query.pageSize;
    const paged = filtered.slice(start, start + query.pageSize);

    const departments = Array.from(
      new Set([...DEFAULT_DEPARTMENTS, ...all.map((c) => c.department)]),
    ).sort();

    return {
      canPublish: isPublisherRole(actor.role),
      storage: circularsStorage.getStorageInfo(),
      filters: {
        tab: query.tab,
        academicYear: query.academicYear || "2026-2027",
        department: query.department || "ALL",
        status: query.status || "ALL",
        priority: query.priority || "ALL",
        search: query.search ?? "",
      },
      filterOptions: {
        academicYears: ["2026-2027", "2025-2026"],
        departments,
      },
      stats,
      pagination: {
        page,
        pageSize: query.pageSize,
        total,
        totalPages,
      },
      circulars: paged,
    };
  },

  async applyAction(actor: CircularsActorContext, input: CircularsAction) {
    const receipts = getReceiptState(actor.schoolId, actor.userId);

    if (input.action === "MARK_READ") {
      receipts.read.add(input.circularId);
      if (input.circularId.startsWith("notice-circ:")) {
        const noticeId = input.circularId.slice("notice-circ:".length);
        await communicationService
          .applyAction(actor, { action: "MARK_NOTICE_READ", noticeId })
          .catch(() => undefined);
      }
      return { statusCode: 200, circularId: input.circularId, isReadByMe: true };
    }

    if (input.action === "ACKNOWLEDGE") {
      receipts.read.add(input.circularId);
      receipts.ack.add(input.circularId);
      if (input.circularId.startsWith("notice-circ:")) {
        const noticeId = input.circularId.slice("notice-circ:".length);
        await communicationService
          .applyAction(actor, { action: "ACKNOWLEDGE_NOTICE", noticeId })
          .catch(() => undefined);
      }
      logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "CIRCULAR_ACKNOWLEDGED",
        entityType: "school_circulars",
        entityId: input.circularId,
      });
      return { statusCode: 200, circularId: input.circularId, isAcknowledgedByMe: true };
    }

    if (!isPublisherRole(actor.role)) {
      throw new AuthorizationError("Forbidden: Only school staff can manage official circulars.");
    }

    if (input.action === "CREATE_CIRCULAR") {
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
        storageProvider: input.storageProvider ?? null,
        storageKey: input.storageKey ?? null,
        fileId: input.fileId ?? null,
        fileUrl: input.fileUrl ?? null,
        fileName: input.fileName ?? null,
        mimeType: input.mimeType ?? null,
        fileSizeBytes: input.fileSizeBytes ?? 0,
        audienceRoles: input.audienceRoles,
        createdByUserId: actor.userId,
        createdByName: actor.userName,
      });

      logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "CIRCULAR_PUBLISHED",
        entityType: "school_circulars",
        entityId: created.id,
        details: { circularNumber: created.circularNumber, department: created.department },
      });

      return { statusCode: 201, circular: created };
    }

    // DELETE_CIRCULAR
    const removed = await communicationHubRepository.deleteCircular(
      actor.schoolId,
      input.circularId,
    );
    if (removed.storageKey && removed.storageKey.includes("/circulars/")) {
      await circularsStorage
        .deleteAttachment({
          schoolId: actor.schoolId,
          storageKey: removed.storageKey,
          provider: removed.storageProvider,
        })
        .catch(() => undefined);
    }
    return { statusCode: 200, deleted: true };
  },
};
