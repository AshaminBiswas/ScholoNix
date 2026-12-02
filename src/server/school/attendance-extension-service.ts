/* eslint-disable @typescript-eslint/no-explicit-any */
import "server-only";
import { randomUUID } from "crypto";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import { authRepository } from "@/server/auth/auth-repository";
import { authorize } from "@/server/authorization/permissions";
import { logAuditEvent } from "@/server/security/audit-logger";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { attendanceRepository } from "./attendance-repository";
import { attendanceService, type AttendanceActorContext } from "./attendance-service";
import type {
  AttendanceCorrectionRequestRecord,
  MonthlyAttendanceReportData,
  MonthlyStudentAttendanceRow,
} from "@/modules/attendance/types";
import type {
  CreateCorrectionRequestInput,
  ReviewCorrectionRequestInput,
} from "@/modules/attendance/schemas";

const globalForAttExt = globalThis as unknown as {
  __scholonixAttCorrectionReqs?: Record<string, AttendanceCorrectionRequestRecord[]>;
};

function getMemRequests(schoolId: string): AttendanceCorrectionRequestRecord[] {
  if (!globalForAttExt.__scholonixAttCorrectionReqs) {
    globalForAttExt.__scholonixAttCorrectionReqs = {};
  }
  if (!globalForAttExt.__scholonixAttCorrectionReqs[schoolId]) {
    globalForAttExt.__scholonixAttCorrectionReqs[schoolId] = [];
  }
  return globalForAttExt.__scholonixAttCorrectionReqs[schoolId]!;
}

async function canUseDb(): Promise<boolean> {
  if (process.env.NODE_ENV === "test" || !hasConfiguredDatabaseUrl()) return false;
  return authRepository.canUsePrismaForPlatform();
}

async function loadRequests(schoolId: string): Promise<AttendanceCorrectionRequestRecord[]> {
  if (await canUseDb()) {
    try {
      const rows = await db.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
        const setting = await (tx as any).admissionSetting.findUnique({
          where: { schoolId },
          select: { extendedConfig: true },
        });
        const ext =
          setting?.extendedConfig && typeof setting.extendedConfig === "object"
            ? (setting.extendedConfig as Record<string, unknown>)
            : null;
        return Array.isArray(ext?.attendanceCorrectionRequestsV1)
          ? (ext.attendanceCorrectionRequestsV1 as AttendanceCorrectionRequestRecord[])
          : [];
      });
      return rows;
    } catch {
      return getMemRequests(schoolId);
    }
  }
  return getMemRequests(schoolId);
}

async function saveRequests(
  schoolId: string,
  updater: (prev: AttendanceCorrectionRequestRecord[]) => AttendanceCorrectionRequestRecord[],
): Promise<AttendanceCorrectionRequestRecord[]> {
  if (await canUseDb()) {
    try {
      return await db.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
        const existing = await (tx as any).admissionSetting.findUnique({
          where: { schoolId },
          select: { id: true, extendedConfig: true },
        });
        const ext =
          existing?.extendedConfig && typeof existing.extendedConfig === "object"
            ? { ...(existing.extendedConfig as Record<string, unknown>) }
            : {};
        const prev = Array.isArray(ext.attendanceCorrectionRequestsV1)
          ? (ext.attendanceCorrectionRequestsV1 as AttendanceCorrectionRequestRecord[])
          : [];
        const next = updater([...prev]);
        ext.attendanceCorrectionRequestsV1 = next;

        if (existing) {
          await (tx as any).admissionSetting.update({
            where: { schoolId },
            data: { extendedConfig: ext as any },
          });
        } else {
          await (tx as any).admissionSetting.create({
            data: {
              schoolId,
              currentAcademicYear: "2026 – 2027",
              enabledGrades: ["Class I", "Class II", "Class III", "Class IV", "Class V"],
              extendedConfig: ext as any,
            },
          });
        }
        return next;
      });
    } catch {
      // Fallback only if setting table unavailable
    }
  }
  const next = updater([...getMemRequests(schoolId)]);
  globalForAttExt.__scholonixAttCorrectionReqs![schoolId] = next;
  return next;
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

export const attendanceExtensionService = {
  async listCorrectionRequests(
    actor: AttendanceActorContext,
  ): Promise<AttendanceCorrectionRequestRecord[]> {
    authorize(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "attendance:read",
    );
    return loadRequests(actor.schoolId);
  },

  async submitCorrectionRequest(
    actor: AttendanceActorContext,
    input: CreateCorrectionRequestInput,
  ): Promise<AttendanceCorrectionRequestRecord> {
    authorize(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "attendance:write",
    );

    const session = await attendanceRepository.getSessionWithEntriesById(
      actor.schoolId,
      input.sessionId,
      { asPlatformAdmin: isPlatformRole(actor.role) },
    );
    if (!session) throw new NotFoundError("Attendance Session");

    const entry = session.entries?.find((e) => e.studentId === input.studentId);
    if (!entry) throw new NotFoundError("Student attendance entry in selected session");

    if (entry.status === input.requestedStatus) {
      throw new ValidationError(
        `Student is already marked ${input.requestedStatus} in this session.`,
      );
    }

    const reqRecord: AttendanceCorrectionRequestRecord = {
      id: randomUUID(),
      schoolId: actor.schoolId,
      sessionId: session.id,
      studentId: entry.studentId,
      studentName: entry.studentName,
      className: session.className,
      sectionName: session.sectionName,
      attendanceDate: session.attendanceDate,
      previousStatus: entry.status,
      requestedStatus: input.requestedStatus,
      reason: input.reason.trim(),
      requestedById: actor.userId,
      requestedByName: actor.userName,
      status: "PENDING",
      reviewedByName: null,
      reviewNote: null,
      createdAt: new Date().toISOString(),
      reviewedAt: null,
    };

    await saveRequests(actor.schoolId, (prev) => [reqRecord, ...prev].slice(0, 200));

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "ATTENDANCE_CORRECTION_REQUESTED",
      entityType: "attendance_correction_request",
      entityId: reqRecord.id,
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
      details: {
        sessionId: session.id,
        studentId: entry.studentId,
        from: entry.status,
        to: input.requestedStatus,
      },
    });

    return reqRecord;
  },

  async reviewCorrectionRequest(
    actor: AttendanceActorContext,
    input: ReviewCorrectionRequestInput,
  ): Promise<AttendanceCorrectionRequestRecord> {
    authorize(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "attendance:settings",
    );

    const existingList = await loadRequests(actor.schoolId);
    const target = existingList.find((r) => r.id === input.requestId);
    if (!target) throw new NotFoundError("Attendance Correction Request");
    if (target.status !== "PENDING") {
      throw new ValidationError("This attendance correction request has already been reviewed.");
    }

    if (input.decision === "APPROVED") {
      const session = await attendanceRepository.getSessionWithEntriesById(
        actor.schoolId,
        target.sessionId,
        { asPlatformAdmin: isPlatformRole(actor.role) },
      );
      if (!session || !session.entries) {
        throw new NotFoundError("Original attendance session");
      }

      const updatedEntries = session.entries.map((ent) => ({
        studentId: ent.studentId,
        status: ent.studentId === target.studentId ? target.requestedStatus : ent.status,
        remarks: ent.remarks ?? null,
      }));

      await attendanceService.saveSession(actor, {
        academicYear: session.academicYear,
        attendanceDate: session.attendanceDate,
        mode: session.mode,
        className: session.className,
        sectionName: session.sectionName,
        subjectName: session.subjectName,
        periodLabel: session.periodLabel,
        overrideHoliday: true,
        correctionReason: `Approved Correction Request (${target.requestedByName}): ${target.reason}`,
        entries: updatedEntries,
      });
    }

    const updatedRecord: AttendanceCorrectionRequestRecord = {
      ...target,
      status: input.decision,
      reviewedByName: actor.userName,
      reviewNote: input.reviewNote?.trim() || null,
      reviewedAt: new Date().toISOString(),
    };

    await saveRequests(actor.schoolId, (prev) =>
      prev.map((r) => (r.id === updatedRecord.id ? updatedRecord : r)),
    );

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action:
        input.decision === "APPROVED"
          ? "ATTENDANCE_CORRECTION_APPROVED"
          : "ATTENDANCE_CORRECTION_REJECTED",
      entityType: "attendance_correction_request",
      entityId: updatedRecord.id,
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
      details: { studentId: updatedRecord.studentId, decision: input.decision },
    });

    return updatedRecord;
  },

  async getMonthlyReport(
    actor: AttendanceActorContext,
    params: {
      month: string; // YYYY-MM
      className?: string;
      sectionName?: string;
    },
  ): Promise<MonthlyAttendanceReportData> {
    authorize(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "attendance:read",
    );

    const cleanMonth = /^\d{4}-\d{2}$/.test(params.month)
      ? params.month
      : new Date().toISOString().slice(0, 7);
    const startDateIso = `${cleanMonth}-01`;
    const endDay = new Date(
      Date.UTC(Number(cleanMonth.slice(0, 4)), Number(cleanMonth.slice(5, 7)), 0),
    ).getUTCDate();
    const endDateIso = `${cleanMonth}-${String(endDay).padStart(2, "0")}`;

    const sessions = await attendanceRepository.listSessionsWithEntriesInRange({
      schoolId: actor.schoolId,
      startDateIso,
      endDateIso,
      className: params.className,
      sectionName: params.sectionName,
      asPlatformAdmin: isPlatformRole(actor.role),
    });

    // Aggregate per student (latest roll/name preserved cleanly)
    const studentStats = new Map<string, MonthlyStudentAttendanceRow>();

    for (const sess of sessions) {
      for (const ent of sess.entries ?? []) {
        let row = studentStats.get(ent.studentId);
        if (!row) {
          row = {
            studentId: ent.studentId,
            admissionNumber: ent.admissionNumber,
            studentName: ent.studentName,
            rollNumber: ent.rollNumber,
            presentCount: 0,
            absentCount: 0,
            lateCount: 0,
            leaveCount: 0,
            halfDayCount: 0,
            excusedCount: 0,
            totalMarkedDays: 0,
            attendancePct: 0,
          };
          studentStats.set(ent.studentId, row);
        }

        if (ent.status === "PRESENT") row.presentCount += 1;
        else if (ent.status === "ABSENT") row.absentCount += 1;
        else if (ent.status === "LATE") row.lateCount += 1;
        else if (ent.status === "LEAVE") row.leaveCount += 1;
        else if (ent.status === "HALF_DAY") row.halfDayCount += 1;
        else if (ent.status === "EXCUSED") row.excusedCount += 1;

        if (ent.status !== "HOLIDAY") {
          row.totalMarkedDays += 1;
        }
      }
    }

    const rows: MonthlyStudentAttendanceRow[] = [];
    let totalAttendedPoints = 0;
    let totalMarkedSum = 0;

    for (const row of studentStats.values()) {
      const attendedPoints =
        row.presentCount + row.lateCount + row.excusedCount + row.halfDayCount * 0.5;
      row.attendancePct =
        row.totalMarkedDays > 0
          ? Math.round((attendedPoints / row.totalMarkedDays) * 1000) / 10
          : 0;
      totalAttendedPoints += attendedPoints;
      totalMarkedSum += row.totalMarkedDays;
      rows.push(row);
    }

    rows.sort((a, b) => a.studentName.localeCompare(b.studentName));

    const overallPresentPct =
      totalMarkedSum > 0 ? Math.round((totalAttendedPoints / totalMarkedSum) * 1000) / 10 : 0;

    return {
      month: cleanMonth,
      className: params.className || "ALL",
      sectionName: params.sectionName || "ALL",
      sessionsCount: sessions.length,
      overallPresentPct,
      rows,
    };
  },

  buildMonthlyCsv(report: MonthlyAttendanceReportData): string {
    const esc = (v: string | number | null) => {
      const s = String(v ?? "");
      return s.includes(",") || s.includes('"') ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const headers = [
      "Month",
      "Class",
      "Section",
      "Admission No",
      "Student Name",
      "Roll No",
      "Present",
      "Late",
      "Half Day",
      "Leave",
      "Absent",
      "Excused",
      "Total Marked",
      "Attendance %",
    ];
    const lines = [headers.join(",")];
    for (const r of report.rows) {
      lines.push(
        [
          esc(report.month),
          esc(report.className),
          esc(report.sectionName),
          esc(r.admissionNumber),
          esc(r.studentName),
          esc(r.rollNumber || ""),
          r.presentCount,
          r.lateCount,
          r.halfDayCount,
          r.leaveCount,
          r.absentCount,
          r.excusedCount,
          r.totalMarkedDays,
          `${r.attendancePct}%`,
        ].join(","),
      );
    }
    return lines.join("\n");
  },
};
