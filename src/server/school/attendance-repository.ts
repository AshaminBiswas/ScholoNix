/* eslint-disable @typescript-eslint/no-explicit-any */
import "server-only";
import { randomUUID, timingSafeEqual } from "crypto";
import type { Prisma } from "@prisma/client";
import { db } from "@/server/database/client";
import { BaseTenantRepository } from "@/server/repositories/base-tenant-repository";
import { studentRepository } from "@/server/school/student-repository";
import { tenantCache, withCacheTtlJitter } from "@/server/integrations/redis";
import {
  AuthorizationError,
  NotFoundError,
  TenantNotFoundError,
  ValidationError,
} from "@/lib/errors";
import {
  buildGoogleCalendarTemplateUrl,
  canonicalDateInTimezone,
} from "@/modules/attendance/calendar-utils";
import type {
  AttendanceCorrectionRecord,
  AttendanceEntryRecord,
  AttendancePolicyMode,
  AttendanceSessionMode,
  AttendanceSessionRecord,
  AttendanceSettingRecord,
  AttendanceStudentItem,
  AttendanceWorkspaceSnapshot,
  CalendarEventType,
  SchoolCalendarEventRecord,
  StudentMarkStatus,
  TeacherAssignedSlot,
} from "@/modules/attendance/types";
import {
  UpdateCalendarEventInput,
  CreateCalendarEventInput,
  SaveAttendanceSessionInput,
  UpdateAttendanceSettingInput,
} from "@/modules/attendance/schemas";
import {
  invalidateLinkedAttendanceCaches,
  normalizeSlotText,
  recomputeSessionCounts,
  resolveMemorySectionClassTeacher,
  resolveMemoryTeacherSlots,
  resolveMergedTeacherSlots,
  syncSessionEntriesToDossierMemory,
  verifyTeacherClassAttendanceScope,
} from "./attendance-linking";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ATT_CACHE_PREFIX = "attendance:snap:v1:";
const TX_OPTIONS = { maxWait: 10_000, timeout: 25_000 };

interface MemoryAttendanceState {
  academicYear: string;
  setting: AttendanceSettingRecord;
  classes: Array<{
    name: string;
    sections: string[];
    subjects: string[];
    classTeacherBySection?: Record<string, string>;
  }>;
  students: AttendanceStudentItem[];
  teacherSlotsByUserId: Record<
    string,
    { teacherName: string; teacherProfileId: string; slots: TeacherAssignedSlot[] }
  >;
  sessions: Record<string, AttendanceSessionRecord>;
  corrections: AttendanceCorrectionRecord[];
  calendarEvents: Record<string, SchoolCalendarEventRecord>;
}

const globalForAtt = globalThis as unknown as {
  __scholonixAttMemoryStore?: Record<string, MemoryAttendanceState>;
  __scholonixAttCaps?: { hasTables: boolean; checkedAt: number };
  __scholonixAttFlights?: Map<string, Promise<AttendanceWorkspaceSnapshot>>;
};

function getMemoryStore(schoolId: string): MemoryAttendanceState {
  if (!globalForAtt.__scholonixAttMemoryStore) {
    globalForAtt.__scholonixAttMemoryStore = {};
  }
  if (!globalForAtt.__scholonixAttMemoryStore[schoolId]) {
    globalForAtt.__scholonixAttMemoryStore[schoolId] = {
      academicYear: "2026-2027",
      setting: {
        id: randomUUID(),
        schoolId,
        attendanceMode: "BOTH",
        schoolTimezone: "Asia/Kolkata",
        requireReasonOnEdit: true,
        allowTeacherAllClasses: false,
        lockAfterDays: 7,
        calendarFeedToken: randomUUID(),
      },
      classes: [],
      students: [],
      teacherSlotsByUserId: {},
      sessions: {},
      corrections: [],
      calendarEvents: {},
    };
  }
  return globalForAtt.__scholonixAttMemoryStore[schoolId]!;
}

export function resetInMemoryAttendanceStoreForTests(): void {
  globalForAtt.__scholonixAttMemoryStore = {};
}

export function seedInMemoryAttendanceForTests(
  schoolId: string,
  seed: Partial<MemoryAttendanceState>,
): void {
  const store = getMemoryStore(schoolId);
  Object.assign(store, seed);
}

async function singleFlightAttendance(
  key: string,
  loader: () => Promise<AttendanceWorkspaceSnapshot>,
): Promise<AttendanceWorkspaceSnapshot> {
  if (!globalForAtt.__scholonixAttFlights) {
    globalForAtt.__scholonixAttFlights = new Map();
  }
  const existing = globalForAtt.__scholonixAttFlights.get(key);
  if (existing) return existing;
  const promise = loader().finally(() => {
    globalForAtt.__scholonixAttFlights?.delete(key);
  });
  globalForAtt.__scholonixAttFlights.set(key, promise);
  return promise;
}

async function hasAttendanceTables(tx: Prisma.TransactionClient): Promise<boolean> {
  if (
    globalForAtt.__scholonixAttCaps &&
    Date.now() - globalForAtt.__scholonixAttCaps.checkedAt < 60_000
  ) {
    return globalForAtt.__scholonixAttCaps.hasTables;
  }
  try {
    const rows = (await tx.$queryRaw`
      SELECT to_regclass('public.attendance_sessions') IS NOT NULL AS ready
    `) as Array<{ ready: boolean }>;
    const ready = Boolean(rows[0]?.ready);
    globalForAtt.__scholonixAttCaps = { hasTables: ready, checkedAt: Date.now() };
    return ready;
  } catch {
    return false;
  }
}

async function runTenantAttTx<T>(
  schoolId: string,
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
  options?: { asPlatformAdmin?: boolean },
): Promise<T> {
  if (!UUID_REGEX.test(schoolId)) {
    throw new TenantNotFoundError("Invalid tenant school identifier.");
  }
  return db.$transaction(async (tx) => {
    if (options?.asPlatformAdmin) {
      await tx.$queryRaw`SELECT set_config('app.platform_admin', 'true', true)`;
    }
    await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
    return fn(tx);
  }, TX_OPTIONS);
}

class AttendanceRepository extends BaseTenantRepository {
  private requireSchoolId(explicitSchoolId?: string): string {
    const sid = this.getSchoolId(explicitSchoolId);
    if (!sid || !sid.trim()) {
      throw new TenantNotFoundError("School tenant identifier is required.");
    }
    return sid.trim();
  }

  private async invalidateCaches(schoolId: string): Promise<void> {
    await Promise.all([
      tenantCache.bumpVersion(schoolId, "attendance").catch(() => {}),
      tenantCache.del(schoolId, `${ATT_CACHE_PREFIX}today`).catch(() => {}),
    ]);
  }

  private isGoogleOAuthConfigured(): boolean {
    return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
  }

  async getSnapshot(params: {
    schoolId: string;
    actorUserId: string;
    actorEmail?: string | null;
    actorPhone?: string | null;
    actorRole: string;
    selectedDate?: string;
    className?: string;
    sectionName?: string;
    asPlatformAdmin?: boolean;
  }): Promise<AttendanceWorkspaceSnapshot> {
    const schoolId = this.requireSchoolId(params.schoolId);
    const defaultDate = canonicalDateInTimezone("Asia/Kolkata");
    const targetDate = params.selectedDate || defaultDate;
    const scopedClass = params.className?.trim() || undefined;
    const scopedSection = params.sectionName?.trim() || undefined;

    if (process.env.NODE_ENV === "test") {
      const mem = getMemoryStore(schoolId);
      const teacherInfo = resolveMemoryTeacherSlots(
        schoolId,
        params.actorUserId,
        params.actorEmail,
        params.actorPhone,
      );
      const assignedSlots = teacherInfo.slots;
      const isTeacherRestricted =
        params.actorRole === "TEACHER" && !mem.setting.allowTeacherAllClasses;

      const buildClassTeacherMap = (className: string, sections: string[]) => {
        const map: Record<string, string> = {};
        for (const sec of sections) {
          const found = resolveMemorySectionClassTeacher(schoolId, className, sec);
          if (found) map[sec] = found;
        }
        return map;
      };

      const availableClasses = isTeacherRestricted
        ? Array.from(
            assignedSlots.reduce((map, slot) => {
              const cur = map.get(slot.className) ?? {
                name: slot.className,
                sections: new Set<string>(),
                subjects: new Set<string>(),
              };
              cur.sections.add(slot.sectionName);
              if (slot.subjectName && slot.subjectName !== "DAY_START") {
                cur.subjects.add(slot.subjectName);
              }
              map.set(slot.className, cur);
              return map;
            }, new Map<string, { name: string; sections: Set<string>; subjects: Set<string> }>()).values(),
          ).map((c) => {
            const sections = Array.from(c.sections).sort();
            const fullClass = mem.classes.find((mc) => normalizeSlotText(mc.name) === normalizeSlotText(c.name));
            return {
              name: c.name,
              sections,
              subjects: c.subjects.size > 0 ? Array.from(c.subjects).sort() : (fullClass?.subjects ?? []),
              classTeacherBySection: buildClassTeacherMap(c.name, sections),
            };
          })
        : mem.classes.map((c) => ({
            ...c,
            classTeacherBySection: buildClassTeacherMap(c.name, c.sections),
          }));

      const scopedStudents = mem.students.filter((st) => {
        if (scopedClass && st.currentGrade !== scopedClass) return false;
        if (scopedSection && st.currentSection !== scopedSection) return false;
        if (
          isTeacherRestricted &&
          !assignedSlots.some(
            (sl) =>
              normalizeSlotText(sl.className) === normalizeSlotText(st.currentGrade) &&
              normalizeSlotText(sl.sectionName) === normalizeSlotText(st.currentSection),
          )
        ) {
          return false;
        }
        return true;
      });

      const allSessions = Object.values(mem.sessions);
      const sessionsOnDate = allSessions.filter((s) => s.attendanceDate === targetDate);
      const recentSessions = [...allSessions]
        .sort((a, b) => b.attendanceDate.localeCompare(a.attendanceDate))
        .slice(0, 40);

      return {
        schoolId,
        schoolName: "Synthetic School",
        schoolSlug: schoolId,
        academicYear: mem.academicYear,
        selectedDate: targetDate,
        setting: mem.setting,
        googleOAuthConfigured: this.isGoogleOAuthConfigured(),
        teacherRestrictedView: isTeacherRestricted,
        teacherName: teacherInfo.teacherName ?? null,
        assignedSlots,
        availableClasses,
        students: scopedStudents,
        sessionsOnDate,
        recentSessions,
        corrections: mem.corrections,
        calendarEvents: Object.values(mem.calendarEvents).sort((a, b) =>
          a.startDate.localeCompare(b.startDate),
        ),
      };
    }

    const attVer = await tenantCache.getVersion(schoolId, "attendance").catch(() => 1);
    const scopeSuffix = scopedClass ? `:${scopedClass}:${scopedSection ?? "ALL"}` : "";
    const cacheKey = `${ATT_CACHE_PREFIX}v${attVer}:${targetDate}:${params.actorRole === "TEACHER" ? params.actorUserId : "all"}${scopeSuffix}`;
    if (targetDate === defaultDate) {
      const cached = await tenantCache.get<AttendanceWorkspaceSnapshot>(schoolId, cacheKey);
      if (cached) return cached;
    }

    const loader = async (): Promise<AttendanceWorkspaceSnapshot> => {
      const snap = await runTenantAttTx(
        schoolId,
        async (tx) => {
          const school = await tx.school.findUnique({
            where: { id: schoolId },
            select: { id: true, name: true, slug: true },
          });
          if (!school) throw new TenantNotFoundError("School not found.");

          const ready = await hasAttendanceTables(tx);
          const currentSession = await tx.academicSession.findFirst({
            where: { schoolId, isCurrent: true },
            select: { name: true },
          });
          const academicYear = currentSession?.name || "2026-2027";

          let settingRow = ready
            ? await tx.attendanceSetting.findUnique({ where: { schoolId } })
            : null;
          if (ready && !settingRow) {
            settingRow = await tx.attendanceSetting.create({
              data: { schoolId },
            });
          }

          const setting: AttendanceSettingRecord = settingRow
            ? {
                id: settingRow.id,
                schoolId: settingRow.schoolId,
                attendanceMode: (settingRow.attendanceMode as AttendancePolicyMode) || "BOTH",
                schoolTimezone: settingRow.schoolTimezone,
                requireReasonOnEdit: settingRow.requireReasonOnEdit,
                allowTeacherAllClasses: settingRow.allowTeacherAllClasses,
                lockAfterDays: settingRow.lockAfterDays,
                calendarFeedToken: settingRow.calendarFeedToken,
              }
            : {
                id: randomUUID(),
                schoolId,
                attendanceMode: "BOTH",
                schoolTimezone: "Asia/Kolkata",
                requireReasonOnEdit: true,
                allowTeacherAllClasses: false,
                lockAfterDays: 7,
                calendarFeedToken: randomUUID(),
              };

          const [classesRaw, studentsRaw, subjectsRaw, teacherRows, sessionsOnDateRaw, recentSessionsRaw, correctionsRaw, eventsRaw] =
            await Promise.all([
              tx.academicClass.findMany({
                where: { schoolId, status: "ACTIVE" },
                include: {
                  sections: { where: { status: "ACTIVE" }, select: { name: true, classTeacherName: true } },
                  subjectAssignments: {
                    where: { isActive: true },
                    include: { subject: { select: { name: true } } },
                  },
                },
                orderBy: { displayOrder: "asc" },
              }),
              tx.student.findMany({
                where: {
                  schoolId,
                  status: "ACTIVE",
                  ...(scopedClass ? { currentGrade: scopedClass } : {}),
                  ...(scopedSection ? { currentSection: scopedSection } : {}),
                },
                select: {
                  id: true,
                  admissionNumber: true,
                  studentName: true,
                  currentGrade: true,
                  currentSection: true,
                  currentRollNumber: true,
                },
                orderBy: [{ currentGrade: "asc" }, { currentSection: "asc" }, { studentName: "asc" }],
              }),
              tx.academicSubject.findMany({
                where: { schoolId, status: "ACTIVE" },
                select: { name: true },
                orderBy: { name: "asc" },
              }),
              tx.teacherProfile.findMany({
                where: { schoolId, status: "ACTIVE" },
                select: { id: true, userId: true, fullName: true, assignedClassesJson: true },
              }),
              ready
                ? tx.attendanceSession.findMany({
                    where: { schoolId, attendanceDate: new Date(`${targetDate}T00:00:00Z`) },
                    include: { entries: true },
                    orderBy: [{ className: "asc" }, { sectionName: "asc" }, { createdAt: "desc" }],
                  })
                : Promise.resolve([]),
              ready
                ? tx.attendanceSession.findMany({
                    where: { schoolId },
                    orderBy: [{ attendanceDate: "desc" }, { createdAt: "desc" }],
                    take: 35,
                  })
                : Promise.resolve([]),
              ready
                ? tx.attendanceCorrectionLog.findMany({
                    where: { schoolId },
                    orderBy: { createdAt: "desc" },
                    take: 50,
                  })
                : Promise.resolve([]),
              ready
                ? tx.schoolCalendarEvent.findMany({
                    where: { schoolId },
                    orderBy: { startDate: "asc" },
                    take: 100,
                  })
                : Promise.resolve([]),
            ]);

          const matchedTeacher = teacherRows.find((t) => t.userId === params.actorUserId) ?? null;
          const assignedSlots: TeacherAssignedSlot[] = resolveMergedTeacherSlots({
            assignedClassesJson: matchedTeacher?.assignedClassesJson,
            teacherFullName: matchedTeacher?.fullName,
            classesWithSections: classesRaw,
          });

          const allSubjectNames = subjectsRaw.map((s) => s.name);
          const allClasses = classesRaw.map((cls) => {
            const clsSubjects = cls.subjectAssignments.map((sa) => sa.subject.name);
            const secNames =
              cls.sections.length > 0 ? cls.sections.map((s) => s.name).sort() : ["A"];
            const classTeacherBySection: Record<string, string> = {};
            for (const sec of cls.sections) {
              if (sec.classTeacherName) {
                classTeacherBySection[sec.name] = sec.classTeacherName;
              }
            }
            for (const t of teacherRows) {
              const tSlots = Array.isArray(t.assignedClassesJson)
                ? (t.assignedClassesJson as unknown as TeacherAssignedSlot[])
                : [];
              for (const sl of tSlots) {
                if (
                  sl.isClassTeacher &&
                  normalizeSlotText(sl.className) === normalizeSlotText(cls.name) &&
                  !classTeacherBySection[sl.sectionName]
                ) {
                  classTeacherBySection[sl.sectionName] = t.fullName;
                }
              }
            }
            return {
              name: cls.name,
              sections: secNames,
              subjects: clsSubjects.length > 0 ? clsSubjects.sort() : allSubjectNames,
              classTeacherBySection,
            };
          });

          // Ensure any student grade not yet in AcademicClass still shows up for admins
          const knownClassNames = new Set(allClasses.map((c) => c.name));
          for (const st of studentsRaw) {
            if (!knownClassNames.has(st.currentGrade)) {
              knownClassNames.add(st.currentGrade);
              allClasses.push({
                name: st.currentGrade,
                sections: [st.currentSection || "A"],
                subjects: allSubjectNames,
                classTeacherBySection: {},
              });
            }
          }

          const isTeacherRestricted =
            params.actorRole === "TEACHER" && !setting.allowTeacherAllClasses;

          const availableClasses = isTeacherRestricted
            ? allClasses
                .filter((cls) =>
                  assignedSlots.some(
                    (s) => normalizeSlotText(s.className) === normalizeSlotText(cls.name),
                  ),
                )
                .map((cls) => {
                  const slots = assignedSlots.filter(
                    (s) => normalizeSlotText(s.className) === normalizeSlotText(cls.name),
                  );
                  const secs = Array.from(new Set(slots.map((s) => s.sectionName))).sort();
                  const subs = Array.from(
                    new Set(
                      slots
                        .map((s) => s.subjectName)
                        .filter((sub) => sub && sub !== "DAY_START"),
                    ),
                  ).sort();
                  return {
                    name: cls.name,
                    sections: secs.length > 0 ? secs : cls.sections,
                    subjects: subs.length > 0 ? subs : cls.subjects,
                    classTeacherBySection: cls.classTeacherBySection,
                  };
                })
            : allClasses;

          const mapSession = (s: any): AttendanceSessionRecord => ({
            id: s.id,
            schoolId: s.schoolId,
            academicYear: s.academicYear,
            attendanceDate: new Date(s.attendanceDate).toISOString().slice(0, 10),
            mode: (s.mode as AttendanceSessionMode) || "DAILY_START",
            className: s.className,
            sectionName: s.sectionName,
            subjectName: s.subjectName,
            periodLabel: s.periodLabel,
            teacherProfileId: s.teacherProfileId ?? null,
            teacherName: s.teacherName ?? null,
            markedByName: s.markedByName,
            totalStudents: s.totalStudents,
            presentCount: s.presentCount,
            absentCount: s.absentCount,
            lateCount: s.lateCount,
            leaveCount: s.leaveCount,
            status: (s.status as "SUBMITTED" | "LOCKED") || "SUBMITTED",
            updatedAt: new Date(s.updatedAt).toISOString(),
            entries: Array.isArray(s.entries)
              ? s.entries.map((e: any) => ({
                  id: e.id,
                  schoolId: e.schoolId,
                  sessionId: e.sessionId,
                  studentId: e.studentId,
                  studentName: e.studentName,
                  admissionNumber: e.admissionNumber,
                  rollNumber: e.rollNumber ?? null,
                  status: e.status as StudentMarkStatus,
                  remarks: e.remarks ?? null,
                  markedByName: e.markedByName,
                }))
              : undefined,
          });

          return {
            schoolId: school.id,
            schoolName: school.name,
            schoolSlug: school.slug,
            academicYear,
            selectedDate: targetDate,
            setting,
            googleOAuthConfigured: this.isGoogleOAuthConfigured(),
            teacherRestrictedView: isTeacherRestricted,
            teacherName: matchedTeacher?.fullName ?? null,
            assignedSlots,
            availableClasses,
            students: studentsRaw.map((st) => ({
              id: st.id,
              admissionNumber: st.admissionNumber,
              studentName: st.studentName,
              currentGrade: st.currentGrade,
              currentSection: st.currentSection,
              rollNumber: st.currentRollNumber ?? null,
            })),
            sessionsOnDate: sessionsOnDateRaw.map(mapSession),
            recentSessions: recentSessionsRaw.map(mapSession),
            corrections: correctionsRaw.map((c) => ({
              id: c.id,
              schoolId: c.schoolId,
              sessionId: c.sessionId,
              studentId: c.studentId,
              studentName: c.studentName,
              attendanceDate: new Date(c.attendanceDate).toISOString().slice(0, 10),
              previousStatus: c.previousStatus as StudentMarkStatus,
              newStatus: c.newStatus as StudentMarkStatus,
              reason: c.reason,
              correctedByName: c.correctedByName,
              createdAt: new Date(c.createdAt).toISOString(),
            })),
            calendarEvents: eventsRaw.map((ev) => {
              const startDate = new Date(ev.startDate).toISOString().slice(0, 10);
              const endDate = new Date(ev.endDate).toISOString().slice(0, 10);
              return {
                id: ev.id,
                schoolId: ev.schoolId,
                title: ev.title,
                eventType: ev.eventType as CalendarEventType,
                startDate,
                endDate,
                isAllDay: ev.isAllDay,
                startTime: ev.startTime ?? null,
                endTime: ev.endTime ?? null,
                description: ev.description ?? null,
                classScope: ev.classScope ?? null,
                googleEventId: ev.googleEventId ?? null,
                syncStatus: ev.syncStatus,
                googleTemplateUrl: buildGoogleCalendarTemplateUrl(
                  {
                    title: ev.title,
                    startDate,
                    endDate,
                    isAllDay: ev.isAllDay,
                    startTime: ev.startTime,
                    endTime: ev.endTime,
                    description: ev.description,
                    classScope: ev.classScope,
                  },
                  school.name,
                ),
              };
            }),
          };
        },
        { asPlatformAdmin: params.asPlatformAdmin },
      );

      if (targetDate === defaultDate) {
        await tenantCache.set(schoolId, cacheKey, snap, withCacheTtlJitter(90));
      }
      return snap;
    };

    if (targetDate === defaultDate) {
      return singleFlightAttendance(`${schoolId}:${cacheKey}`, loader);
    }
    return loader();
  }

  async saveAttendanceSession(params: {
    schoolId: string;
    actorUserId: string;
    actorName: string;
    actorEmail?: string | null;
    actorPhone?: string | null;
    actorRole: string;
    input: SaveAttendanceSessionInput;
    asPlatformAdmin?: boolean;
  }): Promise<{ session: AttendanceSessionRecord; correctionsLogged: number }> {
    const schoolId = this.requireSchoolId(params.schoolId);
    const { input } = params;

    const subjectName =
      input.mode === "DAILY_START" ? "DAY_START" : input.subjectName.trim();
    const periodLabel =
      input.mode === "DAILY_START" ? "DAY" : input.periodLabel.trim();

    if (process.env.NODE_ENV === "test") {
      const mem = getMemoryStore(schoolId);
      const policy = mem.setting.attendanceMode;
      if (policy === "DAILY_START" && input.mode !== "DAILY_START") {
        throw new ValidationError("School policy only permits Day-Start class attendance.");
      }
      if (policy === "EVERY_CLASS" && input.mode !== "EVERY_CLASS") {
        throw new ValidationError("School policy requires Every-Class subject attendance.");
      }

      const teacherInfo = resolveMemoryTeacherSlots(
        schoolId,
        params.actorUserId,
        params.actorEmail,
        params.actorPhone,
      );
      verifyTeacherClassAttendanceScope({
        actorRole: params.actorRole,
        allowTeacherAllClasses: mem.setting.allowTeacherAllClasses,
        assignedSlots: teacherInfo.slots,
        mode: input.mode,
        className: input.className,
        sectionName: input.sectionName,
        subjectName,
      });

      const isSunday =
        /^\d{4}-\d{2}-\d{2}$/.test(input.attendanceDate.trim()) &&
        new Date(`${input.attendanceDate.trim()}T12:00:00Z`).getUTCDay() === 0;
      if (isSunday && !input.overrideHoliday) {
        throw new ValidationError(
          `Date ${input.attendanceDate} is a Sunday (weekly off by default). Enable override to mark attendance.`,
        );
      }

      const holiday = Object.values(mem.calendarEvents).find(
        (ev) =>
          ev.eventType === "HOLIDAY" &&
          ev.startDate <= input.attendanceDate &&
          ev.endDate >= input.attendanceDate,
      );
      if (holiday && !input.overrideHoliday) {
        throw new ValidationError(
          `Date ${input.attendanceDate} is a holiday (${holiday.title}). Enable override to mark attendance.`,
        );
      }

      const academicYear = input.academicYear || mem.academicYear;
      const key = `${academicYear}|${input.attendanceDate}|${input.className}|${input.sectionName}|${subjectName}|${periodLabel}`;
      const existing = Object.values(mem.sessions).find(
        (s) =>
          `${s.academicYear}|${s.attendanceDate}|${s.className}|${s.sectionName}|${s.subjectName}|${s.periodLabel}` ===
          key,
      );

      let correctionsLogged = 0;
      const prevMap = new Map((existing?.entries ?? []).map((e) => [e.studentId, e]));

      const studentMap = new Map(mem.students.map((st) => [st.id, st]));
      const hasMissingStudent = input.entries.some((ent) => !studentMap.has(ent.studentId));
      if (hasMissingStudent) {
        const studentSnap = await studentRepository.getSnapshot(schoolId).catch(() => null);
        for (const st of studentSnap?.students ?? []) {
          if (!studentMap.has(st.id)) {
            studentMap.set(st.id, {
              id: st.id,
              admissionNumber: st.admissionNumber,
              studentName: st.studentName,
              currentGrade: st.currentGrade,
              currentSection: st.currentSection || "A",
              rollNumber: st.currentRollNumber ?? null,
            });
          }
        }
      }
      const nextEntries: AttendanceEntryRecord[] = input.entries.map((ent) => {
        const st = studentMap.get(ent.studentId);
        if (!st) throw new NotFoundError(`Student ${ent.studentId} not found in school.`);
        const prev = prevMap.get(ent.studentId);
        if (prev && prev.status !== ent.status) {
          if (mem.setting.requireReasonOnEdit && !input.correctionReason?.trim()) {
            throw new ValidationError(
              "A correction reason is required when modifying existing attendance.",
            );
          }
          mem.corrections.unshift({
            id: randomUUID(),
            schoolId,
            sessionId: existing!.id,
            studentId: st.id,
            studentName: st.studentName,
            attendanceDate: input.attendanceDate,
            previousStatus: prev.status,
            newStatus: ent.status,
            reason: input.correctionReason?.trim() || "Status updated",
            correctedByName: params.actorName,
            createdAt: new Date().toISOString(),
          });
          correctionsLogged += 1;
        }
        return {
          id: prev?.id ?? randomUUID(),
          schoolId,
          sessionId: existing?.id ?? "pending",
          studentId: st.id,
          studentName: st.studentName,
          admissionNumber: st.admissionNumber,
          rollNumber: st.rollNumber,
          status: ent.status,
          remarks: ent.remarks?.trim() || null,
          markedByName: params.actorName,
        };
      });

      const sessionId = existing?.id ?? randomUUID();
      for (const ne of nextEntries) ne.sessionId = sessionId;

      const counts = recomputeSessionCounts(nextEntries);
      const session: AttendanceSessionRecord = {
        id: sessionId,
        schoolId,
        academicYear,
        attendanceDate: input.attendanceDate,
        mode: input.mode,
        className: input.className.trim(),
        sectionName: input.sectionName.trim(),
        subjectName,
        periodLabel,
        teacherProfileId: teacherInfo.teacherProfileId ?? null,
        teacherName: teacherInfo.teacherName ?? params.actorName,
        markedByName: params.actorName,
        ...counts,
        status: "SUBMITTED",
        updatedAt: new Date().toISOString(),
        entries: nextEntries,
      };
      mem.sessions[sessionId] = session;
      syncSessionEntriesToDossierMemory({
        schoolId,
        session,
        policyMode: mem.setting.attendanceMode,
      });
      return { session, correctionsLogged };
    }

    const result = await runTenantAttTx(
      schoolId,
      async (tx) => {
        let setting = await tx.attendanceSetting.findUnique({ where: { schoolId } });
        if (!setting) {
          setting = await tx.attendanceSetting.create({ data: { schoolId } });
        }

        if (setting.attendanceMode === "DAILY_START" && input.mode !== "DAILY_START") {
          throw new ValidationError("School policy only permits Day-Start class attendance.");
        }
        if (setting.attendanceMode === "EVERY_CLASS" && input.mode !== "EVERY_CLASS") {
          throw new ValidationError("School policy requires Every-Class subject attendance.");
        }

        const [teacherRow, academicClasses] = await Promise.all([
          tx.teacherProfile.findFirst({
            where: {
              schoolId,
              status: "ACTIVE",
              OR: [
                { userId: params.actorUserId },
                ...(params.actorEmail ? [{ email: params.actorEmail }] : []),
                ...(params.actorPhone ? [{ phone: params.actorPhone }] : []),
              ],
            },
          }),
          params.actorRole === "TEACHER"
            ? tx.academicClass.findMany({
                where: { schoolId, status: "ACTIVE" },
                select: {
                  name: true,
                  sections: {
                    where: { status: "ACTIVE" },
                    select: { name: true, classTeacherName: true },
                  },
                },
              })
            : Promise.resolve([]),
        ]);
        const assignedSlots = resolveMergedTeacherSlots({
          assignedClassesJson: teacherRow?.assignedClassesJson,
          teacherFullName: teacherRow?.fullName,
          classesWithSections: academicClasses,
        });

        verifyTeacherClassAttendanceScope({
          actorRole: params.actorRole,
          allowTeacherAllClasses: setting.allowTeacherAllClasses,
          assignedSlots,
          mode: input.mode,
          className: input.className,
          sectionName: input.sectionName,
          subjectName,
        });

        const dateObj = new Date(`${input.attendanceDate}T00:00:00Z`);
        if (dateObj.getUTCDay() === 0 && !input.overrideHoliday) {
          throw new ValidationError(
            `Date ${input.attendanceDate} is a Sunday (weekly off by default). Enable holiday override to mark attendance.`,
          );
        }
        const holiday = await tx.schoolCalendarEvent.findFirst({
          where: {
            schoolId,
            eventType: "HOLIDAY",
            startDate: { lte: dateObj },
            endDate: { gte: dateObj },
          },
        });
        if (holiday && !input.overrideHoliday) {
          throw new ValidationError(
            `Date ${input.attendanceDate} is a holiday (${holiday.title}). Enable holiday override to mark attendance.`,
          );
        }

        const currentSession = await tx.academicSession.findFirst({
          where: { schoolId, isCurrent: true },
          select: { name: true },
        });
        const academicYear = input.academicYear || currentSession?.name || "2026-2027";

        const studentIds = input.entries.map((e) => e.studentId);
        const students = await tx.student.findMany({
          where: { schoolId, id: { in: studentIds } },
          select: { id: true, studentName: true, admissionNumber: true, currentRollNumber: true },
        });
        const studentMap = new Map(students.map((st) => [st.id, st]));
        if (students.length !== new Set(studentIds).size) {
          throw new NotFoundError("One or more students do not belong to this school.");
        }

        const existingSess = await tx.attendanceSession.findUnique({
          where: {
            schoolId_academicYear_attendanceDate_className_sectionName_subjectName_periodLabel: {
              schoolId,
              academicYear,
              attendanceDate: dateObj,
              className: input.className.trim(),
              sectionName: input.sectionName.trim(),
              subjectName,
              periodLabel,
            },
          },
          include: { entries: true },
        });

        const totalStudents = input.entries.length;
        const presentCount = input.entries.filter(
          (e) => e.status === "PRESENT" || e.status === "HALF_DAY",
        ).length;
        const absentCount = input.entries.filter((e) => e.status === "ABSENT").length;
        const lateCount = input.entries.filter((e) => e.status === "LATE").length;
        const leaveCount = input.entries.filter(
          (e) => e.status === "LEAVE" || e.status === "EXCUSED",
        ).length;

        const sessRow = existingSess
          ? await tx.attendanceSession.update({
              where: { id: existingSess.id },
              data: {
                markedById: params.actorUserId,
                markedByName: params.actorName,
                totalStudents,
                presentCount,
                absentCount,
                lateCount,
                leaveCount,
              },
            })
          : await tx.attendanceSession.create({
              data: {
                schoolId,
                academicYear,
                attendanceDate: dateObj,
                mode: input.mode,
                className: input.className.trim(),
                sectionName: input.sectionName.trim(),
                subjectName,
                periodLabel,
                teacherProfileId: teacherRow?.id ?? null,
                teacherName: teacherRow?.fullName ?? params.actorName,
                markedById: params.actorUserId,
                markedByName: params.actorName,
                totalStudents,
                presentCount,
                absentCount,
                lateCount,
                leaveCount,
                status: "SUBMITTED",
              },
            });

        const prevMap = new Map((existingSess?.entries ?? []).map((e) => [e.studentId, e]));
        let correctionsLogged = 0;

        for (const ent of input.entries) {
          const st = studentMap.get(ent.studentId)!;
          const prev = prevMap.get(ent.studentId);

          if (prev && prev.status !== ent.status) {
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
                studentId: ent.studentId,
              },
            },
            create: {
              schoolId,
              sessionId: sessRow.id,
              studentId: ent.studentId,
              studentName: st.studentName,
              admissionNumber: st.admissionNumber,
              rollNumber: st.currentRollNumber ?? null,
              status: ent.status,
              remarks: ent.remarks?.trim() || null,
              markedByName: params.actorName,
            },
            update: {
              status: ent.status,
              remarks: ent.remarks?.trim() || null,
              markedByName: params.actorName,
            },
          });

          if (prev && prev.status !== ent.status) {
            await tx.attendanceCorrectionLog.create({
              data: {
                schoolId,
                sessionId: sessRow.id,
                entryId: upsertedEntry.id,
                studentId: st.id,
                studentName: st.studentName,
                attendanceDate: dateObj,
                previousStatus: prev.status,
                newStatus: ent.status,
                reason: input.correctionReason?.trim() || "Updated attendance status",
                correctedById: params.actorUserId,
                correctedByName: params.actorName,
              },
            });
            correctionsLogged += 1;
          }

          // Sync class attendance into StudentAttendanceRecord so Student 360° & Promotion stay unified
          if (input.mode === "DAILY_START") {
            await tx.studentAttendanceRecord.upsert({
              where: {
                schoolId_studentId_attendanceDate: {
                  schoolId,
                  studentId: st.id,
                  attendanceDate: dateObj,
                },
              },
              create: {
                schoolId,
                studentId: st.id,
                academicYear,
                attendanceDate: dateObj,
                status: ent.status,
                remarks: ent.remarks?.trim() || null,
                markedByName: params.actorName,
              },
              update: {
                status: ent.status,
                remarks: ent.remarks?.trim() || null,
                markedByName: params.actorName,
              },
            });
          } else if (setting.attendanceMode === "EVERY_CLASS") {
            await tx.studentAttendanceRecord.upsert({
              where: {
                schoolId_studentId_attendanceDate: {
                  schoolId,
                  studentId: st.id,
                  attendanceDate: dateObj,
                },
              },
              create: {
                schoolId,
                studentId: st.id,
                academicYear,
                attendanceDate: dateObj,
                status: ent.status,
                remarks: ent.remarks?.trim() || null,
                markedByName: params.actorName,
              },
              update: {
                status: ent.status,
                remarks: ent.remarks?.trim() || null,
                markedByName: params.actorName,
              },
            });
          } else {
            const existingDaily = await tx.studentAttendanceRecord.findUnique({
              where: {
                schoolId_studentId_attendanceDate: {
                  schoolId,
                  studentId: st.id,
                  attendanceDate: dateObj,
                },
              },
              select: { id: true },
            });
            if (!existingDaily) {
              await tx.studentAttendanceRecord.create({
                data: {
                  schoolId,
                  studentId: st.id,
                  academicYear,
                  attendanceDate: dateObj,
                  status: ent.status,
                  remarks: ent.remarks?.trim() || null,
                  markedByName: params.actorName,
                },
              });
            }
          }
        }

        const freshEntries = await tx.attendanceEntry.findMany({
          where: { schoolId, sessionId: sessRow.id },
        });

        return {
          session: {
            id: sessRow.id,
            schoolId: sessRow.schoolId,
            academicYear: sessRow.academicYear,
            attendanceDate: input.attendanceDate,
            mode: sessRow.mode as AttendanceSessionMode,
            className: sessRow.className,
            sectionName: sessRow.sectionName,
            subjectName: sessRow.subjectName,
            periodLabel: sessRow.periodLabel,
            teacherProfileId: sessRow.teacherProfileId ?? null,
            teacherName: sessRow.teacherName ?? null,
            markedByName: sessRow.markedByName,
            totalStudents: sessRow.totalStudents,
            presentCount: sessRow.presentCount,
            absentCount: sessRow.absentCount,
            lateCount: sessRow.lateCount,
            leaveCount: sessRow.leaveCount,
            status: (sessRow.status as "SUBMITTED" | "LOCKED") || "SUBMITTED",
            updatedAt: sessRow.updatedAt.toISOString(),
            entries: freshEntries.map((e) => ({
              id: e.id,
              schoolId: e.schoolId,
              sessionId: e.sessionId,
              studentId: e.studentId,
              studentName: e.studentName,
              admissionNumber: e.admissionNumber,
              rollNumber: e.rollNumber ?? null,
              status: e.status as StudentMarkStatus,
              remarks: e.remarks ?? null,
              markedByName: e.markedByName,
            })),
          },
          correctionsLogged,
        };
      },
      { asPlatformAdmin: params.asPlatformAdmin },
    );

    await invalidateLinkedAttendanceCaches(
      schoolId,
      input.entries.map((e) => e.studentId),
    );
    return result;
  }

  async updateSettings(
    schoolId: string,
    input: UpdateAttendanceSettingInput,
    options?: { asPlatformAdmin?: boolean },
  ): Promise<AttendanceSettingRecord> {
    const sid = this.requireSchoolId(schoolId);

    if (process.env.NODE_ENV === "test") {
      const mem = getMemoryStore(sid);
      mem.setting = {
        ...mem.setting,
        attendanceMode: input.attendanceMode,
        schoolTimezone: input.schoolTimezone,
        requireReasonOnEdit: input.requireReasonOnEdit,
        allowTeacherAllClasses: input.allowTeacherAllClasses,
        lockAfterDays: input.lockAfterDays,
        calendarFeedToken: input.rotateCalendarToken
          ? randomUUID()
          : mem.setting.calendarFeedToken,
      };
      return mem.setting;
    }

    const updated = await runTenantAttTx(
      sid,
      async (tx) => {
        const existing = await tx.attendanceSetting.findUnique({ where: { schoolId: sid } });
        const row = await tx.attendanceSetting.upsert({
          where: { schoolId: sid },
          create: {
            schoolId: sid,
            attendanceMode: input.attendanceMode,
            schoolTimezone: input.schoolTimezone,
            requireReasonOnEdit: input.requireReasonOnEdit,
            allowTeacherAllClasses: input.allowTeacherAllClasses,
            lockAfterDays: input.lockAfterDays,
          },
          update: {
            attendanceMode: input.attendanceMode,
            schoolTimezone: input.schoolTimezone,
            requireReasonOnEdit: input.requireReasonOnEdit,
            allowTeacherAllClasses: input.allowTeacherAllClasses,
            lockAfterDays: input.lockAfterDays,
            ...(input.rotateCalendarToken || !existing?.calendarFeedToken
              ? { calendarFeedToken: randomUUID() }
              : {}),
          },
        });
        return {
          id: row.id,
          schoolId: row.schoolId,
          attendanceMode: row.attendanceMode as AttendancePolicyMode,
          schoolTimezone: row.schoolTimezone,
          requireReasonOnEdit: row.requireReasonOnEdit,
          allowTeacherAllClasses: row.allowTeacherAllClasses,
          lockAfterDays: row.lockAfterDays,
          calendarFeedToken: row.calendarFeedToken,
        };
      },
      options,
    );

    await this.invalidateCaches(sid);
    return updated;
  }

  async createCalendarEvent(params: {
    schoolId: string;
    schoolName: string;
    actorUserId: string;
    input: CreateCalendarEventInput;
    asPlatformAdmin?: boolean;
  }): Promise<SchoolCalendarEventRecord> {
    const schoolId = this.requireSchoolId(params.schoolId);
    const { input } = params;
    if (input.endDate < input.startDate) {
      throw new ValidationError("Event endDate must be on or after startDate.");
    }

    if (process.env.NODE_ENV === "test") {
      const mem = getMemoryStore(schoolId);
      const id = randomUUID();
      const rec: SchoolCalendarEventRecord = {
        id,
        schoolId,
        title: input.title.trim(),
        eventType: input.eventType,
        startDate: input.startDate,
        endDate: input.endDate,
        isAllDay: input.isAllDay,
        startTime: input.startTime ?? null,
        endTime: input.endTime ?? null,
        description: input.description?.trim() || null,
        classScope: input.classScope?.trim() || null,
        googleEventId: null,
        syncStatus: "ICS_READY",
        googleTemplateUrl: buildGoogleCalendarTemplateUrl(input, params.schoolName),
      };
      mem.calendarEvents[id] = rec;
      return rec;
    }

    const created = await runTenantAttTx(
      schoolId,
      async (tx) => {
        const row = await tx.schoolCalendarEvent.create({
          data: {
            schoolId,
            title: input.title.trim(),
            eventType: input.eventType,
            startDate: new Date(`${input.startDate}T00:00:00Z`),
            endDate: new Date(`${input.endDate}T00:00:00Z`),
            isAllDay: input.isAllDay,
            startTime: input.startTime ?? null,
            endTime: input.endTime ?? null,
            description: input.description?.trim() || null,
            classScope: input.classScope?.trim() || null,
            syncStatus: "ICS_READY",
            createdById: params.actorUserId,
          },
        });
        return {
          id: row.id,
          schoolId: row.schoolId,
          title: row.title,
          eventType: row.eventType as CalendarEventType,
          startDate: input.startDate,
          endDate: input.endDate,
          isAllDay: row.isAllDay,
          startTime: row.startTime ?? null,
          endTime: row.endTime ?? null,
          description: row.description ?? null,
          classScope: row.classScope ?? null,
          googleEventId: row.googleEventId ?? null,
          syncStatus: row.syncStatus,
          googleTemplateUrl: buildGoogleCalendarTemplateUrl(input, params.schoolName),
        };
      },
      { asPlatformAdmin: params.asPlatformAdmin },
    );

    await this.invalidateCaches(schoolId);
    return created;
  }

  async updateCalendarEvent(params: {
    schoolId: string;
    schoolName: string;
    input: UpdateCalendarEventInput;
    asPlatformAdmin?: boolean;
  }): Promise<SchoolCalendarEventRecord> {
    const schoolId = this.requireSchoolId(params.schoolId);
    const { input } = params;
    if (input.endDate < input.startDate) {
      throw new ValidationError("Event endDate must be on or after startDate.");
    }

    if (process.env.NODE_ENV === "test") {
      const mem = getMemoryStore(schoolId);
      const existing = mem.calendarEvents[input.id];
      if (!existing) throw new NotFoundError("Calendar event not found.");
      const updated: SchoolCalendarEventRecord = {
        ...existing,
        title: input.title.trim(),
        eventType: input.eventType,
        startDate: input.startDate,
        endDate: input.endDate,
        isAllDay: input.isAllDay,
        startTime: input.startTime ?? null,
        endTime: input.endTime ?? null,
        description: input.description?.trim() || null,
        classScope: input.classScope?.trim() || null,
        googleTemplateUrl: buildGoogleCalendarTemplateUrl(input, params.schoolName),
      };
      mem.calendarEvents[input.id] = updated;
      return updated;
    }

    const updated = await runTenantAttTx(
      schoolId,
      async (tx) => {
        const existing = await tx.schoolCalendarEvent.findFirst({
          where: { id: input.id, schoolId },
        });
        if (!existing) throw new NotFoundError("Calendar event not found.");

        const row = await tx.schoolCalendarEvent.update({
          where: { id: existing.id },
          data: {
            title: input.title.trim(),
            eventType: input.eventType,
            startDate: new Date(`${input.startDate}T00:00:00Z`),
            endDate: new Date(`${input.endDate}T00:00:00Z`),
            isAllDay: input.isAllDay,
            startTime: input.startTime ?? null,
            endTime: input.endTime ?? null,
            description: input.description?.trim() || null,
            classScope: input.classScope?.trim() || null,
          },
        });
        return {
          id: row.id,
          schoolId: row.schoolId,
          title: row.title,
          eventType: row.eventType as CalendarEventType,
          startDate: input.startDate,
          endDate: input.endDate,
          isAllDay: row.isAllDay,
          startTime: row.startTime ?? null,
          endTime: row.endTime ?? null,
          description: row.description ?? null,
          classScope: row.classScope ?? null,
          googleEventId: row.googleEventId ?? null,
          syncStatus: row.syncStatus,
          googleTemplateUrl: buildGoogleCalendarTemplateUrl(input, params.schoolName),
        };
      },
      { asPlatformAdmin: params.asPlatformAdmin },
    );

    await this.invalidateCaches(schoolId);
    return updated;
  }

  async deleteCalendarEvent(
    schoolId: string,
    eventId: string,
    options?: { asPlatformAdmin?: boolean },
  ): Promise<void> {
    const sid = this.requireSchoolId(schoolId);
    if (process.env.NODE_ENV === "test") {
      const mem = getMemoryStore(sid);
      if (!mem.calendarEvents[eventId]) throw new NotFoundError("Calendar event not found.");
      delete mem.calendarEvents[eventId];
      return;
    }

    await runTenantAttTx(
      sid,
      async (tx) => {
        const existing = await tx.schoolCalendarEvent.findFirst({
          where: { id: eventId, schoolId: sid },
        });
        if (!existing) throw new NotFoundError("Calendar event not found.");
        await tx.schoolCalendarEvent.delete({ where: { id: existing.id } });
      },
      options,
    );

    await this.invalidateCaches(sid);
  }

  async loadCalendarFeedBySlugToken(schoolSlug: string, token: string) {
    const school = await db.school.findUnique({
      where: { slug: schoolSlug },
      select: { id: true, name: true, slug: true },
    });
    if (!school) throw new NotFoundError("School calendar not found.");

    return runTenantAttTx(
      school.id,
      async (tx) => {
        const setting = await tx.attendanceSetting.findUnique({ where: { schoolId: school.id } });
        if (!setting?.calendarFeedToken) {
          throw new AuthorizationError("Calendar feed is not initialized.");
        }
        const a = Buffer.from(setting.calendarFeedToken);
        const b = Buffer.from(token);
        if (a.length !== b.length || !timingSafeEqual(a, b)) {
          throw new AuthorizationError("Invalid calendar feed token.");
        }

        const [eventsRaw, sessionsRaw] = await Promise.all([
          tx.schoolCalendarEvent.findMany({
            where: { schoolId: school.id },
            orderBy: { startDate: "asc" },
            take: 150,
          }),
          tx.attendanceSession.findMany({
            where: { schoolId: school.id },
            orderBy: { attendanceDate: "desc" },
            take: 50,
          }),
        ]);

        return {
          schoolName: school.name,
          schoolSlug: school.slug,
          timezone: setting.schoolTimezone,
          events: eventsRaw.map((ev) => {
            const startDate = new Date(ev.startDate).toISOString().slice(0, 10);
            const endDate = new Date(ev.endDate).toISOString().slice(0, 10);
            return {
              id: ev.id,
              schoolId: ev.schoolId,
              title: ev.title,
              eventType: ev.eventType as CalendarEventType,
              startDate,
              endDate,
              isAllDay: ev.isAllDay,
              startTime: ev.startTime ?? null,
              endTime: ev.endTime ?? null,
              description: ev.description ?? null,
              classScope: ev.classScope ?? null,
              googleEventId: ev.googleEventId ?? null,
              syncStatus: ev.syncStatus,
              googleTemplateUrl: buildGoogleCalendarTemplateUrl(
                { title: ev.title, startDate, endDate },
                school.name,
              ),
            };
          }),
          sessions: sessionsRaw.map((s) => ({
            id: s.id,
            schoolId: s.schoolId,
            academicYear: s.academicYear,
            attendanceDate: new Date(s.attendanceDate).toISOString().slice(0, 10),
            mode: s.mode as AttendanceSessionMode,
            className: s.className,
            sectionName: s.sectionName,
            subjectName: s.subjectName,
            periodLabel: s.periodLabel,
            teacherProfileId: s.teacherProfileId ?? null,
            teacherName: s.teacherName ?? null,
            markedByName: s.markedByName,
            totalStudents: s.totalStudents,
            presentCount: s.presentCount,
            absentCount: s.absentCount,
            lateCount: s.lateCount,
            leaveCount: s.leaveCount,
            status: (s.status as "SUBMITTED" | "LOCKED") || "SUBMITTED",
            updatedAt: s.updatedAt.toISOString(),
          })),
        };
      },
      { asPlatformAdmin: true },
    );
  }

  async listSessionsWithEntriesInRange(params: {
    schoolId: string;
    startDateIso: string;
    endDateIso: string;
    className?: string;
    sectionName?: string;
    asPlatformAdmin?: boolean;
  }): Promise<AttendanceSessionRecord[]> {
    const schoolId = this.requireSchoolId(params.schoolId);

    if (process.env.NODE_ENV === "test") {
      const mem = getMemoryStore(schoolId);
      return Object.values(mem.sessions)
        .filter((s) => {
          if (s.attendanceDate < params.startDateIso || s.attendanceDate > params.endDateIso) {
            return false;
          }
          if (
            params.className &&
            params.className !== "ALL" &&
            s.className.toLowerCase() !== params.className.toLowerCase()
          ) {
            return false;
          }
          if (
            params.sectionName &&
            params.sectionName !== "ALL" &&
            s.sectionName.toLowerCase() !== params.sectionName.toLowerCase()
          ) {
            return false;
          }
          return true;
        })
        .sort((a, b) => a.attendanceDate.localeCompare(b.attendanceDate));
    }

    return runTenantAttTx(
      schoolId,
      async (tx) => {
        const startObj = new Date(`${params.startDateIso}T00:00:00Z`);
        const endObj = new Date(`${params.endDateIso}T23:59:59Z`);
        const rows = await tx.attendanceSession.findMany({
          where: {
            schoolId,
            attendanceDate: { gte: startObj, lte: endObj },
            ...(params.className && params.className !== "ALL"
              ? { className: params.className }
              : {}),
            ...(params.sectionName && params.sectionName !== "ALL"
              ? { sectionName: params.sectionName }
              : {}),
          },
          include: { entries: true },
          orderBy: { attendanceDate: "asc" },
          take: 500,
        });

        return rows.map((s) => ({
          id: s.id,
          schoolId: s.schoolId,
          academicYear: s.academicYear,
          attendanceDate: new Date(s.attendanceDate).toISOString().slice(0, 10),
          mode: s.mode as AttendanceSessionMode,
          className: s.className,
          sectionName: s.sectionName,
          subjectName: s.subjectName,
          periodLabel: s.periodLabel,
          teacherProfileId: s.teacherProfileId ?? null,
          teacherName: s.teacherName ?? null,
          markedByName: s.markedByName,
          totalStudents: s.totalStudents,
          presentCount: s.presentCount,
          absentCount: s.absentCount,
          lateCount: s.lateCount,
          leaveCount: s.leaveCount,
          status: (s.status as "SUBMITTED" | "LOCKED") || "SUBMITTED",
          updatedAt: s.updatedAt.toISOString(),
          entries: s.entries.map((e) => ({
            id: e.id,
            schoolId: e.schoolId,
            sessionId: e.sessionId,
            studentId: e.studentId,
            studentName: e.studentName,
            admissionNumber: e.admissionNumber,
            rollNumber: e.rollNumber ?? null,
            status: e.status as StudentMarkStatus,
            remarks: e.remarks ?? null,
            markedByName: e.markedByName,
          })),
        }));
      },
      { asPlatformAdmin: params.asPlatformAdmin },
    );
  }

  async getSessionWithEntriesById(
    explicitSchoolId: string,
    sessionId: string,
    options?: { asPlatformAdmin?: boolean },
  ): Promise<AttendanceSessionRecord | null> {
    const schoolId = this.requireSchoolId(explicitSchoolId);

    if (process.env.NODE_ENV === "test") {
      const mem = getMemoryStore(schoolId);
      return mem.sessions[sessionId] ?? null;
    }

    return runTenantAttTx(
      schoolId,
      async (tx) => {
        const s = await tx.attendanceSession.findFirst({
          where: { id: sessionId, schoolId },
          include: { entries: true },
        });
        if (!s) return null;
        return {
          id: s.id,
          schoolId: s.schoolId,
          academicYear: s.academicYear,
          attendanceDate: new Date(s.attendanceDate).toISOString().slice(0, 10),
          mode: s.mode as AttendanceSessionMode,
          className: s.className,
          sectionName: s.sectionName,
          subjectName: s.subjectName,
          periodLabel: s.periodLabel,
          teacherProfileId: s.teacherProfileId ?? null,
          teacherName: s.teacherName ?? null,
          markedByName: s.markedByName,
          totalStudents: s.totalStudents,
          presentCount: s.presentCount,
          absentCount: s.absentCount,
          lateCount: s.lateCount,
          leaveCount: s.leaveCount,
          status: (s.status as "SUBMITTED" | "LOCKED") || "SUBMITTED",
          updatedAt: s.updatedAt.toISOString(),
          entries: s.entries.map((e) => ({
            id: e.id,
            schoolId: e.schoolId,
            sessionId: e.sessionId,
            studentId: e.studentId,
            studentName: e.studentName,
            admissionNumber: e.admissionNumber,
            rollNumber: e.rollNumber ?? null,
            status: e.status as StudentMarkStatus,
            remarks: e.remarks ?? null,
            markedByName: e.markedByName,
          })),
        };
      },
      options,
    );
  }
}

export const attendanceRepository = new AttendanceRepository();
