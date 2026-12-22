import "server-only";
import { PDFDocument, PageSizes, StandardFonts, rgb } from "pdf-lib";
import { AuthorizationError, ValidationError } from "@/lib/errors";
import { logAuditEvent } from "@/server/security/audit-logger";
import { studentRepository } from "@/server/school/student-repository";
import { attendanceRepository } from "@/server/school/attendance-repository";
import { examsService } from "@/server/school/exams-service";
import { teacherRepository } from "@/server/school/teacher-repository";
import { calculateExamResultsForExam } from "@/modules/exams/calculator";
import type { StudentRecord } from "@/modules/students/types";
import { PDF_COLORS, sanitizePdfText } from "@/server/pdf/core";

export interface TeacherStudentReportActor {
  userId: string;
  userName: string;
  userEmail?: string | null;
  role: string;
  schoolId: string;
  schoolSlug: string;
  schoolName: string;
  ipAddress?: string;
  userAgent?: string;
}

export type TeacherStudentReportType = "list" | "attendance" | "performance" | "subjects";

export interface AttendanceReportRow {
  studentId: string;
  studentName: string;
  rollNumber: string | null;
  admissionNumber: string;
  className: string;
  sectionName: string;
  photoKey: string | null;
  dateStatus: "PRESENT" | "ABSENT" | "LATE" | "ON_LEAVE" | "UNMARKED";
  monthlyPresentDays: number;
  monthlyAbsentDays: number;
  monthlyLeaveDays: number;
  monthlyTotalDays: number;
  monthlyAttendancePct: number | null;
}

export interface PerformanceSubjectRow {
  subjectName: string;
  averagePct: number;
  highestMarks: number;
  maxMarks: number;
  topScorerName: string | null;
  gradedCount: number;
}

export interface PerformanceStudentRow {
  studentId: string;
  studentName: string;
  rollNumber: string | null;
  admissionNumber: string;
  className: string;
  sectionName: string;
  photoKey: string | null;
  obtainedMarks: number;
  maxMarks: number;
  percentage: number;
  resultStatus: "PASS" | "FAIL" | "ABSENT";
  grade: string;
}

export interface TeacherStudentsReportSummaryPayload {
  filters: {
    className: string;
    sectionName: string;
    date: string;
    month: string;
    examId: string | null;
    academicYear: string | null;
  };
  availableExams: Array<{
    examId: string;
    title: string;
    academicYear: string;
    term: string;
    status: string;
  }>;
  availableAcademicYears: string[];
  availableClassSections: Array<{
    className: string;
    sectionName: string;
    studentCount: number;
  }>;
  totalStudents: number;
  attendance: {
    monthLabel: string;
    workingDays: number;
    total: number;
    present: number;
    absent: number;
    onLeave: number;
    late: number;
    ratePct: number | null;
    classAvgPct: number | null;
    rows: AttendanceReportRow[];
  };
  performance: {
    examId: string | null;
    examTitle: string | null;
    overallPct: number | null;
    averageMarks: number | null;
    averageMaxMarks: number | null;
    highestMarks: number | null;
    lowestMarks: number | null;
    passRatePct: number | null;
    subjectAverages: PerformanceSubjectRow[];
    rows: PerformanceStudentRow[];
  };
}

function isLeadershipRole(role: string): boolean {
  const upper = role.toUpperCase();
  return (
    upper === "PLATFORM_SUPER_ADMIN" ||
    upper === "SUPER_ADMIN" ||
    upper === "SCHOOL_ADMIN" ||
    upper === "PRINCIPAL"
  );
}

function monthBounds(dateIso: string): { monthKey: string; startIso: string; endIso: string; label: string } {
  const match = /^(\d{4})-(\d{2})-\d{2}$/.exec(dateIso);
  const year = match ? Number(match[1]) : new Date().getUTCFullYear();
  const monthIdx = match ? Math.max(0, Math.min(11, Number(match[2]) - 1)) : new Date().getUTCMonth();
  const start = new Date(Date.UTC(year, monthIdx, 1));
  const end = new Date(Date.UTC(year, monthIdx + 1, 0));
  const startIso = start.toISOString().slice(0, 10);
  const endIso = end.toISOString().slice(0, 10);
  const label = start.toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  return {
    monthKey: startIso.slice(0, 7),
    startIso,
    endIso,
    label,
  };
}

function normalizeDateStatus(raw?: string | null): AttendanceReportRow["dateStatus"] {
  if (!raw) return "UNMARKED";
  const u = raw.toUpperCase();
  if (u === "PRESENT") return "PRESENT";
  if (u === "ABSENT") return "ABSENT";
  if (u === "LATE") return "LATE";
  if (u === "LEAVE" || u === "ON_LEAVE" || u === "EXCUSED") return "ON_LEAVE";
  return "UNMARKED";
}

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? "");
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function parseRollSortKey(a: StudentRecord, b: StudentRecord): number {
  const ra = (a.currentRollNumber ?? "").trim();
  const rb = (b.currentRollNumber ?? "").trim();
  if (ra && rb) {
    const na = Number(ra);
    const nb = Number(rb);
    if (Number.isFinite(na) && Number.isFinite(nb) && na !== nb) return na - nb;
    const cmp = ra.localeCompare(rb);
    if (cmp !== 0) return cmp;
  }
  return a.studentName.localeCompare(b.studentName);
}

interface ResolvedTeacherScope {
  isLeadership: boolean;
  sectionPairs: Set<string>;
  classNames: Set<string>;
  teacherFound: boolean;
}

async function resolveScope(actor: TeacherStudentReportActor): Promise<ResolvedTeacherScope> {
  const upperRole = actor.role.toUpperCase();
  const isLeadership = isLeadershipRole(upperRole);
  if (isLeadership) {
    return { isLeadership: true, sectionPairs: new Set(), classNames: new Set(), teacherFound: true };
  }
  if (upperRole !== "TEACHER") {
    throw new AuthorizationError("Forbidden: Only Teachers or School Administrators can access student reports.");
  }

  const snap = await teacherRepository.getSnapshot(actor.schoolId, { asPlatformAdmin: false }).catch(() => null);
  const emailLower = (actor.userEmail ?? "").trim().toLowerCase();
  const teacher = snap?.teachers.find(
    (t) =>
      t.userId === actor.userId ||
      (emailLower && t.email && t.email.trim().toLowerCase() === emailLower),
  );

  if (!teacher) {
    return { isLeadership: false, sectionPairs: new Set(), classNames: new Set(), teacherFound: false };
  }

  const classNames = new Set<string>();
  const sectionPairs = new Set<string>();
  for (const alloc of teacher.allocations ?? []) {
    const cls = alloc.className.trim().toLowerCase();
    if (!cls) continue;
    classNames.add(cls);
    const sec = (alloc.sectionName ?? "").trim().toLowerCase();
    sectionPairs.add(sec ? `${cls}::${sec}` : `${cls}::*`);
  }
  return { isLeadership: false, sectionPairs, classNames, teacherFound: true };
}

function matchesScope(scope: ResolvedTeacherScope, className: string, sectionName: string): boolean {
  if (scope.isLeadership) return true;
  if (!scope.teacherFound || scope.classNames.size === 0) return false;
  const cls = className.trim().toLowerCase();
  const sec = (sectionName || "A").trim().toLowerCase();
  return scope.sectionPairs.has(`${cls}::${sec}`) || scope.sectionPairs.has(`${cls}::*`);
}

async function resolveScopedContext(params: {
  actor: TeacherStudentReportActor;
  className?: string;
  sectionName?: string;
  date?: string;
  examId?: string;
  academicYear?: string;
}) {
  const scope = await resolveScope(params.actor);
  const reqClass = (params.className ?? "ALL").trim() || "ALL";
  const reqSection = (params.sectionName ?? "ALL").trim() || "ALL";
  const dateIso =
    params.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date.trim())
      ? params.date.trim()
      : new Date().toISOString().slice(0, 10);
  const academicYearFilter = (params.academicYear ?? "").trim() || null;

  if (!scope.isLeadership && reqClass !== "ALL") {
    const allowed =
      reqSection !== "ALL"
        ? matchesScope(scope, reqClass, reqSection)
        : scope.classNames.has(reqClass.toLowerCase());
    if (!allowed) {
      throw new AuthorizationError("Forbidden: You are not assigned to this class/section.");
    }
  }

  const studentSnap = await studentRepository.getSnapshot(params.actor.schoolId, {
    asPlatformAdmin: scope.isLeadership,
  });

  const nonArchived = studentSnap.students.filter(
    (s) => s.status !== "WITHDRAWN" && s.status !== "ALUMNI",
  );

  const scopedAllStudents = nonArchived.filter((s) =>
    matchesScope(scope, s.currentGrade, s.currentSection || "A"),
  );

  // Build dropdown options from ALL students accessible to actor
  const classSectionCounts = new Map<string, { className: string; sectionName: string; studentCount: number }>();
  const yearSet = new Set<string>();
  for (const s of scopedAllStudents) {
    if (s.currentAcademicYear) yearSet.add(s.currentAcademicYear);
    const cls = s.currentGrade;
    const sec = s.currentSection || "A";
    const key = `${cls.toLowerCase()}::${sec.toLowerCase()}`;
    const existing = classSectionCounts.get(key);
    if (existing) {
      existing.studentCount += 1;
    } else {
      classSectionCounts.set(key, { className: cls, sectionName: sec, studentCount: 1 });
    }
  }

  const filteredStudents = scopedAllStudents
    .filter((s) => {
      if (
        reqClass !== "ALL" &&
        s.currentGrade.trim().toLowerCase() !== reqClass.toLowerCase()
      ) {
        return false;
      }
      if (
        reqSection !== "ALL" &&
        (s.currentSection || "A").trim().toLowerCase() !== reqSection.toLowerCase()
      ) {
        return false;
      }
      if (
        academicYearFilter &&
        academicYearFilter !== "ALL" &&
        s.currentAcademicYear.trim().toLowerCase() !== academicYearFilter.toLowerCase()
      ) {
        return false;
      }
      return true;
    })
    .sort(parseRollSortKey);

  const month = monthBounds(dateIso);
  const [sessions, examsWs] = await Promise.all([
    attendanceRepository
      .listSessionsWithEntriesInRange({
        schoolId: params.actor.schoolId,
        startDateIso: month.startIso,
        endDateIso: month.endIso,
        className: reqClass !== "ALL" ? reqClass : undefined,
        sectionName: reqSection !== "ALL" ? reqSection : undefined,
        asPlatformAdmin: scope.isLeadership,
      })
      .catch(() => []),
    examsService
      .getWorkspace({
        userId: params.actor.userId,
        userName: params.actor.userName,
        userEmail: params.actor.userEmail,
        role: params.actor.role,
        schoolId: params.actor.schoolId,
        schoolSlug: params.actor.schoolSlug,
        schoolName: params.actor.schoolName,
      })
      .catch(() => null),
  ]);

  // Filter sessions strictly to actor's scope
  const scopedSessions = sessions.filter((sess) =>
    matchesScope(scope, sess.className, sess.sectionName),
  );

  // Per-student monthly & date-specific attendance aggregation
  const dateStatusByStudent = new Map<string, AttendanceReportRow["dateStatus"]>();
  const monthlyStats = new Map<string, { present: number; absent: number; leave: number; total: number }>();
  const uniqueDates = new Set<string>();

  for (const sess of scopedSessions) {
    uniqueDates.add(sess.attendanceDate);
    for (const entry of sess.entries ?? []) {
      const status = normalizeDateStatus(entry.status);
      if (sess.attendanceDate === dateIso) {
        dateStatusByStudent.set(entry.studentId, status);
      }
      const stat = monthlyStats.get(entry.studentId) ?? { present: 0, absent: 0, leave: 0, total: 0 };
      if (status !== "UNMARKED") {
        stat.total += 1;
        if (status === "PRESENT" || status === "LATE") stat.present += 1;
        else if (status === "ABSENT") stat.absent += 1;
        else if (status === "ON_LEAVE") stat.leave += 1;
        monthlyStats.set(entry.studentId, stat);
      }
    }
  }

  let presentCount = 0;
  let absentCount = 0;
  let onLeaveCount = 0;
  let lateCount = 0;
  let monthlyPctSum = 0;
  let monthlyPctCount = 0;

  const attendanceRows: AttendanceReportRow[] = filteredStudents.map((s) => {
    const fallbackStatus: AttendanceReportRow["dateStatus"] =
      s.inactiveReason === "ON_LEAVE" ? "ON_LEAVE" : "UNMARKED";
    const dateStatus = dateStatusByStudent.get(s.id) ?? fallbackStatus;
    if (dateStatus === "PRESENT") presentCount += 1;
    else if (dateStatus === "LATE") {
      presentCount += 1;
      lateCount += 1;
    } else if (dateStatus === "ABSENT") absentCount += 1;
    else if (dateStatus === "ON_LEAVE") onLeaveCount += 1;

    const st = monthlyStats.get(s.id);
    const pct = st && st.total > 0 ? round1((st.present / st.total) * 100) : null;
    if (pct !== null) {
      monthlyPctSum += pct;
      monthlyPctCount += 1;
    }
    return {
      studentId: s.id,
      studentName: s.studentName,
      rollNumber: s.currentRollNumber ?? null,
      admissionNumber: s.admissionNumber,
      className: s.currentGrade,
      sectionName: s.currentSection || "A",
      photoKey: s.photoKey ?? null,
      dateStatus,
      monthlyPresentDays: st?.present ?? 0,
      monthlyAbsentDays: st?.absent ?? 0,
      monthlyLeaveDays: st?.leave ?? 0,
      monthlyTotalDays: st?.total ?? 0,
      monthlyAttendancePct: pct,
    };
  });

  const markedOnDate = presentCount + absentCount + onLeaveCount;
  const ratePct = markedOnDate > 0 ? round1((presentCount / markedOnDate) * 100) : null;
  const classAvgPct = monthlyPctCount > 0 ? round1(monthlyPctSum / monthlyPctCount) : null;

  // Performance calculation (reusing canonical exams calculator)
  const availableExams = (examsWs?.exams ?? [])
    .filter((e) => !academicYearFilter || academicYearFilter === "ALL" || e.academicYear === academicYearFilter)
    .map((e) => ({
      examId: e.id,
      title: e.title,
      academicYear: e.academicYear,
      term: e.term,
      status: e.status,
    }));

  const selectedExam =
    (params.examId ? availableExams.find((e) => e.examId === params.examId) : null) ??
    availableExams[0] ??
    null;

  let performanceRows: PerformanceStudentRow[] = [];
  let subjectAverages: PerformanceSubjectRow[] = [];
  let overallPct: number | null = null;
  let averageMarks: number | null = null;
  let averageMaxMarks: number | null = null;
  let highestMarks: number | null = null;
  let lowestMarks: number | null = null;
  let passRatePct: number | null = null;

  if (selectedExam && examsWs && filteredStudents.length > 0) {
    const calculated = calculateExamResultsForExam({
      examId: selectedExam.examId,
      papers: examsWs.papers,
      marks: examsWs.marks,
      students: filteredStudents.map((s) => ({
        id: s.id,
        studentName: s.studentName,
        admissionNumber: s.admissionNumber,
        className: s.currentGrade,
        sectionName: s.currentSection || "A",
        academicYear: s.currentAcademicYear,
      })),
      gradingScale: examsWs.gradingScale,
    });

    const studentById = new Map(filteredStudents.map((s) => [s.id, s]));
    const evaluated = calculated.filter((r) => r.evaluatedCount > 0);
    const subjBuckets = new Map<
      string,
      {
        subjectName: string;
        pctSum: number;
        count: number;
        highestMarks: number;
        maxMarks: number;
        topScorerName: string | null;
      }
    >();

    for (const r of evaluated) {
      for (const subj of r.subjects) {
        if (subj.status === "PENDING") continue;
        const key = subj.subjectName.trim().toLowerCase();
        const b = subjBuckets.get(key) ?? {
          subjectName: subj.subjectName,
          pctSum: 0,
          count: 0,
          highestMarks: -1,
          maxMarks: subj.maxMarks,
          topScorerName: null,
        };
        const marks = subj.marksObtained ?? 0;
        const pct = subj.percentage ?? 0;
        b.pctSum += pct;
        b.count += 1;
        b.maxMarks = Math.max(b.maxMarks, subj.maxMarks);
        if (!subj.isAbsent && marks > b.highestMarks) {
          b.highestMarks = marks;
          b.topScorerName = r.studentName;
        }
        subjBuckets.set(key, b);
      }
    }

    subjectAverages = Array.from(subjBuckets.values())
      .map((b) => ({
        subjectName: b.subjectName,
        averagePct: b.count > 0 ? round1(b.pctSum / b.count) : 0,
        highestMarks: b.highestMarks >= 0 ? b.highestMarks : 0,
        maxMarks: b.maxMarks,
        topScorerName: b.topScorerName,
        gradedCount: b.count,
      }))
      .sort((a, b) => a.subjectName.localeCompare(b.subjectName));

    performanceRows = evaluated
      .map((r) => {
        const stu = studentById.get(r.studentId);
        const resultStatus: PerformanceStudentRow["resultStatus"] =
          r.absentSubjects === r.evaluatedCount && r.evaluatedCount > 0
            ? "ABSENT"
            : r.overallStatus === "PASS"
              ? "PASS"
              : "FAIL";
        return {
          studentId: r.studentId,
          studentName: r.studentName,
          rollNumber: stu?.currentRollNumber ?? null,
          admissionNumber: r.admissionNumber,
          className: r.className,
          sectionName: r.sectionName,
          photoKey: stu?.photoKey ?? null,
          obtainedMarks: r.totalObtainedMarks,
          maxMarks: r.totalMaxMarks,
          percentage: round1(r.percentage),
          resultStatus,
          grade: r.grade,
        };
      })
      .sort((a, b) => b.percentage - a.percentage || a.studentName.localeCompare(b.studentName));

    if (performanceRows.length > 0) {
      const pctSum = performanceRows.reduce((acc, r) => acc + r.percentage, 0);
      const obtSum = performanceRows.reduce((acc, r) => acc + r.obtainedMarks, 0);
      const maxSum = performanceRows.reduce((acc, r) => acc + r.maxMarks, 0);
      const passCount = performanceRows.filter((r) => r.resultStatus === "PASS").length;
      overallPct = round1(pctSum / performanceRows.length);
      averageMarks = round1(obtSum / performanceRows.length);
      averageMaxMarks = round1(maxSum / performanceRows.length);
      highestMarks = Math.max(...performanceRows.map((r) => r.obtainedMarks));
      lowestMarks = Math.min(...performanceRows.map((r) => r.obtainedMarks));
      passRatePct = round1((passCount / performanceRows.length) * 100);
    }
  }

  return {
    filteredStudents,
    summary: {
      filters: {
        className: reqClass,
        sectionName: reqSection,
        date: dateIso,
        month: month.monthKey,
        examId: selectedExam?.examId ?? null,
        academicYear: academicYearFilter,
      },
      availableExams,
      availableAcademicYears: Array.from(yearSet).sort().reverse(),
      availableClassSections: Array.from(classSectionCounts.values()).sort(
        (a, b) => a.className.localeCompare(b.className) || a.sectionName.localeCompare(b.sectionName),
      ),
      totalStudents: filteredStudents.length,
      attendance: {
        monthLabel: month.label,
        workingDays: uniqueDates.size,
        total: filteredStudents.length,
        present: presentCount,
        absent: absentCount,
        onLeave: onLeaveCount,
        late: lateCount,
        ratePct,
        classAvgPct,
        rows: attendanceRows,
      },
      performance: {
        examId: selectedExam?.examId ?? null,
        examTitle: selectedExam?.title ?? null,
        overallPct,
        averageMarks,
        averageMaxMarks,
        highestMarks,
        lowestMarks,
        passRatePct,
        subjectAverages,
        rows: performanceRows,
      },
    } satisfies TeacherStudentsReportSummaryPayload,
  };
}

export async function getTeacherStudentsReportSummary(params: {
  actor: TeacherStudentReportActor;
  className?: string;
  sectionName?: string;
  date?: string;
  examId?: string;
  academicYear?: string;
}): Promise<TeacherStudentsReportSummaryPayload> {
  const { summary } = await resolveScopedContext(params);
  return summary;
}

export async function exportTeacherStudentsReportCsv(params: {
  actor: TeacherStudentReportActor;
  reportType: TeacherStudentReportType;
  className?: string;
  sectionName?: string;
  date?: string;
  examId?: string;
  academicYear?: string;
}): Promise<{ filename: string; csv: string }> {
  const { filteredStudents, summary } = await resolveScopedContext(params);

  let headers: string[] = [];
  let rows: Array<Array<unknown>> = [];

  if (params.reportType === "list") {
    headers = [
      "Admission No",
      "Roll No",
      "Student Name",
      "Class",
      "Section",
      "Academic Year",
      "Gender",
      "DOB",
      "Status",
      "Guardian Name",
      "Guardian Phone",
      "Guardian Email",
    ];
    rows = filteredStudents.map((s) => [
      s.admissionNumber,
      s.currentRollNumber ?? "",
      s.studentName,
      s.currentGrade,
      s.currentSection || "A",
      s.currentAcademicYear,
      s.gender ?? "",
      s.dateOfBirth ?? "",
      s.inactiveReason === "ON_LEAVE" ? "ON_LEAVE" : s.status,
      s.guardianName,
      s.guardianPhone,
      s.guardianEmail ?? "",
    ]);
  } else if (params.reportType === "attendance") {
    headers = [
      "Admission No",
      "Roll No",
      "Student Name",
      "Class",
      "Section",
      `Status (${summary.filters.date})`,
      "Monthly Present",
      "Monthly Absent",
      "Monthly Leave",
      "Monthly Working Days",
      "Monthly %",
    ];
    rows = summary.attendance.rows.map((r) => [
      r.admissionNumber,
      r.rollNumber ?? "",
      r.studentName,
      r.className,
      r.sectionName,
      r.dateStatus,
      r.monthlyPresentDays,
      r.monthlyAbsentDays,
      r.monthlyLeaveDays,
      r.monthlyTotalDays,
      r.monthlyAttendancePct !== null ? `${r.monthlyAttendancePct}%` : "N/A",
    ]);
  } else if (params.reportType === "performance") {
    headers = [
      "Admission No",
      "Roll No",
      "Student Name",
      "Class",
      "Section",
      "Exam",
      "Obtained Marks",
      "Max Marks",
      "Percentage",
      "Result",
      "Grade",
    ];
    rows = summary.performance.rows.map((r) => [
      r.admissionNumber,
      r.rollNumber ?? "",
      r.studentName,
      r.className,
      r.sectionName,
      summary.performance.examTitle ?? "N/A",
      r.obtainedMarks,
      r.maxMarks,
      `${r.percentage}%`,
      r.resultStatus,
      r.grade,
    ]);
  } else if (params.reportType === "subjects") {
    headers = [
      "Subject",
      "Exam",
      "Average %",
      "Highest Marks",
      "Max Marks",
      "Top Scorer",
      "Graded Students",
    ];
    rows = summary.performance.subjectAverages.map((s) => [
      s.subjectName,
      summary.performance.examTitle ?? "N/A",
      `${s.averagePct}%`,
      s.highestMarks,
      s.maxMarks,
      s.topScorerName ?? "N/A",
      s.gradedCount,
    ]);
  } else {
    throw new ValidationError("Invalid report type.");
  }

  const csvLines = [
    headers.map(escapeCsvCell).join(","),
    ...rows.map((r) => r.map(escapeCsvCell).join(",")),
  ];
  // UTF-8 BOM ensures Excel opens Unicode cleanly
  const csv = `\uFEFF${csvLines.join("\r\n")}`;
  const safeSlug = params.actor.schoolSlug.replace(/[^a-zA-Z0-9_-]/g, "");
  const filename = `${safeSlug}-student-${params.reportType}-${summary.filters.date}.csv`;

  await logAuditEvent({
    schoolId: params.actor.schoolId,
    actorId: params.actor.userId,
    action: "STUDENT_REPORT_EXPORTED",
    entityType: "StudentReport",
    entityId: params.reportType,
    details: {
      format: "csv",
      className: summary.filters.className,
      sectionName: summary.filters.sectionName,
      rowCount: rows.length,
    },
    ipAddress: params.actor.ipAddress,
    userAgent: params.actor.userAgent,
  });

  return { filename, csv };
}

export async function exportTeacherStudentsReportPdf(params: {
  actor: TeacherStudentReportActor;
  reportType: TeacherStudentReportType;
  className?: string;
  sectionName?: string;
  date?: string;
  examId?: string;
  academicYear?: string;
}): Promise<{ filename: string; buffer: Buffer; pageCount: number }> {
  const { filteredStudents, summary } = await resolveScopedContext(params);

  const titleByType: Record<TeacherStudentReportType, string> = {
    list: "Student List Report",
    attendance: `Student Attendance Report (${summary.attendance.monthLabel})`,
    performance: `Academic Performance Report${summary.performance.examTitle ? ` - ${summary.performance.examTitle}` : ""}`,
    subjects: `Subject-Wise Performance Report${summary.performance.examTitle ? ` - ${summary.performance.examTitle}` : ""}`,
  };

  let columns: Array<{ label: string; width: number }> = [];
  let rows: string[][] = [];

  if (params.reportType === "list") {
    columns = [
      { label: "Adm No", width: 65 },
      { label: "Roll", width: 42 },
      { label: "Student Name", width: 138 },
      { label: "Class", width: 70 },
      { label: "Status", width: 60 },
      { label: "Guardian Phone", width: 140 },
    ];
    rows = filteredStudents.map((s) => [
      s.admissionNumber,
      s.currentRollNumber ?? "-",
      s.studentName,
      `${s.currentGrade}-${s.currentSection || "A"}`,
      s.inactiveReason === "ON_LEAVE" ? "ON LEAVE" : s.status,
      `${s.guardianName} (${s.guardianPhone})`,
    ]);
  } else if (params.reportType === "attendance") {
    columns = [
      { label: "Roll", width: 44 },
      { label: "Student Name", width: 155 },
      { label: "Class", width: 72 },
      { label: "Date Status", width: 82 },
      { label: "P / A / L", width: 82 },
      { label: "Monthly %", width: 80 },
    ];
    rows = summary.attendance.rows.map((r) => [
      r.rollNumber ?? "-",
      r.studentName,
      `${r.className}-${r.sectionName}`,
      r.dateStatus,
      `${r.monthlyPresentDays} / ${r.monthlyAbsentDays} / ${r.monthlyLeaveDays}`,
      r.monthlyAttendancePct !== null ? `${r.monthlyAttendancePct}%` : "N/A",
    ]);
  } else if (params.reportType === "performance") {
    columns = [
      { label: "Roll", width: 42 },
      { label: "Student Name", width: 165 },
      { label: "Class", width: 75 },
      { label: "Marks", width: 88 },
      { label: "Percent", width: 65 },
      { label: "Status / Grade", width: 80 },
    ];
    rows = summary.performance.rows.map((r) => [
      r.rollNumber ?? "-",
      r.studentName,
      `${r.className}-${r.sectionName}`,
      `${r.obtainedMarks} / ${r.maxMarks}`,
      `${r.percentage}%`,
      `${r.resultStatus} (${r.grade})`,
    ]);
  } else {
    columns = [
      { label: "Subject", width: 145 },
      { label: "Average %", width: 80 },
      { label: "Highest", width: 85 },
      { label: "Top Scorer", width: 135 },
      { label: "Graded", width: 70 },
    ];
    rows = summary.performance.subjectAverages.map((s) => [
      s.subjectName,
      `${s.averagePct}%`,
      `${s.highestMarks} / ${s.maxMarks}`,
      s.topScorerName ?? "-",
      String(s.gradedCount),
    ]);
  }

  const pdfDoc = await PDFDocument.create();
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontReg = await pdfDoc.embedFont(StandardFonts.Helvetica);

  const [pageW, pageH] = PageSizes.A4;
  const marginX = 40;
  const rowH = 22;

  let page = pdfDoc.addPage([pageW, pageH]);
  let pageNum = 1;

  const drawHeader = () => {
    page.drawRectangle({
      x: 0,
      y: pageH - 86,
      width: pageW,
      height: 86,
      color: PDF_COLORS.primary,
    });
    page.drawText(sanitizePdfText(params.actor.schoolName, "ScholoNix School"), {
      x: marginX,
      y: pageH - 36,
      size: 16,
      font: fontBold,
      color: rgb(1, 1, 1),
    });
    page.drawText(sanitizePdfText(titleByType[params.reportType]), {
      x: marginX,
      y: pageH - 56,
      size: 11,
      font: fontReg,
      color: rgb(0.92, 0.9, 1),
    });
    const scopeLabel = `Class: ${summary.filters.className}  |  Section: ${summary.filters.sectionName}  |  Date: ${summary.filters.date}  |  Students: ${summary.totalStudents}`;
    page.drawText(sanitizePdfText(scopeLabel), {
      x: marginX,
      y: pageH - 74,
      size: 8.5,
      font: fontReg,
      color: rgb(0.86, 0.88, 1),
    });
  };

  const drawTableHeader = (y: number) => {
    page.drawRectangle({
      x: marginX,
      y: y - 16,
      width: pageW - marginX * 2,
      height: 22,
      color: PDF_COLORS.soft,
    });
    let x = marginX + 6;
    for (const col of columns) {
      page.drawText(sanitizePdfText(col.label), {
        x,
        y: y - 9,
        size: 8.5,
        font: fontBold,
        color: PDF_COLORS.primaryDark,
      });
      x += col.width;
    }
    return y - 22;
  };

  const drawFooter = () => {
    page.drawText(
      sanitizePdfText(`Generated by ${params.actor.userName} via ScholoNix  |  Page ${pageNum}`),
      {
        x: marginX,
        y: 22,
        size: 7.5,
        font: fontReg,
        color: PDF_COLORS.light,
      },
    );
  };

  drawHeader();
  let y = drawTableHeader(pageH - 110);

  if (rows.length === 0) {
    page.drawText("No records found for the selected class, section, and period.", {
      x: marginX + 6,
      y: y - 18,
      size: 9.5,
      font: fontReg,
      color: PDF_COLORS.muted,
    });
  } else {
    rows.forEach((row, idx) => {
      if (y < 58) {
        drawFooter();
        page = pdfDoc.addPage([pageW, pageH]);
        pageNum += 1;
        drawHeader();
        y = drawTableHeader(pageH - 110);
      }
      if (idx % 2 === 1) {
        page.drawRectangle({
          x: marginX,
          y: y - rowH + 6,
          width: pageW - marginX * 2,
          height: rowH,
          color: PDF_COLORS.softAlt,
        });
      }
      let x = marginX + 6;
      row.forEach((cell, cIdx) => {
        const col = columns[cIdx]!;
        const text = sanitizePdfText(cell, "-");
        const maxChars = Math.max(6, Math.floor(col.width / 4.8));
        const clipped = text.length > maxChars ? `${text.slice(0, maxChars - 1)}…` : text;
        page.drawText(clipped.replace("…", "..."), {
          x,
          y: y - 9,
          size: 8.2,
          font: fontReg,
          color: PDF_COLORS.ink,
        });
        x += col.width;
      });
      y -= rowH;
    });
  }

  drawFooter();
  const pdfBytes = await pdfDoc.save();
  const safeSlug = params.actor.schoolSlug.replace(/[^a-zA-Z0-9_-]/g, "");
  const filename = `${safeSlug}-student-${params.reportType}-${summary.filters.date}.pdf`;

  await logAuditEvent({
    schoolId: params.actor.schoolId,
    actorId: params.actor.userId,
    action: "STUDENT_REPORT_EXPORTED",
    entityType: "StudentReport",
    entityId: params.reportType,
    details: {
      format: "pdf",
      className: summary.filters.className,
      sectionName: summary.filters.sectionName,
      rowCount: rows.length,
    },
    ipAddress: params.actor.ipAddress,
    userAgent: params.actor.userAgent,
  });

  return { filename, buffer: Buffer.from(pdfBytes), pageCount: pdfDoc.getPageCount() };
}
