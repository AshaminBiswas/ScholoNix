import "server-only";
import { authorize } from "@/server/authorization/permissions";
import { logAuditEvent } from "@/server/security/audit-logger";
import { logger } from "@/lib/logger";
import { computeAttendanceAnalytics } from "@/modules/attendance/calendar-utils";
import type {
  AttendanceAnalytics,
  AttendanceSessionRecord,
  AttendanceSettingRecord,
  AttendanceWorkspaceSnapshot,
  SchoolCalendarEventRecord,
} from "@/modules/attendance/types";
import type {
  CreateCalendarEventInput,
  SaveAttendanceSessionInput,
  UpdateAttendanceSettingInput,
} from "@/modules/attendance/schemas";
import { attendanceRepository } from "./attendance-repository";

export interface AttendanceActorContext {
  userId: string;
  userName: string;
  role: string;
  schoolId: string;
  schoolSlug: string;
  schoolName: string;
  ipAddress?: string;
  userAgent?: string;
}

function isPlatformRole(role: string): boolean {
  return (
    role === "PLATFORM_SUPER_ADMIN" ||
    role === "SUPER_ADMIN" ||
    role === "OPERATIONS" ||
    role === "BILLING_MANAGER" ||
    role === "SUPPORT_AGENT"
  );
}

export const attendanceService = {
  async getWorkspace(
    actor: AttendanceActorContext,
    selectedDate?: string,
    rosterScope?: { className?: string; sectionName?: string },
  ): Promise<{
    snapshot: AttendanceWorkspaceSnapshot;
    analytics: AttendanceAnalytics;
  }> {
    authorize(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "attendance:read",
    );

    const snapshot = await attendanceRepository.getSnapshot({
      schoolId: actor.schoolId,
      actorUserId: actor.userId,
      actorRole: actor.role,
      selectedDate,
      className: rosterScope?.className,
      sectionName: rosterScope?.sectionName,
      asPlatformAdmin: isPlatformRole(actor.role),
    });

    const analytics = computeAttendanceAnalytics(snapshot);

    logger.info(
      {
        schoolId: actor.schoolId,
        actorId: actor.userId,
        selectedDate: snapshot.selectedDate,
        sessionsCount: snapshot.sessionsOnDate.length,
      },
      "Attendance & calendar workspace loaded",
    );

    return { snapshot, analytics };
  },

  async saveSession(
    actor: AttendanceActorContext,
    input: SaveAttendanceSessionInput,
  ): Promise<{ session: AttendanceSessionRecord; correctionsLogged: number }> {
    authorize(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "attendance:write",
    );

    const result = await attendanceRepository.saveAttendanceSession({
      schoolId: actor.schoolId,
      actorUserId: actor.userId,
      actorName: actor.userName,
      actorRole: actor.role,
      input,
      asPlatformAdmin: isPlatformRole(actor.role),
    });

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action:
        result.correctionsLogged > 0
          ? "ATTENDANCE_SESSION_CORRECTED"
          : "ATTENDANCE_SESSION_MARKED",
      entityType: "attendance_sessions",
      entityId: result.session.id,
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
      details: {
        mode: result.session.mode,
        date: result.session.attendanceDate,
        className: result.session.className,
        sectionName: result.session.sectionName,
        subjectName: result.session.subjectName,
        totalStudents: result.session.totalStudents,
        correctionsLogged: result.correctionsLogged,
      },
    });

    return result;
  },

  async updateSettings(
    actor: AttendanceActorContext,
    input: UpdateAttendanceSettingInput,
  ): Promise<AttendanceSettingRecord> {
    authorize(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "attendance:settings",
    );

    const setting = await attendanceRepository.updateSettings(actor.schoolId, input, {
      asPlatformAdmin: isPlatformRole(actor.role),
    });

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "ATTENDANCE_SETTINGS_UPDATED",
      entityType: "attendance_settings",
      entityId: setting.id,
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
      details: {
        attendanceMode: setting.attendanceMode,
        allowTeacherAllClasses: setting.allowTeacherAllClasses,
        requireReasonOnEdit: setting.requireReasonOnEdit,
      },
    });

    return setting;
  },

  async createCalendarEvent(
    actor: AttendanceActorContext,
    input: CreateCalendarEventInput,
  ): Promise<SchoolCalendarEventRecord> {
    authorize(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "attendance:calendar:write",
    );

    const event = await attendanceRepository.createCalendarEvent({
      schoolId: actor.schoolId,
      schoolName: actor.schoolName,
      actorUserId: actor.userId,
      input,
      asPlatformAdmin: isPlatformRole(actor.role),
    });

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "SCHOOL_CALENDAR_EVENT_CREATED",
      entityType: "school_calendar_events",
      entityId: event.id,
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
      details: { title: event.title, eventType: event.eventType, startDate: event.startDate },
    });

    return event;
  },

  async deleteCalendarEvent(
    actor: AttendanceActorContext,
    eventId: string,
  ): Promise<void> {
    authorize(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "attendance:calendar:write",
    );

    await attendanceRepository.deleteCalendarEvent(actor.schoolId, eventId, {
      asPlatformAdmin: isPlatformRole(actor.role),
    });

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "SCHOOL_CALENDAR_EVENT_DELETED",
      entityType: "school_calendar_events",
      entityId: eventId,
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
    });
  },
};
