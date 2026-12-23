import "server-only";
import { randomUUID } from "node:crypto";
import { AuthorizationError, NotFoundError } from "@/lib/errors";
import type {
  CalendarEventAttachmentDTO,
  CalendarEventCategoryFilter,
  CalendarEventItemDTO,
  CalendarEventStatusFilter,
  CalendarEventsWorkspaceDTO,
} from "@/modules/calendar-events/types";
import type { SchoolEventRecord } from "@/modules/school-events/types";
import { db } from "@/server/database/client";
import {
  buildCalendarEventAssetUrl,
  calendarEventsStorage,
} from "@/server/school/calendar-events-storage";
import { schoolEventsRepository } from "@/server/school/school-events-repository";
import { logAuditEvent } from "@/server/security/audit-logger";

const WRITE_ROLES = new Set([
  "TEACHER",
  "SCHOOL_ADMIN",
  "PRINCIPAL",
  "PLATFORM_SUPER_ADMIN",
  "SUPER_ADMIN",
]);

const PLATFORM_ROLES = new Set([
  "PLATFORM_SUPER_ADMIN",
  "SUPER_ADMIN",
  "OPERATIONS",
  "BILLING_MANAGER",
  "SUPPORT_AGENT",
]);

const memoryAttachmentsBySchool = new Map<string, Map<string, CalendarEventAttachmentDTO[]>>();

function shouldUseMemoryAttachments(): boolean {
  return process.env.NODE_ENV === "test" || !process.env.DATABASE_URL;
}

export function canWriteCalendarEvents(role: string): boolean {
  return WRITE_ROLES.has(role.trim().toUpperCase());
}

function assertCanWrite(role: string): void {
  if (!canWriteCalendarEvents(role)) {
    throw new AuthorizationError(
      "Forbidden: Only teachers and school administrators can create or update calendar events. Students, parents, and drivers have read-only access.",
    );
  }
}

function normalizeCategoryKey(
  categoryName: string,
  eventType?: string,
): Exclude<CalendarEventCategoryFilter, "all"> {
  const hay = `${categoryName} ${eventType || ""}`.toLowerCase();
  if (hay.includes("holiday") || hay.includes("vacation") || hay.includes("break")) {
    return "holiday";
  }
  if (hay.includes("exam") || hay.includes("test") || hay.includes("pre-board")) {
    return "examination";
  }
  if (hay.includes("meet") || hay.includes("ptm") || hay.includes("faculty")) {
    return "meeting";
  }
  if (hay.includes("academic") || hay.includes("syllabus") || hay.includes("science")) {
    return "academic";
  }
  return "event";
}

function categoryLabelOf(key: Exclude<CalendarEventCategoryFilter, "all">): string {
  switch (key) {
    case "academic":
      return "Academic";
    case "examination":
      return "Examination";
    case "holiday":
      return "Holiday";
    case "meeting":
      return "Meeting";
    default:
      return "Event";
  }
}

function normalizeStatusKey(status: string): Exclude<CalendarEventStatusFilter, "all"> {
  const upper = status.toUpperCase();
  if (upper === "ONGOING") return "ongoing";
  if (upper === "COMPLETED") return "completed";
  return "upcoming";
}

function statusLabelOf(key: Exclude<CalendarEventStatusFilter, "all">): string {
  switch (key) {
    case "ongoing":
      return "Ongoing";
    case "completed":
      return "Completed";
    default:
      return "Upcoming";
  }
}

function formatDateLabel(isoDate: string): string {
  const d = new Date(`${isoDate.slice(0, 10)}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function formatTime12(hm: string | null | undefined): string {
  if (!hm) return "";
  const m = hm.match(/^(\d{1,2}):(\d{2})/);
  if (!m) return hm;
  const h = Number(m[1]);
  const min = m[2]!;
  const suffix = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, "0")}:${min} ${suffix}`;
}

function extensionOf(fileName: string): string {
  const parts = fileName.split(".");
  return (parts.length > 1 ? parts[parts.length - 1] : "pdf")!.toLowerCase();
}

async function listAttachmentsForSchool(
  schoolId: string,
): Promise<Map<string, CalendarEventAttachmentDTO[]>> {
  if (shouldUseMemoryAttachments()) {
    return memoryAttachmentsBySchool.get(schoolId) ?? new Map();
  }
  const map = new Map<string, CalendarEventAttachmentDTO[]>();
  const rows = await (db as unknown as {
    communicationAttachment: {
      findMany: (args: {
        where: { schoolId: string; scope: string };
        orderBy: { createdAt: "desc" };
      }) => Promise<
        Array<{
          id: string;
          storageProvider: string;
          storageKey: string;
          fileUrl: string | null;
          fileName: string;
          mimeType: string;
          fileSizeBytes: number;
        }>
      >;
    };
  }).communicationAttachment.findMany({
    where: { schoolId, scope: "EVENT" },
    orderBy: { createdAt: "desc" },
  });

  for (const r of rows) {
    // Prefer eventId query param in fileUrl (handles pre-uploaded unlinked files); fallback to key segment
    let eventId: string | null = null;
    if (r.fileUrl) {
      const m = r.fileUrl.match(/[?&]eventId=([^&]+)/);
      if (m?.[1]) eventId = decodeURIComponent(m[1]);
    }
    if (!eventId) {
      const segs = r.storageKey.split("/");
      if (segs[2] && segs[2] !== "unlinked") eventId = segs[2];
    }
    if (!eventId) continue;
    const provider =
      r.storageProvider === "imagekit" ||
      r.storageProvider === "r2" ||
      r.storageProvider === "memory"
        ? r.storageProvider
        : "local";
    const dto: CalendarEventAttachmentDTO = {
      id: r.id,
      fileName: r.fileName,
      mimeType: r.mimeType,
      fileSizeBytes: r.fileSizeBytes,
      sizeKb: Math.max(1, Math.round(r.fileSizeBytes / 1024)),
      extension: extensionOf(r.fileName),
      storageKey: r.storageKey,
      storageProvider: provider,
      previewUrl: buildCalendarEventAssetUrl(r.storageKey, provider, false),
      downloadUrl: buildCalendarEventAssetUrl(r.storageKey, provider, true),
    };
    const arr = map.get(eventId) ?? [];
    arr.push(dto);
    map.set(eventId, arr);
  }
  return map;
}

async function saveEventAttachments(params: {
  schoolId: string;
  eventId: string;
  uploadedByUserId: string;
  attachments: Array<{
    id: string;
    fileName: string;
    mimeType: string;
    fileSizeBytes: number;
    storageKey: string;
    storageProvider: "imagekit" | "r2" | "local" | "memory";
  }>;
}): Promise<void> {
  if (params.attachments.length === 0) return;

  if (shouldUseMemoryAttachments()) {
    const schoolMap = memoryAttachmentsBySchool.get(params.schoolId) ?? new Map();
    const existing = schoolMap.get(params.eventId) ?? [];
    const seenKeys = new Set(existing.map((a: CalendarEventAttachmentDTO) => a.storageKey));
    const additions: CalendarEventAttachmentDTO[] = params.attachments
      .filter((a) => !seenKeys.has(a.storageKey))
      .map((a) => ({
        id: a.id,
        fileName: a.fileName,
        mimeType: a.mimeType,
        fileSizeBytes: a.fileSizeBytes,
        sizeKb: Math.max(1, Math.round(a.fileSizeBytes / 1024)),
        extension: extensionOf(a.fileName),
        storageKey: a.storageKey,
        storageProvider: a.storageProvider,
        previewUrl: buildCalendarEventAssetUrl(a.storageKey, a.storageProvider, false),
        downloadUrl: buildCalendarEventAssetUrl(a.storageKey, a.storageProvider, true),
      }));
    schoolMap.set(params.eventId, [...additions, ...existing]);
    memoryAttachmentsBySchool.set(params.schoolId, schoolMap);
    return;
  }

  const client = (db as unknown as {
    communicationAttachment: {
      findFirst: (args: { where: { schoolId: string; storageKey: string } }) => Promise<{ id: string } | null>;
      create: (args: {
        data: {
          id: string;
          schoolId: string;
          scope: string;
          storageProvider: string;
          storageKey: string;
          fileUrl: string;
          fileName: string;
          mimeType: string;
          fileSizeBytes: number;
          uploadedByUserId: string;
        };
      }) => Promise<unknown>;
    };
  }).communicationAttachment;

  for (const att of params.attachments) {
    const normalizedKey = att.storageKey.replace(/\\/g, "/");
    if (!normalizedKey.startsWith(`${params.schoolId}/calendar-events/`)) {
      continue;
    }
    const existing = await client.findFirst({
      where: { schoolId: params.schoolId, storageKey: normalizedKey },
    });
    if (existing) continue;
    await client.create({
      data: {
        id: /^[0-9a-f-]{36}$/i.test(att.id) ? att.id : randomUUID(),
        schoolId: params.schoolId,
        scope: "EVENT",
        storageProvider: att.storageProvider,
        storageKey: normalizedKey,
        fileUrl: `${buildCalendarEventAssetUrl(normalizedKey, att.storageProvider, false)}&eventId=${encodeURIComponent(params.eventId)}`,
        fileName: att.fileName,
        mimeType: att.mimeType,
        fileSizeBytes: att.fileSizeBytes,
        uploadedByUserId: params.uploadedByUserId,
      },
    });
  }
}

function toDto(
  ev: SchoolEventRecord,
  attachmentsMap: Map<string, CalendarEventAttachmentDTO[]>,
): CalendarEventItemDTO {
  const categoryKey = normalizeCategoryKey(ev.categoryName, ev.eventType);
  const statusKey = normalizeStatusKey(ev.status);
  const startLabel = formatTime12(ev.startTime);
  const endLabel = formatTime12(ev.endTime);
  const timeLabel = ev.isAllDay
    ? "All Day"
    : startLabel && endLabel
      ? `${startLabel} – ${endLabel}`
      : startLabel || "All Day";
  const scopeRaw = ev.classScope?.trim() || "All Classes";
  const sectionsLabel = scopeRaw.toLowerCase().includes("section") ? scopeRaw : "All Sections";

  return {
    id: ev.id,
    title: ev.title,
    description: ev.description || "School calendar event.",
    categoryKey,
    categoryLabel: categoryLabelOf(categoryKey),
    statusKey,
    statusLabel: statusLabelOf(statusKey),
    startDate: ev.startDate.slice(0, 10),
    endDate: ev.endDate.slice(0, 10),
    startTime: ev.startTime ?? null,
    endTime: ev.endTime ?? null,
    isAllDay: ev.isAllDay,
    timeLabel,
    dateLabel: formatDateLabel(ev.startDate),
    venueName: ev.venueName?.trim() || "School Campus",
    organizerName: ev.organizerName?.trim() || "Administration",
    classScope: scopeRaw,
    sectionsLabel,
    academicYear: ev.academicYear || "2026 – 2027",
    attachments: attachmentsMap.get(ev.id) ?? [],
  };
}

export const calendarEventsService = {
  async getWorkspace(
    actor: {
      schoolId: string;
      userId: string;
      role: string;
    },
    query: {
      academicYear?: string;
      search?: string;
      status?: CalendarEventStatusFilter;
      category?: CalendarEventCategoryFilter;
      tab?: string;
      page?: number;
      pageSize?: number;
    },
  ): Promise<CalendarEventsWorkspaceDTO> {
    const asPlatformAdmin = PLATFORM_ROLES.has(actor.role.trim().toUpperCase());
    const [snapshot, attachmentsMap] = await Promise.all([
      schoolEventsRepository.getSnapshot(
        actor.schoolId,
        query.academicYear || undefined,
        { asPlatformAdmin },
      ),
      listAttachmentsForSchool(actor.schoolId),
    ]);

    const dtos = snapshot.events
      .filter((e) => e.status !== "CANCELLED")
      .map((e) => toDto(e, attachmentsMap))
      .sort((a, b) => a.startDate.localeCompare(b.startDate));

    const stats = {
      total: dtos.length,
      upcoming: dtos.filter((e) => e.statusKey === "upcoming").length,
      ongoing: dtos.filter((e) => e.statusKey === "ongoing").length,
      completed: dtos.filter((e) => e.statusKey === "completed").length,
    };

    const upcomingEvents = dtos.filter((e) => e.statusKey === "upcoming").slice(0, 6);

    const statusFilter = query.status ?? "all";
    const categoryFilter = query.category ?? "all";
    const q = (query.search || "").trim().toLowerCase();

    const filtered = dtos.filter((e) => {
      if (statusFilter !== "all" && e.statusKey !== statusFilter) return false;
      if (categoryFilter !== "all" && e.categoryKey !== categoryFilter) return false;
      if (
        q &&
        !`${e.title} ${e.categoryLabel} ${e.organizerName} ${e.venueName} ${e.description}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });

    const pageSize = Math.max(1, Math.min(50, query.pageSize ?? 5));
    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.max(1, Math.min(totalPages, query.page ?? 1));
    const startIdx = (page - 1) * pageSize;

    return {
      canWrite: canWriteCalendarEvents(actor.role),
      role: actor.role,
      academicYear: snapshot.academicYear || query.academicYear || "2026 – 2027",
      storage: calendarEventsStorage.getStorageInfo(),
      stats,
      events: dtos,
      upcomingEvents,
      allFilteredEvents: filtered.slice(startIdx, startIdx + pageSize),
      pagination: {
        page,
        pageSize,
        total,
        totalPages,
      },
    };
  },

  async upsertEvent(
    actor: {
      schoolId: string;
      userId: string;
      userName: string;
      role: string;
      ipAddress?: string;
      userAgent?: string;
    },
    input: {
      id?: string | null;
      academicYear?: string;
      title: string;
      description?: string;
      categoryName: string;
      eventType?: "SCHOOL_EVENT" | "ACTIVITY" | "COMPETITION" | "WORKSHOP" | "CELEBRATION";
      status?: "PLANNED" | "UPCOMING" | "ONGOING" | "COMPLETED" | "CANCELLED";
      startDate: string;
      endDate: string;
      startTime?: string | null;
      endTime?: string | null;
      isAllDay?: boolean;
      venueName?: string;
      organizerName?: string;
      classScope?: string;
      attachments?: Array<{
        id: string;
        fileName: string;
        mimeType: string;
        fileSizeBytes: number;
        storageKey: string;
        storageProvider: "imagekit" | "r2" | "local" | "memory";
      }>;
    },
  ): Promise<CalendarEventItemDTO> {
    assertCanWrite(actor.role);
    const asPlatformAdmin = PLATFORM_ROLES.has(actor.role.trim().toUpperCase());

    if (input.id) {
      const currentSnap = await schoolEventsRepository.getSnapshot(
        actor.schoolId,
        input.academicYear || undefined,
        { asPlatformAdmin },
      );
      const exists = currentSnap.events.some((e) => e.id === input.id);
      if (!exists) {
        throw new NotFoundError("Calendar event not found in your school.");
      }
    }

    const updatedSnap = await schoolEventsRepository.mutate(
      actor.schoolId,
      actor.userId,
      {
        action: "UPSERT_EVENT",
        id: input.id || undefined,
        academicYear: input.academicYear || "2026 – 2027",
        title: input.title,
        description: input.description || null,
        categoryName: input.categoryName,
        eventType: input.eventType ?? "SCHOOL_EVENT",
        status: input.status ?? "UPCOMING",
        startDate: input.startDate,
        endDate: input.endDate,
        startTime: input.isAllDay ? null : (input.startTime ?? null),
        endTime: input.isAllDay ? null : (input.endTime ?? null),
        isAllDay: Boolean(input.isAllDay),
        venueName: input.venueName || null,
        organizerName: input.organizerName || actor.userName,
        classScope: input.classScope || "All Classes",
        audienceRoles: ["ALL"],
        expectedParticipants: 0,
        budgetPaise: 0,
        bannerTheme: "violet",
        isFeatured: false,
        syncToCalendar: true,
      },
      {
        academicYear: input.academicYear || undefined,
        asPlatformAdmin,
      },
    );

    const saved = input.id
      ? updatedSnap.events.find((e) => e.id === input.id)
      : updatedSnap.events.find(
          (e) =>
            e.title === input.title &&
            e.startDate.slice(0, 10) === input.startDate,
        ) ?? updatedSnap.events[0];

    if (!saved) {
      throw new NotFoundError("Unable to locate saved event.");
    }

    if (input.attachments && input.attachments.length > 0) {
      await saveEventAttachments({
        schoolId: actor.schoolId,
        eventId: saved.id,
        uploadedByUserId: actor.userId,
        attachments: input.attachments,
      });
    }

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: input.id ? "CALENDAR_EVENT_UPDATED" : "CALENDAR_EVENT_CREATED",
      entityType: "school_events",
      entityId: saved.id,
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
      details: { title: saved.title, startDate: saved.startDate, role: actor.role },
    });

    const attachmentsMap = await listAttachmentsForSchool(actor.schoolId);
    return toDto(saved, attachmentsMap);
  },
};
