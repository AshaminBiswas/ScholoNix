import "server-only";
import { randomBytes } from "node:crypto";
import { AuthorizationError, NotFoundError } from "@/lib/errors";
import type {
  DutyAssignmentDTO,
  DutyRangeMode,
  DutyRosterWorkspaceDTO,
} from "@/modules/duty-roster/types";
import {
  dutyRosterRepository,
  type DutyAssignmentEntity,
} from "@/server/school/duty-roster-repository";
import {
  buildDutyRosterAssetUrl,
  dutyRosterStorage,
} from "@/server/school/duty-roster-storage";
import { logAuditEvent } from "@/server/security/audit-logger";

const READ_ROLES = new Set([
  "TEACHER",
  "SCHOOL_ADMIN",
  "PRINCIPAL",
  "PLATFORM_SUPER_ADMIN",
  "SUPER_ADMIN",
]);

const MANAGE_ROLES = new Set([
  "SCHOOL_ADMIN",
  "PRINCIPAL",
  "PLATFORM_SUPER_ADMIN",
  "SUPER_ADMIN",
]);

export function canReadDutyRoster(role: string): boolean {
  return READ_ROLES.has(role.trim().toUpperCase());
}

export function canManageDutyRoster(role: string): boolean {
  return MANAGE_ROLES.has(role.trim().toUpperCase());
}

function assertRead(role: string): void {
  if (!canReadDutyRoster(role)) {
    throw new AuthorizationError(
      "Forbidden: Duty roster is restricted to teachers and school administrators.",
    );
  }
}

function assertManage(role: string): void {
  if (!canManageDutyRoster(role)) {
    throw new AuthorizationError(
      "Forbidden: Teachers have read-only access to the duty roster. Only Principal / School Admin can modify duties.",
    );
  }
}

function todayIsoUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

function getMondayOfWeek(iso: string): string {
  const base = /^\d{4}-\d{2}-\d{2}$/.test(iso)
    ? new Date(`${iso}T12:00:00Z`)
    : new Date();
  const day = base.getUTCDay(); // 0=Sun..6=Sat
  const diff = day === 0 ? -6 : 1 - day;
  base.setUTCDate(base.getUTCDate() + diff);
  return base.toISOString().slice(0, 10);
}

function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function formatDayParts(iso: string): { dayShort: string; dateShort: string; fullDate: string } {
  const d = new Date(`${iso}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) {
    return { dayShort: "Day", dateShort: iso, fullDate: iso };
  }
  const dayShort = d.toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" });
  const dateShort = d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    timeZone: "UTC",
  });
  const fullDate = d.toLocaleDateString("en-GB", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  return { dayShort, dateShort, fullDate };
}

function toDto(ent: DutyAssignmentEntity): DutyAssignmentDTO {
  const parts = formatDayParts(ent.dutyDate);
  const hasAtt = Boolean(ent.storageKey && ent.fileName);
  const provider = ent.storageProvider || "local";

  return {
    id: ent.id,
    referenceCode: ent.referenceCode,
    title: ent.title,
    category: ent.category,
    teacherUserId: ent.teacherUserId,
    teacherName: ent.teacherName,
    assignedByName: ent.assignedByName,
    dutyDate: ent.dutyDate,
    dayShort: parts.dayShort,
    dateShort: parts.dateShort,
    fullDate: parts.fullDate,
    startTime: ent.startTime,
    endTime: ent.endTime,
    timeLabel: `${ent.startTime} – ${ent.endTime}`,
    location: ent.location,
    locationDetail: ent.locationDetail || ent.location,
    status: ent.status,
    instructions: ent.instructions || "",
    remarks: ent.remarks || "No additional remarks.",
    attachment: hasAtt
      ? {
          fileName: ent.fileName!,
          mimeType: ent.mimeType || "application/octet-stream",
          fileSizeBytes: ent.fileSizeBytes,
          storageKey: ent.storageKey!,
          storageProvider: provider,
          previewUrl: buildDutyRosterAssetUrl(ent.storageKey!, provider, false),
          downloadUrl: buildDutyRosterAssetUrl(ent.storageKey!, provider, true),
        }
      : null,
  };
}

export const dutyRosterService = {
  async getWorkspace(
    actor: {
      schoolId: string;
      userId: string;
      userName: string;
      role: string;
    },
    query: {
      category?: string;
      teacher?: string;
      status?: string;
      range?: DutyRangeMode;
      weekDate?: string;
      startDate?: string;
      endDate?: string;
      page?: number;
      pageSize?: number;
    },
  ): Promise<DutyRosterWorkspaceDTO> {
    assertRead(actor.role);
    const todayDate = todayIsoUtc();
    const weekStart = getMondayOfWeek(query.weekDate || todayDate);
    const weekEnd = addDays(weekStart, 6);
    const startParts = formatDayParts(weekStart);
    const endParts = formatDayParts(weekEnd);
    const monthPrefix = todayDate.slice(0, 7);

    const raw = await dutyRosterRepository.listBySchool(actor.schoolId);
    const allDtos = raw.map(toDto);

    const teacherLower = actor.userName.trim().toLowerCase();
    const isTeacher = actor.role.trim().toUpperCase() === "TEACHER";
    const mine = isTeacher
      ? allDtos.filter(
          (d) =>
            d.teacherUserId === actor.userId ||
            d.teacherName.trim().toLowerCase() === teacherLower,
        )
      : allDtos;

    const todayDuties = mine.filter((d) => d.dutyDate === todayDate);
    const weeklyDuties = mine.filter((d) => d.dutyDate >= weekStart && d.dutyDate <= weekEnd);

    const monthDuties = mine.filter((d) => d.dutyDate.startsWith(monthPrefix));
    const summary = {
      total: monthDuties.length,
      completed: monthDuties.filter((d) => d.status === "Completed").length,
      upcoming: monthDuties.filter(
        (d) => d.status === "Upcoming" || d.status === "Scheduled" || d.status === "In Progress",
      ).length,
      pending: monthDuties.filter((d) => d.status === "Pending").length,
    };

    const teacherOptions = Array.from(new Set(allDtos.map((d) => d.teacherName))).sort();

    const catFilter = query.category && query.category !== "all" ? query.category : null;
    const teacherFilter = query.teacher && query.teacher !== "all" ? query.teacher : null;
    const statusFilter = query.status && query.status !== "all" ? query.status : null;
    const range = query.range ?? "this-week";

    const filtered = allDtos.filter((d) => {
      if (catFilter && d.category !== catFilter) return false;
      if (teacherFilter && d.teacherName !== teacherFilter) return false;
      if (statusFilter && d.status !== statusFilter) return false;
      if (range === "this-week") {
        if (d.dutyDate < weekStart || d.dutyDate > weekEnd) return false;
      } else if (range === "this-month") {
        if (!d.dutyDate.startsWith(monthPrefix)) return false;
      } else if (range === "custom") {
        if (query.startDate && d.dutyDate < query.startDate) return false;
        if (query.endDate && d.dutyDate > query.endDate) return false;
      }
      return true;
    });

    const pageSize = Math.max(1, Math.min(50, query.pageSize ?? 7));
    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.max(1, Math.min(totalPages, query.page ?? 1));
    const startIdx = (page - 1) * pageSize;

    return {
      canManage: canManageDutyRoster(actor.role),
      storage: dutyRosterStorage.getStorageInfo(),
      week: {
        startDate: weekStart,
        endDate: weekEnd,
        label: `${startParts.dateShort} – ${endParts.dateShort} ${weekEnd.slice(0, 4)}`,
      },
      todayDate,
      todayDuties,
      weeklyDuties,
      summary,
      teacherOptions,
      allDuties: filtered.slice(startIdx, startIdx + pageSize),
      pagination: {
        page,
        pageSize,
        total,
        totalPages,
      },
    };
  },

  async createDuty(
    actor: { schoolId: string; userId: string; userName: string; role: string },
    input: {
      referenceCode?: string;
      title: string;
      category: string;
      teacherUserId?: string | null;
      teacherName: string;
      assignedByName?: string;
      dutyDate: string;
      startTime: string;
      endTime: string;
      location: string;
      locationDetail?: string;
      status?: string;
      instructions?: string;
      remarks?: string;
      storageProvider?: string | null;
      storageKey?: string | null;
      fileName?: string | null;
      mimeType?: string | null;
      fileSizeBytes?: number;
    },
  ): Promise<DutyAssignmentDTO> {
    assertManage(actor.role);
    const ref =
      input.referenceCode?.trim() ||
      `DR-${input.dutyDate.slice(0, 4)}-${randomBytes(2).toString("hex").toUpperCase()}`;

    const created = await dutyRosterRepository.create(actor.schoolId, {
      referenceCode: ref,
      title: input.title,
      category: input.category,
      teacherUserId: input.teacherUserId ?? null,
      teacherName: input.teacherName,
      assignedByName: input.assignedByName || actor.userName,
      dutyDate: input.dutyDate,
      startTime: input.startTime,
      endTime: input.endTime,
      location: input.location,
      locationDetail: input.locationDetail || null,
      status: input.status || "Scheduled",
      instructions: input.instructions || null,
      remarks: input.remarks || null,
      storageProvider: input.storageProvider ?? null,
      storageKey: input.storageKey ?? null,
      fileName: input.fileName ?? null,
      mimeType: input.mimeType ?? null,
      fileSizeBytes: input.fileSizeBytes ?? 0,
      createdByUserId: actor.userId,
    });

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "DUTY_ASSIGNMENT_CREATED",
      entityType: "teacher_duty_assignments",
      entityId: created.id,
      details: { title: created.title, teacherName: created.teacherName, dutyDate: created.dutyDate },
    });

    return toDto(created);
  },

  async updateDuty(
    actor: { schoolId: string; userId: string; role: string },
    id: string,
    patch: Record<string, unknown>,
  ): Promise<DutyAssignmentDTO> {
    assertManage(actor.role);
    const updated = await dutyRosterRepository.update(actor.schoolId, id, patch);
    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "DUTY_ASSIGNMENT_UPDATED",
      entityType: "teacher_duty_assignments",
      entityId: id,
    });
    return toDto(updated);
  },

  async deleteDuty(
    actor: { schoolId: string; userId: string; role: string },
    id: string,
  ): Promise<void> {
    assertManage(actor.role);
    const ok = await dutyRosterRepository.remove(actor.schoolId, id);
    if (!ok) throw new NotFoundError("Duty assignment not found.");
    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "DUTY_ASSIGNMENT_DELETED",
      entityType: "teacher_duty_assignments",
      entityId: id,
    });
  },
};
