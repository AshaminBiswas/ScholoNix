/* eslint-disable @typescript-eslint/no-explicit-any */
import "server-only";
import { randomUUID } from "crypto";
import type { Prisma } from "@prisma/client";
import { AuthorizationError, ValidationError } from "@/lib/errors";
import { tenantCache } from "@/server/integrations/redis";
import type {
  AttendanceCorrectionRecord,
  AttendanceEntryRecord,
  AttendanceSessionMode,
  AttendanceSessionRecord,
  AttendanceSettingRecord,
  StudentMarkStatus,
  TeacherAssignedSlot,
} from "@/modules/attendance/types";
import type {
  StudentAttendanceItem,
  StudentClassSessionAttendanceItem,
  UnifiedAttendanceStatus,
} from "@/modules/students/dossier-types";

export const DOSSIER_CACHE_PREFIX = "students:dossier:v1:";
const ATT_TODAY_CACHE_KEY = "attendance:snap:v1:today";

export interface MergedClassSectionSource {
  name: string;
  sections: Array<{ name: string; classTeacherName?: string | null }>;
}

/**
 * Shared test/memory store view so Attendance Sessions and Student 360 Dossiers
 * remain bidirectionally synchronized even when running against ephemeral test stores.
 */
interface SharedGlobalMemoryView {
  __scholonixAttMemoryStore?: Record<
    string,
    {
      academicYear: string;
      setting: AttendanceSettingRecord;
      classes: Array<{
        name: string;
        sections: string[];
        subjects: string[];
        classTeacherBySection?: Record<string, string>;
      }>;
      students: Array<{
        id: string;
        admissionNumber: string;
        studentName: string;
        currentGrade: string;
        currentSection: string;
        rollNumber: string | null;
      }>;
      teacherSlotsByUserId: Record<
        string,
        { teacherName: string; teacherProfileId: string; slots: TeacherAssignedSlot[] }
      >;
      sessions: Record<string, AttendanceSessionRecord>;
      corrections: AttendanceCorrectionRecord[];
      calendarEvents: Record<
        string,
        {
          id: string;
          eventType: string;
          title: string;
          startDate: string;
          endDate: string;
        }
      >;
    }
  >;
  __scholonixDossierMemory?: Record<
    string,
    {
      attendance: Record<string, StudentAttendanceItem[]>;
    }
  >;
  __scholonixTeacherMemoryStore?: Record<
    string,
    {
      teachers: Record<
        string,
        {
          id: string;
          userId: string | null;
          email?: string | null;
          phone?: string | null;
          fullName: string;
          status: string;
          allocations: TeacherAssignedSlot[];
        }
      >;
    }
  >;
}

function getSharedMemory(): SharedGlobalMemoryView {
  return globalThis as unknown as SharedGlobalMemoryView;
}

export function normalizeSlotText(val: string | null | undefined): string {
  return String(val ?? "")
    .trim()
    .toLowerCase();
}

export function recomputeSessionCounts(entries: ReadonlyArray<{ status: string }>): {
  totalStudents: number;
  presentCount: number;
  absentCount: number;
  lateCount: number;
  leaveCount: number;
} {
  return {
    totalStudents: entries.length,
    presentCount: entries.filter((e) => e.status === "PRESENT" || e.status === "HALF_DAY").length,
    absentCount: entries.filter((e) => e.status === "ABSENT").length,
    lateCount: entries.filter((e) => e.status === "LATE").length,
    leaveCount: entries.filter((e) => e.status === "LEAVE" || e.status === "EXCUSED").length,
  };
}

/**
 * Combines allocations from TeacherProfile.assignedClassesJson with any homeroom
 * assignments stored on AcademicSection.classTeacherName so both assignment paths stay aligned.
 */
export function resolveMergedTeacherSlots(params: {
  assignedClassesJson: unknown;
  teacherFullName?: string | null;
  classesWithSections?: MergedClassSectionSource[];
}): TeacherAssignedSlot[] {
  const baseSlots: TeacherAssignedSlot[] = Array.isArray(params.assignedClassesJson)
    ? params.assignedClassesJson.map((raw: any) => ({
        className: String(raw.className ?? ""),
        sectionName: String(raw.sectionName ?? "A"),
        subjectName: String(raw.subjectName ?? "DAY_START"),
        isClassTeacher: Boolean(raw.isClassTeacher),
        weeklyPeriods: Number(raw.weeklyPeriods ?? 5),
      }))
    : [];

  if (params.teacherFullName && Array.isArray(params.classesWithSections)) {
    const normTeacher = normalizeSlotText(params.teacherFullName);
    for (const cls of params.classesWithSections) {
      for (const sec of cls.sections) {
        if (
          sec.classTeacherName &&
          normalizeSlotText(sec.classTeacherName) === normTeacher &&
          !baseSlots.some(
            (s) =>
              normalizeSlotText(s.className) === normalizeSlotText(cls.name) &&
              normalizeSlotText(s.sectionName) === normalizeSlotText(sec.name) &&
              s.isClassTeacher,
          )
        ) {
          baseSlots.push({
            className: cls.name,
            sectionName: sec.name,
            subjectName: "DAY_START",
            isClassTeacher: true,
            weeklyPeriods: 5,
          });
        }
      }
    }
  }

  return baseSlots;
}

export function verifyTeacherClassAttendanceScope(params: {
  actorRole: string;
  allowTeacherAllClasses: boolean;
  assignedSlots: TeacherAssignedSlot[];
  mode: AttendanceSessionMode;
  className: string;
  sectionName: string;
  subjectName: string;
}): void {
  const {
    actorRole,
    allowTeacherAllClasses,
    assignedSlots,
    mode,
    className,
    sectionName,
    subjectName,
  } = params;

  if (actorRole !== "TEACHER" || allowTeacherAllClasses) {
    return;
  }

  const normClass = normalizeSlotText(className);
  const normSec = normalizeSlotText(sectionName);
  const normSub = normalizeSlotText(subjectName);

  const matchingClassSlots = assignedSlots.filter(
    (s) =>
      normalizeSlotText(s.className) === normClass &&
      normalizeSlotText(s.sectionName) === normSec,
  );

  if (matchingClassSlots.length === 0) {
    throw new AuthorizationError(
      `Teacher is not assigned to ${className} - Section ${sectionName}.`,
    );
  }

  if (mode === "EVERY_CLASS") {
    const matchesSubject = matchingClassSlots.some(
      (s) => normalizeSlotText(s.subjectName) === normSub || s.isClassTeacher,
    );
    if (!matchesSubject) {
      throw new AuthorizationError(
        `Teacher is not assigned to subject '${subjectName}' in ${className} - ${sectionName}.`,
      );
    }
  }
}

export function canTeacherAccessClassSection(params: {
  actorRole: string;
  allowTeacherAllClasses: boolean;
  assignedSlots: TeacherAssignedSlot[];
  className: string;
  sectionName: string;
}): boolean {
  try {
    verifyTeacherClassAttendanceScope({
      actorRole: params.actorRole,
      allowTeacherAllClasses: params.allowTeacherAllClasses,
      assignedSlots: params.assignedSlots,
      mode: "DAILY_START",
      className: params.className,
      sectionName: params.sectionName,
      subjectName: "DAY_START",
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Resolves combined memory slots for a teacher user across attendance test seeds
 * and TeacherRepository allocations.
 */
export function resolveMemoryTeacherSlots(
  schoolId: string,
  userId: string,
  userEmail?: string | null,
  userPhone?: string | null,
): { teacherName: string | null; teacherProfileId: string | null; slots: TeacherAssignedSlot[] } {
  const shared = getSharedMemory();
  const attMem = shared.__scholonixAttMemoryStore?.[schoolId];
  const fromAtt = attMem?.teacherSlotsByUserId?.[userId];

  const slots: TeacherAssignedSlot[] = fromAtt?.slots ? [...fromAtt.slots] : [];
  let teacherName: string | null = fromAtt?.teacherName ?? null;
  let teacherProfileId: string | null = fromAtt?.teacherProfileId ?? null;

  const normEmail = (userEmail ?? "").trim().toLowerCase();
  const normPhone = (userPhone ?? "").trim();

  const teacherMem = shared.__scholonixTeacherMemoryStore?.[schoolId];
  if (teacherMem) {
    const matchedTeacher = Object.values(teacherMem.teachers).find(
      (t) =>
        t.status === "ACTIVE" &&
        (t.userId === userId ||
          (normEmail && t.email && t.email.trim().toLowerCase() === normEmail) ||
          (normPhone && t.phone && t.phone.trim() === normPhone)),
    );
    if (matchedTeacher) {
      teacherName = teacherName ?? matchedTeacher.fullName;
      teacherProfileId = teacherProfileId ?? matchedTeacher.id;
      for (const alloc of matchedTeacher.allocations ?? []) {
        const exists = slots.some(
          (s) =>
            normalizeSlotText(s.className) === normalizeSlotText(alloc.className) &&
            normalizeSlotText(s.sectionName) === normalizeSlotText(alloc.sectionName) &&
            normalizeSlotText(s.subjectName) === normalizeSlotText(alloc.subjectName) &&
            s.isClassTeacher === alloc.isClassTeacher,
        );
        if (!exists) slots.push(alloc);
      }
    }
  }

  return { teacherName, teacherProfileId, slots };
}

export function resolveMemorySectionClassTeacher(
  schoolId: string,
  className: string,
  sectionName: string,
): string | null {
  const shared = getSharedMemory();
  const normClass = normalizeSlotText(className);
  const normSec = normalizeSlotText(sectionName);

  const attMem = shared.__scholonixAttMemoryStore?.[schoolId];
  if (attMem) {
    const cls = attMem.classes.find((c) => normalizeSlotText(c.name) === normClass);
    const fromCls = cls?.classTeacherBySection?.[sectionName];
    if (fromCls) return fromCls;

    for (const tInfo of Object.values(attMem.teacherSlotsByUserId)) {
      if (
        tInfo.slots.some(
          (s) =>
            s.isClassTeacher &&
            normalizeSlotText(s.className) === normClass &&
            normalizeSlotText(s.sectionName) === normSec,
        )
      ) {
        return tInfo.teacherName;
      }
    }
  }

  const teacherMem = shared.__scholonixTeacherMemoryStore?.[schoolId];
  if (teacherMem) {
    for (const t of Object.values(teacherMem.teachers)) {
      if (
        t.status === "ACTIVE" &&
        t.allocations.some(
          (a) =>
            a.isClassTeacher &&
            normalizeSlotText(a.className) === normClass &&
            normalizeSlotText(a.sectionName) === normSec,
        )
      ) {
        return t.fullName;
      }
    }
  }

  return null;
}

/**
 * Syncs saved AttendanceSession entries into Student 360 in-memory dossier attendance.
 */
export function syncSessionEntriesToDossierMemory(params: {
  schoolId: string;
  session: AttendanceSessionRecord;
  policyMode: string;
}): void {
  const shared = getSharedMemory();
  if (!shared.__scholonixDossierMemory) {
    shared.__scholonixDossierMemory = {};
  }
  const dossierBag = (shared.__scholonixDossierMemory[params.schoolId] ??= {
    attendance: {},
  });
  dossierBag.attendance ??= {};
  const attBag = dossierBag.attendance;
  const { session, policyMode } = params;

  for (const ent of session.entries ?? []) {
    const list = attBag[ent.studentId] ?? [];
    const idx = list.findIndex((r) => r.attendanceDate === session.attendanceDate);
    const existing = idx >= 0 ? list[idx] : undefined;

    const shouldUpsertDaily =
      session.mode === "DAILY_START" ||
      policyMode === "EVERY_CLASS" ||
      !existing;

    if (!shouldUpsertDaily) continue;

    const nextItem: StudentAttendanceItem = {
      id: existing?.id ?? randomUUID(),
      schoolId: params.schoolId,
      studentId: ent.studentId,
      academicYear: session.academicYear,
      attendanceDate: session.attendanceDate,
      status: ent.status as UnifiedAttendanceStatus,
      remarks: ent.remarks ?? null,
      markedByName: ent.markedByName,
      sourceMode: session.mode,
      sessionId: session.id,
    };

    if (idx >= 0) list[idx] = nextItem;
    else list.unshift(nextItem);
    attBag[ent.studentId] = list;
  }
}

/**
 * Reads period/session-level attendance entries + merged daily roll call for a student
 * from the in-memory AttendanceSession store.
 */
export function getMemoryStudentLinkedAttendance(params: {
  schoolId: string;
  studentId: string;
  existingDailyRecords: StudentAttendanceItem[];
}): {
  attendanceRecords: StudentAttendanceItem[];
  sessionEntries: StudentClassSessionAttendanceItem[];
} {
  const shared = getSharedMemory();
  const attMem = shared.__scholonixAttMemoryStore?.[params.schoolId];
  const sessionEntries: StudentClassSessionAttendanceItem[] = [];
  const mergedByDate = new Map<string, StudentAttendanceItem>();

  for (const r of params.existingDailyRecords) {
    mergedByDate.set(r.attendanceDate, r);
  }

  if (attMem) {
    for (const sess of Object.values(attMem.sessions)) {
      const entry = (sess.entries ?? []).find((e) => e.studentId === params.studentId);
      if (!entry) continue;

      sessionEntries.push({
        id: entry.id,
        sessionId: sess.id,
        attendanceDate: sess.attendanceDate,
        mode: sess.mode,
        className: sess.className,
        sectionName: sess.sectionName,
        subjectName: sess.subjectName,
        periodLabel: sess.periodLabel,
        status: entry.status as UnifiedAttendanceStatus,
        remarks: entry.remarks ?? null,
        teacherName: sess.teacherName ?? null,
        markedByName: entry.markedByName,
      });

      if (sess.mode === "DAILY_START" && !mergedByDate.has(sess.attendanceDate)) {
        mergedByDate.set(sess.attendanceDate, {
          id: entry.id,
          schoolId: params.schoolId,
          studentId: params.studentId,
          academicYear: sess.academicYear,
          attendanceDate: sess.attendanceDate,
          status: entry.status as UnifiedAttendanceStatus,
          remarks: entry.remarks ?? null,
          markedByName: entry.markedByName,
          sourceMode: "DAILY_START",
          sessionId: sess.id,
        });
      }
    }
  }

  sessionEntries.sort((a, b) => b.attendanceDate.localeCompare(a.attendanceDate));
  const attendanceRecords = Array.from(mergedByDate.values()).sort((a, b) =>
    b.attendanceDate.localeCompare(a.attendanceDate),
  );

  return { attendanceRecords, sessionEntries };
}

/**
 * Validates and links a single-student MARK_ATTENDANCE mutation inside test memory
 * into the school's DAILY_START AttendanceSession and AttendanceCorrectionLog.
 */
export function syncMemoryStudentDossierMarkToSession(params: {
  schoolId: string;
  actorUserId: string;
  actorName: string;
  actorRole: string;
  student: {
    id: string;
    studentName: string;
    admissionNumber: string;
    currentRollNumber?: string | null;
    currentGrade: string;
    currentSection: string;
  };
  input: {
    academicYear: string;
    attendanceDate: string;
    status: UnifiedAttendanceStatus;
    remarks?: string | null;
    correctionReason?: string | null;
    overrideHoliday?: boolean;
  };
}): void {
  const shared = getSharedMemory();
  const attMem = shared.__scholonixAttMemoryStore?.[params.schoolId];
  const { slots, teacherName, teacherProfileId } = resolveMemoryTeacherSlots(
    params.schoolId,
    params.actorUserId,
  );

  verifyTeacherClassAttendanceScope({
    actorRole: params.actorRole,
    allowTeacherAllClasses: attMem?.setting?.allowTeacherAllClasses ?? false,
    assignedSlots: slots,
    mode: "DAILY_START",
    className: params.student.currentGrade,
    sectionName: params.student.currentSection,
    subjectName: "DAY_START",
  });

  if (!attMem) return;

  const holiday = Object.values(attMem.calendarEvents).find(
    (ev) =>
      ev.eventType === "HOLIDAY" &&
      ev.startDate <= params.input.attendanceDate &&
      ev.endDate >= params.input.attendanceDate,
  );
  if (holiday && !params.input.overrideHoliday && params.input.status !== "HOLIDAY") {
    throw new ValidationError(
      `Date ${params.input.attendanceDate} is a holiday (${holiday.title}). Enable override to mark attendance.`,
    );
  }

  const academicYear = params.input.academicYear || attMem.academicYear;
  const className = params.student.currentGrade;
  const sectionName = params.student.currentSection || "A";
  const matchKey = `${academicYear}|${params.input.attendanceDate}|${className}|${sectionName}|DAY_START|DAY`;
  const existingSess = Object.values(attMem.sessions).find(
    (s) =>
      `${s.academicYear}|${s.attendanceDate}|${s.className}|${s.sectionName}|${s.subjectName}|${s.periodLabel}` ===
      matchKey,
  );

  const sessionId = existingSess?.id ?? randomUUID();
  const existingEntries = existingSess?.entries ? [...existingSess.entries] : [];
  const prevIdx = existingEntries.findIndex((e) => e.studentId === params.student.id);
  const prevEntry = prevIdx >= 0 ? existingEntries[prevIdx] : undefined;

  if (prevEntry && prevEntry.status !== params.input.status) {
    if (attMem.setting.requireReasonOnEdit && !params.input.correctionReason?.trim()) {
      throw new ValidationError(
        "A correction reason is required when modifying submitted attendance.",
      );
    }
    attMem.corrections.unshift({
      id: randomUUID(),
      schoolId: params.schoolId,
      sessionId,
      studentId: params.student.id,
      studentName: params.student.studentName,
      attendanceDate: params.input.attendanceDate,
      previousStatus: prevEntry.status,
      newStatus: params.input.status as StudentMarkStatus,
      reason: params.input.correctionReason?.trim() || "Updated via student attendance tab",
      correctedByName: params.actorName,
      createdAt: new Date().toISOString(),
    });
  }

  const nextEntry: AttendanceEntryRecord = {
    id: prevEntry?.id ?? randomUUID(),
    schoolId: params.schoolId,
    sessionId,
    studentId: params.student.id,
    studentName: params.student.studentName,
    admissionNumber: params.student.admissionNumber,
    rollNumber: params.student.currentRollNumber ?? null,
    status: params.input.status as StudentMarkStatus,
    remarks: params.input.remarks?.trim() || null,
    markedByName: params.actorName,
  };

  if (prevIdx >= 0) existingEntries[prevIdx] = nextEntry;
  else existingEntries.push(nextEntry);

  const counts = recomputeSessionCounts(existingEntries);

  attMem.sessions[sessionId] = {
    id: sessionId,
    schoolId: params.schoolId,
    academicYear,
    attendanceDate: params.input.attendanceDate,
    mode: "DAILY_START",
    className,
    sectionName,
    subjectName: "DAY_START",
    periodLabel: "DAY",
    teacherProfileId: existingSess?.teacherProfileId ?? teacherProfileId,
    teacherName: existingSess?.teacherName ?? teacherName ?? params.actorName,
    markedByName: params.actorName,
    ...counts,
    status: existingSess?.status ?? "SUBMITTED",
    updatedAt: new Date().toISOString(),
    entries: existingEntries,
  };
}

/**
 * Inside a tenant Prisma transaction, validates Class Teacher access, policy rules,
 * and syncs a single student's MARK_ATTENDANCE mutation with the class DAILY_START
 * AttendanceSession, AttendanceEntry, and AttendanceCorrectionLog.
 */
export async function syncStudentDossierMarkToSessionTx(params: {
  tx: Prisma.TransactionClient;
  schoolId: string;
  actorUserId: string;
  actorName: string;
  actorRole: string;
  student: {
    id: string;
    studentName: string;
    admissionNumber: string;
    currentRollNumber?: string | null;
    currentGrade: string;
    currentSection: string;
  };
  input: {
    academicYear: string;
    attendanceDate: string;
    status: UnifiedAttendanceStatus;
    remarks?: string | null;
    correctionReason?: string | null;
    overrideHoliday?: boolean;
  };
}): Promise<void> {
  const { tx, schoolId, student, input } = params;

  const capRows = (await tx.$queryRaw`
    SELECT to_regclass('public.attendance_sessions') IS NOT NULL AS ready
  `) as Array<{ ready: boolean }>;
  const hasAttTables = Boolean(capRows[0]?.ready);
  if (!hasAttTables) {
    if (params.actorRole === "TEACHER") {
      throw new AuthorizationError(
        `Teacher is not assigned to ${student.currentGrade} - Section ${student.currentSection}.`,
      );
    }
    return;
  }

  let setting = await tx.attendanceSetting.findUnique({ where: { schoolId } });
  if (!setting) {
    setting = await tx.attendanceSetting.create({ data: { schoolId } });
  }

  const [teacherRow, academicClasses] = await Promise.all([
    params.actorRole === "TEACHER"
      ? tx.teacherProfile.findFirst({
          where: { schoolId, userId: params.actorUserId, status: "ACTIVE" },
          select: { id: true, fullName: true, assignedClassesJson: true },
        })
      : Promise.resolve(null),
    params.actorRole === "TEACHER"
      ? tx.academicClass.findMany({
          where: { schoolId, status: "ACTIVE" },
          select: {
            name: true,
            sections: { where: { status: "ACTIVE" }, select: { name: true, classTeacherName: true } },
          },
        })
      : Promise.resolve([]),
  ]);

  const slots = resolveMergedTeacherSlots({
    assignedClassesJson: teacherRow?.assignedClassesJson,
    teacherFullName: teacherRow?.fullName,
    classesWithSections: academicClasses,
  });

  verifyTeacherClassAttendanceScope({
    actorRole: params.actorRole,
    allowTeacherAllClasses: setting.allowTeacherAllClasses,
    assignedSlots: slots,
    mode: "DAILY_START",
    className: student.currentGrade,
    sectionName: student.currentSection,
    subjectName: "DAY_START",
  });

  const dateObj = new Date(`${input.attendanceDate}T00:00:00.000Z`);
  const holiday = await tx.schoolCalendarEvent.findFirst({
    where: {
      schoolId,
      eventType: "HOLIDAY",
      startDate: { lte: dateObj },
      endDate: { gte: dateObj },
    },
  });
  if (holiday && !input.overrideHoliday && input.status !== "HOLIDAY") {
    throw new ValidationError(
      `Date ${input.attendanceDate} is a holiday (${holiday.title}). Enable holiday override to mark attendance.`,
    );
  }

  const className = student.currentGrade.trim();
  const sectionName = (student.currentSection || "A").trim();
  const currentSession = await tx.academicSession.findFirst({
    where: { schoolId, isCurrent: true },
    select: { name: true },
  });
  const academicYear = input.academicYear || currentSession?.name || "2026-2027";

  let sessRow = await tx.attendanceSession.findUnique({
    where: {
      schoolId_academicYear_attendanceDate_className_sectionName_subjectName_periodLabel: {
        schoolId,
        academicYear,
        attendanceDate: dateObj,
        className,
        sectionName,
        subjectName: "DAY_START",
        periodLabel: "DAY",
      },
    },
    include: { entries: true },
  });

  if (!sessRow) {
    sessRow = await tx.attendanceSession.create({
      data: {
        schoolId,
        academicYear,
        attendanceDate: dateObj,
        mode: "DAILY_START",
        className,
        sectionName,
        subjectName: "DAY_START",
        periodLabel: "DAY",
        teacherProfileId: teacherRow?.id ?? null,
        teacherName: teacherRow?.fullName ?? params.actorName,
        markedById: params.actorUserId,
        markedByName: params.actorName,
        totalStudents: 0,
        presentCount: 0,
        absentCount: 0,
        lateCount: 0,
        leaveCount: 0,
        status: "SUBMITTED",
      },
      include: { entries: true },
    });
  }

  const prevEntry = sessRow.entries.find((e) => e.studentId === student.id);
  if (prevEntry && prevEntry.status !== input.status) {
    if (setting.requireReasonOnEdit && !input.correctionReason?.trim()) {
      throw new ValidationError(
        "A correction reason is required when modifying submitted attendance.",
      );
    }
  }

  const upsertedEntry = await tx.attendanceEntry.upsert({
    where: {
      schoolId_sessionId_studentId: {
        schoolId,
        sessionId: sessRow.id,
        studentId: student.id,
      },
    },
    create: {
      schoolId,
      sessionId: sessRow.id,
      studentId: student.id,
      studentName: student.studentName,
      admissionNumber: student.admissionNumber,
      rollNumber: student.currentRollNumber ?? null,
      status: input.status,
      remarks: input.remarks?.trim() || null,
      markedByName: params.actorName,
    },
    update: {
      status: input.status,
      remarks: input.remarks?.trim() || null,
      markedByName: params.actorName,
    },
  });

  if (prevEntry && prevEntry.status !== input.status) {
    await tx.attendanceCorrectionLog.create({
      data: {
        schoolId,
        sessionId: sessRow.id,
        entryId: upsertedEntry.id,
        studentId: student.id,
        studentName: student.studentName,
        attendanceDate: dateObj,
        previousStatus: prevEntry.status,
        newStatus: input.status,
        reason: input.correctionReason?.trim() || "Updated via student attendance tab",
        correctedById: params.actorUserId,
        correctedByName: params.actorName,
      },
    });
  }

  const allEntries = await tx.attendanceEntry.findMany({
    where: { schoolId, sessionId: sessRow.id },
    select: { status: true },
  });
  const counts = recomputeSessionCounts(allEntries);

  await tx.attendanceSession.update({
    where: { id: sessRow.id },
    data: {
      markedById: params.actorUserId,
      markedByName: params.actorName,
      ...counts,
    },
  });
}

export async function invalidateLinkedAttendanceCaches(
  schoolId: string,
  studentIds: string[],
): Promise<void> {
  const uniqueIds = Array.from(new Set(studentIds));
  await Promise.all([
    tenantCache.bumpVersion(schoolId, "attendance").catch(() => {}),
    tenantCache.del(schoolId, ATT_TODAY_CACHE_KEY).catch(() => {}),
    tenantCache.del(schoolId, "students:snapshot:v1").catch(() => {}),
    ...uniqueIds.map((sid) =>
      tenantCache.del(schoolId, `${DOSSIER_CACHE_PREFIX}${sid}`).catch(() => {}),
    ),
  ]);
}
