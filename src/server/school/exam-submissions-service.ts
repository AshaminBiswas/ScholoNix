import "server-only";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import { authRepository } from "@/server/auth/auth-repository";
import { studentRepository } from "@/server/school/student-repository";
import { portalService, type PortalActorContext } from "@/server/school/portal-service";
import { portalCoreStore } from "@/server/school/portal-core-store";
import {
  buildExamSubmissionKey,
  examSubmissionsRepository,
} from "@/server/school/exam-submissions-repository";
import { logAuditEvent } from "@/server/security/audit-logger";
import { logger } from "@/lib/logger";
import { AuthorizationError, NotFoundError, ValidationError } from "@/lib/errors";
import type {
  ExamSubmissionAnswerItem,
  ExamSubmissionClassRow,
  ExamSubmissionExamOption,
  ExamSubmissionExportFormat,
  ExamSubmissionSource,
  ExamSubmissionStatus,
  ExamSubmissionStudentRow,
  ExamSubmissionSummaryStats,
  ExamSubmissionTrendPoint,
  ExamSubmissionsWorkspaceResponse,
} from "@/modules/exam-submissions/types";
import type {
  TeacherExamPaperOption,
  TeacherMockExamItem,
} from "@/modules/school/portals";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function formatSubmittedLabel(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const day = d.getDate();
  const month = MONTHS[d.getMonth()] ?? "Jan";
  let hours = d.getHours();
  const mins = String(d.getMinutes()).padStart(2, "0");
  const ampm = hours >= 12 ? "PM" : "AM";
  hours = hours % 12 || 12;
  return `${day} ${month}, ${hours}:${mins} ${ampm}`;
}

function formatTrendDateLabel(isoDate: string | null | undefined): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}/.test(isoDate)) return "Today";
  const d = new Date(`${isoDate.slice(0, 10)}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()] ?? "Jan"}`;
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? "" : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function buildExamOptions(params: {
  mockExams: TeacherMockExamItem[];
  assignedExamPapers: TeacherExamPaperOption[];
}): ExamSubmissionExamOption[] {
  const options: ExamSubmissionExamOption[] = [];

  for (const mx of params.mockExams) {
    options.push({
      id: mx.id,
      source: "mock",
      examId: mx.id,
      paperId: null,
      title: mx.title,
      subjectName: mx.subjectName,
      className: mx.className,
      sectionName: mx.sectionName || "A",
      examType: mx.examType || "Unit Test",
      status: mx.status,
      scheduledDate: mx.scheduledDate,
      startTime: mx.startTime ?? null,
      endTime: mx.endTime ?? null,
      totalMarks: mx.totalMarks,
      passingMarks: mx.passingMarks,
      totalQuestions: mx.questions.length,
      acceptingSubmissions: mx.status !== "COMPLETED",
    });
  }

  for (const paper of params.assignedExamPapers) {
    if (paper.examId.startsWith("mock-exam-")) continue;
    const rawStatus = paper.paperStatus ?? paper.examStatus ?? "PUBLISHED";
    options.push({
      id: paper.paperId,
      source: "paper",
      examId: paper.examId,
      paperId: paper.paperId,
      title: `${paper.examTitle} (${paper.subjectName})`,
      subjectName: paper.subjectName,
      className: paper.className,
      sectionName: paper.sectionName || "A",
      examType: paper.examTypeLabel || paper.term || "Exam Paper",
      status: rawStatus,
      scheduledDate: paper.examDate,
      startTime: paper.startTime || null,
      endTime: paper.endTime || null,
      totalMarks: paper.maxMarks,
      passingMarks: paper.passingMarks,
      totalQuestions: 0,
      acceptingSubmissions: rawStatus !== "COMPLETED",
    });
  }

  return options.sort((a, b) => (a.scheduledDate < b.scheduledDate ? 1 : -1));
}

function buildTrendBuckets(rows: ExamSubmissionStudentRow[]): ExamSubmissionTrendPoint[] {
  const labels = ["9a", "9:30", "10a", "10:30", "11a", "11:30", "12p+"];
  const counts = new Array<number>(labels.length).fill(0);

  for (const row of rows) {
    if (row.status !== "SUBMITTED" || !row.submittedAt) continue;
    const d = new Date(row.submittedAt);
    if (Number.isNaN(d.getTime())) continue;
    const minutes = d.getHours() * 60 + d.getMinutes();
    if (minutes < 9 * 60 + 30) counts[0]! += 1;
    else if (minutes < 10 * 60) counts[1]! += 1;
    else if (minutes < 10 * 60 + 30) counts[2]! += 1;
    else if (minutes < 11 * 60) counts[3]! += 1;
    else if (minutes < 11 * 60 + 30) counts[4]! += 1;
    else if (minutes < 12 * 60) counts[5]! += 1;
    else counts[6]! += 1;
  }

  const maxCount = Math.max(1, ...counts);
  return labels.map((label, idx) => ({
    label,
    count: counts[idx]!,
    pctOfMax: counts[idx]! > 0 ? Math.max(18, Math.round((counts[idx]! / maxCount) * 100)) : 8,
  }));
}

async function resolveStudentRecipientUserIds(
  schoolId: string,
  phones: string[],
): Promise<string[]> {
  if (
    process.env.NODE_ENV === "test" ||
    !hasConfiguredDatabaseUrl() ||
    !(await authRepository.canUsePrismaForPlatform())
  ) {
    return [];
  }
  const cleanPhones = Array.from(new Set(phones.map((p) => p.trim()).filter(Boolean)));
  if (cleanPhones.length === 0) return [];
  try {
    return await db
      .$transaction(async (tx) => {
        await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
        const users = await tx.user.findMany({
          where: {
            schoolId,
            status: "ACTIVE",
            role: { in: ["STUDENT", "PARENT"] },
            phone: { in: cleanPhones },
          },
          select: { id: true },
          take: 250,
        });
        return users.map((u) => u.id);
      })
      .catch(() => []);
  } catch {
    return [];
  }
}

function deriveSummaryAndBreakdown(rows: ExamSubmissionStudentRow[]): {
  summary: ExamSubmissionSummaryStats;
  classBreakdown: ExamSubmissionClassRow[];
} {
  const totalStudents = rows.length;
  const submittedRows = rows.filter((r) => r.status === "SUBMITTED");
  const pendingCount = rows.filter((r) => r.status === "PENDING").length;
  const notAttemptedCount = rows.filter((r) => r.status === "NOT_ATTEMPTED").length;
  const submittedCount = submittedRows.length;

  const submittedPct = totalStudents > 0 ? Math.round((submittedCount / totalStudents) * 100) : 0;
  const pendingPct = totalStudents > 0 ? Math.round((pendingCount / totalStudents) * 100) : 0;
  const notAttemptedPct =
    totalStudents > 0 ? Math.max(0, 100 - submittedPct - pendingPct) : 0;

  const timed = submittedRows.filter((r) => r.timeSpentMinutes > 0);
  const averageTimeMinutes =
    timed.length > 0
      ? Math.round(timed.reduce((acc, r) => acc + r.timeSpentMinutes, 0) / timed.length)
      : 0;

  const groupMap = new Map<string, ExamSubmissionStudentRow[]>();
  for (const r of rows) {
    const sec = r.sectionName || "A";
    const key = `${r.className}:::${sec}`;
    const list = groupMap.get(key) ?? [];
    list.push(r);
    groupMap.set(key, list);
  }

  const classBreakdown: ExamSubmissionClassRow[] = Array.from(groupMap.entries()).map(
    ([, groupRows]) => {
      const first = groupRows[0]!;
      const total = groupRows.length;
      const sub = groupRows.filter((g) => g.status === "SUBMITTED").length;
      const pen = groupRows.filter((g) => g.status === "PENDING").length;
      const na = groupRows.filter((g) => g.status === "NOT_ATTEMPTED").length;
      const cleanCls = first.className.replace(/^class\s+/i, "");
      return {
        className: first.className,
        sectionName: first.sectionName || "A",
        label: `${cleanCls} – ${first.sectionName || "A"}`,
        totalStudents: total,
        submittedCount: sub,
        pendingCount: pen,
        notAttemptedCount: na,
        submissionRatePct: total > 0 ? Math.round((sub / total) * 100) : 0,
      };
    },
  );

  return {
    summary: {
      totalStudents,
      submittedCount,
      pendingCount,
      notAttemptedCount,
      submittedPct,
      pendingPct,
      notAttemptedPct,
      averageTimeMinutes,
    },
    classBreakdown,
  };
}

export const examSubmissionsService = {
  async getWorkspace(
    actor: PortalActorContext,
    query: {
      examId?: string;
      examSource?: ExamSubmissionSource;
      search?: string;
      status?: "all" | ExamSubmissionStatus;
      sectionName?: string;
      dateFilter?: string;
      page?: number;
      pageSize?: number;
    },
  ): Promise<ExamSubmissionsWorkspaceResponse> {
    const portal = await portalService.getTeacherPortalData(actor);
    const availableExams = buildExamOptions({
      mockExams: portal.mockExams ?? [],
      assignedExamPapers: portal.assignedExamPapers ?? [],
    });

    const requestedExamId = query.examId?.trim();
    const selectedExam =
      (requestedExamId
        ? availableExams.find(
            (opt) =>
              (opt.id === requestedExamId ||
                opt.examId === requestedExamId ||
                opt.paperId === requestedExamId) &&
              (!query.examSource || opt.source === query.examSource),
          )
        : availableExams[0]) ??
      availableExams[0] ??
      null;

    if (!selectedExam) {
      return {
        selectedExam: null,
        availableExams: [],
        summary: {
          totalStudents: 0,
          submittedCount: 0,
          pendingCount: 0,
          notAttemptedCount: 0,
          submittedPct: 0,
          pendingPct: 0,
          notAttemptedPct: 0,
          averageTimeMinutes: 0,
        },
        trend: buildTrendBuckets([]),
        trendDateLabel: "No schedule",
        classBreakdown: [],
        rows: [],
        totalFiltered: 0,
        page: 1,
        pageSize: query.pageSize ?? 10,
        totalPages: 1,
      };
    }

    const examKey = buildExamSubmissionKey(selectedExam.source, selectedExam.id);
    const storedRecords = await examSubmissionsRepository.listByExam({
      schoolId: actor.schoolId,
      examKey,
    });
    const storedByStudentId = new Map(storedRecords.map((r) => [r.studentId, r]));

    const roster = (portal.rosterStudents ?? []).filter((stu) => {
      if (stu.className.trim().toLowerCase() !== selectedExam.className.trim().toLowerCase()) {
        return false;
      }
      const targetSec = selectedExam.sectionName.trim().toLowerCase();
      if (targetSec && targetSec !== "all") {
        return (stu.sectionName || "A").trim().toLowerCase() === targetSec;
      }
      return true;
    });

    const sortedRoster = [...roster].sort((a, b) => {
      const ra = a.rollNumber ?? "";
      const rb = b.rollNumber ?? "";
      if (ra && rb && ra !== rb) return ra.localeCompare(rb, undefined, { numeric: true });
      return a.studentName.localeCompare(b.studentName);
    });

    const mockExam =
      selectedExam.source === "mock"
        ? (portal.mockExams ?? []).find((m) => m.id === selectedExam.id) ?? null
        : null;

    const mockMarksByStudent = new Map(
      (mockExam?.marks ?? []).map((m) => [m.studentId, m]),
    );
    const paperMarksByStudent = new Map(
      (portal.existingExamMarks ?? [])
        .filter((m) => m.paperId === selectedExam.id || m.examId === selectedExam.examId)
        .map((m) => [m.studentId, m]),
    );

    const allRows: ExamSubmissionStudentRow[] = sortedRoster.map((stu, index) => {
      const stored = storedByStudentId.get(stu.studentId);
      const mockMark = mockMarksByStudent.get(stu.studentId);
      const paperMark = paperMarksByStudent.get(stu.studentId);
      const mark = mockMark ?? paperMark ?? null;

      let status: ExamSubmissionStatus = selectedExam.acceptingSubmissions
        ? "PENDING"
        : "NOT_ATTEMPTED";
      let submittedAt: string | null = null;
      let questionsAttempted = 0;
      let timeSpentMinutes = 0;
      let answers: ExamSubmissionAnswerItem[] = [];
      let teacherFeedback: string | null = null;

      if (stored) {
        status = stored.status;
        submittedAt = stored.submittedAt;
        questionsAttempted = stored.questionsAttempted;
        timeSpentMinutes = stored.timeSpentMinutes;
        answers = stored.answers;
        teacherFeedback = stored.teacherFeedback;
      } else if (mark) {
        if (!mark.isAbsent && mark.marksObtained !== null) {
          status = "SUBMITTED";
          submittedAt =
            (mockMark && "updatedAt" in mockMark ? mockMark.updatedAt : null) ??
            (selectedExam.scheduledDate ? `${selectedExam.scheduledDate}T10:45:00.000Z` : null);
          questionsAttempted = selectedExam.totalQuestions;
        } else if (mark.isAbsent) {
          status = "NOT_ATTEMPTED";
        }
      }

      const marksObtained =
        mark && !mark.isAbsent && mark.marksObtained !== null ? mark.marksObtained : null;

      return {
        id: stored?.id ?? `${examKey}:${stu.studentId}`,
        examId: selectedExam.id,
        examSource: selectedExam.source,
        studentId: stu.studentId,
        admissionNumber: stu.admissionNumber,
        studentName: stu.studentName,
        rollNumber: stu.rollNumber?.trim() || String(index + 1).padStart(3, "0"),
        className: stu.className,
        sectionName: stu.sectionName || "A",
        photoUrl: null,
        status,
        submittedAt,
        submittedLabel: formatSubmittedLabel(submittedAt),
        questionsAttempted,
        totalQuestions: selectedExam.totalQuestions || answers.length,
        timeSpentMinutes,
        marksObtained,
        totalMarks: selectedExam.totalMarks,
        answers,
        teacherFeedback,
        reminderSentAt: stored?.reminderSentAt ?? null,
        reminderCount: stored?.reminderCount ?? 0,
      };
    });

    const { summary, classBreakdown } = deriveSummaryAndBreakdown(allRows);
    const trend = buildTrendBuckets(allRows);

    const searchQ = query.search?.trim().toLowerCase() ?? "";
    const statusFilter = query.status ?? "all";
    const sectionFilter = query.sectionName?.trim().toLowerCase();
    const dateFilter = query.dateFilter?.trim();

    const filteredRows = allRows.filter((row) => {
      if (statusFilter !== "all" && row.status !== statusFilter) return false;
      if (
        sectionFilter &&
        sectionFilter !== "all" &&
        row.sectionName.trim().toLowerCase() !== sectionFilter
      ) {
        return false;
      }
      if (dateFilter && dateFilter !== "all") {
        if (dateFilter === "none" && row.submittedAt !== null) return false;
        if (dateFilter !== "none" && (!row.submittedAt || !row.submittedAt.startsWith(dateFilter))) {
          return false;
        }
      }
      if (searchQ) {
        const hay =
          `${row.studentName} ${row.rollNumber} ${row.admissionNumber}`.toLowerCase();
        if (!hay.includes(searchQ)) return false;
      }
      return true;
    });

    const pageSize = Math.min(100, Math.max(1, query.pageSize ?? 10));
    const totalFiltered = filteredRows.length;
    const totalPages = Math.max(1, Math.ceil(totalFiltered / pageSize));
    const page = Math.min(totalPages, Math.max(1, query.page ?? 1));
    const start = (page - 1) * pageSize;

    logger.info(
      {
        schoolId: actor.schoolId,
        examId: selectedExam.id,
        totalStudents: summary.totalStudents,
        submittedCount: summary.submittedCount,
      },
      "Exam submissions workspace loaded",
    );

    return {
      selectedExam,
      availableExams,
      summary,
      trend,
      trendDateLabel: formatTrendDateLabel(selectedExam.scheduledDate),
      classBreakdown,
      rows: filteredRows.slice(start, start + pageSize),
      totalFiltered,
      page,
      pageSize,
      totalPages,
    };
  },

  async sendReminder(
    actor: PortalActorContext,
    input: {
      examId: string;
      examSource: ExamSubmissionSource;
      studentId: string;
      message?: string | null;
    },
  ) {
    const ws = await this.getWorkspace(actor, {
      examId: input.examId,
      examSource: input.examSource,
      pageSize: 100,
    });
    if (!ws.selectedExam) {
      throw new NotFoundError("Exam");
    }
    await portalService.resolveTeacherScope(
      actor,
      ws.selectedExam.className,
      ws.selectedExam.sectionName,
      ws.selectedExam.subjectName,
    );

    const studentSnap = await studentRepository.getSnapshot(actor.schoolId, {
      asPlatformAdmin: true,
    });
    const student = studentSnap.students.find((s) => s.id === input.studentId);
    if (!student) {
      throw new NotFoundError("Student");
    }
    if (
      student.currentGrade.trim().toLowerCase() !==
      ws.selectedExam.className.trim().toLowerCase()
    ) {
      throw new AuthorizationError(
        `Forbidden: Student ${student.studentName} is not in ${ws.selectedExam.className}.`,
      );
    }

    const phones = [student.guardianPhone].filter((p): p is string => Boolean(p?.trim()));
    const recipientUserIds = await resolveStudentRecipientUserIds(actor.schoolId, phones);

    const cleanMessage =
      input.message?.trim() ||
      `Reminder: Please complete and submit "${ws.selectedExam.title}" (${ws.selectedExam.subjectName}).`;

    if (recipientUserIds.length > 0) {
      await portalCoreStore.addPortalNotifications({
        schoolId: actor.schoolId,
        items: recipientUserIds.map((uid) => ({
          targetUserId: uid,
          title: `Exam Submission Reminder · ${ws.selectedExam!.title}`,
          message: cleanMessage,
          category: "EXAMS",
        })),
      });
    }

    const examKey = buildExamSubmissionKey(ws.selectedExam.source, ws.selectedExam.id);
    const record = await examSubmissionsRepository.upsertSubmission({
      schoolId: actor.schoolId,
      examKey,
      examId: ws.selectedExam.id,
      examSource: ws.selectedExam.source,
      studentId: student.id,
      incrementReminder: true,
      reminderSentAt: new Date().toISOString(),
    });

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "EXAM_SUBMISSION_REMINDER_SENT",
      entityType: "exam_submissions",
      entityId: record.id,
      details: {
        examId: ws.selectedExam.id,
        examTitle: ws.selectedExam.title,
        studentId: student.id,
        studentName: student.studentName,
        recipientCount: recipientUserIds.length,
      },
    });

    return {
      sent: true,
      studentId: student.id,
      studentName: student.studentName,
      recipientCount: recipientUserIds.length,
      reminderSentAt: record.reminderSentAt,
      reminderCount: record.reminderCount,
    };
  },

  async bulkSendReminders(
    actor: PortalActorContext,
    input: {
      examId: string;
      examSource: ExamSubmissionSource;
      studentIds?: string[];
      statuses?: Array<"PENDING" | "NOT_ATTEMPTED">;
      message?: string | null;
    },
  ) {
    const ws = await this.getWorkspace(actor, {
      examId: input.examId,
      examSource: input.examSource,
      pageSize: 100,
    });
    if (!ws.selectedExam) {
      throw new NotFoundError("Exam");
    }
    await portalService.resolveTeacherScope(
      actor,
      ws.selectedExam.className,
      ws.selectedExam.sectionName,
      ws.selectedExam.subjectName,
    );

    const allowedStatuses = new Set(input.statuses ?? ["PENDING", "NOT_ATTEMPTED"]);
    const idFilter = input.studentIds && input.studentIds.length > 0 ? new Set(input.studentIds) : null;
    const targets = ws.rows.filter((r) => {
      if (idFilter && !idFilter.has(r.studentId)) return false;
      return allowedStatuses.has(r.status as "PENDING" | "NOT_ATTEMPTED");
    });

    if (targets.length === 0) {
      return { sentCount: 0, recipientCount: 0 };
    }

    const studentSnap = await studentRepository.getSnapshot(actor.schoolId, {
      asPlatformAdmin: true,
    });
    const stuMap = new Map(studentSnap.students.map((s) => [s.id, s]));
    const phones = targets
      .map((t) => stuMap.get(t.studentId)?.guardianPhone)
      .filter((p): p is string => Boolean(p?.trim()));

    const recipientUserIds = await resolveStudentRecipientUserIds(actor.schoolId, phones);
    const cleanMessage =
      input.message?.trim() ||
      `Reminder: Your submission for "${ws.selectedExam.title}" (${ws.selectedExam.subjectName}) is pending.`;

    if (recipientUserIds.length > 0) {
      await portalCoreStore.addPortalNotifications({
        schoolId: actor.schoolId,
        items: recipientUserIds.map((uid) => ({
          targetUserId: uid,
          title: `Exam Submission Reminder · ${ws.selectedExam!.title}`,
          message: cleanMessage,
          category: "EXAMS",
        })),
      });
    }

    const examKey = buildExamSubmissionKey(ws.selectedExam.source, ws.selectedExam.id);
    await examSubmissionsRepository.bulkRecordReminders({
      schoolId: actor.schoolId,
      examKey,
      examId: ws.selectedExam.id,
      examSource: ws.selectedExam.source,
      studentIds: targets.map((t) => t.studentId),
      defaultStatus: ws.selectedExam.acceptingSubmissions ? "PENDING" : "NOT_ATTEMPTED",
    });

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "EXAM_SUBMISSION_BULK_REMINDER_SENT",
      entityType: "exam_submissions",
      entityId: ws.selectedExam.id,
      details: {
        examTitle: ws.selectedExam.title,
        studentCount: targets.length,
        recipientCount: recipientUserIds.length,
      },
    });

    return {
      sentCount: targets.length,
      recipientCount: recipientUserIds.length,
    };
  },

  async updateSubmissionStatus(
    actor: PortalActorContext,
    input: {
      examId: string;
      examSource: ExamSubmissionSource;
      studentId: string;
      status: ExamSubmissionStatus;
      questionsAttempted?: number;
      timeSpentMinutes?: number;
      teacherFeedback?: string | null;
    },
  ) {
    const ws = await this.getWorkspace(actor, {
      examId: input.examId,
      examSource: input.examSource,
      pageSize: 100,
    });
    if (!ws.selectedExam) {
      throw new NotFoundError("Exam");
    }
    await portalService.resolveTeacherScope(
      actor,
      ws.selectedExam.className,
      ws.selectedExam.sectionName,
      ws.selectedExam.subjectName,
    );

    const targetRow = ws.rows.find((r) => r.studentId === input.studentId);
    if (!targetRow) {
      throw new ValidationError("Student is not part of the selected exam roster.");
    }

    const examKey = buildExamSubmissionKey(ws.selectedExam.source, ws.selectedExam.id);
    const updated = await examSubmissionsRepository.upsertSubmission({
      schoolId: actor.schoolId,
      examKey,
      examId: ws.selectedExam.id,
      examSource: ws.selectedExam.source,
      studentId: input.studentId,
      status: input.status,
      submittedAt: input.status === "SUBMITTED" ? new Date().toISOString() : null,
      questionsAttempted:
        input.questionsAttempted ??
        (input.status === "SUBMITTED"
          ? Math.max(targetRow.questionsAttempted, ws.selectedExam.totalQuestions)
          : input.status === "NOT_ATTEMPTED"
            ? 0
            : targetRow.questionsAttempted),
      timeSpentMinutes: input.timeSpentMinutes ?? targetRow.timeSpentMinutes,
      teacherFeedback: input.teacherFeedback,
    });

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "EXAM_SUBMISSION_STATUS_UPDATED",
      entityType: "exam_submissions",
      entityId: updated.id,
      details: {
        examId: ws.selectedExam.id,
        studentId: input.studentId,
        status: input.status,
      },
    });

    return { record: updated };
  },

  async submitStudentExamResponse(
    actor: PortalActorContext,
    input: {
      examId: string;
      examSource: ExamSubmissionSource;
      studentId: string;
      timeSpentMinutes: number;
      answers: ExamSubmissionAnswerItem[];
    },
  ) {
    const upperRole = actor.role.toUpperCase();
    const isTeacherOrAdmin =
      upperRole === "TEACHER" ||
      upperRole === "SCHOOL_ADMIN" ||
      upperRole === "PRINCIPAL" ||
      upperRole === "ADMIN";
    if (!isTeacherOrAdmin && upperRole !== "STUDENT") {
      throw new AuthorizationError("Forbidden: Role cannot submit exam responses.");
    }
    if (upperRole === "STUDENT") {
      const ownStudentPortal = await portalService.getStudentPortalData(actor, input.studentId);
      if (!ownStudentPortal.linked || ownStudentPortal.student?.id !== input.studentId) {
        throw new AuthorizationError(
          "Forbidden: Students can only submit responses for their own profile.",
        );
      }
    }

    const examKey = buildExamSubmissionKey(input.examSource, input.examId);
    let totalMarksObtained = 0;
    let hasScoredQuestion = false;

    if (input.examSource === "mock") {
      const mockExam = await portalCoreStore.findMockExamById({
        schoolId: actor.schoolId,
        mockExamId: input.examId,
      });
      if (!mockExam) throw new NotFoundError("Mock Exam");

      const qMap = new Map(mockExam.questions.map((q) => [q.id, q]));
      const scoredAnswers = input.answers.map((ans) => {
        const q = qMap.get(ans.questionId);
        if (q && q.correctAnswer && ans.responseText.trim()) {
          const isCorrect =
            q.correctAnswer.trim().toLowerCase() === ans.responseText.trim().toLowerCase();
          const pts = isCorrect ? q.marks : 0;
          totalMarksObtained += pts;
          hasScoredQuestion = true;
          return { ...ans, isCorrect, obtainedMarks: pts };
        }
        return ans;
      });

      const attemptedCount = scoredAnswers.filter((a) => a.responseText.trim().length > 0).length;
      const saved = await examSubmissionsRepository.upsertSubmission({
        schoolId: actor.schoolId,
        examKey,
        examId: mockExam.id,
        examSource: "mock",
        studentId: input.studentId,
        status: "SUBMITTED",
        submittedAt: new Date().toISOString(),
        questionsAttempted: attemptedCount,
        timeSpentMinutes: input.timeSpentMinutes,
        answers: scoredAnswers,
      });

      if (hasScoredQuestion && isTeacherOrAdmin) {
        await portalService.saveTeacherMockExamMarks(actor, {
          mockExamId: mockExam.id,
          entries: [
            {
              studentId: input.studentId,
              marksObtained: Math.min(mockExam.totalMarks, totalMarksObtained),
              isAbsent: false,
              remarks: "Auto-scored from exam submission",
            },
          ],
        });
      }

      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "EXAM_SUBMISSION_RECORDED",
        entityType: "exam_submissions",
        entityId: saved.id,
        details: {
          examId: mockExam.id,
          studentId: input.studentId,
          questionsAttempted: attemptedCount,
        },
      });

      return { record: saved };
    }

    const attemptedCount = input.answers.filter((a) => a.responseText.trim().length > 0).length;
    const saved = await examSubmissionsRepository.upsertSubmission({
      schoolId: actor.schoolId,
      examKey,
      examId: input.examId,
      examSource: "paper",
      studentId: input.studentId,
      status: "SUBMITTED",
      submittedAt: new Date().toISOString(),
      questionsAttempted: attemptedCount,
      timeSpentMinutes: input.timeSpentMinutes,
      answers: input.answers,
    });

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "EXAM_SUBMISSION_RECORDED",
      entityType: "exam_submissions",
      entityId: saved.id,
      details: {
        examId: input.examId,
        studentId: input.studentId,
        questionsAttempted: attemptedCount,
      },
    });

    return { record: saved };
  },

  async buildExport(
    actor: PortalActorContext,
    params: {
      examId?: string;
      examSource?: ExamSubmissionSource;
      format: ExamSubmissionExportFormat;
    },
  ): Promise<{
    format: ExamSubmissionExportFormat;
    filename: string;
    mimeType: string;
    content: string;
    htmlPreview: string;
  }> {
    const ws = await this.getWorkspace(actor, {
      examId: params.examId,
      examSource: params.examSource,
      page: 1,
      pageSize: 100,
    });
    if (!ws.selectedExam) {
      throw new NotFoundError("Exam");
    }

    const safeSlug = ws.selectedExam.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 48) || "exam-submissions";

    const lines: string[] = [];
    if (params.format === "class") {
      lines.push(
        ["Class", "Section", "Total Students", "Submitted", "Pending", "Not Attempted", "Rate (%)"]
          .map(escapeCsvCell)
          .join(","),
      );
      for (const row of ws.classBreakdown) {
        lines.push(
          [
            row.className,
            row.sectionName,
            row.totalStudents,
            row.submittedCount,
            row.pendingCount,
            row.notAttemptedCount,
            `${row.submissionRatePct}%`,
          ]
            .map(escapeCsvCell)
            .join(","),
        );
      }
    } else if (params.format === "answers") {
      lines.push(
        [
          "Roll No",
          "Student Name",
          "Status",
          "Submitted At",
          "Questions Attempted",
          "Time Spent (mins)",
          "Marks",
          "Responses Summary",
        ]
          .map(escapeCsvCell)
          .join(","),
      );
      for (const row of ws.rows) {
        const answerSummary =
          row.answers.length > 0
            ? row.answers.map((a, idx) => `Q${idx + 1}: ${a.responseText || "—"}`).join(" | ")
            : "—";
        lines.push(
          [
            row.rollNumber,
            row.studentName,
            row.status,
            row.submittedLabel,
            `${row.questionsAttempted}/${row.totalQuestions}`,
            row.timeSpentMinutes,
            row.marksObtained ?? "",
            answerSummary,
          ]
            .map(escapeCsvCell)
            .join(","),
        );
      }
    } else {
      lines.push(
        [
          "#",
          "Student Name",
          "Admission No",
          "Roll No",
          "Class",
          "Section",
          "Status",
          "Submitted On",
          "Questions Attempted",
          "Time Spent (mins)",
          "Marks Obtained",
          "Total Marks",
        ]
          .map(escapeCsvCell)
          .join(","),
      );
      ws.rows.forEach((row, idx) => {
        lines.push(
          [
            idx + 1,
            row.studentName,
            row.admissionNumber,
            row.rollNumber,
            row.className,
            row.sectionName,
            row.status,
            row.submittedLabel,
            `${row.questionsAttempted}/${row.totalQuestions}`,
            row.timeSpentMinutes,
            row.marksObtained ?? "",
            row.totalMarks,
          ]
            .map(escapeCsvCell)
            .join(","),
        );
      });
    }

    const htmlRows = ws.rows
      .map(
        (r, i) =>
          `<tr><td>${i + 1}</td><td>${escapeHtml(r.studentName)}</td><td>${escapeHtml(r.rollNumber)}</td><td>${escapeHtml(r.status)}</td><td>${escapeHtml(r.submittedLabel)}</td><td>${r.marksObtained ?? "—"} / ${r.totalMarks}</td></tr>`,
      )
      .join("");

    const htmlPreview = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escapeHtml(ws.selectedExam.title)} Submission Report</title><style>body{font-family:Inter,Arial,sans-serif;padding:24px;color:#17172E}h1{font-size:20px;margin:0 0 4px}p{color:#686B85;margin:0 0 16px}.stats{display:flex;gap:12px;margin-bottom:16px}.stat{padding:10px 14px;border:1px solid #E5E7F5;border-radius:10px;background:#F7F8FF}table{width:100%;border-collapse:collapse;font-size:13px}th,td{padding:8px;border-bottom:1px solid #E5E7F5;text-align:left}th{color:#686B85;font-weight:600}</style></head><body><h1>${escapeHtml(ws.selectedExam.title)} — Submission Report</h1><p>${escapeHtml(ws.selectedExam.subjectName)} · ${escapeHtml(ws.selectedExam.className)} – ${escapeHtml(ws.selectedExam.sectionName)} · ${escapeHtml(ws.selectedExam.examType)}</p><div class="stats"><div class="stat"><strong>Total:</strong> ${ws.summary.totalStudents}</div><div class="stat"><strong>Submitted:</strong> ${ws.summary.submittedCount} (${ws.summary.submittedPct}%)</div><div class="stat"><strong>Pending:</strong> ${ws.summary.pendingCount} (${ws.summary.pendingPct}%)</div><div class="stat"><strong>Not Attempted:</strong> ${ws.summary.notAttemptedCount} (${ws.summary.notAttemptedPct}%)</div></div><table><thead><tr><th>#</th><th>Student Name</th><th>Roll No</th><th>Status</th><th>Submitted On</th><th>Marks</th></tr></thead><tbody>${htmlRows}</tbody></table></body></html>`;

    const suffix =
      params.format === "class"
        ? "class-wise"
        : params.format === "answers"
          ? "answer-sheets"
          : params.format === "student"
            ? "student-wise"
            : "report";

    const isPdf = params.format === "pdf";
    return {
      format: params.format,
      filename: `${safeSlug}-${suffix}.${isPdf ? "html" : "csv"}`,
      mimeType: isPdf ? "text/html; charset=utf-8" : "text/csv; charset=utf-8",
      content: isPdf ? htmlPreview : lines.join("\r\n"),
      htmlPreview,
    };
  },
};
