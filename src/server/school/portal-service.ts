import "server-only";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import { authRepository } from "@/server/auth/auth-repository";
import { platformRepository } from "@/server/platform/platform-repository";
import { contactVerificationService } from "@/server/auth/contact-verification-service";
import { studentRepository } from "@/server/school/student-repository";
import { studentDossierRepository } from "@/server/school/student-dossier-repository";
import { parentRepository } from "@/server/school/parent-repository";
import { academicsRepository } from "@/server/school/academics-repository";
import { attendanceRepository } from "@/server/school/attendance-repository";
import { attendanceService } from "@/server/school/attendance-service";
import { examsService } from "@/server/school/exams-service";
import { examsRepository } from "@/server/school/exams-repository";
import { feesService } from "@/server/school/fees-service";
import {
  DEFAULT_LESSON_PLAN_TEMPLATES,
  portalCoreStore,
  type TeacherExamScheduleMetaRecord,
} from "@/server/school/portal-core-store";
import { communicationService } from "@/server/school/communication-service";
import { resourceService } from "@/server/school/resource-service";
import { leaderboardService } from "@/server/school/leaderboard-service";
import { documentsService } from "@/server/school/documents-service";
import { libraryService } from "@/server/school/library-service";
import { transportService } from "@/server/school/transport-service";
import { admissionsRepository } from "@/server/school/admissions-repository";
import { teacherRepository } from "@/server/school/teacher-repository";
import {
  computeClassFeeTotalsPaise,
  computeFeeItemAnnualPaise,
} from "@/modules/school/admissions/types";
import { buildPortalFeeBreakdownAndInvoices } from "@/modules/fees/calculator";
import { calculateExamResultsForExam } from "@/modules/exams/calculator";
import { AuthorizationError, NotFoundError, ValidationError } from "@/lib/errors";
import { logAuditEvent } from "@/server/security/audit-logger";
import { logger } from "@/lib/logger";
import { singleFlightCache } from "@/server/integrations/redis";
import { getObjectStorageAdapter } from "@/server/storage/storage-registry";
import { isCalendarEventVisibleToRole } from "@/modules/academics/calendar-utils";
import { academicStructureStore } from "./academic-structure-store";
import type { StudentMarkStatus } from "@/modules/attendance/types";
import type { ExamRecord, ExamTimetablePaperRecord, ExamType } from "@/modules/exams/types";

async function resolveStudentPhotoUrl(
  studentId: string,
  photoKey?: string | null,
): Promise<string | null> {
  const clean = photoKey?.trim();
  if (!clean) return null;
  if (clean.startsWith("http://") || clean.startsWith("https://") || clean.startsWith("/")) {
    return clean;
  }
  try {
    const adapter = getObjectStorageAdapter();
    if (adapter.getSignedUrl) {
      const signed = await adapter.getSignedUrl(clean, { expiresInSeconds: 43200 });
      if (signed) return signed;
    }
  } catch {
    // Fallback to authenticated mobile photo route
  }
  return `/api/mobile/student/photo?studentId=${encodeURIComponent(studentId)}`;
}
import { randomUUID } from "crypto";
import type {
  ParentPortalPayload,
  PortalExamScheduleItem,
  PortalHelpdeskCategory,
  PortalHelpdeskStatus,
  PortalSchoolInfoSummary,
  StudentLeaveApplicationItem,
  StudentLeaveStatus,
  StudentPortalPayload,
  TeacherAttendanceSessionSummary,
  TeacherDailyClassLogItem,
  TeacherExamMarkItem,
  TeacherExamPaperOption,
  TeacherHomeworkAssignmentSummary,
  TeacherHomeworkAttachmentItem,
  TeacherHomeworkDraftItem,
  TeacherHomeworkSettingsState,
  TeacherHomeworkSubmissionType,
  TeacherHomeworkTargetMode,
  TeacherLeaveAttachment,
  TeacherLeaveDurationMode,
  TeacherLeaveHalfDaySession,
  TeacherLeavePolicyConfig,
  TeacherLeaveStatus,
  TeacherLeaveType,
  TeacherMockExamItem,
  TeacherMockExamStatus,
  TeacherMockQuestionItem,
  TeacherNoticeItem,
  TeacherPortalPayload,
  TeacherQuestionBankCategory,
  TeacherQuestionBankItem,
  TeacherQuestionDifficulty,
  TeacherQuestionPaperItem,
  TeacherQuestionPaperSection,
  TeacherQuestionPaperStatus,
  TeacherQuestionSetType,
  TeacherQuestionType,
  TeacherRosterStudentItem,
} from "@/modules/school/portals";

export type {
  ParentPortalPayload,
  StudentPortalPayload,
  TeacherPortalPayload,
};

export interface PortalActorContext {
  userId: string;
  userName: string;
  role: string;
  email: string | null;
  phone: string | null;
  schoolId: string;
  schoolSlug: string;
  schoolName: string;
}

function canUseDb(): boolean {
  return process.env.NODE_ENV !== "test" && hasConfiguredDatabaseUrl();
}

export function isSchoolLeadership(role: string): boolean {
  const upper = role.toUpperCase();
  return (
    upper === "SCHOOL_ADMIN" ||
    upper === "PRINCIPAL" ||
    upper === "PLATFORM_SUPER_ADMIN"
  );
}

function emptyFeeSummary(): StudentPortalPayload["feeSummary"] {
  return {
    totalFeePaise: 0,
    concessionPaise: 0,
    paidPaise: 0,
    outstandingPaise: 0,
    recentReceipts: [],
    feeAssignments: [],
    transactions: [],
    invoices: [],
  };
}

function emptyAttendanceSummary(): StudentPortalPayload["attendanceSummary"] {
  return {
    presentDays: 0,
    absentDays: 0,
    lateDays: 0,
    leaveDays: 0,
    totalDays: 0,
    attendancePct: 100,
    recent: [],
    records: [],
    monthlyBreakdown: [],
  };
}

function summarizeAttendanceRecords(
  records: Array<{
    id: string;
    attendanceDate: string;
    status: string;
    remarks: string | null;
    markedAt?: string | null;
  }>,
): StudentPortalPayload["attendanceSummary"] {
  const presentDays = records.filter((r) => r.status === "PRESENT").length;
  const absentDays = records.filter((r) => r.status === "ABSENT").length;
  const lateDays = records.filter((r) => r.status === "LATE").length;
  const leaveDays = records.filter((r) => r.status === "LEAVE").length;
  const halfDays = records.filter((r) => r.status === "HALF_DAY").length;
  const excusedDays = records.filter((r) => r.status === "EXCUSED").length;
  const totalMarked = presentDays + absentDays + lateDays + leaveDays + halfDays + excusedDays;
  const attendedPoints = presentDays + lateDays + excusedDays + halfDays * 0.5;
  const attendancePct =
    totalMarked > 0 ? Math.round((attendedPoints / totalMarked) * 1000) / 10 : 100;

  const monthBuckets = new Map<
    string,
    { present: number; absent: number; late: number; leave: number; half: number; excused: number }
  >();
  for (const row of records) {
    const key = row.attendanceDate.slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(key)) continue;
    const bucket = monthBuckets.get(key) ?? {
      present: 0,
      absent: 0,
      late: 0,
      leave: 0,
      half: 0,
      excused: 0,
    };
    if (row.status === "PRESENT") bucket.present += 1;
    else if (row.status === "ABSENT") bucket.absent += 1;
    else if (row.status === "LATE") bucket.late += 1;
    else if (row.status === "LEAVE") bucket.leave += 1;
    else if (row.status === "HALF_DAY") bucket.half += 1;
    else if (row.status === "EXCUSED") bucket.excused += 1;
    monthBuckets.set(key, bucket);
  }

  const monthlyBreakdown = Array.from(monthBuckets.entries())
    .sort((a, b) => b[0].localeCompare(a[0]))
    .slice(0, 6)
    .map(([monthKey, b]) => {
      const mTotal = b.present + b.absent + b.late + b.leave + b.half + b.excused;
      const mAttended = b.present + b.late + b.excused + b.half * 0.5;
      const mPct = mTotal > 0 ? Math.round((mAttended / mTotal) * 1000) / 10 : 100;
      return {
        monthKey,
        presentDays: b.present,
        absentDays: b.absent,
        lateDays: b.late,
        leaveDays: b.leave,
        totalDays: mTotal,
        attendancePct: mPct,
      };
    });

  const mappedRecords = records.slice(0, 180).map((r) => ({
    id: r.id,
    date: r.attendanceDate,
    status: r.status,
    remarks: r.remarks ?? null,
    markedAt: r.markedAt ?? null,
  }));

  return {
    presentDays,
    absentDays,
    lateDays,
    leaveDays,
    totalDays: totalMarked,
    attendancePct,
    publishedToParents: true,
    recent: mappedRecords.slice(0, 15),
    records: mappedRecords,
    monthlyBreakdown,
  };
}

type PortalTxClient = Parameters<Parameters<typeof db.$transaction>[0]>[0];

async function runTenantPortalTx<T>(
  schoolId: string,
  fn: (tx: PortalTxClient) => Promise<T>,
): Promise<T> {
  return db.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
      return fn(tx);
    },
    { maxWait: 10_000, timeout: 25_000 },
  );
}

async function loadStudentSubDetailsParallel(
  schoolId: string,
  student: {
    id: string;
    applicationId: string | null;
    currentGrade: string;
    currentSection?: string;
    currentAcademicYear: string;
  },
  viewerRole: string,
) {
  const now = new Date();
  const todayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

  const [primaryBatch, secondaryBatch, structure] = await Promise.all([
    runTenantPortalTx(schoolId, async (tx) => {
      const [attendanceRows, examRows, homeworkRows, commRows] = await Promise.all([
        tx.studentAttendanceRecord.findMany({
          where: { schoolId, studentId: student.id },
          orderBy: { attendanceDate: "desc" },
          take: 180,
        }),
        tx.studentExamResult.findMany({
          where: { schoolId, studentId: student.id },
          orderBy: [{ academicYear: "desc" }, { term: "desc" }, { subject: "asc" }],
          take: 60,
        }),
        tx.studentHomeworkItem.findMany({
          where: { schoolId, studentId: student.id },
          orderBy: { dueDate: "desc" },
          take: 40,
        }),
        tx.studentCommunication.findMany({
          where: { schoolId, studentId: student.id },
          orderBy: { createdAt: "desc" },
          take: 10,
        }),
      ]);
      return { attendanceRows, examRows, homeworkRows, commRows };
    }),
    runTenantPortalTx(schoolId, async (tx) => {
      const [calendarRows, academicClass, ledgerPayments] = await Promise.all([
        tx.schoolCalendarEvent.findMany({
          where: { schoolId, endDate: { gte: todayStart } },
          orderBy: { startDate: "asc" },
          take: 20,
        }),
        tx.academicClass.findFirst({
          where: { schoolId, name: student.currentGrade },
          select: { id: true },
        }),
        student.applicationId
          ? Promise.all([
              tx.admissionFeeLedger.findFirst({
                where: { schoolId, applicationId: student.applicationId },
              }),
              tx.admissionFeePayment.findMany({
                where: { schoolId, applicationId: student.applicationId },
                orderBy: { paymentDate: "desc" },
                take: 10,
              }),
            ])
          : Promise.resolve([
              null,
              [] as Awaited<ReturnType<PortalTxClient["admissionFeePayment"]["findMany"]>>,
            ] as [
              Awaited<ReturnType<PortalTxClient["admissionFeeLedger"]["findFirst"]>>,
              Awaited<ReturnType<PortalTxClient["admissionFeePayment"]["findMany"]>>,
            ]),
      ]);
      const assignments = academicClass
        ? await tx.classSubjectAssignment.findMany({
            where: { schoolId, classId: academicClass.id, isActive: true },
            include: { subject: true },
            orderBy: { createdAt: "asc" },
          })
        : [];
      return {
        calendarRows,
        assignments,
        ledger: ledgerPayments[0],
        payments: ledgerPayments[1],
      };
    }),
    academicStructureStore.getState(schoolId),
  ]);

  return formatStudentSubDetails({
    student,
    viewerRole,
    todayStart,
    attendanceRows: primaryBatch.attendanceRows,
    examRows: primaryBatch.examRows,
    homeworkRows: primaryBatch.homeworkRows,
    commRows: primaryBatch.commRows,
    calendarRows: secondaryBatch.calendarRows,
    assignments: secondaryBatch.assignments,
    ledger: secondaryBatch.ledger,
    payments: secondaryBatch.payments,
    structure,
  });
}

function formatStudentSubDetails(params: {
  student: {
    id: string;
    applicationId: string | null;
    currentGrade: string;
    currentSection?: string;
    currentAcademicYear: string;
  };
  viewerRole: string;
  todayStart: Date;
  attendanceRows: Awaited<ReturnType<PortalTxClient["studentAttendanceRecord"]["findMany"]>>;
  examRows: Awaited<ReturnType<PortalTxClient["studentExamResult"]["findMany"]>>;
  homeworkRows: Awaited<ReturnType<PortalTxClient["studentHomeworkItem"]["findMany"]>>;
  commRows: Awaited<ReturnType<PortalTxClient["studentCommunication"]["findMany"]>>;
  calendarRows: Awaited<ReturnType<PortalTxClient["schoolCalendarEvent"]["findMany"]>>;
  assignments: Array<{
    id: string;
    teacherName: string | null;
    weeklyPeriods: number;
    subject: { code: string; name: string; category: string };
  }>;
  ledger: Awaited<ReturnType<PortalTxClient["admissionFeeLedger"]["findFirst"]>>;
  payments: ReadonlyArray<
    Awaited<ReturnType<PortalTxClient["admissionFeePayment"]["findMany"]>>[number]
  >;
  structure: Awaited<ReturnType<typeof academicStructureStore.getState>>;
}) {
  const {
    student,
    viewerRole,
    todayStart,
    attendanceRows,
    examRows,
    homeworkRows,
    commRows,
    calendarRows,
    assignments,
    ledger,
    payments,
    structure,
  } = params;

  const subjects: StudentPortalPayload["subjects"] = assignments.map((a) => ({
    id: a.id,
    code: a.subject.code,
    name: a.subject.name,
    category: a.subject.category,
    teacherName: a.teacherName,
    weeklyPeriods: a.weeklyPeriods,
  }));

  let feeSummary = emptyFeeSummary();
  if (student.applicationId) {
    const paidPaise = payments.reduce((sum, p) => sum + p.amountPaise, 0);
    const totalFeePaise = ledger?.totalFeePaise ?? 0;
    const concessionPaise = ledger?.concessionPaise ?? 0;
    const outstandingPaise = Math.max(0, totalFeePaise - concessionPaise - paidPaise);
    const receipts = payments.map((p) => ({
      id: p.id,
      receiptNumber: p.receiptNumber,
      feeHead: p.feeHead,
      amountPaise: p.amountPaise,
      paymentDate: p.paymentDate.toISOString(),
      paymentMode: p.paymentMode,
      academicYear: student.currentAcademicYear,
      paymentType: "FEE_PAYMENT",
      referenceNo: p.receiptNumber,
      status: "PAID",
      createdAt: p.paymentDate.toISOString(),
    }));
    const netTotal = Math.max(0, totalFeePaise - concessionPaise);
    const baseDueDate =
      ledger?.updatedAt?.toISOString().slice(0, 10) ?? todayStart.toISOString().slice(0, 10);
    const baseAlloc =
      netTotal > 0
        ? buildPortalFeeBreakdownAndInvoices({
            assignments: [
              {
                id: ledger?.id ?? `adm-${student.id}`,
                feeHeadId: "tuition",
                feeHeadName: "Tuition & School Fee",
                category: "TUITION",
                academicYear: student.currentAcademicYear,
                amountPaise: netTotal,
                dueDate: baseDueDate,
                assignedAt: baseDueDate,
              },
            ],
            concessionPaise: 0,
            paidPaise,
            todayIso: todayStart.toISOString().slice(0, 10),
          })
        : { feeAssignments: [], invoices: [] };

    feeSummary = {
      totalFeePaise,
      concessionPaise,
      paidPaise,
      outstandingPaise,
      recentReceipts: receipts.slice(0, 10),
      feeAssignments: baseAlloc.feeAssignments,
      transactions: receipts,
      invoices: baseAlloc.invoices,
    };
  }

  const attendanceSummary = summarizeAttendanceRecords(
    attendanceRows.map((r) => ({
      id: r.id,
      attendanceDate: r.attendanceDate.toISOString(),
      status: r.status,
      remarks: r.remarks,
      markedAt: (r.updatedAt ?? r.createdAt)?.toISOString() ?? null,
    })),
  );

  const visibleEvents = calendarRows
    .map((ev) => {
      const meta = structure.calendarEventMeta[ev.id];
      return {
        ev,
        venue: meta?.venue ?? null,
        audienceRoles: meta?.audienceRoles ?? ["ALL"],
      };
    })
    .filter(({ ev, audienceRoles }) =>
      isCalendarEventVisibleToRole({
        audienceRoles,
        classScope: ev.classScope,
        viewerRole,
        viewerClassNames: [student.currentGrade],
      }),
    )
    .slice(0, 8);

  const publishedTimetableSlots =
    structure.timetable.status === "PUBLISHED"
      ? structure.timetable.slots
          .filter(
            (slot) =>
              slot.className.toLowerCase() === student.currentGrade.toLowerCase() &&
              (!student.currentSection ||
                slot.sectionName.toLowerCase() === student.currentSection.toLowerCase()),
          )
          .map((slot) => ({
            id: slot.id,
            dayOfWeek: slot.dayOfWeek,
            periodNumber: slot.periodNumber,
            startTime: slot.startTime,
            endTime: slot.endTime,
            subjectName: slot.subjectName,
            teacherName: slot.teacherName,
            roomNumber: slot.roomNumber,
          }))
      : [];

  return {
    attendanceSummary,
    subjects,
    homework: homeworkRows.map((h) => ({
      id: h.id,
      subject: h.subject,
      title: h.title,
      assignedOn: h.assignedOn.toISOString(),
      dueDate: h.dueDate.toISOString(),
      status: h.status,
      description: h.remarks ?? null,
      remarks: h.remarks ?? null,
      submittedAt: h.status === "SUBMITTED" ? h.updatedAt.toISOString() : null,
      teacherName:
        subjects.find((s) => s.name.toLowerCase() === h.subject.toLowerCase())?.teacherName ??
        null,
    })),
    examResults: examRows.map((e) => ({
      id: e.id,
      term: e.term,
      examTitle: e.term,
      academicYear: e.academicYear,
      examDate: e.updatedAt.toISOString(),
      status: "COMPLETED",
      subject: e.subject,
      marksObtained: e.marksObtained,
      maxMarks: e.maxMarks,
      grade: e.grade,
      remarks: e.remarks ?? null,
      classRank: e.classRank ?? null,
    })),
    feeSummary,
    notices: [
      ...commRows.map((c) => ({
        id: c.id,
        title: c.subject || "School Notice",
        body: c.body,
        date: c.createdAt.toISOString(),
        type: c.channel,
      })),
      ...visibleEvents.map(({ ev, venue }) => ({
        id: ev.id,
        title: ev.title,
        body: ev.description || `${ev.eventType} event`,
        date: ev.startDate.toISOString(),
        type: ev.eventType,
        startTime: ev.startTime ?? null,
        endTime: ev.endTime ?? null,
        venue,
        classScope: ev.classScope ?? null,
      })),
    ],
    upcomingEvents: visibleEvents.map(({ ev, venue }) => ({
      id: ev.id,
      title: ev.title,
      eventType: ev.eventType,
      startDate: ev.startDate.toISOString(),
      startTime: ev.startTime ?? null,
      endTime: ev.endTime ?? null,
      venue,
      description: ev.description ?? null,
      classScope: ev.classScope ?? null,
    })),
    timetableSlots: publishedTimetableSlots,
  };
}

async function loadStudentSubDetails(
  tx: Parameters<Parameters<typeof db.$transaction>[0]>[0],
  schoolId: string,
  student: {
    id: string;
    applicationId: string | null;
    currentGrade: string;
    currentSection?: string;
    currentAcademicYear: string;
  },
  viewerRole: string,
) {
  const now = new Date();
  const todayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

  const [attendanceRows, examRows, homeworkRows, commRows, calendarRows, academicClass, structure] =
    await Promise.all([
      tx.studentAttendanceRecord.findMany({
        where: { schoolId, studentId: student.id },
        orderBy: { attendanceDate: "desc" },
        take: 180,
      }),
      tx.studentExamResult.findMany({
        where: { schoolId, studentId: student.id },
        orderBy: [{ academicYear: "desc" }, { term: "desc" }, { subject: "asc" }],
        take: 60,
      }),
      tx.studentHomeworkItem.findMany({
        where: { schoolId, studentId: student.id },
        orderBy: { dueDate: "desc" },
        take: 40,
      }),
      tx.studentCommunication.findMany({
        where: { schoolId, studentId: student.id },
        orderBy: { createdAt: "desc" },
        take: 10,
      }),
      tx.schoolCalendarEvent.findMany({
        where: { schoolId, endDate: { gte: todayStart } },
        orderBy: { startDate: "asc" },
        take: 20,
      }),
      tx.academicClass.findFirst({
        where: { schoolId, name: student.currentGrade },
        select: { id: true },
      }),
      academicStructureStore.getState(schoolId),
    ]);

  const assignments = academicClass
    ? await tx.classSubjectAssignment.findMany({
        where: { schoolId, classId: academicClass.id, isActive: true },
        include: { subject: true },
        orderBy: { createdAt: "asc" },
      })
    : [];

  const [ledger, payments] = student.applicationId
    ? await Promise.all([
        tx.admissionFeeLedger.findFirst({
          where: { schoolId, applicationId: student.applicationId },
        }),
        tx.admissionFeePayment.findMany({
          where: { schoolId, applicationId: student.applicationId },
          orderBy: { paymentDate: "desc" },
          take: 10,
        }),
      ])
    : ([null, []] as [
        Awaited<ReturnType<PortalTxClient["admissionFeeLedger"]["findFirst"]>>,
        Awaited<ReturnType<PortalTxClient["admissionFeePayment"]["findMany"]>>,
      ]);

  return formatStudentSubDetails({
    student,
    viewerRole,
    todayStart,
    attendanceRows,
    examRows,
    homeworkRows,
    commRows,
    calendarRows,
    assignments,
    ledger,
    payments,
    structure,
  });
}

async function resolveSchoolInfo(schoolId: string, fallbackName: string): Promise<PortalSchoolInfoSummary> {
  const school = await authRepository.findSchoolById(schoolId).catch(() => null);
  return {
    name: school?.name ?? fallbackName,
    code: school?.code ?? "SCH",
    category: school?.category ?? "School",
    affiliationBoard: school?.affiliationBoard ?? "CBSE",
    city: school?.city ?? "",
    state: school?.state ?? "",
  };
}

async function buildPortalEnrichment(params: {
  actor: PortalActorContext;
  studentId: string | null;
  className: string | null;
  sectionName?: string | null;
  baseExamResults: StudentPortalPayload["examResults"];
  baseFeeSummary: StudentPortalPayload["feeSummary"];
}): Promise<{
  schoolInfo: PortalSchoolInfoSummary;
  publishedExamSchedules: PortalExamScheduleItem[];
  examResults: StudentPortalPayload["examResults"];
  feeSummary: StudentPortalPayload["feeSummary"];
  studyResources: NonNullable<StudentPortalPayload["studyResources"]>;
  leaderboardSummary: StudentPortalPayload["leaderboardSummary"];
  issuedCertificates: NonNullable<StudentPortalPayload["issuedCertificates"]>;
  studentDocuments: NonNullable<StudentPortalPayload["studentDocuments"]>;
  libraryBooks: NonNullable<StudentPortalPayload["libraryBooks"]>;
  transportAssignment: StudentPortalPayload["transportAssignment"];
  notifications: NonNullable<StudentPortalPayload["notifications"]>;
  helpdeskRequests: NonNullable<StudentPortalPayload["helpdeskRequests"]>;
  leaveRequests: NonNullable<StudentPortalPayload["leaveRequests"]>;
}> {
  const [
    schoolInfo,
    examsWs,
    feesWs,
    coreFeed,
    noticeFeed,
    rawStudyResources,
    leaderboardSummary,
    docsBundle,
    libraryBooks,
    transportAssignment,
    leaveRequests,
    admSnap,
    examScheduleMeta,
    examsState,
  ] = await Promise.all([
    resolveSchoolInfo(params.actor.schoolId, params.actor.schoolName),
    examsService
      .getWorkspace(
        {
          userId: params.actor.userId,
          userName: params.actor.userName,
          userEmail: params.actor.email,
          role: params.actor.role,
          schoolId: params.actor.schoolId,
          schoolSlug: params.actor.schoolSlug,
          schoolName: params.actor.schoolName,
        },
        { studentId: params.studentId },
      )
      .catch(() => null),
    feesService
      .getWorkspace({
        userId: params.actor.userId,
        userName: params.actor.userName,
        userEmail: params.actor.email,
        role: params.actor.role,
        schoolId: params.actor.schoolId,
        schoolSlug: params.actor.schoolSlug,
        schoolName: params.actor.schoolName,
      })
      .catch(() => null),
    portalCoreStore.getFeedForUser({
      schoolId: params.actor.schoolId,
      userId: params.actor.userId,
      isLeadership: isSchoolLeadership(params.actor.role),
    }),
    communicationService
      .getPublishedNoticesForPortalViewer({
        schoolId: params.actor.schoolId,
        userId: params.actor.userId,
        viewerRole: isSchoolLeadership(params.actor.role) ? "STUDENT" : params.actor.role,
        viewerClasses: params.className
          ? [{ className: params.className, sectionName: params.sectionName ?? "A" }]
          : [],
      })
      .catch(() => ({ notices: [], inAppNotifications: [] })),
    params.className
      ? resourceService
          .getResourcesForPortalViewer({
            schoolId: params.actor.schoolId,
            assignedClasses: [
              { className: params.className, sectionName: params.sectionName ?? "A" },
            ],
            studentIds: params.studentId ? [params.studentId] : undefined,
          })
          .catch(() => [])
      : Promise.resolve([]),
    leaderboardService
      .getStudentPortalSummary({
        schoolId: params.actor.schoolId,
        studentId: params.studentId,
        viewerRole: isSchoolLeadership(params.actor.role) ? "STUDENT" : params.actor.role,
      })
      .catch(() => null),
    documentsService
      .getStudentPortalBundle({
        schoolId: params.actor.schoolId,
        studentId: params.studentId,
      })
      .catch(() => ({ issuedCertificates: [], studentDocuments: [] })),
    libraryService
      .getStudentPortalBooks({
        schoolId: params.actor.schoolId,
        studentId: params.studentId,
      })
      .catch(() => []),
    transportService
      .getStudentPortalAssignment({
        schoolId: params.actor.schoolId,
        studentId: params.studentId,
      })
      .catch(() => null),
    params.studentId
      ? portalCoreStore
          .listStudentLeaveRequests({
            schoolId: params.actor.schoolId,
            studentId: params.studentId,
          })
          .catch(() => [])
      : Promise.resolve([]),
    params.className
      ? admissionsRepository.getTenantSnapshot(params.actor.schoolId).catch(() => null)
      : Promise.resolve(null),
    portalCoreStore
      .listExamScheduleMeta({ schoolId: params.actor.schoolId })
      .catch(() => ({} as Record<string, TeacherExamScheduleMetaRecord>)),
    examsRepository.getState(params.actor.schoolId).catch(() => null),
  ]);

  // Published Exam Schedules matching student's class & section (or ALL)
  const publishedExamSchedules: PortalExamScheduleItem[] = [];
  if (examsState) {
    const examById = new Map(examsState.exams.map((ex) => [ex.id, ex]));
    for (const paper of examsState.papers) {
      const exam = examById.get(paper.examId);
      if (!exam) continue;
      const meta = examScheduleMeta[paper.id];
      const effectiveStatus =
        meta?.paperStatus ??
        (exam.status === "DRAFT"
          ? "DRAFT"
          : exam.status === "PUBLISHED"
            ? "COMPLETED"
            : "PUBLISHED");
      if (effectiveStatus === "DRAFT") continue;
      if (
        params.className &&
        paper.className.toLowerCase() !== "all" &&
        paper.className.toLowerCase() !== params.className.toLowerCase()
      ) {
        continue;
      }
      if (
        params.sectionName &&
        paper.sectionName &&
        paper.sectionName.toLowerCase() !== "all" &&
        paper.sectionName.toLowerCase() !== params.sectionName.toLowerCase()
      ) {
        continue;
      }
      publishedExamSchedules.push({
        id: paper.id,
        examId: exam.id,
        examTitle: exam.title,
        term: exam.term,
        academicYear: exam.academicYear,
        examType: meta?.examTypeLabel ?? exam.examType ?? null,
        className: paper.className,
        sectionName: paper.sectionName,
        subjectName: paper.subjectName,
        examDate: paper.examDate,
        startTime: paper.startTime,
        endTime: paper.endTime,
        roomName: paper.roomName,
        maxMarks: paper.maxMarks,
        passingMarks: paper.passingMarks,
        instructions: meta?.instructions ?? exam.description ?? null,
        status: effectiveStatus === "COMPLETED" ? "Completed" : "Published",
      });
    }
    publishedExamSchedules.sort(
      (a, b) => a.examDate.localeCompare(b.examDate) || a.startTime.localeCompare(b.startTime),
    );
  }

  // Merge published Exam Results from examsModuleV1 when DB exam rows are absent
  let examResults = [...params.baseExamResults];
  if (examsWs && params.studentId) {
    const historyItems = examsWs.studentHistory.flatMap((hist) =>
      hist.subjects
        .filter((s) => s.status !== "PENDING")
        .map((s) => ({
          id: `${hist.examId}-${s.paperId}`,
          examId: hist.examId,
          term: hist.term,
          examTitle: hist.examTitle,
          academicYear: hist.academicYear,
          examDate: hist.publishedAt,
          status:
            s.status === "FAIL" || hist.overallStatus === "FAIL"
              ? "FAILED"
              : "COMPLETED",
          subject: s.subjectName,
          marksObtained: s.isAbsent ? 0 : Number(s.marksObtained ?? 0),
          maxMarks: s.maxMarks,
          grade: s.grade,
          remarks: s.remarks ?? null,
          classRank: hist.classRank ?? null,
        })),
    );
    if (historyItems.length > 0 && examResults.length === 0) {
      examResults = historyItems;
    }
  }

  // Build published Class Fee Structures for student's class from Fees Module & Admission Settings
  const targetClassLower = params.className?.trim().toLowerCase() ?? "";
  const feeStructures: NonNullable<StudentPortalPayload["feeSummary"]["feeStructures"]> = [];

  if (feesWs && targetClassLower) {
    for (const st of feesWs.feeStructures) {
      if (st.isActive === false) continue;
      const stClassLower = st.className.trim().toLowerCase();
      if (stClassLower !== "all" && stClassLower !== targetClassLower) continue;
      feeStructures.push({
        id: st.id,
        name: st.name,
        academicYear: st.academicYear,
        className: st.className,
        frequency: st.frequency ?? "MONTHLY",
        description: st.description ?? null,
        allowPartialPayment: st.allowPartialPayment ?? true,
        allowConcession: st.allowConcession ?? true,
        enableInstallments: st.enableInstallments ?? false,
        totalAmountPaise: st.totalAmountPaise,
        source: "FEES_MODULE",
        lines: st.lines.map((line) => ({
          id: line.id,
          feeHeadId: line.feeHeadId,
          feeHeadName: line.feeHeadName,
          category: line.category,
          amountPaise: line.amountPaise,
          dueDate: line.dueDate,
        })),
      });
    }
  }

  if (admSnap && targetClassLower) {
    const classwiseMatch = admSnap.settings?.extendedConfig?.classFeeStructures?.find(
      (cf) => cf.grade.trim().toLowerCase() === targetClassLower && cf.feeItems.length > 0,
    );
    if (classwiseMatch) {
      const totals = computeClassFeeTotalsPaise(classwiseMatch);
      feeStructures.push({
        id: classwiseMatch.id,
        name: `${classwiseMatch.grade} Fee Structure`,
        academicYear: admSnap.settings?.currentAcademicYear || "2026 – 2027",
        className: classwiseMatch.grade,
        frequency: classwiseMatch.billingCycle,
        description: classwiseMatch.notes || null,
        totalAmountPaise: totals.totalAnnualPaise,
        source: "ADMISSION_CLASSWISE",
        lines: classwiseMatch.feeItems.map((item) => ({
          id: item.id,
          feeHeadName: item.name,
          category: item.name,
          amountPaise: computeFeeItemAnnualPaise(item),
          frequency: item.frequency,
          mandatory: item.mandatory,
        })),
      });
    }
  }

  // Merge Fee Ledger & Sequential Receipts from feesModuleV1
  const safePaymentConfig = feesWs?.paymentReceiverConfig
    ? {
        isUpiActive: Boolean(
          feesWs.paymentReceiverConfig.isUpiActive && feesWs.paymentReceiverConfig.upiId,
        ),
        receiverType: feesWs.paymentReceiverConfig.receiverType,
        upiId: feesWs.paymentReceiverConfig.upiId,
        receiverPhone: feesWs.paymentReceiverConfig.merchantPhone,
        payeeName: feesWs.paymentReceiverConfig.payeeName,
        settlementMode: feesWs.paymentReceiverConfig.settlementMode,
        enabledPaymentMethods: feesWs.feeSettings?.enabledPaymentMethods ?? [
          "UPI",
          "CASH",
        ],
      }
    : undefined;
  const studentPendingOrders =
    feesWs?.paymentOrders?.filter((o) =>
      params.studentId ? o.studentId === params.studentId : false,
    ) ?? [];

  let feeSummary: StudentPortalPayload["feeSummary"] = {
    ...params.baseFeeSummary,
    feeStructures,
    ...(safePaymentConfig ? { paymentConfig: safePaymentConfig } : {}),
    ...(studentPendingOrders.length > 0 ? { pendingOrders: studentPendingOrders } : {}),
  };
  if (feesWs && params.studentId) {
    const ledger = feesWs.studentLedgers.find((l) => l.studentId === params.studentId);
    const stuAssignments = feesWs.assignments.filter((a) => a.studentId === params.studentId);
    const stuAllPayments = feesWs.payments.filter((p) => p.studentId === params.studentId);
    const stuActivePayments = stuAllPayments.filter((p) => !p.isReversed);
    if (ledger && (ledger.grossFeePaise > 0 || stuAllPayments.length > 0)) {
      const todayIso = new Date().toISOString().slice(0, 10);
      const { feeAssignments, invoices } = buildPortalFeeBreakdownAndInvoices({
        assignments: stuAssignments,
        concessionPaise: ledger.concessionPaise,
        paidPaise: ledger.paidPaise,
        payments: stuActivePayments,
        todayIso,
      });
      const mappedTxns = stuAllPayments.slice(0, 60).map((p) => ({
        id: p.id,
        receiptNumber: p.receiptNumber,
        feeHead: p.feeHeadLabel,
        amountPaise: p.amountPaise,
        paymentDate: p.paymentDate,
        paymentMode: p.paymentMode,
        academicYear: p.academicYear,
        paymentType: p.paymentType,
        referenceNo: p.referenceNo ?? null,
        status: p.isReversed ? "REFUNDED" : "PAID",
        createdAt: p.createdAt,
      }));
      feeSummary = {
        totalFeePaise: ledger.grossFeePaise,
        concessionPaise: ledger.concessionPaise,
        paidPaise: ledger.paidPaise,
        outstandingPaise: ledger.outstandingPaise,
        recentReceipts: stuActivePayments.slice(0, 10).map((p) => ({
          id: p.id,
          receiptNumber: p.receiptNumber,
          feeHead: p.feeHeadLabel,
          amountPaise: p.amountPaise,
          paymentDate: p.paymentDate,
          paymentMode: p.paymentMode,
          academicYear: p.academicYear,
          paymentType: p.paymentType,
          referenceNo: p.referenceNo ?? null,
          status: "PAID",
          createdAt: p.createdAt,
        })),
        feeAssignments,
        feeStructures,
        transactions: mappedTxns,
        invoices,
        ...(safePaymentConfig ? { paymentConfig: safePaymentConfig } : {}),
        ...(studentPendingOrders.length > 0 ? { pendingOrders: studentPendingOrders } : {}),
      };
    }
  }

  return {
    schoolInfo,
    publishedExamSchedules,
    examResults,
    feeSummary,
    leaderboardSummary,
    issuedCertificates: docsBundle.issuedCertificates,
    studentDocuments: docsBundle.studentDocuments,
    libraryBooks,
    transportAssignment,
    studyResources: rawStudyResources.map((r) => ({
      id: r.id,
      title: r.title,
      resourceType: r.resourceType,
      subjectName: r.subjectName,
      className: r.className,
      sectionName: r.sectionName,
      folderName: r.folderName,
      description: r.description,
      noteContent: r.noteContent,
      externalUrl: r.externalUrl,
      mimeType: r.mimeType,
      fileName: r.fileName,
      fileExtension: r.fileExtension,
      fileSizeBytes: r.fileSizeBytes,
      uploadedByName: r.uploadedByName,
      uploadedAt: r.uploadedAt,
      downloadCount: r.downloadCount,
      downloadUrl: `/api/school/resources/${encodeURIComponent(r.id)}/download`,
    })),
    notifications: [
      ...noticeFeed.inAppNotifications.map((n) => ({
        id: n.id,
        title: n.title,
        message: n.message,
        category: n.category,
        createdAt: n.createdAt,
        isRead: n.isRead,
      })),
      ...coreFeed.notifications,
    ].slice(0, 20),
    helpdeskRequests: coreFeed.helpdeskRequests,
    leaveRequests,
  };
}

function computeInclusiveDays(fromDate: string, toDate: string): number {
  const from = new Date(`${fromDate}T00:00:00Z`).getTime();
  const to = new Date(`${toDate}T00:00:00Z`).getTime();
  if (!Number.isFinite(from) || !Number.isFinite(to) || to < from) {
    throw new ValidationError("Leave end date must be on or after the start date.");
  }
  const days = Math.floor((to - from) / (24 * 60 * 60 * 1000)) + 1;
  if (days > 90) {
    throw new ValidationError("Single leave request cannot exceed 90 calendar days.");
  }
  return days;
}

interface TeacherAssignmentScope {
  classNames: Set<string>;
  sectionPairs: Set<string>; // `${classLower}::${sectionLower}` or `${classLower}::*`
  subjects: Set<string>;
}

function buildTeacherAssignmentScope(
  classAssignments: Array<{ className: string; sectionName?: string; subjectName: string }>,
  assignedClasses: string[],
  subjects: string[],
): TeacherAssignmentScope {
  const classNames = new Set<string>();
  const sectionPairs = new Set<string>();
  const subjectSet = new Set<string>();

  for (const a of classAssignments) {
    const cls = a.className.trim().toLowerCase();
    if (!cls) continue;
    classNames.add(cls);
    const sec = (a.sectionName ?? "").trim().toLowerCase();
    sectionPairs.add(sec ? `${cls}::${sec}` : `${cls}::*`);
    const subj = a.subjectName.trim().toLowerCase();
    if (subj) subjectSet.add(subj);
  }

  for (const raw of assignedClasses) {
    const trimmed = raw.trim().toLowerCase();
    if (!trimmed) continue;
    classNames.add(trimmed);
    sectionPairs.add(`${trimmed}::*`);
  }

  for (const subj of subjects) {
    const normalized = subj.trim().toLowerCase();
    if (normalized) subjectSet.add(normalized);
  }

  return { classNames, sectionPairs, subjects: subjectSet };
}

function matchesTeacherClassSection(
  scope: TeacherAssignmentScope,
  className: string,
  sectionName: string,
): boolean {
  if (scope.classNames.size === 0) return false;
  const cls = className.trim().toLowerCase();
  const sec = (sectionName || "A").trim().toLowerCase();
  return scope.sectionPairs.has(`${cls}::${sec}`) || scope.sectionPairs.has(`${cls}::*`);
}

interface ClassSectionPair {
  className: string;
  sectionName: string;
}

async function resolveClassTeacherPairsForActor(
  actor: PortalActorContext,
): Promise<ClassSectionPair[]> {
  const pairs = new Map<string, ClassSectionPair>();
  const addPair = (className?: string | null, sectionName?: string | null) => {
    const cls = (className ?? "").trim();
    if (!cls) return;
    const sec = (sectionName ?? "A").trim() || "A";
    pairs.set(`${cls.toLowerCase()}::${sec.toLowerCase()}`, { className: cls, sectionName: sec });
  };

  const resolvedTeacher = await resolveTeacherProfileForActor(actor).catch(() => null);
  for (const alloc of resolvedTeacher?.teacher?.allocations ?? []) {
    if (alloc.isClassTeacher) {
      addPair(alloc.className, alloc.sectionName);
    }
  }

  if (canUseDb()) {
    await runTenantPortalTx(actor.schoolId, async (tx) => {
      const actorEmail = (actor.email ?? "").trim().toLowerCase();
      const actorPhone = (actor.phone ?? "").trim();
      const teacher = await tx.teacherProfile.findFirst({
        where: {
          schoolId: actor.schoolId,
          OR: [
            { userId: actor.userId },
            ...(actorEmail ? [{ email: actorEmail }] : []),
            ...(actorPhone ? [{ phone: actorPhone }] : []),
          ],
        },
        select: { id: true },
      });
      if (!teacher) return;
      const links = await tx.teacherStudentLink.findMany({
        where: {
          schoolId: actor.schoolId,
          teacherId: teacher.id,
          isActive: true,
          isClassTeacher: true,
        },
        include: { student: { select: { currentGrade: true, currentSection: true } } },
        take: 100,
      });
      for (const link of links) {
        addPair(
          link.className || link.student.currentGrade,
          link.sectionName || link.student.currentSection,
        );
      }
    }).catch(() => undefined);
  }

  return Array.from(pairs.values());
}

async function resolveClassTeacherUserIdsForClassSection(
  schoolId: string,
  className: string,
  sectionName: string,
): Promise<string[]> {
  const targetCls = className.trim().toLowerCase();
  const targetSec = (sectionName || "A").trim().toLowerCase();
  const userIds = new Set<string>();

  const teacherSnap = await teacherRepository
    .getSnapshot(schoolId, { asPlatformAdmin: true })
    .catch(() => null);
  for (const t of teacherSnap?.teachers ?? []) {
    if (!t.userId) continue;
    const isCt = (t.allocations ?? []).some(
      (a) =>
        a.isClassTeacher &&
        a.className.trim().toLowerCase() === targetCls &&
        (a.sectionName || "A").trim().toLowerCase() === targetSec,
    );
    if (isCt) userIds.add(t.userId);
  }

  if (canUseDb()) {
    await runTenantPortalTx(schoolId, async (tx) => {
      const links = await tx.teacherStudentLink.findMany({
        where: {
          schoolId,
          isActive: true,
          isClassTeacher: true,
        },
        include: {
          teacher: { select: { userId: true } },
          student: { select: { currentGrade: true, currentSection: true } },
        },
        take: 60,
      });
      for (const link of links) {
        const cls = (link.className || link.student.currentGrade).trim().toLowerCase();
        const sec = (link.sectionName || link.student.currentSection || "A").trim().toLowerCase();
        if (cls === targetCls && sec === targetSec && link.teacher.userId) {
          userIds.add(link.teacher.userId);
        }
      }
    }).catch(() => undefined);
  }

  return Array.from(userIds);
}

async function resolveLeadershipUserIds(schoolId: string): Promise<string[]> {
  if (!canUseDb()) return [];
  const rows = await runTenantPortalTx(schoolId, (tx) =>
    tx.user.findMany({
      where: {
        schoolId,
        role: { in: ["PRINCIPAL", "SCHOOL_ADMIN"] },
      },
      select: { id: true },
      take: 25,
    }),
  ).catch(() => []);
  return rows.map((r) => r.id);
}

async function resolveTeacherProfileForActor(
  actor: PortalActorContext,
  requestedTeacherId?: string | null,
): Promise<{
  isPreviewMode: boolean;
  teacherOptions?: TeacherPortalPayload["teacherOptions"];
  teacher: {
    id: string;
    employeeCode: string;
    fullName: string;
    email: string | null;
    phone: string;
    department: string;
    designation: string;
    weeklyLoadPeriods: number;
    subjects: string[];
    assignedClasses: string[];
    allocations: Array<{
      className: string;
      sectionName: string;
      subjectName: string;
      isClassTeacher: boolean;
      weeklyPeriods: number;
    }>;
  } | null;
}> {
  const isPreviewMode = isSchoolLeadership(actor.role);
  const teacherSnap = await teacherRepository.getSnapshot(actor.schoolId, {
    asPlatformAdmin: isPreviewMode,
  });

  if (isPreviewMode) {
    const teacherOptions = teacherSnap.teachers.map((t) => ({
      id: t.id,
      fullName: t.fullName,
      department: t.department,
    }));
    const matched =
      (requestedTeacherId
        ? teacherSnap.teachers.find((t) => t.id === requestedTeacherId)
        : null) ??
      teacherSnap.teachers[0] ??
      null;

    if (!matched) {
      return { isPreviewMode, teacherOptions, teacher: null };
    }
    return {
      isPreviewMode,
      teacherOptions,
      teacher: {
        id: matched.id,
        employeeCode: matched.employeeCode,
        fullName: matched.fullName,
        email: matched.email ?? null,
        phone: matched.phone,
        department: matched.department,
        designation: matched.designation,
        weeklyLoadPeriods: matched.weeklyLoadPeriods,
        subjects: matched.subjects ?? [],
        assignedClasses: Array.from(
          new Set((matched.allocations ?? []).map((a) => a.className).filter(Boolean)),
        ),
        allocations: (matched.allocations ?? []).map((a) => ({
          className: a.className,
          sectionName: a.sectionName || "A",
          subjectName: a.subjectName ?? "General",
          isClassTeacher: Boolean(a.isClassTeacher),
          weeklyPeriods: Number(a.weeklyPeriods ?? 0),
        })),
      },
    };
  }

  const actorEmail = (actor.email ?? "").trim().toLowerCase();
  const actorPhone = (actor.phone ?? "").trim();
  const matched =
    teacherSnap.teachers.find(
      (t) =>
        (t.userId && t.userId === actor.userId) ||
        (actorEmail && t.email && t.email.trim().toLowerCase() === actorEmail) ||
        (actorPhone && t.phone && t.phone.trim() === actorPhone),
    ) ?? null;

  if (!matched) {
    return { isPreviewMode, teacher: null };
  }

  return {
    isPreviewMode,
    teacher: {
      id: matched.id,
      employeeCode: matched.employeeCode,
      fullName: matched.fullName,
      email: matched.email ?? null,
      phone: matched.phone,
      department: matched.department,
      designation: matched.designation,
      weeklyLoadPeriods: matched.weeklyLoadPeriods,
      subjects: matched.subjects ?? [],
      assignedClasses: Array.from(
        new Set((matched.allocations ?? []).map((a) => a.className).filter(Boolean)),
      ),
      allocations: (matched.allocations ?? []).map((a) => ({
        className: a.className,
        sectionName: a.sectionName || "A",
        subjectName: a.subjectName ?? "General",
        isClassTeacher: Boolean(a.isClassTeacher),
        weeklyPeriods: Number(a.weeklyPeriods ?? 0),
      })),
    },
  };
}

async function buildTeacherOperationalEnrichment(params: {
  actor: PortalActorContext;
  teacherId: string | null;
  classAssignments: TeacherPortalPayload["classAssignments"];
  assignedClasses: string[];
  subjects: string[];
  linkedStudents: TeacherPortalPayload["linkedStudents"];
  upcomingEvents: TeacherPortalPayload["upcomingEvents"];
  isPreviewMode: boolean;
}): Promise<{
  schoolInfo: PortalSchoolInfoSummary;
  rosterStudents: TeacherRosterStudentItem[];
  attendanceDate: string;
  todayAttendanceSessions: TeacherAttendanceSessionSummary[];
  assignedExamPapers: TeacherExamPaperOption[];
  existingExamMarks: TeacherExamMarkItem[];
  homeworkAssignments: TeacherHomeworkAssignmentSummary[];
  homeworkDrafts: TeacherHomeworkDraftItem[];
  homeworkSettings: TeacherHomeworkSettingsState;
  dailyClassLogs: TeacherDailyClassLogItem[];
  lessonPlans: NonNullable<TeacherPortalPayload["lessonPlans"]>;
  lessonPlanTemplates: NonNullable<TeacherPortalPayload["lessonPlanTemplates"]>;
  syllabusUnits: NonNullable<TeacherPortalPayload["syllabusUnits"]>;
  mockExams: TeacherMockExamItem[];
  questionPapers: TeacherQuestionPaperItem[];
  questionBankItems: TeacherQuestionBankItem[];
  notices: TeacherNoticeItem[];
  notifications: NonNullable<TeacherPortalPayload["notifications"]>;
  leaveRequests: NonNullable<TeacherPortalPayload["leaveRequests"]>;
  leavePolicy: TeacherPortalPayload["leavePolicy"];
  leaveBalance: TeacherPortalPayload["leaveBalance"];
  studentLeaveRequests: NonNullable<TeacherPortalPayload["studentLeaveRequests"]>;
  contactVerification: TeacherPortalPayload["contactVerification"];
}> {
  const attendanceDate = new Date().toISOString().slice(0, 10);
  const scope = buildTeacherAssignmentScope(
    params.classAssignments,
    params.assignedClasses,
    params.subjects,
  );
  const classTeacherPairs: ClassSectionPair[] = [];
  const seenCt = new Set<string>();
  for (const ca of params.classAssignments) {
    if (!ca.isClassTeacher) continue;
    const cls = ca.className.trim();
    const sec = (ca.sectionName || "A").trim() || "A";
    const key = `${cls.toLowerCase()}::${sec.toLowerCase()}`;
    if (!seenCt.has(key)) {
      seenCt.add(key);
      classTeacherPairs.push({ className: cls, sectionName: sec });
    }
  }
  for (const ls of params.linkedStudents) {
    if (!ls.isClassTeacher || !ls.className) continue;
    const cls = ls.className.trim();
    const sec = (ls.sectionName || "A").trim() || "A";
    const key = `${cls.toLowerCase()}::${sec.toLowerCase()}`;
    if (!seenCt.has(key)) {
      seenCt.add(key);
      classTeacherPairs.push({ className: cls, sectionName: sec });
    }
  }

  const [
    schoolInfo,
    studentSnap,
    attWs,
    examsWs,
    coreFeed,
    leaveRequests,
    studentLeaveRequests,
    dailyClassLogs,
    mockExams,
    questionPapers,
    questionBankItems,
    homeworkDrafts,
    homeworkMetaList,
    homeworkSettings,
    commsNotices,
    examScheduleMeta,
    leavePolicy,
    leaveBalance,
    monthAttendanceSessions,
    lessonPlans,
    syllabusUnits,
  ] =
    await Promise.all([
      resolveSchoolInfo(params.actor.schoolId, params.actor.schoolName),
      studentRepository.getSnapshot(params.actor.schoolId).catch(() => null),
      attendanceService
        .getWorkspace(
          {
            userId: params.actor.userId,
            userName: params.actor.userName,
            userEmail: params.actor.email,
            userPhone: params.actor.phone,
            role: params.actor.role,
            schoolId: params.actor.schoolId,
            schoolSlug: params.actor.schoolSlug,
            schoolName: params.actor.schoolName,
          },
          attendanceDate,
        )
        .catch(() => null),
      examsService
        .getWorkspace({
          userId: params.actor.userId,
          userName: params.actor.userName,
          userEmail: params.actor.email,
          role: params.actor.role,
          schoolId: params.actor.schoolId,
          schoolSlug: params.actor.schoolSlug,
          schoolName: params.actor.schoolName,
        })
        .catch(() => null),
      portalCoreStore.getFeedForUser({
        schoolId: params.actor.schoolId,
        userId: params.actor.userId,
        isLeadership: params.isPreviewMode,
      }),
      portalCoreStore.listTeacherLeaveRequests({
        schoolId: params.actor.schoolId,
        teacherId: params.teacherId,
        isLeadership: params.isPreviewMode,
      }),
      portalCoreStore.listStudentLeaveRequests({
        schoolId: params.actor.schoolId,
        classSections: params.isPreviewMode ? undefined : classTeacherPairs,
        isLeadership: params.isPreviewMode,
      }),
      portalCoreStore.listDailyClassLogs({
        schoolId: params.actor.schoolId,
        teacherId: params.teacherId,
        isLeadership: params.isPreviewMode,
      }),
      portalCoreStore.listMockExams({
        schoolId: params.actor.schoolId,
        teacherId: params.teacherId,
        isLeadership: params.isPreviewMode,
      }),
      portalCoreStore.listQuestionPapers({
        schoolId: params.actor.schoolId,
        teacherId: params.teacherId,
        isLeadership: params.isPreviewMode,
      }),
      portalCoreStore.listQuestionBankItems({
        schoolId: params.actor.schoolId,
        teacherId: params.teacherId,
        isLeadership: params.isPreviewMode,
      }),
      portalCoreStore.listHomeworkDrafts({
        schoolId: params.actor.schoolId,
        teacherId: params.teacherId,
        isLeadership: params.isPreviewMode,
      }),
      portalCoreStore.listHomeworkMeta({
        schoolId: params.actor.schoolId,
      }),
      portalCoreStore.getHomeworkSettings({
        schoolId: params.actor.schoolId,
        teacherId: params.teacherId,
      }),
      communicationService
        .getPublishedNoticesForPortalViewer({
          schoolId: params.actor.schoolId,
          userId: params.actor.userId,
          viewerRole: params.isPreviewMode ? "TEACHER" : params.actor.role,
          viewerClasses: params.classAssignments.map((a) => ({
            className: a.className,
            sectionName: a.sectionName ?? null,
          })),
        })
        .catch(() => ({ notices: [], inAppNotifications: [] })),
      portalCoreStore
        .listExamScheduleMeta({ schoolId: params.actor.schoolId })
        .catch(() => ({} as Record<string, TeacherExamScheduleMetaRecord>)),
      portalCoreStore.getTeacherLeavePolicy(params.actor.schoolId),
      portalCoreStore.getTeacherLeaveBalance({
        schoolId: params.actor.schoolId,
        teacherId: params.teacherId,
      }),
      (() => {
        const now = new Date(`${attendanceDate}T00:00:00Z`);
        const startIso = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
          .toISOString()
          .slice(0, 10);
        const endIso = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0))
          .toISOString()
          .slice(0, 10);
        return attendanceRepository
          .listSessionsWithEntriesInRange({
            schoolId: params.actor.schoolId,
            startDateIso: startIso,
            endDateIso: endIso,
            asPlatformAdmin: params.isPreviewMode,
          })
          .catch(() => []);
      })(),
      portalCoreStore.listLessonPlans({
        schoolId: params.actor.schoolId,
        teacherId: params.teacherId,
        isLeadership: params.isPreviewMode,
      }),
      portalCoreStore.listSyllabusUnits({
        schoolId: params.actor.schoolId,
        isLeadership: params.isPreviewMode,
        classPairs: params.classAssignments.map((ca) => ({
          className: ca.className,
          sectionName: ca.sectionName || "A",
        })),
      }),
    ]);

  const rosterByStudentId = new Map<string, TeacherRosterStudentItem>();
  for (const linked of params.linkedStudents) {
    rosterByStudentId.set(linked.studentId, {
      id: linked.id,
      studentId: linked.studentId,
      admissionNumber: "LINKED",
      studentName: linked.studentName,
      className: linked.className || "General",
      sectionName: linked.sectionName || "A",
      rollNumber: null,
      guardianName: null,
      guardianPhone: null,
      subjectName: linked.subjectName,
      isClassTeacher: linked.isClassTeacher,
    });
  }

  for (const st of studentSnap?.students ?? []) {
    if (st.status === "WITHDRAWN" || st.status === "ALUMNI") continue;
    const isMatched =
      scope.classNames.size > 0
        ? matchesTeacherClassSection(scope, st.currentGrade, st.currentSection || "A")
        : params.isPreviewMode;
    if (!isMatched && !rosterByStudentId.has(st.id)) continue;

    const matchingAssignment = params.classAssignments.find(
      (a) =>
        a.className.trim().toLowerCase() === st.currentGrade.trim().toLowerCase() &&
        (!a.sectionName ||
          a.sectionName.trim().toLowerCase() === (st.currentSection || "A").trim().toLowerCase()),
    );
    const existing = rosterByStudentId.get(st.id);
    const matchingSubjects = Array.from(
      new Set(
        params.classAssignments
          .filter(
            (a) =>
              a.className.trim().toLowerCase() === st.currentGrade.trim().toLowerCase() &&
              (!a.sectionName ||
                a.sectionName.trim().toLowerCase() === (st.currentSection || "A").trim().toLowerCase()) &&
              a.subjectName,
          )
          .map((a) => a.subjectName),
      ),
    );
    const effectiveStatus: TeacherRosterStudentItem["status"] =
      st.inactiveReason === "ON_LEAVE"
        ? "ON_LEAVE"
        : st.status === "INACTIVE"
          ? "INACTIVE"
          : st.status === "TRANSFERRED"
            ? "TRANSFERRED"
            : "ACTIVE";
    const isClassTeacher =
      existing?.isClassTeacher ?? Boolean(matchingAssignment?.isClassTeacher);
    rosterByStudentId.set(st.id, {
      id: existing?.id ?? st.id,
      studentId: st.id,
      admissionNumber: st.admissionNumber,
      studentName: st.studentName,
      className: st.currentGrade,
      sectionName: st.currentSection || "A",
      rollNumber: st.currentRollNumber ?? null,
      guardianName: st.guardianName ?? null,
      guardianPhone: st.guardianPhone ?? null,
      guardianEmail: st.guardianEmail ?? null,
      subjectName: existing?.subjectName ?? matchingAssignment?.subjectName ?? null,
      isClassTeacher,
      dateOfBirth: st.dateOfBirth ?? null,
      gender: st.gender ?? null,
      status: effectiveStatus,
      photoKey: st.photoKey ?? null,
      academicYear: st.currentAcademicYear ?? null,
      classTeacherName: isClassTeacher ? params.actor.userName : null,
      assignedSubjects: matchingSubjects,
      monthlyAttendancePct: null,
      examAveragePct: null,
      examGrade: null,
      homeworkSubmittedCount: 0,
      homeworkTotalCount: 0,
    });
  }

  // Enrich monthly attendance % from canonical attendance sessions
  if (monthAttendanceSessions.length > 0 && rosterByStudentId.size > 0) {
    const attCounts = new Map<string, { present: number; total: number }>();
    for (const sess of monthAttendanceSessions) {
      for (const entry of sess.entries ?? []) {
        if (!rosterByStudentId.has(entry.studentId)) continue;
        const u = String(entry.status || "").toUpperCase();
        if (u !== "PRESENT" && u !== "ABSENT" && u !== "LATE" && u !== "LEAVE" && u !== "ON_LEAVE" && u !== "EXCUSED") {
          continue;
        }
        const curr = attCounts.get(entry.studentId) ?? { present: 0, total: 0 };
        curr.total += 1;
        if (u === "PRESENT" || u === "LATE") curr.present += 1;
        attCounts.set(entry.studentId, curr);
      }
    }
    for (const [sid, counts] of attCounts.entries()) {
      const target = rosterByStudentId.get(sid);
      if (target && counts.total > 0) {
        target.monthlyAttendancePct = Math.round((counts.present / counts.total) * 1000) / 10;
      }
    }
  }

  // Enrich latest exam average % & grade from canonical exams calculator
  if (examsWs && examsWs.exams.length > 0 && rosterByStudentId.size > 0) {
    const latestExam = examsWs.exams[0];
    if (latestExam) {
      const rosterInputs = Array.from(rosterByStudentId.values()).map((r) => ({
        id: r.studentId,
        studentName: r.studentName,
        admissionNumber: r.admissionNumber,
        className: r.className,
        sectionName: r.sectionName,
        academicYear: r.academicYear ?? "",
      }));
      const calculated = calculateExamResultsForExam({
        examId: latestExam.id,
        papers: examsWs.papers,
        marks: examsWs.marks,
        students: rosterInputs,
        gradingScale: examsWs.gradingScale,
      });
      for (const res of calculated) {
        if (res.evaluatedCount === 0) continue;
        const target = rosterByStudentId.get(res.studentId);
        if (target) {
          target.examAveragePct = Math.round(res.percentage * 10) / 10;
          target.examGrade = res.grade;
        }
      }
    }
  }

  const rosterStudents = Array.from(rosterByStudentId.values()).sort((a, b) => {
    const clsCmp = a.className.localeCompare(b.className);
    if (clsCmp !== 0) return clsCmp;
    const secCmp = a.sectionName.localeCompare(b.sectionName);
    if (secCmp !== 0) return secCmp;
    return a.studentName.localeCompare(b.studentName);
  });

  const sessionsRaw = attWs?.snapshot.sessionsOnDate ?? [];
  const todayAttendanceSessions: TeacherAttendanceSessionSummary[] = sessionsRaw
    .filter((sess) => {
      if (params.isPreviewMode || scope.classNames.size === 0) return true;
      return matchesTeacherClassSection(scope, sess.className, sess.sectionName);
    })
    .map((sess) => {
      const statusByStudentId: Record<string, string> = {};
      for (const entry of sess.entries ?? []) {
        statusByStudentId[entry.studentId] = entry.status;
      }
      return {
        className: sess.className,
        sectionName: sess.sectionName,
        attendanceDate: sess.attendanceDate,
        totalStudents: sess.totalStudents,
        presentCount: sess.presentCount,
        absentCount: sess.absentCount,
        lateCount: sess.lateCount,
        leaveCount: sess.leaveCount,
        statusByStudentId,
      };
    });

  const examMap = new Map((examsWs?.exams ?? []).map((e) => [e.id, e]));
  const assignedExamPapers: TeacherExamPaperOption[] = [];
  for (const paper of examsWs?.papers ?? []) {
    const exam = examMap.get(paper.examId);
    if (!exam) continue;
    const meta = examScheduleMeta[paper.id];
    const clsLower = paper.className.trim().toLowerCase();
    const subjLower = paper.subjectName.trim().toLowerCase();
    const createdByMe = Boolean(meta?.teacherId && meta.teacherId === params.teacherId);
    const classAllowed =
      scope.classNames.size === 0 ? params.isPreviewMode : scope.classNames.has(clsLower);
    const subjectAllowed = scope.subjects.size === 0 ? true : scope.subjects.has(subjLower);
    if (!params.isPreviewMode && !createdByMe && (!classAllowed || !subjectAllowed)) continue;

    const effectivePaperStatus: "DRAFT" | "PUBLISHED" | "COMPLETED" =
      meta?.paperStatus ??
      (exam.status === "DRAFT"
        ? "DRAFT"
        : exam.status === "PUBLISHED"
          ? "COMPLETED"
          : "PUBLISHED");

    assignedExamPapers.push({
      examId: exam.id,
      examTitle: exam.title,
      examStatus: exam.status,
      examType: exam.examType ?? null,
      examTypeLabel: meta?.examTypeLabel ?? null,
      term: exam.term,
      academicYear: exam.academicYear,
      paperId: paper.id,
      className: paper.className,
      sectionName: paper.sectionName,
      subjectName: paper.subjectName,
      examDate: paper.examDate,
      startTime: paper.startTime,
      endTime: paper.endTime,
      roomName: paper.roomName,
      maxMarks: paper.maxMarks,
      passingMarks: paper.passingMarks,
      instructions: meta?.instructions ?? exam.description ?? null,
      paperStatus: effectivePaperStatus,
      createdByTeacherId: meta?.teacherId ?? null,
    });
  }

  const allowedPaperIds = new Set(assignedExamPapers.map((p) => p.paperId));
  const existingExamMarks: TeacherExamMarkItem[] = (examsWs?.marks ?? [])
    .filter((m) => allowedPaperIds.has(m.paperId))
    .map((m) => ({
      examId: m.examId,
      paperId: m.paperId,
      studentId: m.studentId,
      marksObtained: m.marksObtained,
      isAbsent: m.isAbsent,
      remarks: m.remarks ?? null,
    }));

  const notices: TeacherNoticeItem[] = [
    ...commsNotices.notices.slice(0, 8).map((n) => ({
      id: n.id,
      title: `${n.isPinned ? "[Pinned] " : ""}${n.title} (${n.circularNumber})`,
      body: n.body,
      date: n.publishDate,
      type: n.category,
    })),
    ...coreFeed.notifications.slice(0, 6).map((n) => ({
      id: n.id,
      title: n.title,
      body: n.message,
      date: n.createdAt,
      type: n.category,
    })),
    ...params.upcomingEvents.slice(0, 6).map((ev) => ({
      id: ev.id,
      title: ev.title,
      body: ev.description || `${ev.eventType} scheduled${ev.venue ? ` at ${ev.venue}` : ""}.`,
      date: ev.startDate,
      type: ev.eventType,
    })),
  ];

  const notifications = [
    ...commsNotices.inAppNotifications.map((n) => ({
      id: n.id,
      title: n.title,
      message: n.message,
      category: n.category,
      createdAt: n.createdAt,
      isRead: n.isRead,
    })),
    ...coreFeed.notifications,
  ].slice(0, 20);

  const homeworkAssignments: TeacherHomeworkAssignmentSummary[] = [];
  if (canUseDb() && rosterStudents.length > 0) {
    const rosterById = new Map(rosterStudents.map((r) => [r.studentId, r]));
    const studentIds = Array.from(rosterById.keys()).slice(0, 250);
    const hwRows = await runTenantPortalTx(params.actor.schoolId, async (tx) => {
      return tx.studentHomeworkItem.findMany({
        where: {
          schoolId: params.actor.schoolId,
          studentId: { in: studentIds },
        },
        orderBy: [{ assignedOn: "desc" }, { createdAt: "desc" }],
        take: 400,
      });
    }).catch(() => []);

    const hwMetaByKey = new Map(homeworkMetaList.map((m) => [m.key, m]));
    const hwMap = new Map<string, TeacherHomeworkAssignmentSummary>();
    for (const row of hwRows) {
      const stu = rosterById.get(row.studentId);
      if (!stu) continue;
      const assignedOn = row.assignedOn.toISOString().slice(0, 10);
      const dueDate = row.dueDate.toISOString().slice(0, 10);
      const key = `${stu.className}::${stu.sectionName}::${row.subject}::${row.title}::${assignedOn}::${dueDate}`;
      let group = hwMap.get(key);
      if (!group) {
        const meta = hwMetaByKey.get(
          buildHomeworkMetaKey(
            stu.className,
            stu.sectionName,
            row.subject,
            row.title,
            assignedOn,
            dueDate,
          ),
        );
        group = {
          id: row.id,
          className: stu.className,
          sectionName: stu.sectionName,
          subject: row.subject,
          title: row.title,
          assignedOn,
          dueDate,
          remarks: row.remarks ?? null,
          instructions: meta?.instructions ?? row.remarks ?? null,
          submissionType: meta?.submissionType ?? "FILE",
          targetMode: meta?.targetMode ?? "ALL",
          attachments: meta?.attachments ?? [],
          totalStudents: 0,
          submittedCount: 0,
          submissions: [],
        };
        hwMap.set(key, group);
      }
      const normStatus =
        String(row.status).toUpperCase() === "SUBMITTED" ? "SUBMITTED" : "PENDING";
      stu.homeworkTotalCount = (stu.homeworkTotalCount ?? 0) + 1;
      if (normStatus === "SUBMITTED") {
        stu.homeworkSubmittedCount = (stu.homeworkSubmittedCount ?? 0) + 1;
      }
      group.totalStudents += 1;
      if (normStatus === "SUBMITTED") {
        group.submittedCount += 1;
      }
      if (!group.submissions) {
        group.submissions = [];
      }
      group.submissions.push({
        id: row.id,
        studentId: row.studentId,
        studentName: stu.studentName,
        rollNumber: stu.rollNumber ?? null,
        status: normStatus,
        remarks: row.remarks ?? null,
        updatedAt: row.updatedAt ? row.updatedAt.toISOString() : undefined,
      });
    }
    homeworkAssignments.push(...Array.from(hwMap.values()).slice(0, 50));
  }

  const contactVerification = await contactVerificationService.resolveStateForTeacherActor({
    userId: params.actor.userId,
    schoolId: params.actor.schoolId,
    role: params.actor.role,
    fallbackEmail: params.actor.email,
    fallbackPhone: params.actor.phone,
    isPreviewMode: params.isPreviewMode,
  });

  return {
    schoolInfo,
    rosterStudents,
    attendanceDate,
    todayAttendanceSessions,
    assignedExamPapers,
    existingExamMarks,
    homeworkAssignments,
    homeworkDrafts,
    homeworkSettings,
    dailyClassLogs,
    lessonPlans,
    lessonPlanTemplates: DEFAULT_LESSON_PLAN_TEMPLATES,
    syllabusUnits,
    mockExams,
    questionPapers,
    questionBankItems,
    notices,
    notifications,
    leaveRequests,
    leavePolicy,
    leaveBalance,
    studentLeaveRequests,
    contactVerification,
  };
}

function buildHomeworkMetaKey(
  className: string,
  sectionName: string,
  subject: string,
  title: string,
  assignedOn: string,
  dueDate: string,
): string {
  return [
    className.trim().toLowerCase(),
    (sectionName || "A").trim().toLowerCase(),
    subject.trim().toLowerCase(),
    title.trim().toLowerCase(),
    assignedOn.trim(),
    dueDate.trim(),
  ].join("::");
}

async function resolveTeacherActorAndAssertScope(
  actor: PortalActorContext,
  targetClass?: string,
  targetSection?: string,
  targetSubject?: string,
): Promise<{
  isLeadership: boolean;
  teacherId: string;
  teacherName: string;
}> {
  const upperRole = actor.role.toUpperCase();
  const isLeadership = isSchoolLeadership(upperRole);
  if (!isLeadership && upperRole !== "TEACHER") {
    throw new AuthorizationError("Forbidden: Only Teachers or School Administrators can perform this action.");
  }

  const resolvedTeacher = await resolveTeacherProfileForActor(actor);
  if (!resolvedTeacher.teacher && !isLeadership) {
    throw new AuthorizationError("Forbidden: Your account is not linked to a teacher profile.");
  }

  const teacher = resolvedTeacher.teacher;
  if (!isLeadership && teacher && targetClass) {
    const scope = buildTeacherAssignmentScope(
      teacher.allocations.map((a) => ({
        className: a.className,
        sectionName: a.sectionName,
        subjectName: a.subjectName,
      })),
      teacher.assignedClasses,
      teacher.subjects,
    );
    const cleanClass = targetClass.trim();
    const cleanSection = (targetSection || "ALL").trim() || "ALL";
    if (scope.classNames.size > 0) {
      const classOk =
        cleanSection.toUpperCase() === "ALL"
          ? scope.classNames.has(cleanClass.toLowerCase())
          : matchesTeacherClassSection(scope, cleanClass, cleanSection);
      if (!classOk) {
        throw new AuthorizationError(
          `Forbidden: You are not assigned to ${cleanClass}${cleanSection.toUpperCase() === "ALL" ? "" : ` - ${cleanSection}`}.`,
        );
      }
    }
    if (
      targetSubject &&
      scope.subjects.size > 0 &&
      !scope.subjects.has(targetSubject.trim().toLowerCase())
    ) {
      throw new AuthorizationError(
        `Forbidden: You are not assigned to teach ${targetSubject.trim()}.`,
      );
    }
  }

  return {
    isLeadership,
    teacherId: teacher?.id ?? `leadership:${actor.userId}`,
    teacherName: teacher?.fullName ?? actor.userName,
  };
}

export const portalService = {
  async getStudentPortalData(
    actor: PortalActorContext,
    requestedStudentId?: string | null,
  ): Promise<StudentPortalPayload> {
    const isPreviewMode = isSchoolLeadership(actor.role);

    if (!canUseDb()) {
      const [studentSnap, acadSnap, attSnap, structure] = await Promise.all([
        studentRepository.getSnapshot(actor.schoolId),
        academicsRepository.getSnapshot(actor.schoolId),
        attendanceRepository.getSnapshot({
          schoolId: actor.schoolId,
          actorUserId: actor.userId,
          actorRole: actor.role,
          asPlatformAdmin: isPreviewMode,
        }),
        academicStructureStore.getState(actor.schoolId),
      ]);

      const actorEmail = (actor.email ?? "").trim().toLowerCase();
      const actorPhone = (actor.phone ?? "").trim();
      const studentOptions = isPreviewMode
        ? studentSnap.students.slice(0, 30).map((s) => ({
            id: s.id,
            studentName: s.studentName,
            grade: s.currentGrade,
            section: s.currentSection || "A",
          }))
        : undefined;

      const student = isPreviewMode
        ? ((requestedStudentId
            ? studentSnap.students.find((s) => s.id === requestedStudentId)
            : null) ?? studentSnap.students[0] ?? null)
        : (studentSnap.students.find(
            (s) =>
              (actorEmail && s.email && s.email.trim().toLowerCase() === actorEmail) ||
              (actorPhone && s.phone && s.phone.trim() === actorPhone),
          ) ?? null);

      if (!student) {
        const enrichment = await buildPortalEnrichment({
          actor,
          studentId: null,
          className: null,
          baseExamResults: [],
          baseFeeSummary: emptyFeeSummary(),
        });
        return {
          linked: false,
          isPreviewMode,
          schoolInfo: enrichment.schoolInfo,
          studentOptions,
          student: null,
          attendanceSummary: emptyAttendanceSummary(),
          subjects: [],
          homework: [],
          examResults: [],
          feeSummary: emptyFeeSummary(),
          notices: [],
          notifications: enrichment.notifications,
          helpdeskRequests: enrichment.helpdeskRequests,
        };
      }

      const dossier = await studentDossierRepository
        .getDossier(actor.schoolId, student.id, {
          asPlatformAdmin: true,
          actorUserId: actor.userId,
          actorRole: actor.role,
        })
        .catch(() => null);

      const classNode = acadSnap.classes.find(
        (c) => c.name.toLowerCase() === student.currentGrade.toLowerCase(),
      );
      const subjects: StudentPortalPayload["subjects"] = (classNode?.subjects ?? [])
        .filter((s) => s.isActive)
        .map((s) => ({
          id: s.id,
          code: s.subjectCode,
          name: s.subjectName,
          category: s.subjectCategory,
          teacherName: s.teacherName,
          weeklyPeriods: s.weeklyPeriods,
        }));

      const publishedSlots =
        structure.timetable.status === "PUBLISHED"
          ? structure.timetable.slots
              .filter(
                (slot) =>
                  slot.className.toLowerCase() === student.currentGrade.toLowerCase() &&
                  (!student.currentSection ||
                    slot.sectionName.toLowerCase() === student.currentSection.toLowerCase()),
              )
              .map((slot) => ({
                id: slot.id,
                dayOfWeek: slot.dayOfWeek,
                periodNumber: slot.periodNumber,
                startTime: slot.startTime,
                endTime: slot.endTime,
                subjectName: slot.subjectName,
                teacherName: slot.teacherName,
                roomNumber: slot.roomNumber,
              }))
          : [];

      const visibleEvents = attSnap.calendarEvents.filter((ev) =>
        isCalendarEventVisibleToRole({
          audienceRoles: ev.audienceRoles ?? ["ALL"],
          classScope: ev.classScope,
          viewerRole: isPreviewMode ? "STUDENT" : actor.role,
          viewerClassNames: [student.currentGrade],
        }),
      );

      const baseExamResults: StudentPortalPayload["examResults"] = (dossier?.examResults ?? []).map((e) => ({
        id: e.id,
        term: e.term,
        subject: e.subject,
        marksObtained: e.marksObtained,
        maxMarks: e.maxMarks,
        grade: e.grade,
      }));

      const enrichment = await buildPortalEnrichment({
        actor,
        studentId: student.id,
        className: student.currentGrade,
        sectionName: student.currentSection || "A",
        baseExamResults,
        baseFeeSummary: emptyFeeSummary(),
      });

      return {
        linked: true,
        isPreviewMode,
        schoolInfo: enrichment.schoolInfo,
        studentOptions,
        student: {
          id: student.id,
          admissionNumber: student.admissionNumber,
          studentName: student.studentName,
          currentGrade: student.currentGrade,
          currentSection: student.currentSection || "A",
          currentAcademicYear: student.currentAcademicYear,
          currentRollNumber: student.currentRollNumber,
          status: student.status,
          guardianName: student.guardianName,
          guardianPhone: student.guardianPhone,
          photoUrl: await resolveStudentPhotoUrl(student.id, student.photoKey),
        },
        attendanceSummary: dossier
          ? summarizeAttendanceRecords(dossier.attendanceRecords)
          : emptyAttendanceSummary(),
        subjects,
        homework: (dossier?.homeworkItems ?? []).map((h) => ({
          id: h.id,
          subject: h.subject,
          title: h.title,
          assignedOn: h.assignedOn,
          dueDate: h.dueDate,
          status: h.status,
          description: h.remarks ?? null,
          remarks: h.remarks ?? null,
          submittedAt: h.status === "SUBMITTED" ? h.assignedOn : null,
          teacherName:
            subjects.find((s) => s.name.toLowerCase() === h.subject.toLowerCase())?.teacherName ??
            null,
        })),
        examResults: enrichment.examResults,
        publishedExamSchedules: enrichment.publishedExamSchedules,
        leaderboardSummary: enrichment.leaderboardSummary,
        issuedCertificates: enrichment.issuedCertificates,
        studentDocuments: enrichment.studentDocuments,
        libraryBooks: enrichment.libraryBooks,
        transportAssignment: enrichment.transportAssignment,
        studyResources: enrichment.studyResources,
        feeSummary: enrichment.feeSummary,
        notices: visibleEvents.map((ev) => ({
          id: ev.id,
          title: ev.title,
          body: ev.description || `${ev.eventType} event`,
          date: ev.startDate,
          type: ev.eventType,
          startTime: ev.startTime ?? null,
          endTime: ev.endTime ?? null,
          venue: ev.venue ?? null,
          classScope: ev.classScope ?? null,
        })),
        timetableSlots: publishedSlots,
        notifications: enrichment.notifications,
        helpdeskRequests: enrichment.helpdeskRequests,
        leaveRequests: enrichment.leaveRequests,
      };
    }

    try {
      return await runTenantPortalTx(actor.schoolId, async (tx) => {
        let student = null;
        let studentOptions: StudentPortalPayload["studentOptions"];

        if (isPreviewMode) {
          const allStudents = await tx.student.findMany({
            where: { schoolId: actor.schoolId },
            orderBy: { studentName: "asc" },
            take: 30,
          });
          studentOptions = allStudents.map((s) => ({
            id: s.id,
            studentName: s.studentName,
            grade: s.currentGrade,
            section: s.currentSection,
          }));
          student =
            (requestedStudentId
              ? allStudents.find((s) => s.id === requestedStudentId)
              : null) ??
            allStudents[0] ??
            null;
        } else {
          // Strict object-level isolation: student can only access their own record
          student = await tx.student.findFirst({
            where: {
              schoolId: actor.schoolId,
              OR: [
                { userId: actor.userId },
                ...(actor.email ? [{ email: actor.email }] : []),
                ...(actor.phone ? [{ phone: actor.phone }] : []),
              ],
            },
          });
        }

        if (!student) {
          return {
            linked: false,
            isPreviewMode,
            studentOptions,
            student: null,
            attendanceSummary: emptyAttendanceSummary(),
            subjects: [],
            homework: [],
            examResults: [],
            feeSummary: emptyFeeSummary(),
            notices: [],
          };
        }

        const subDetails = await loadStudentSubDetails(
          tx,
          actor.schoolId,
          student,
          isPreviewMode ? "STUDENT" : actor.role,
        );
        const enrichment = await buildPortalEnrichment({
          actor,
          studentId: student.id,
          className: student.currentGrade,
          sectionName: student.currentSection || "A",
          baseExamResults: subDetails.examResults,
          baseFeeSummary: subDetails.feeSummary,
        });
        return {
          linked: true,
          isPreviewMode,
          schoolInfo: enrichment.schoolInfo,
          studentOptions,
          student: {
            id: student.id,
            admissionNumber: student.admissionNumber,
            studentName: student.studentName,
            currentGrade: student.currentGrade,
            currentSection: student.currentSection,
            currentAcademicYear: student.currentAcademicYear,
            currentRollNumber: student.currentRollNumber,
            status: student.status,
            guardianName: student.guardianName,
            guardianPhone: student.guardianPhone,
            photoUrl: await resolveStudentPhotoUrl(student.id, student.photoKey),
          },
          attendanceSummary: subDetails.attendanceSummary,
          subjects: subDetails.subjects,
          homework: subDetails.homework,
          examResults: enrichment.examResults,
          publishedExamSchedules: enrichment.publishedExamSchedules,
          leaderboardSummary: enrichment.leaderboardSummary,
          issuedCertificates: enrichment.issuedCertificates,
          studentDocuments: enrichment.studentDocuments,
          libraryBooks: enrichment.libraryBooks,
          transportAssignment: enrichment.transportAssignment,
          studyResources: enrichment.studyResources,
          feeSummary: enrichment.feeSummary,
          notices: subDetails.notices,
          timetableSlots: subDetails.timetableSlots,
          notifications: enrichment.notifications,
          helpdeskRequests: enrichment.helpdeskRequests,
          leaveRequests: enrichment.leaveRequests,
        };
      });
    } catch (err) {
      logger.warn({ err, schoolId: actor.schoolId }, "Student portal data lookup failed");
      return {
        linked: false,
        isPreviewMode,
        student: null,
        attendanceSummary: emptyAttendanceSummary(),
        subjects: [],
        homework: [],
        examResults: [],
        feeSummary: emptyFeeSummary(),
        notices: [],
      };
    }
  },

  async getParentPortalData(
    actor: PortalActorContext,
    requestedStudentId?: string | null,
  ): Promise<ParentPortalPayload> {
    const isPreviewMode = isSchoolLeadership(actor.role);

    if (!canUseDb()) {
      const [parentSnap, studentSnap, attSnap, structure, acadSnap] = await Promise.all([
        parentRepository.getSnapshot(actor.schoolId),
        studentRepository.getSnapshot(actor.schoolId),
        attendanceRepository.getSnapshot({
          schoolId: actor.schoolId,
          actorUserId: actor.userId,
          actorRole: actor.role,
          asPlatformAdmin: isPreviewMode,
        }),
        academicStructureStore.getState(actor.schoolId),
        academicsRepository.getSnapshot(actor.schoolId),
      ]);

      const actorEmail = (actor.email ?? "").trim().toLowerCase();
      const actorPhone = (actor.phone ?? "").trim();
      const guardian = isPreviewMode
        ? (parentSnap.guardians[0] ?? null)
        : (parentSnap.guardians.find(
            (g) =>
              g.userId === actor.userId ||
              (actorEmail && g.email && g.email.trim().toLowerCase() === actorEmail) ||
              (actorPhone && g.phone && g.phone.trim() === actorPhone),
          ) ?? null);

      // Also fallback match guardian directly by guardianEmail / guardianPhone on student record
      const fallbackLinkedStudents = !guardian && !isPreviewMode
        ? studentSnap.students.filter(
            (s) =>
              (actorEmail && s.guardianEmail && s.guardianEmail.trim().toLowerCase() === actorEmail) ||
              (actorPhone && s.guardianPhone && s.guardianPhone.trim() === actorPhone),
          )
        : [];

      const children: ParentPortalPayload["children"] = guardian
        ? guardian.wards.map((w) => ({
            studentId: w.studentId,
            studentName: w.studentName,
            admissionNumber: w.admissionNumber,
            grade: w.currentGrade,
            section: w.currentSection || "A",
            relation: w.relation,
          }))
        : fallbackLinkedStudents.map((s) => ({
            studentId: s.id,
            studentName: s.studentName,
            admissionNumber: s.admissionNumber,
            grade: s.currentGrade,
            section: s.currentSection || "A",
            relation: s.guardianRelation,
          }));

      if (!guardian && children.length === 0) {
        const enrichment = await buildPortalEnrichment({
          actor,
          studentId: null,
          className: null,
          baseExamResults: [],
          baseFeeSummary: emptyFeeSummary(),
        });
        return {
          linked: false,
          isPreviewMode,
          schoolInfo: enrichment.schoolInfo,
          guardian: null,
          children: [],
          selectedChild: null,
          attendanceSummary: emptyAttendanceSummary(),
          subjects: [],
          examResults: [],
          homework: [],
          feeSummary: emptyFeeSummary(),
          communications: [],
          teachers: [],
          notifications: enrichment.notifications,
          helpdeskRequests: enrichment.helpdeskRequests,
        };
      }

      const activeChildMeta =
        (requestedStudentId ? children.find((c) => c.studentId === requestedStudentId) : null) ??
        children[0] ??
        null;
      const selectedStudentRecord = activeChildMeta
        ? (studentSnap.students.find((s) => s.id === activeChildMeta.studentId) ?? null)
        : null;

      const dossier = selectedStudentRecord
        ? await studentDossierRepository
            .getDossier(actor.schoolId, selectedStudentRecord.id, {
              asPlatformAdmin: true,
              actorUserId: actor.userId,
              actorRole: actor.role,
            })
            .catch(() => null)
        : null;

      const enrichment = await buildPortalEnrichment({
        actor,
        studentId: selectedStudentRecord?.id ?? null,
        className: selectedStudentRecord?.currentGrade ?? null,
        sectionName: selectedStudentRecord?.currentSection ?? "A",
        baseExamResults: (dossier?.examResults ?? []).map((e) => ({
          id: e.id,
          term: e.term,
          subject: e.subject,
          marksObtained: e.marksObtained,
          maxMarks: e.maxMarks,
          grade: e.grade,
        })),
        baseFeeSummary: emptyFeeSummary(),
      });

      const publishedSlots =
        selectedStudentRecord && structure.timetable.status === "PUBLISHED"
          ? structure.timetable.slots
              .filter(
                (slot) =>
                  slot.className.toLowerCase() === selectedStudentRecord.currentGrade.toLowerCase() &&
                  (!selectedStudentRecord.currentSection ||
                    slot.sectionName.toLowerCase() === selectedStudentRecord.currentSection.toLowerCase()),
              )
              .map((slot) => ({
                id: slot.id,
                dayOfWeek: slot.dayOfWeek,
                periodNumber: slot.periodNumber,
                startTime: slot.startTime,
                endTime: slot.endTime,
                subjectName: slot.subjectName,
                teacherName: slot.teacherName,
                roomNumber: slot.roomNumber,
              }))
          : [];

      const visibleEvents = attSnap.calendarEvents.filter((ev) =>
        isCalendarEventVisibleToRole({
          audienceRoles: ev.audienceRoles ?? ["ALL"],
          classScope: ev.classScope,
          viewerRole: isPreviewMode ? "PARENT" : actor.role,
          viewerClassNames: selectedStudentRecord ? [selectedStudentRecord.currentGrade] : undefined,
        }),
      );

      const classNode = selectedStudentRecord
        ? acadSnap.classes.find(
            (c) => c.name.toLowerCase() === selectedStudentRecord.currentGrade.toLowerCase(),
          )
        : null;
      const subjects: NonNullable<ParentPortalPayload["subjects"]> = (classNode?.subjects ?? [])
        .filter((s) => s.isActive)
        .map((s) => ({
          id: s.id,
          code: s.subjectCode,
          name: s.subjectName,
          category: s.subjectCategory,
          teacherName: s.teacherName,
          weeklyPeriods: s.weeklyPeriods,
        }));

      return {
        linked: true,
        isPreviewMode,
        schoolInfo: enrichment.schoolInfo,
        guardian: guardian
          ? {
              id: guardian.id,
              fullName: guardian.fullName,
              phone: guardian.phone,
              email: guardian.email,
            }
          : {
              id: "guardian-linked",
              fullName: selectedStudentRecord?.guardianName ?? actor.userName,
              phone: selectedStudentRecord?.guardianPhone ?? "",
              email: actor.email,
            },
        children,
        selectedChild: selectedStudentRecord
          ? {
              id: selectedStudentRecord.id,
              admissionNumber: selectedStudentRecord.admissionNumber,
              studentName: selectedStudentRecord.studentName,
              currentGrade: selectedStudentRecord.currentGrade,
              currentSection: selectedStudentRecord.currentSection || "A",
              currentAcademicYear: selectedStudentRecord.currentAcademicYear,
              currentRollNumber: selectedStudentRecord.currentRollNumber,
              status: selectedStudentRecord.status,
              guardianName: selectedStudentRecord.guardianName,
              guardianPhone: selectedStudentRecord.guardianPhone,
            }
          : null,
        attendanceSummary: dossier
          ? summarizeAttendanceRecords(dossier.attendanceRecords)
          : emptyAttendanceSummary(),
        subjects,
        examResults: enrichment.examResults,
        publishedExamSchedules: enrichment.publishedExamSchedules,
        leaderboardSummary: enrichment.leaderboardSummary,
        issuedCertificates: enrichment.issuedCertificates,
        studentDocuments: enrichment.studentDocuments,
        libraryBooks: enrichment.libraryBooks,
        transportAssignment: enrichment.transportAssignment,
        studyResources: enrichment.studyResources,
        homework: (dossier?.homeworkItems ?? []).map((h) => ({
          id: h.id,
          subject: h.subject,
          title: h.title,
          assignedOn: h.assignedOn,
          dueDate: h.dueDate,
          status: h.status,
          description: h.remarks ?? null,
          remarks: h.remarks ?? null,
          submittedAt: h.status === "SUBMITTED" ? h.assignedOn : null,
          teacherName: null,
        })),
        feeSummary: enrichment.feeSummary,
        communications: [],
        teachers: [],
        upcomingEvents: visibleEvents.map((ev) => ({
          id: ev.id,
          title: ev.title,
          eventType: ev.eventType,
          startDate: ev.startDate,
          startTime: ev.startTime ?? null,
          endTime: ev.endTime ?? null,
          venue: ev.venue ?? null,
          description: ev.description ?? null,
          classScope: ev.classScope ?? null,
        })),
        timetableSlots: publishedSlots,
        notifications: enrichment.notifications,
        helpdeskRequests: enrichment.helpdeskRequests,
        leaveRequests: enrichment.leaveRequests,
      };
    }

    return singleFlightCache(
      `parent_portal:${actor.schoolId}:${actor.userId}:${requestedStudentId ?? "default"}`,
      async () => {
        try {
          const perfPortalT0 = performance.now();
          const baseTx = await runTenantPortalTx(actor.schoolId, async (tx) => {
            const guardian = isPreviewMode
              ? await tx.guardian.findFirst({
                  where: { schoolId: actor.schoolId, status: "ACTIVE" },
                  orderBy: { createdAt: "asc" },
                })
              : await tx.guardian.findFirst({
                  where: {
                    schoolId: actor.schoolId,
                    OR: [
                      { userId: actor.userId },
                      ...(actor.email ? [{ email: actor.email }] : []),
                      ...(actor.phone ? [{ phone: actor.phone }] : []),
                    ],
                  },
                });

            if (!guardian) {
              return { kind: "UNLINKED" as const };
            }

            const links = await tx.studentGuardianLink.findMany({
              where: { schoolId: actor.schoolId, guardianId: guardian.id, isActive: true },
              include: { student: true },
              orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }],
            });

            const children = links.map((l) => ({
              studentId: l.student.id,
              studentName: l.student.studentName,
              admissionNumber: l.student.admissionNumber,
              grade: l.student.currentGrade,
              section: l.student.currentSection,
              relation: l.relation,
            }));

            const activeLink =
              (requestedStudentId ? links.find((l) => l.student.id === requestedStudentId) : null) ??
              links[0] ??
              null;

            return {
              kind: activeLink ? ("LINKED" as const) : ("NO_WARD" as const),
              guardian,
              children,
              activeStudent: activeLink?.student ?? null,
            };
          });
          const perfPhase1Ms = Math.round(performance.now() - perfPortalT0);

          if (baseTx.kind === "UNLINKED") {
            return {
              linked: false,
              isPreviewMode,
              guardian: null,
              children: [],
              selectedChild: null,
              attendanceSummary: emptyAttendanceSummary(),
              subjects: [],
              examResults: [],
              homework: [],
              feeSummary: emptyFeeSummary(),
              communications: [],
              teachers: [],
            };
          }

          if (baseTx.kind === "NO_WARD" || !baseTx.activeStudent) {
            const commRows = await runTenantPortalTx(actor.schoolId, (tx) =>
              tx.guardianCommunication.findMany({
                where: { schoolId: actor.schoolId, guardianId: baseTx.guardian.id },
                orderBy: { createdAt: "desc" },
                take: 15,
              }),
            );
            return {
              linked: true,
              isPreviewMode,
              guardian: {
                id: baseTx.guardian.id,
                fullName: baseTx.guardian.fullName,
                phone: baseTx.guardian.phone,
                email: baseTx.guardian.email,
              },
              children: baseTx.children,
              selectedChild: null,
              attendanceSummary: emptyAttendanceSummary(),
              subjects: [],
              examResults: [],
              homework: [],
              feeSummary: emptyFeeSummary(),
              communications: commRows.map((c) => ({
                id: c.id,
                senderName: c.senderName,
                subject: c.subject,
                body: c.body,
                channel: c.channel,
                createdAt: c.createdAt.toISOString(),
              })),
              teachers: [],
            };
          }

          const activeStudent = baseTx.activeStudent;
          const perfPhase2T0 = performance.now();
          const [commAndTeachers, subDetails, photoUrl] = await Promise.all([
            runTenantPortalTx(actor.schoolId, async (tx) => {
              const [commRows, teacherLinks] = await Promise.all([
                tx.guardianCommunication.findMany({
                  where: { schoolId: actor.schoolId, guardianId: baseTx.guardian.id },
                  orderBy: { createdAt: "desc" },
                  take: 15,
                }),
                tx.teacherGuardianLink.findMany({
                  where: {
                    schoolId: actor.schoolId,
                    guardianId: baseTx.guardian.id,
                    isActive: true,
                  },
                  include: { teacher: true },
                }),
              ]);
              return { commRows, teacherLinks };
            }),
            loadStudentSubDetailsParallel(
              actor.schoolId,
              activeStudent,
              isPreviewMode ? "PARENT" : actor.role,
            ),
            resolveStudentPhotoUrl(activeStudent.id, activeStudent.photoKey),
          ]);
          const perfPhase2Ms = Math.round(performance.now() - perfPhase2T0);

          const perfEnrichT0 = performance.now();
          const enrichment = await buildPortalEnrichment({
            actor,
            studentId: activeStudent.id,
            className: activeStudent.currentGrade,
            sectionName: activeStudent.currentSection || "A",
            baseExamResults: subDetails.examResults,
            baseFeeSummary: subDetails.feeSummary,
          });
          const perfEnrichMs = Math.round(performance.now() - perfEnrichT0);
          const perfTotalMs = Math.round(performance.now() - perfPortalT0);
          if (perfTotalMs > 300 || process.env.SCHOLONIX_PERF_LOG === "1") {
            console.info(
              `[PERF] getParentPortalData: total=${perfTotalMs}ms phase1=${perfPhase1Ms}ms phase2=${perfPhase2Ms}ms enrich=${perfEnrichMs}ms`,
            );
          }

          const txResult = {
            guardian: baseTx.guardian,
            children: baseTx.children,
            activeStudent,
            commRows: commAndTeachers.commRows,
            teacherLinks: commAndTeachers.teacherLinks,
            subDetails,
          };

          return {
        linked: true,
        isPreviewMode,
        schoolInfo: enrichment.schoolInfo,
        guardian: {
          id: txResult.guardian.id,
          fullName: txResult.guardian.fullName,
          phone: txResult.guardian.phone,
          email: txResult.guardian.email,
        },
        children: txResult.children,
        selectedChild: {
          id: txResult.activeStudent.id,
          admissionNumber: txResult.activeStudent.admissionNumber,
          studentName: txResult.activeStudent.studentName,
          currentGrade: txResult.activeStudent.currentGrade,
          currentSection: txResult.activeStudent.currentSection,
          currentAcademicYear: txResult.activeStudent.currentAcademicYear,
          currentRollNumber: txResult.activeStudent.currentRollNumber,
          status: txResult.activeStudent.status,
          guardianName: txResult.activeStudent.guardianName,
          guardianPhone: txResult.activeStudent.guardianPhone,
          photoUrl,
        },
        attendanceSummary: txResult.subDetails.attendanceSummary,
        subjects: txResult.subDetails.subjects,
        examResults: enrichment.examResults,
        publishedExamSchedules: enrichment.publishedExamSchedules,
        leaderboardSummary: enrichment.leaderboardSummary,
        issuedCertificates: enrichment.issuedCertificates,
        studentDocuments: enrichment.studentDocuments,
        libraryBooks: enrichment.libraryBooks,
        transportAssignment: enrichment.transportAssignment,
        studyResources: enrichment.studyResources,
        homework: txResult.subDetails.homework,
        feeSummary: enrichment.feeSummary,
        communications: txResult.commRows.map((c) => ({
          id: c.id,
          senderName: c.senderName,
          subject: c.subject,
          body: c.body,
          channel: c.channel,
          createdAt: c.createdAt.toISOString(),
        })),
        teachers: txResult.teacherLinks.map((tl) => ({
          id: tl.id,
          fullName: tl.teacher.fullName,
          designation: tl.teacher.designation,
          subjectName: tl.relationType,
          canCommunicate: tl.canCommunicate,
        })),
          upcomingEvents: txResult.subDetails.upcomingEvents,
          timetableSlots: txResult.subDetails.timetableSlots,
          notifications: enrichment.notifications,
          helpdeskRequests: enrichment.helpdeskRequests,
          leaveRequests: enrichment.leaveRequests,
        };
      } catch (err) {
        logger.warn({ err, schoolId: actor.schoolId }, "Parent portal data lookup failed");
        return {
          linked: false,
          isPreviewMode,
          guardian: null,
          children: [],
          selectedChild: null,
          attendanceSummary: emptyAttendanceSummary(),
          subjects: [],
          examResults: [],
          homework: [],
          feeSummary: emptyFeeSummary(),
          communications: [],
          teachers: [],
        };
      }
    },
    );
  },

  async getTeacherPortalData(
    actor: PortalActorContext,
    requestedTeacherId?: string | null,
  ): Promise<TeacherPortalPayload> {
    const isPreviewMode = isSchoolLeadership(actor.role);

    if (!canUseDb()) {
      const [resolvedTeacher, attSnap, structure] = await Promise.all([
        resolveTeacherProfileForActor(actor, requestedTeacherId),
        attendanceRepository.getSnapshot({
          schoolId: actor.schoolId,
          actorUserId: actor.userId,
          actorRole: actor.role,
          asPlatformAdmin: isPreviewMode,
        }),
        academicStructureStore.getState(actor.schoolId),
      ]);

      const viewerRole = isPreviewMode ? "TEACHER" : actor.role;
      const upcomingEvents: TeacherPortalPayload["upcomingEvents"] = attSnap.calendarEvents
        .map((ev) => {
          const meta = structure.calendarEventMeta[ev.id];
          return {
            id: ev.id,
            title: ev.title,
            eventType: ev.eventType,
            startDate: ev.startDate,
            startTime: ev.startTime ?? null,
            endTime: ev.endTime ?? null,
            venue: meta?.venue ?? ev.venue ?? null,
            description: ev.description ?? null,
            classScope: ev.classScope ?? null,
            audienceRoles: meta?.audienceRoles ?? ev.audienceRoles ?? ["ALL"],
          };
        })
        .filter((ev) =>
          isCalendarEventVisibleToRole({
            audienceRoles: ev.audienceRoles,
            classScope: ev.classScope,
            viewerRole,
          }),
        )
        .slice(0, 10)
        .map((ev) => ({
          id: ev.id,
          title: ev.title,
          eventType: ev.eventType,
          startDate: ev.startDate,
          startTime: ev.startTime,
          endTime: ev.endTime,
          venue: ev.venue,
          description: ev.description,
          classScope: ev.classScope,
        }));

      const teacher = resolvedTeacher.teacher;
      if (!teacher) {
        const enrichment = await buildTeacherOperationalEnrichment({
          actor,
          teacherId: null,
          classAssignments: [],
          assignedClasses: [],
          subjects: [],
          linkedStudents: [],
          upcomingEvents,
          isPreviewMode,
        });
        return {
          linked: false,
          isPreviewMode,
          schoolInfo: enrichment.schoolInfo,
          teacherOptions: resolvedTeacher.teacherOptions,
          teacher: null,
          classAssignments: [],
          linkedStudents: [],
          rosterStudents: [],
          linkedGuardians: [],
          upcomingEvents,
          timetableSlots: [],
          classTimetableSlots: [],
          attendanceDate: enrichment.attendanceDate,
          todayAttendanceSessions: [],
          assignedExamPapers: [],
          existingExamMarks: [],
          notices: enrichment.notices,
          notifications: enrichment.notifications,
          leaveRequests: enrichment.leaveRequests,
          leavePolicy: enrichment.leavePolicy,
          leaveBalance: enrichment.leaveBalance,
          studentLeaveRequests: enrichment.studentLeaveRequests,
          contactVerification: enrichment.contactVerification,
        };
      }

      const classAssignments: TeacherPortalPayload["classAssignments"] = teacher.allocations.map(
        (alloc, idx) => ({
          id: `${teacher.id}-alloc-${idx}`,
          className: alloc.className,
          sectionName: alloc.sectionName,
          subjectName: alloc.subjectName,
          academicYear: "2026 – 2027",
          weeklyPeriods: alloc.weeklyPeriods,
          isClassTeacher: alloc.isClassTeacher,
        }),
      );

      const memScope = buildTeacherAssignmentScope(
        classAssignments,
        teacher.assignedClasses,
        teacher.subjects,
      );
      const timetableSlots: NonNullable<TeacherPortalPayload["timetableSlots"]> =
        structure.timetable.status === "PUBLISHED"
          ? structure.timetable.slots
              .filter(
                (slot) =>
                  slot.teacherName &&
                  slot.teacherName.trim().toLowerCase() === teacher.fullName.trim().toLowerCase(),
              )
              .map((slot) => ({
                id: slot.id,
                className: slot.className,
                sectionName: slot.sectionName,
                dayOfWeek: slot.dayOfWeek,
                periodNumber: slot.periodNumber,
                startTime: slot.startTime,
                endTime: slot.endTime,
                subjectName: slot.subjectName,
                subjectCode: slot.subjectCode || null,
                teacherName: slot.teacherName || null,
                academicYear: slot.academicYear || null,
                roomNumber: slot.roomNumber,
              }))
          : [];
      const classTimetableSlots: NonNullable<TeacherPortalPayload["classTimetableSlots"]> =
        structure.timetable.status === "PUBLISHED"
          ? structure.timetable.slots
              .filter((slot) =>
                isPreviewMode
                  ? true
                  : matchesTeacherClassSection(memScope, slot.className, slot.sectionName || "A"),
              )
              .map((slot) => ({
                id: slot.id,
                className: slot.className,
                sectionName: slot.sectionName,
                dayOfWeek: slot.dayOfWeek,
                periodNumber: slot.periodNumber,
                startTime: slot.startTime,
                endTime: slot.endTime,
                subjectName: slot.subjectName,
                subjectCode: slot.subjectCode || null,
                teacherName: slot.teacherName || null,
                academicYear: slot.academicYear || null,
                roomNumber: slot.roomNumber,
              }))
          : [];

      const enrichment = await buildTeacherOperationalEnrichment({
        actor,
        teacherId: teacher.id,
        classAssignments,
        assignedClasses: teacher.assignedClasses,
        subjects: teacher.subjects,
        linkedStudents: [],
        upcomingEvents,
        isPreviewMode,
      });

      return {
        linked: true,
        isPreviewMode,
        schoolInfo: enrichment.schoolInfo,
        teacherOptions: resolvedTeacher.teacherOptions,
        teacher: {
          id: teacher.id,
          employeeCode: teacher.employeeCode,
          fullName: teacher.fullName,
          email: teacher.email,
          phone: teacher.phone,
          department: teacher.department,
          designation: teacher.designation,
          weeklyLoadPeriods: teacher.weeklyLoadPeriods,
          subjects: teacher.subjects,
          assignedClasses: teacher.assignedClasses,
        },
        classAssignments,
        linkedStudents: enrichment.rosterStudents.map((r) => ({
          id: r.id,
          studentId: r.studentId,
          studentName: r.studentName,
          className: r.className,
          sectionName: r.sectionName,
          subjectName: r.subjectName,
          relationType: r.isClassTeacher ? "Class Teacher" : "Subject Teacher",
          isClassTeacher: r.isClassTeacher,
        })),
        rosterStudents: enrichment.rosterStudents,
        linkedGuardians: [],
        upcomingEvents,
        timetableSlots,
        classTimetableSlots,
        attendanceDate: enrichment.attendanceDate,
        todayAttendanceSessions: enrichment.todayAttendanceSessions,
        assignedExamPapers: enrichment.assignedExamPapers,
        existingExamMarks: enrichment.existingExamMarks,
        homeworkAssignments: enrichment.homeworkAssignments,
        homeworkDrafts: enrichment.homeworkDrafts,
        homeworkSettings: enrichment.homeworkSettings,
        dailyClassLogs: enrichment.dailyClassLogs,
        lessonPlans: enrichment.lessonPlans,
        lessonPlanTemplates: enrichment.lessonPlanTemplates,
        syllabusUnits: enrichment.syllabusUnits,
        mockExams: enrichment.mockExams,
        questionPapers: enrichment.questionPapers,
        questionBankItems: enrichment.questionBankItems,
        notices: enrichment.notices,
        notifications: enrichment.notifications,
        leaveRequests: enrichment.leaveRequests,
        leavePolicy: enrichment.leavePolicy,
        leaveBalance: enrichment.leaveBalance,
        studentLeaveRequests: enrichment.studentLeaveRequests,
        contactVerification: enrichment.contactVerification,
      };
    }

    try {
      const dbResult = await runTenantPortalTx(actor.schoolId, async (tx) => {
        let teacher = null;
        let teacherOptions: TeacherPortalPayload["teacherOptions"];

        if (isPreviewMode) {
          const teachers = await tx.teacherProfile.findMany({
            where: { schoolId: actor.schoolId },
            orderBy: { fullName: "asc" },
            take: 30,
          });
          teacherOptions = teachers.map((t) => ({
            id: t.id,
            fullName: t.fullName,
            department: t.department,
          }));
          teacher =
            (requestedTeacherId
              ? teachers.find((t) => t.id === requestedTeacherId)
              : null) ??
            teachers[0] ??
            null;
        } else {
          teacher = await tx.teacherProfile.findFirst({
            where: {
              schoolId: actor.schoolId,
              OR: [
                { userId: actor.userId },
                ...(actor.email ? [{ email: actor.email }] : []),
                ...(actor.phone ? [{ phone: actor.phone }] : []),
              ],
            },
          });
        }

        const now = new Date();
        const todayStart = new Date(
          Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
        );
        const [rawEvents, structure] = await Promise.all([
          tx.schoolCalendarEvent.findMany({
            where: { schoolId: actor.schoolId, endDate: { gte: todayStart } },
            orderBy: { startDate: "asc" },
            take: 20,
          }),
          academicStructureStore.getState(actor.schoolId),
        ]);

        const events = rawEvents
          .map((e) => {
            const meta = structure.calendarEventMeta[e.id];
            return {
              id: e.id,
              title: e.title,
              eventType: e.eventType,
              startDate: e.startDate.toISOString(),
              startTime: e.startTime ?? null,
              endTime: e.endTime ?? null,
              venue: meta?.venue ?? null,
              description: e.description ?? null,
              classScope: e.classScope ?? null,
              audienceRoles: meta?.audienceRoles ?? ["ALL"],
            };
          })
          .filter((ev) =>
            isCalendarEventVisibleToRole({
              audienceRoles: ev.audienceRoles,
              classScope: ev.classScope,
              viewerRole: isPreviewMode ? "TEACHER" : actor.role,
            }),
          )
          .slice(0, 8)
          .map((ev) => ({
            id: ev.id,
            title: ev.title,
            eventType: ev.eventType,
            startDate: ev.startDate,
            startTime: ev.startTime,
            endTime: ev.endTime,
            venue: ev.venue,
            description: ev.description,
            classScope: ev.classScope,
          }));

        if (!teacher) {
          return {
            linked: false as const,
            teacherOptions,
            teacher: null,
            classAssignments: [],
            linkedStudents: [],
            linkedGuardians: [],
            events,
            timetableSlots: [],
            classTimetableSlots: [],
            subjects: [] as string[],
            assignedClasses: [] as string[],
          };
        }

        const [studentLinks, guardianLinks, assignments] = await Promise.all([
          tx.teacherStudentLink.findMany({
            where: { schoolId: actor.schoolId, teacherId: teacher.id, isActive: true },
            include: { student: true },
            take: 60,
          }),
          tx.teacherGuardianLink.findMany({
            where: { schoolId: actor.schoolId, teacherId: teacher.id, isActive: true },
            include: { guardian: true },
            take: 40,
          }),
          tx.classSubjectAssignment.findMany({
            where: {
              schoolId: actor.schoolId,
              isActive: true,
              teacherName: { equals: teacher.fullName, mode: "insensitive" },
            },
            include: { academicClass: true, subject: true },
          }),
        ]);

        const subjects = Array.isArray(teacher.subjectsJson)
          ? teacher.subjectsJson.map((s) => String(s))
          : [];
        const assignedClasses = Array.isArray(teacher.assignedClassesJson)
          ? teacher.assignedClassesJson.map((c) => String(c))
          : [];

        return {
          linked: true as const,
          teacherOptions,
          teacher: {
            id: teacher.id,
            employeeCode: teacher.employeeCode,
            fullName: teacher.fullName,
            email: teacher.email,
            phone: teacher.phone,
            department: teacher.department,
            designation: teacher.designation,
            weeklyLoadPeriods: teacher.weeklyLoadPeriods,
            subjects,
            assignedClasses,
          },
          classAssignments: assignments.map((a) => ({
            id: a.id,
            className: a.academicClass.name,
            subjectCode: a.subject.code,
            subjectName: a.subject.name,
            subjectCategory: a.subject.category,
            academicYear: a.academicYear,
            weeklyPeriods: a.weeklyPeriods,
          })),
          linkedStudents: studentLinks.map((l) => ({
            id: l.id,
            studentId: l.student.id,
            studentName: l.student.studentName,
            className: l.className || l.student.currentGrade,
            sectionName: l.sectionName || l.student.currentSection,
            subjectName: l.subjectName,
            relationType: l.relationType,
            isClassTeacher: l.isClassTeacher,
          })),
          linkedGuardians: guardianLinks.map((g) => ({
            id: g.id,
            guardianId: g.guardian.id,
            guardianName: g.guardian.fullName,
            phone: g.guardian.phone,
            relationType: g.relationType,
            canCommunicate: g.canCommunicate,
          })),
          events,
          timetableSlots:
            structure.timetable.status === "PUBLISHED"
              ? structure.timetable.slots
                  .filter(
                    (slot) =>
                      slot.teacherName &&
                      slot.teacherName.trim().toLowerCase() ===
                        teacher.fullName.trim().toLowerCase(),
                  )
                  .map((slot) => ({
                    id: slot.id,
                    className: slot.className,
                    sectionName: slot.sectionName,
                    dayOfWeek: slot.dayOfWeek,
                    periodNumber: slot.periodNumber,
                    startTime: slot.startTime,
                    endTime: slot.endTime,
                    subjectName: slot.subjectName,
                    subjectCode: slot.subjectCode || null,
                    teacherName: slot.teacherName || null,
                    academicYear: slot.academicYear || null,
                    roomNumber: slot.roomNumber,
                  }))
              : [],
          classTimetableSlots:
            structure.timetable.status === "PUBLISHED"
              ? (() => {
                  const dbScope = buildTeacherAssignmentScope(
                    assignments.map((a) => ({
                      className: a.academicClass.name,
                      sectionName: "",
                      subjectName: a.subject.name,
                    })),
                    assignedClasses,
                    subjects,
                  );
                  return structure.timetable.slots
                    .filter((slot) =>
                      isPreviewMode
                        ? true
                        : matchesTeacherClassSection(
                            dbScope,
                            slot.className,
                            slot.sectionName || "A",
                          ),
                    )
                    .map((slot) => ({
                      id: slot.id,
                      className: slot.className,
                      sectionName: slot.sectionName,
                      dayOfWeek: slot.dayOfWeek,
                      periodNumber: slot.periodNumber,
                      startTime: slot.startTime,
                      endTime: slot.endTime,
                      subjectName: slot.subjectName,
                      subjectCode: slot.subjectCode || null,
                      teacherName: slot.teacherName || null,
                      academicYear: slot.academicYear || null,
                      roomNumber: slot.roomNumber,
                    }));
                })()
              : [],
          subjects,
          assignedClasses,
        };
      });

      const enrichment = await buildTeacherOperationalEnrichment({
        actor,
        teacherId: dbResult.teacher?.id ?? null,
        classAssignments: dbResult.classAssignments,
        assignedClasses: dbResult.assignedClasses,
        subjects: dbResult.subjects,
        linkedStudents: dbResult.linkedStudents,
        upcomingEvents: dbResult.events,
        isPreviewMode,
      });

      return {
        linked: dbResult.linked,
        isPreviewMode,
        schoolInfo: enrichment.schoolInfo,
        teacherOptions: dbResult.teacherOptions,
        teacher: dbResult.teacher,
        classAssignments: dbResult.classAssignments,
        linkedStudents:
          dbResult.linkedStudents.length > 0
            ? dbResult.linkedStudents
            : enrichment.rosterStudents.map((r) => ({
                id: r.id,
                studentId: r.studentId,
                studentName: r.studentName,
                className: r.className,
                sectionName: r.sectionName,
                subjectName: r.subjectName,
                relationType: r.isClassTeacher ? "Class Teacher" : "Subject Teacher",
                isClassTeacher: r.isClassTeacher,
              })),
        rosterStudents: enrichment.rosterStudents,
        linkedGuardians: dbResult.linkedGuardians,
        upcomingEvents: dbResult.events,
        timetableSlots: dbResult.timetableSlots,
        classTimetableSlots: dbResult.classTimetableSlots,
        attendanceDate: enrichment.attendanceDate,
        todayAttendanceSessions: enrichment.todayAttendanceSessions,
        assignedExamPapers: enrichment.assignedExamPapers,
        existingExamMarks: enrichment.existingExamMarks,
        homeworkAssignments: enrichment.homeworkAssignments,
        homeworkDrafts: enrichment.homeworkDrafts,
        homeworkSettings: enrichment.homeworkSettings,
        dailyClassLogs: enrichment.dailyClassLogs,
        lessonPlans: enrichment.lessonPlans,
        lessonPlanTemplates: enrichment.lessonPlanTemplates,
        syllabusUnits: enrichment.syllabusUnits,
        mockExams: enrichment.mockExams,
        questionPapers: enrichment.questionPapers,
        questionBankItems: enrichment.questionBankItems,
        notices: enrichment.notices,
        notifications: enrichment.notifications,
        leaveRequests: enrichment.leaveRequests,
        leavePolicy: enrichment.leavePolicy,
        leaveBalance: enrichment.leaveBalance,
        studentLeaveRequests: enrichment.studentLeaveRequests,
        contactVerification: enrichment.contactVerification,
      };
    } catch (err) {
      logger.warn({ err, schoolId: actor.schoolId }, "Teacher portal data lookup failed");
      return {
        linked: false,
        isPreviewMode,
        teacher: null,
        classAssignments: [],
        linkedStudents: [],
        linkedGuardians: [],
        upcomingEvents: [],
      };
    }
  },

  async createHelpdeskRequest(
    actor: PortalActorContext,
    input: {
      studentId?: string | null;
      category: PortalHelpdeskCategory;
      subject: string;
      message: string;
    },
  ) {
    const upperRole = actor.role.toUpperCase();
    const isLeadership = isSchoolLeadership(upperRole);
    let resolvedStudentName: string | null = null;

    if (input.studentId) {
      const studentSnap = await studentRepository.getSnapshot(actor.schoolId);
      const match = studentSnap.students.find((s) => s.id === input.studentId);
      if (!match) {
        throw new AuthorizationError("Student not found in your school workspace.");
      }
      if (!isLeadership) {
        const actorEmail = (actor.email ?? "").trim().toLowerCase();
        const actorPhone = (actor.phone ?? "").trim();
        if (upperRole === "STUDENT") {
          const owns =
            (actorEmail && match.email && match.email.trim().toLowerCase() === actorEmail) ||
            (actorPhone && match.phone && match.phone.trim() === actorPhone);
          if (!owns) {
            throw new AuthorizationError("Forbidden: You may only submit helpdesk requests for your own profile.");
          }
        } else if (upperRole === "PARENT" || upperRole === "GUARDIAN") {
          const parentSnap = await parentRepository.getSnapshot(actor.schoolId);
          const linkedByParentRepo = parentSnap.guardians.some(
            (g) =>
              (g.userId === actor.userId ||
                (actorEmail && g.email && g.email.trim().toLowerCase() === actorEmail) ||
                (actorPhone && g.phone && g.phone.trim() === actorPhone)) &&
              g.wards.some((w) => w.studentId === match.id),
          );
          const linkedByStudentRow =
            (actorEmail && match.guardianEmail && match.guardianEmail.trim().toLowerCase() === actorEmail) ||
            (actorPhone && match.guardianPhone && match.guardianPhone.trim() === actorPhone);
          if (!linkedByParentRepo && !linkedByStudentRow) {
            throw new AuthorizationError("Forbidden: You may only submit requests for your linked children.");
          }
        }
      }
      resolvedStudentName = match.studentName;
    }

    const ticket = await portalCoreStore.createHelpdeskRequest({
      schoolId: actor.schoolId,
      requesterUserId: actor.userId,
      requesterRole: actor.role,
      requesterName: actor.userName,
      studentId: input.studentId ?? null,
      studentName: resolvedStudentName,
      category: input.category,
      subject: input.subject,
      message: input.message,
    });

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "PORTAL_HELPDESK_CREATED",
      entityType: "portal_helpdesk",
      entityId: ticket.id,
      details: { category: ticket.category, role: actor.role },
    });

    return ticket;
  },

  async updateHelpdeskStatus(
    actor: PortalActorContext,
    input: {
      requestId: string;
      status: PortalHelpdeskStatus;
      replyNote?: string | null;
    },
  ) {
    if (!isSchoolLeadership(actor.role) && actor.role.toUpperCase() !== "STAFF") {
      throw new AuthorizationError("Only School Administrators or Staff can update helpdesk ticket status.");
    }
    const updated = await portalCoreStore.updateHelpdeskStatus({
      schoolId: actor.schoolId,
      requestId: input.requestId,
      status: input.status,
      replyNote: input.replyNote,
    });
    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "PORTAL_HELPDESK_UPDATED",
      entityType: "portal_helpdesk",
      entityId: updated.id,
      details: { status: updated.status },
    });
    return updated;
  },

  async markNotificationsRead(
    actor: PortalActorContext,
    notificationId?: string | null,
  ) {
    // Notifications come from both portalCoreStore (helpdesk/leave/homework) and
    // communicationStore.inAppNotifications (fees/receipts/reminders/notices/circulars).
    // Run sequentially because both stores share the tenant's extendedConfig JSON column.
    await portalCoreStore.markNotificationsRead({
      schoolId: actor.schoolId,
      userId: actor.userId,
      notificationId,
    });
    await communicationService.markInAppNotificationsRead({
      schoolId: actor.schoolId,
      userId: actor.userId,
      notificationId,
    });
  },

  async markTeacherClassAttendance(
    actor: PortalActorContext,
    input: {
      attendanceDate: string;
      className: string;
      sectionName: string;
      subjectName?: string;
      overrideHoliday?: boolean;
      entries: Array<{ studentId: string; status: StudentMarkStatus; remarks?: string | null }>;
      correctionReason?: string | null;
    },
  ) {
    const isLeadership = isSchoolLeadership(actor.role);
    const resolvedTeacher = await resolveTeacherProfileForActor(actor);

    const parsedDay = /^\d{4}-\d{2}-\d{2}$/.test(input.attendanceDate.trim())
      ? new Date(`${input.attendanceDate.trim()}T12:00:00Z`).getUTCDay()
      : -1;
    if (parsedDay === 0 && !input.overrideHoliday) {
      throw new ValidationError(
        "Sunday is a weekly off by default. Enable Working Sunday override to mark attendance.",
      );
    }

    const isDailyMode = !input.subjectName || input.subjectName.trim() === "DAY_START";

    if (!isLeadership) {
      if (!resolvedTeacher.teacher) {
        throw new AuthorizationError("Forbidden: Your account is not linked to a teacher profile.");
      }
      const scope = buildTeacherAssignmentScope(
        resolvedTeacher.teacher.allocations.map((a) => ({
          className: a.className,
          sectionName: a.sectionName,
          subjectName: a.subjectName,
        })),
        resolvedTeacher.teacher.assignedClasses,
        resolvedTeacher.teacher.subjects,
      );
      if (
        scope.classNames.size > 0 &&
        !matchesTeacherClassSection(scope, input.className, input.sectionName || "A")
      ) {
        throw new AuthorizationError(
          `Forbidden: You are not assigned to mark attendance for ${input.className} - ${input.sectionName || "A"}.`,
        );
      }

      if (isDailyMode && resolvedTeacher.teacher.allocations.length > 0) {
        const ctAllocs = resolvedTeacher.teacher.allocations.filter((a) => a.isClassTeacher);
        const ctScope = buildTeacherAssignmentScope(
          ctAllocs.map((a) => ({
            className: a.className,
            sectionName: a.sectionName,
            subjectName: a.subjectName,
          })),
          [],
          [],
        );
        if (!matchesTeacherClassSection(ctScope, input.className, input.sectionName || "A")) {
          throw new AuthorizationError(
            `Forbidden: Only the assigned Class Teacher for ${input.className} - ${input.sectionName || "A"} can mark daily attendance.`,
          );
        }
      }
    }

    return attendanceService.saveSession(
      {
        userId: actor.userId,
        userName: actor.userName,
        userEmail: actor.email,
        userPhone: actor.phone,
        role: actor.role,
        schoolId: actor.schoolId,
        schoolSlug: actor.schoolSlug,
        schoolName: actor.schoolName,
      },
      {
        attendanceDate: input.attendanceDate,
        mode: !isDailyMode ? "EVERY_CLASS" : "DAILY_START",
        className: input.className,
        sectionName: input.sectionName || "A",
        subjectName: input.subjectName?.trim() || "DAY_START",
        periodLabel: "DAY",
        overrideHoliday: Boolean(input.overrideHoliday),
        correctionReason: input.correctionReason ?? null,
        entries: input.entries,
      },
    );
  },

  async saveTeacherExamMarks(
    actor: PortalActorContext,
    input: {
      examId: string;
      paperId: string;
      reason?: string | null;
      entries: Array<{
        studentId: string;
        marksObtained: number | null;
        isAbsent: boolean;
        remarks?: string | null;
      }>;
    },
  ) {
    const isLeadership = isSchoolLeadership(actor.role);
    if (!isLeadership) {
      const resolvedTeacher = await resolveTeacherProfileForActor(actor);
      if (!resolvedTeacher.teacher) {
        throw new AuthorizationError("Forbidden: Your account is not linked to a teacher profile.");
      }
      const examsWs = await examsService.getWorkspace({
        userId: actor.userId,
        userName: actor.userName,
        userEmail: actor.email,
        role: actor.role,
        schoolId: actor.schoolId,
        schoolSlug: actor.schoolSlug,
        schoolName: actor.schoolName,
      });
      const paper = examsWs.papers.find(
        (p) => p.id === input.paperId && p.examId === input.examId,
      );
      if (!paper) {
        throw new ValidationError("Exam paper not found in this school.");
      }
      const scope = buildTeacherAssignmentScope(
        resolvedTeacher.teacher.allocations.map((a) => ({
          className: a.className,
          sectionName: a.sectionName,
          subjectName: a.subjectName,
        })),
        resolvedTeacher.teacher.assignedClasses,
        resolvedTeacher.teacher.subjects,
      );
      if (scope.classNames.size > 0) {
        const classMatch = scope.classNames.has(paper.className.trim().toLowerCase());
        const subjectMatch =
          scope.subjects.size === 0 || scope.subjects.has(paper.subjectName.trim().toLowerCase());
        if (!classMatch || !subjectMatch) {
          throw new AuthorizationError(
            `Forbidden: You are not assigned to enter marks for ${paper.className} · ${paper.subjectName}.`,
          );
        }
      }
    }

    return examsService.applyAction(
      {
        userId: actor.userId,
        userName: actor.userName,
        userEmail: actor.email,
        role: actor.role,
        schoolId: actor.schoolId,
        schoolSlug: actor.schoolSlug,
        schoolName: actor.schoolName,
      },
      {
        action: "SAVE_SUBJECT_MARKS",
        examId: input.examId,
        paperId: input.paperId,
        reason: input.reason ?? null,
        entries: input.entries,
      },
    );
  },

  async submitTeacherLeaveRequest(
    actor: PortalActorContext,
    input: {
      teacherId?: string | null;
      academicYear?: string | null;
      leaveType: TeacherLeaveType;
      durationMode?: TeacherLeaveDurationMode;
      halfDaySession?: TeacherLeaveHalfDaySession | null;
      fromDate: string;
      toDate: string;
      reason: string;
      contactNumber?: string | null;
      alternateContact?: string | null;
      saveAsDraft?: boolean;
      attachments?: TeacherLeaveAttachment[];
    },
  ) {
    const isLeadership = isSchoolLeadership(actor.role);
    const resolvedTeacher = await resolveTeacherProfileForActor(
      actor,
      isLeadership ? input.teacherId : null,
    );

    if (!resolvedTeacher.teacher) {
      throw new AuthorizationError("No linked teacher profile found for leave submission.");
    }

    if (
      !isLeadership &&
      input.teacherId &&
      input.teacherId !== resolvedTeacher.teacher.id
    ) {
      throw new AuthorizationError(
        "Forbidden: Teachers can only submit leave requests for their own profile.",
      );
    }

    const durationMode: TeacherLeaveDurationMode = input.durationMode ?? "FULL";
    const effectiveToDate = durationMode === "HALF" ? input.fromDate : input.toDate;
    if (effectiveToDate < input.fromDate) {
      throw new ValidationError("End date must be on or after start date.");
    }

    const daysCount =
      durationMode === "HALF"
        ? 0.5
        : computeInclusiveDays(input.fromDate, effectiveToDate);

    const approverUserIds = input.saveAsDraft
      ? []
      : await resolveLeadershipUserIds(actor.schoolId);

    const record = await portalCoreStore.createTeacherLeaveRequest({
      schoolId: actor.schoolId,
      teacherId: resolvedTeacher.teacher.id,
      teacherName: resolvedTeacher.teacher.fullName,
      requesterUserId: actor.userId,
      academicYear: input.academicYear || undefined,
      leaveType: input.leaveType,
      durationMode,
      halfDaySession: durationMode === "HALF" ? input.halfDaySession ?? "FIRST_HALF" : null,
      fromDate: input.fromDate,
      toDate: effectiveToDate,
      daysCount,
      reason: input.reason,
      contactNumber: input.contactNumber,
      alternateContact: input.alternateContact,
      attachments: input.attachments,
      status: input.saveAsDraft ? "DRAFT" : "PENDING",
      approverUserIds,
    });

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: input.saveAsDraft
        ? "PORTAL_TEACHER_LEAVE_DRAFT_SAVED"
        : "PORTAL_TEACHER_LEAVE_SUBMITTED",
      entityType: "teacher_leave_requests",
      entityId: record.id,
      details: {
        teacherId: record.teacherId,
        leaveType: record.leaveType,
        durationMode,
        fromDate: record.fromDate,
        toDate: record.toDate,
        daysCount: record.daysCount,
      },
    });

    return record;
  },

  async updateTeacherLeaveRequest(
    actor: PortalActorContext,
    input: {
      requestId: string;
      leaveType?: TeacherLeaveType;
      durationMode?: TeacherLeaveDurationMode;
      halfDaySession?: TeacherLeaveHalfDaySession | null;
      fromDate?: string;
      toDate?: string;
      reason?: string;
      contactNumber?: string | null;
      alternateContact?: string | null;
      saveAsDraft?: boolean;
      attachments?: TeacherLeaveAttachment[];
    },
  ) {
    const isLeadership = isSchoolLeadership(actor.role);
    const nextFrom = input.fromDate;
    const nextMode = input.durationMode;
    const nextTo = nextMode === "HALF" && nextFrom ? nextFrom : input.toDate;
    if (nextFrom && nextTo && nextTo < nextFrom) {
      throw new ValidationError("End date must be on or after start date.");
    }
    const daysCount =
      nextMode === "HALF"
        ? 0.5
        : nextFrom && nextTo
          ? computeInclusiveDays(nextFrom, nextTo)
          : undefined;

    try {
      return await portalCoreStore.updateTeacherLeaveRequest({
        schoolId: actor.schoolId,
        requestId: input.requestId,
        actorUserId: actor.userId,
        isLeadership,
        patch: {
          leaveType: input.leaveType,
          durationMode: nextMode,
          halfDaySession: input.halfDaySession,
          fromDate: nextFrom,
          toDate: nextTo,
          daysCount,
          reason: input.reason,
          contactNumber: input.contactNumber,
          alternateContact: input.alternateContact,
          attachments: input.attachments,
          ...(input.saveAsDraft !== undefined
            ? { status: input.saveAsDraft ? "DRAFT" : "PENDING" }
            : {}),
        },
      });
    } catch (err) {
      if (err instanceof Error && err.message === "FORBIDDEN_OWNER") {
        throw new AuthorizationError("Forbidden: You can only edit your own leave requests.");
      }
      if (err instanceof Error && err.message === "INVALID_STATUS_FOR_EDIT") {
        throw new ValidationError("Only Draft or Pending leave requests can be edited.");
      }
      throw err;
    }
  },

  async withdrawTeacherLeaveRequest(
    actor: PortalActorContext,
    input: { requestId: string },
  ) {
    try {
      const updated = await portalCoreStore.withdrawTeacherLeaveRequest({
        schoolId: actor.schoolId,
        requestId: input.requestId,
        actorUserId: actor.userId,
        isLeadership: isSchoolLeadership(actor.role),
      });
      await logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "PORTAL_TEACHER_LEAVE_WITHDRAWN",
        entityType: "teacher_leave_requests",
        entityId: updated.id,
        details: { teacherId: updated.teacherId },
      });
      return updated;
    } catch (err) {
      if (err instanceof Error && err.message === "FORBIDDEN_OWNER") {
        throw new AuthorizationError("Forbidden: You can only withdraw your own leave requests.");
      }
      if (err instanceof Error && err.message === "INVALID_STATUS_FOR_WITHDRAW") {
        throw new ValidationError("Only Draft or Pending leave requests can be withdrawn.");
      }
      throw err;
    }
  },

  async requestTeacherLeaveCancellation(
    actor: PortalActorContext,
    input: { requestId: string; reason: string },
  ) {
    const approverUserIds = await resolveLeadershipUserIds(actor.schoolId);
    try {
      return await portalCoreStore.requestTeacherLeaveCancellation({
        schoolId: actor.schoolId,
        requestId: input.requestId,
        actorUserId: actor.userId,
        isLeadership: isSchoolLeadership(actor.role),
        reason: input.reason,
        approverUserIds,
      });
    } catch (err) {
      if (err instanceof Error && err.message === "FORBIDDEN_OWNER") {
        throw new AuthorizationError("Forbidden: You can only request cancellation of your own leave.");
      }
      if (err instanceof Error && err.message === "INVALID_STATUS_FOR_CANCEL") {
        throw new ValidationError("Cancellation requests are only allowed for Approved leaves.");
      }
      throw err;
    }
  },

  async updateTeacherLeavePolicy(
    actor: PortalActorContext,
    patch: Partial<Omit<TeacherLeavePolicyConfig, "updatedAt">>,
  ) {
    if (!isSchoolLeadership(actor.role)) {
      throw new AuthorizationError(
        "Forbidden: Only School Administrators or Principals can update leave policy.",
      );
    }
    const updated = await portalCoreStore.updateTeacherLeavePolicy(actor.schoolId, patch);
    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "TEACHER_LEAVE_POLICY_UPDATED",
      entityType: "teacher_leave_policy",
      entityId: actor.schoolId,
      details: { minNoticeHours: updated.minNoticeHours, maxConsecutiveDays: updated.maxConsecutiveDays },
    });
    return updated;
  },

  async reviewTeacherLeaveRequest(
    actor: PortalActorContext,
    input: {
      requestId: string;
      status: Extract<TeacherLeaveStatus, "APPROVED" | "REJECTED" | "CANCELLED">;
      reviewerNote?: string | null;
      substituteTeacherName?: string | null;
    },
  ) {
    if (!isSchoolLeadership(actor.role)) {
      throw new AuthorizationError(
        "Forbidden: Only School Administrators or Principals can approve or reject leave requests.",
      );
    }

    // Link approved substitute teacher updates to students/parents in affected classes.
    let notifyUserIds: string[] = [];
    if (input.status === "APPROVED" && input.substituteTeacherName?.trim()) {
      const [allReqs, teacherSnap, studentSnap, parentSnap, schoolUsers] = await Promise.all([
        portalCoreStore.listTeacherLeaveRequests({
          schoolId: actor.schoolId,
          isLeadership: true,
        }),
        teacherRepository.getSnapshot(actor.schoolId).catch(() => null),
        studentRepository.getSnapshot(actor.schoolId).catch(() => null),
        parentRepository.getSnapshot(actor.schoolId).catch(() => null),
        platformRepository.listSchoolUsers(actor.schoolId).catch(() => []),
      ]);
      const targetReq = allReqs.find((r) => r.id === input.requestId);
      const teacher = teacherSnap?.teachers.find((t) => t.id === targetReq?.teacherId);
      const classes = new Set(
        (teacher?.allocations ?? []).map(
          (a) => `${a.className.trim().toLowerCase()}::${(a.sectionName || "A").trim().toLowerCase()}`,
        ),
      );
      if (classes.size > 0) {
        const affectedEmails = new Set<string>();
        const affectedStudentIds = new Set<string>();
        for (const s of studentSnap?.students ?? []) {
          const key = `${s.currentGrade.trim().toLowerCase()}::${(s.currentSection || "A").trim().toLowerCase()}`;
          if (classes.has(key)) {
            affectedStudentIds.add(s.id);
            if (s.email) affectedEmails.add(s.email.trim().toLowerCase());
            if (s.guardianEmail) affectedEmails.add(s.guardianEmail.trim().toLowerCase());
          }
        }
        for (const g of parentSnap?.guardians ?? []) {
          if (g.userId && g.wards.some((w) => affectedStudentIds.has(w.studentId))) {
            notifyUserIds.push(g.userId);
          }
        }
        for (const u of schoolUsers) {
          if (u.email && affectedEmails.has(u.email.trim().toLowerCase())) {
            notifyUserIds.push(u.id);
          }
        }
        notifyUserIds = Array.from(new Set(notifyUserIds));
      }
    }

    const updated = await portalCoreStore.reviewTeacherLeaveRequest({
      schoolId: actor.schoolId,
      requestId: input.requestId,
      status: input.status,
      reviewerName: actor.userName,
      reviewerNote: input.reviewerNote,
      substituteTeacherName: input.substituteTeacherName,
      notifyUserIds,
    });

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "PORTAL_TEACHER_LEAVE_REVIEWED",
      entityType: "teacher_leave_requests",
      entityId: updated.id,
      details: {
        status: updated.status,
        teacherId: updated.teacherId,
        substituteTeacherName: updated.substituteTeacherName,
        notifiedAudienceCount: notifyUserIds.length,
      },
    });

    return updated;
  },

  async listAuthorizedStudentLeaveRequests(
    actor: PortalActorContext,
    requestedStudentId?: string | null,
  ): Promise<StudentLeaveApplicationItem[]> {
    const upperRole = actor.role.toUpperCase();
    const isLeadership = isSchoolLeadership(upperRole);

    if (isLeadership) {
      return portalCoreStore.listStudentLeaveRequests({
        schoolId: actor.schoolId,
        studentId: requestedStudentId?.trim() || null,
        isLeadership: true,
      });
    }

    if (upperRole === "TEACHER") {
      const classTeacherPairs = await resolveClassTeacherPairsForActor(actor);
      return portalCoreStore.listStudentLeaveRequests({
        schoolId: actor.schoolId,
        studentId: requestedStudentId?.trim() || null,
        classSections: classTeacherPairs,
      });
    }

    const authorizedStudentIds: string[] = [];
    const actorEmail = (actor.email ?? "").trim().toLowerCase();
    const actorPhone = (actor.phone ?? "").trim();

    if (canUseDb()) {
      await runTenantPortalTx(actor.schoolId, async (tx) => {
        if (upperRole === "STUDENT") {
          const stu = await tx.student.findFirst({
            where: {
              schoolId: actor.schoolId,
              OR: [
                { userId: actor.userId },
                ...(actorEmail ? [{ email: actorEmail }] : []),
                ...(actorPhone ? [{ phone: actorPhone }] : []),
              ],
            },
            select: { id: true },
          });
          if (stu) authorizedStudentIds.push(stu.id);
        } else {
          const guardian = await tx.guardian.findFirst({
            where: {
              schoolId: actor.schoolId,
              OR: [
                { userId: actor.userId },
                ...(actorEmail ? [{ email: actorEmail }] : []),
                ...(actorPhone ? [{ phone: actorPhone }] : []),
              ],
            },
            select: { id: true },
          });
          if (guardian) {
            const links = await tx.studentGuardianLink.findMany({
              where: { schoolId: actor.schoolId, guardianId: guardian.id, isActive: true },
              select: { studentId: true },
            });
            for (const l of links) authorizedStudentIds.push(l.studentId);
          }
          if (authorizedStudentIds.length === 0 && (actorEmail || actorPhone)) {
            const fallback = await tx.student.findMany({
              where: {
                schoolId: actor.schoolId,
                OR: [
                  ...(actorEmail ? [{ guardianEmail: actorEmail }] : []),
                  ...(actorPhone ? [{ guardianPhone: actorPhone }] : []),
                ],
              },
              select: { id: true },
              take: 10,
            });
            for (const s of fallback) authorizedStudentIds.push(s.id);
          }
        }
      });
    } else {
      const [studentSnap, parentSnap] = await Promise.all([
        studentRepository.getSnapshot(actor.schoolId),
        parentRepository.getSnapshot(actor.schoolId),
      ]);
      if (upperRole === "STUDENT") {
        const stu = studentSnap.students.find(
          (s) =>
            (actorEmail && s.email && s.email.trim().toLowerCase() === actorEmail) ||
            (actorPhone && s.phone && s.phone.trim() === actorPhone),
        );
        if (stu) authorizedStudentIds.push(stu.id);
      } else {
        const guardian = parentSnap.guardians.find(
          (g) =>
            g.userId === actor.userId ||
            (actorEmail && g.email && g.email.trim().toLowerCase() === actorEmail) ||
            (actorPhone && g.phone && g.phone.trim() === actorPhone),
        );
        if (guardian) {
          for (const w of guardian.wards) authorizedStudentIds.push(w.studentId);
        }
        for (const s of studentSnap.students) {
          if (
            (actorEmail && s.guardianEmail && s.guardianEmail.trim().toLowerCase() === actorEmail) ||
            (actorPhone && s.guardianPhone && s.guardianPhone.trim() === actorPhone)
          ) {
            if (!authorizedStudentIds.includes(s.id)) authorizedStudentIds.push(s.id);
          }
        }
      }
    }

    if (requestedStudentId?.trim()) {
      if (!authorizedStudentIds.includes(requestedStudentId.trim())) {
        throw new AuthorizationError(
          "Forbidden: You can only view leave requests for your own or linked child profile.",
        );
      }
      return portalCoreStore.listStudentLeaveRequests({
        schoolId: actor.schoolId,
        studentId: requestedStudentId.trim(),
      });
    }

    return portalCoreStore.listStudentLeaveRequests({
      schoolId: actor.schoolId,
      studentIds: authorizedStudentIds,
      requesterUserId: actor.userId,
    });
  },

  async submitStudentLeaveRequest(
    actor: PortalActorContext,
    input: {
      studentId?: string | null;
      leaveType: string;
      startDate: string;
      endDate: string;
      reason: string;
      attachmentName?: string | null;
      attachmentMimeType?: string | null;
      attachmentSizeBytes?: number | null;
      attachmentDataUrl?: string | null;
    },
  ): Promise<StudentLeaveApplicationItem> {
    const upperRole = actor.role.toUpperCase();
    const isLeadership = isSchoolLeadership(upperRole);
    const actorEmail = (actor.email ?? "").trim().toLowerCase();
    const actorPhone = (actor.phone ?? "").trim();
    const reqStudentId = input.studentId?.trim() || null;

    let targetStudent: {
      id: string;
      studentName: string;
      currentGrade: string;
      currentSection: string;
    } | null = null;

    if (canUseDb()) {
      targetStudent = await runTenantPortalTx(actor.schoolId, async (tx) => {
        if (upperRole === "STUDENT" && !isLeadership) {
          const self = await tx.student.findFirst({
            where: {
              schoolId: actor.schoolId,
              OR: [
                { userId: actor.userId },
                ...(actorEmail ? [{ email: actorEmail }] : []),
                ...(actorPhone ? [{ phone: actorPhone }] : []),
              ],
            },
          });
          if (!self) {
            throw new AuthorizationError("No linked student profile found.");
          }
          if (reqStudentId && reqStudentId !== self.id) {
            throw new AuthorizationError(
              "Forbidden: Students can only submit leave requests for their own profile.",
            );
          }
          return {
            id: self.id,
            studentName: self.studentName,
            currentGrade: self.currentGrade,
            currentSection: self.currentSection || "A",
          };
        }

        if (isLeadership) {
          const stu = reqStudentId
            ? await tx.student.findFirst({ where: { schoolId: actor.schoolId, id: reqStudentId } })
            : await tx.student.findFirst({
                where: { schoolId: actor.schoolId },
                orderBy: { studentName: "asc" },
              });
          if (!stu) throw new AuthorizationError("Student not found in your school.");
          return {
            id: stu.id,
            studentName: stu.studentName,
            currentGrade: stu.currentGrade,
            currentSection: stu.currentSection || "A",
          };
        }

        const guardian = await tx.guardian.findFirst({
          where: {
            schoolId: actor.schoolId,
            OR: [
              { userId: actor.userId },
              ...(actorEmail ? [{ email: actorEmail }] : []),
              ...(actorPhone ? [{ phone: actorPhone }] : []),
            ],
          },
        });
        const links = guardian
          ? await tx.studentGuardianLink.findMany({
              where: { schoolId: actor.schoolId, guardianId: guardian.id, isActive: true },
              include: { student: true },
              orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }],
            })
          : [];
        const matchedLink = reqStudentId
          ? links.find((l) => l.student.id === reqStudentId)
          : links[0];
        if (matchedLink) {
          return {
            id: matchedLink.student.id,
            studentName: matchedLink.student.studentName,
            currentGrade: matchedLink.student.currentGrade,
            currentSection: matchedLink.student.currentSection || "A",
          };
        }
        const fallbackStu = await tx.student.findFirst({
          where: {
            schoolId: actor.schoolId,
            ...(reqStudentId ? { id: reqStudentId } : {}),
            OR: [
              ...(actorEmail ? [{ guardianEmail: actorEmail }] : []),
              ...(actorPhone ? [{ guardianPhone: actorPhone }] : []),
            ],
          },
        });
        if (!fallbackStu) {
          throw new AuthorizationError(
            "Forbidden: You may only submit leave requests for your linked children.",
          );
        }
        return {
          id: fallbackStu.id,
          studentName: fallbackStu.studentName,
          currentGrade: fallbackStu.currentGrade,
          currentSection: fallbackStu.currentSection || "A",
        };
      });
    } else {
      const [studentSnap, parentSnap] = await Promise.all([
        studentRepository.getSnapshot(actor.schoolId),
        parentRepository.getSnapshot(actor.schoolId),
      ]);
      if (upperRole === "STUDENT" && !isLeadership) {
        const self = studentSnap.students.find(
          (s) =>
            (actorEmail && s.email && s.email.trim().toLowerCase() === actorEmail) ||
            (actorPhone && s.phone && s.phone.trim() === actorPhone),
        );
        if (!self) throw new AuthorizationError("No linked student profile found.");
        if (reqStudentId && reqStudentId !== self.id) {
          throw new AuthorizationError(
            "Forbidden: Students can only submit leave requests for their own profile.",
          );
        }
        targetStudent = {
          id: self.id,
          studentName: self.studentName,
          currentGrade: self.currentGrade,
          currentSection: self.currentSection || "A",
        };
      } else if (isLeadership) {
        const stu = reqStudentId
          ? studentSnap.students.find((s) => s.id === reqStudentId)
          : studentSnap.students[0];
        if (!stu) throw new AuthorizationError("Student not found in your school.");
        targetStudent = {
          id: stu.id,
          studentName: stu.studentName,
          currentGrade: stu.currentGrade,
          currentSection: stu.currentSection || "A",
        };
      } else {
        const guardian = parentSnap.guardians.find(
          (g) =>
            g.userId === actor.userId ||
            (actorEmail && g.email && g.email.trim().toLowerCase() === actorEmail) ||
            (actorPhone && g.phone && g.phone.trim() === actorPhone),
        );
        const wardIds = new Set((guardian?.wards ?? []).map((w) => w.studentId));
        for (const s of studentSnap.students) {
          if (
            (actorEmail && s.guardianEmail && s.guardianEmail.trim().toLowerCase() === actorEmail) ||
            (actorPhone && s.guardianPhone && s.guardianPhone.trim() === actorPhone)
          ) {
            wardIds.add(s.id);
          }
        }
        const chosenId = reqStudentId ?? Array.from(wardIds)[0] ?? null;
        if (!chosenId || !wardIds.has(chosenId)) {
          throw new AuthorizationError(
            "Forbidden: You may only submit leave requests for your linked children.",
          );
        }
        const match = studentSnap.students.find((s) => s.id === chosenId);
        if (!match) throw new AuthorizationError("Linked student record not found.");
        targetStudent = {
          id: match.id,
          studentName: match.studentName,
          currentGrade: match.currentGrade,
          currentSection: match.currentSection || "A",
        };
      }
    }

    if (!targetStudent) {
      throw new AuthorizationError("Student profile could not be resolved.");
    }

    const daysCount = computeInclusiveDays(input.startDate, input.endDate);
    if (
      typeof input.attachmentSizeBytes === "number" &&
      input.attachmentSizeBytes > 5 * 1024 * 1024
    ) {
      throw new ValidationError("Attachment size must not exceed 5 MB.");
    }

    const classTeacherUserIds = await resolveClassTeacherUserIdsForClassSection(
      actor.schoolId,
      targetStudent.currentGrade,
      targetStudent.currentSection,
    );

    const record = await portalCoreStore.createStudentLeaveRequest({
      schoolId: actor.schoolId,
      studentId: targetStudent.id,
      studentName: targetStudent.studentName,
      className: targetStudent.currentGrade,
      sectionName: targetStudent.currentSection,
      requesterUserId: actor.userId,
      requesterRole: actor.role,
      requesterName: actor.userName,
      leaveType: input.leaveType,
      startDate: input.startDate,
      endDate: input.endDate,
      daysCount,
      reason: input.reason,
      attachmentName: input.attachmentName ?? null,
      attachmentMimeType: input.attachmentMimeType ?? null,
      attachmentSizeBytes: input.attachmentSizeBytes ?? null,
      attachmentDataUrl:
        input.attachmentDataUrl && input.attachmentDataUrl.length <= 2_500_000
          ? input.attachmentDataUrl
          : null,
      classTeacherUserIds,
    });

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "PORTAL_STUDENT_LEAVE_SUBMITTED",
      entityType: "student_leave_requests",
      entityId: record.id,
      details: {
        applicationCode: record.applicationCode,
        studentId: record.studentId,
        leaveType: record.leaveType,
        startDate: record.startDate,
        endDate: record.endDate,
        daysCount: record.daysCount,
      },
    });

    return record;
  },

  async cancelStudentLeaveRequest(
    actor: PortalActorContext,
    input: { requestId: string },
  ): Promise<StudentLeaveApplicationItem> {
    const existing = await portalCoreStore.findStudentLeaveRequestById({
      schoolId: actor.schoolId,
      requestId: input.requestId,
    });
    if (!existing) {
      throw new ValidationError("Leave application not found.");
    }
    if (existing.status !== "PENDING") {
      throw new ValidationError("Only pending leave applications can be cancelled.");
    }

    const isLeadership = isSchoolLeadership(actor.role);
    if (!isLeadership && existing.requesterUserId !== actor.userId) {
      const authorized = await this.listAuthorizedStudentLeaveRequests(actor, existing.studentId).catch(
        () => [],
      );
      if (!authorized.some((r) => r.id === existing.id)) {
        throw new AuthorizationError("Forbidden: You cannot cancel another user's leave application.");
      }
    }

    const updated = await portalCoreStore.cancelStudentLeaveRequest({
      schoolId: actor.schoolId,
      requestId: input.requestId,
    });

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "PORTAL_STUDENT_LEAVE_CANCELLED",
      entityType: "student_leave_requests",
      entityId: updated.id,
      details: { applicationCode: updated.applicationCode, studentId: updated.studentId },
    });

    return updated;
  },

  async reviewStudentLeaveRequest(
    actor: PortalActorContext,
    input: {
      requestId: string;
      status: Extract<StudentLeaveStatus, "APPROVED" | "REJECTED">;
      reviewerNote?: string | null;
    },
  ): Promise<StudentLeaveApplicationItem> {
    const upperRole = actor.role.toUpperCase();
    const isLeadership = isSchoolLeadership(upperRole);
    if (!isLeadership && upperRole !== "TEACHER") {
      throw new AuthorizationError(
        "Forbidden: Only the assigned Class Teacher or School Principal/Admin can review student leave applications.",
      );
    }

    if (!isLeadership && upperRole === "TEACHER") {
      const existing = await portalCoreStore.findStudentLeaveRequestById({
        schoolId: actor.schoolId,
        requestId: input.requestId,
      });
      if (!existing) {
        throw new ValidationError("Student leave application not found.");
      }
      const classTeacherPairs = await resolveClassTeacherPairsForActor(actor);
      const exCls = existing.className.trim().toLowerCase();
      const exSec = (existing.sectionName || "A").trim().toLowerCase();
      const isAssignedCt = classTeacherPairs.some(
        (cs) =>
          cs.className.trim().toLowerCase() === exCls &&
          (cs.sectionName || "A").trim().toLowerCase() === exSec,
      );
      if (!isAssignedCt) {
        throw new AuthorizationError(
          "Forbidden: Only the respected Class Teacher for this student's class and section (or Principal/Admin) can review this leave request.",
        );
      }
    }

    const updated = await portalCoreStore.reviewStudentLeaveRequest({
      schoolId: actor.schoolId,
      requestId: input.requestId,
      status: input.status,
      reviewerName: actor.userName,
      reviewerNote: input.reviewerNote,
    });

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "PORTAL_STUDENT_LEAVE_REVIEWED",
      entityType: "student_leave_requests",
      entityId: updated.id,
      details: {
        applicationCode: updated.applicationCode,
        studentId: updated.studentId,
        status: updated.status,
      },
    });

    return updated;
  },

  async assignTeacherClassHomework(
    actor: PortalActorContext,
    input: {
      className: string;
      sectionName: string;
      subject: string;
      title: string;
      assignedOn?: string | null;
      dueDate: string;
      remarks?: string | null;
      instructions?: string | null;
      submissionType?: TeacherHomeworkSubmissionType;
      targetMode?: TeacherHomeworkTargetMode;
      targetStudentIds?: string[];
      attachments?: TeacherHomeworkAttachmentItem[];
      draftId?: string | null;
    },
  ): Promise<{
    assignedCount: number;
    className: string;
    sectionName: string;
    subject: string;
    title: string;
    assignedOn: string;
    dueDate: string;
  }> {
    const upperRole = actor.role.toUpperCase();
    const isLeadership = isSchoolLeadership(upperRole);
    if (!isLeadership && upperRole !== "TEACHER") {
      throw new AuthorizationError("Forbidden: Only Teachers or School Admin can assign class homework.");
    }

    const targetClass = input.className.trim();
    const targetSection = (input.sectionName || "A").trim() || "A";
    let resolvedTeacherId = actor.userId;
    if (!isLeadership) {
      const resolvedTeacher = await resolveTeacherProfileForActor(actor);
      if (!resolvedTeacher.teacher) {
        throw new AuthorizationError("Forbidden: Your account is not linked to a teacher profile.");
      }
      resolvedTeacherId = resolvedTeacher.teacher.id;
      const scope = buildTeacherAssignmentScope(
        resolvedTeacher.teacher.allocations.map((a) => ({
          className: a.className,
          sectionName: a.sectionName,
          subjectName: a.subjectName,
        })),
        resolvedTeacher.teacher.assignedClasses,
        resolvedTeacher.teacher.subjects,
      );
      if (
        scope.classNames.size > 0 &&
        !matchesTeacherClassSection(scope, targetClass, targetSection)
      ) {
        throw new AuthorizationError(
          `Forbidden: You are not assigned to ${targetClass} - ${targetSection}.`,
        );
      }
    }

    const hwSettings = await portalCoreStore.getHomeworkSettings({
      schoolId: actor.schoolId,
      teacherId: resolvedTeacherId,
    });
    if (!isLeadership && !hwSettings.creationPermission) {
      throw new AuthorizationError(
        "Homework creation is currently paused in Homework Settings.",
      );
    }

    const assignedOn = input.assignedOn?.trim() || new Date().toISOString().slice(0, 10);
    if (input.dueDate < assignedOn) {
      throw new ValidationError("Due date cannot be earlier than assign date.");
    }

    const studentSnap = await studentRepository.getSnapshot(actor.schoolId, {
      asPlatformAdmin: isLeadership,
    });
    const classStudents = studentSnap.students.filter(
      (s) =>
        s.status !== "WITHDRAWN" &&
        s.status !== "ALUMNI" &&
        s.currentGrade.trim().toLowerCase() === targetClass.toLowerCase() &&
        (s.currentSection || "A").trim().toLowerCase() === targetSection.toLowerCase(),
    );

    const targetMode: TeacherHomeworkTargetMode = input.targetMode === "SELECTED" ? "SELECTED" : "ALL";
    let matchedStudents = classStudents;
    if (targetMode === "SELECTED") {
      const selectedSet = new Set(
        (input.targetStudentIds ?? []).map((id) => id.trim()).filter(Boolean),
      );
      if (selectedSet.size === 0) {
        throw new ValidationError("Select at least one student when assigning to specific students.");
      }
      matchedStudents = classStudents.filter((s) => selectedSet.has(s.id));
    }

    if (matchedStudents.length === 0) {
      throw new ValidationError(`No matching active students found in ${targetClass} - ${targetSection}.`);
    }

    const fullInstructions = (input.instructions ?? input.remarks ?? "").trim();
    const summaryRemarks = fullInstructions ? fullInstructions.slice(0, 240) : null;

    for (const stu of matchedStudents) {
      await studentDossierRepository.applyAction(
        actor.schoolId,
        stu.id,
        {
          userId: actor.userId,
          userName: actor.userName,
          role: actor.role,
          asPlatformAdmin: isLeadership,
        },
        {
          action: "ADD_HOMEWORK",
          subject: input.subject.trim(),
          title: input.title.trim(),
          assignedOn,
          dueDate: input.dueDate,
          status: "PENDING",
          remarks: summaryRemarks,
        },
      );
    }

    await portalCoreStore.saveHomeworkMeta({
      schoolId: actor.schoolId,
      key: buildHomeworkMetaKey(
        targetClass,
        targetSection,
        input.subject,
        input.title,
        assignedOn,
        input.dueDate,
      ),
      instructions: fullInstructions || null,
      submissionType: input.submissionType ?? "FILE",
      targetMode,
      attachments: input.attachments ?? [],
    });

    if (input.draftId?.trim()) {
      await portalCoreStore.deleteHomeworkDraft({
        schoolId: actor.schoolId,
        draftId: input.draftId.trim(),
        teacherId: resolvedTeacherId,
        isLeadership,
      });
    }

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "PORTAL_TEACHER_HOMEWORK_ASSIGNED",
      entityType: "student_homework_items",
      entityId: `${targetClass}-${targetSection}`,
      details: {
        className: targetClass,
        sectionName: targetSection,
        subject: input.subject.trim(),
        title: input.title.trim(),
        assignedOn,
        dueDate: input.dueDate,
        submissionType: input.submissionType ?? "FILE",
        targetMode,
        attachmentCount: input.attachments?.length ?? 0,
        assignedCount: matchedStudents.length,
      },
    });

    return {
      assignedCount: matchedStudents.length,
      className: targetClass,
      sectionName: targetSection,
      subject: input.subject.trim(),
      title: input.title.trim(),
      assignedOn,
      dueDate: input.dueDate,
    };
  },

  async saveTeacherHomeworkDraft(
    actor: PortalActorContext,
    input: {
      id?: string | null;
      className: string;
      sectionName: string;
      subject: string;
      title: string;
      instructions: string;
      assignedOn: string;
      dueDate: string;
      submissionType: TeacherHomeworkSubmissionType;
      targetMode: TeacherHomeworkTargetMode;
      targetStudentIds: string[];
      attachments: TeacherHomeworkAttachmentItem[];
    },
  ): Promise<TeacherHomeworkDraftItem> {
    const resolved = await resolveTeacherActorAndAssertScope(
      actor,
      input.className,
      input.sectionName,
    );
    return portalCoreStore.saveHomeworkDraft({
      schoolId: actor.schoolId,
      id: input.id,
      teacherId: resolved.teacherId,
      className: input.className,
      sectionName: input.sectionName,
      subject: input.subject,
      title: input.title,
      instructions: input.instructions,
      assignedOn: input.assignedOn,
      dueDate: input.dueDate,
      submissionType: input.submissionType,
      targetMode: input.targetMode,
      targetStudentIds: input.targetStudentIds,
      attachments: input.attachments,
    });
  },

  async deleteTeacherHomeworkDraft(
    actor: PortalActorContext,
    input: { draftId: string },
  ): Promise<{ deleted: true }> {
    const resolved = await resolveTeacherActorAndAssertScope(actor);
    await portalCoreStore.deleteHomeworkDraft({
      schoolId: actor.schoolId,
      draftId: input.draftId,
      teacherId: resolved.teacherId,
      isLeadership: resolved.isLeadership,
    });
    return { deleted: true };
  },

  async sendTeacherHomeworkReminder(
    actor: PortalActorContext,
    input: {
      homeworkId: string;
      studentId: string;
      homeworkTitle: string;
      message?: string | null;
    },
  ): Promise<{ sent: true; studentId: string; studentName: string; recipientCount: number }> {
    const initialAuth = await resolveTeacherActorAndAssertScope(actor);

    const studentSnap = await studentRepository.getSnapshot(actor.schoolId, {
      asPlatformAdmin: initialAuth.isLeadership,
    });
    const student = studentSnap.students.find((s) => s.id === input.studentId);
    if (!student) {
      throw new NotFoundError("Student");
    }
    await resolveTeacherActorAndAssertScope(
      actor,
      student.currentGrade,
      student.currentSection || "A",
    );

    const targetUserIds: string[] = [];
    if (canUseDb()) {
      const existingHw = await runTenantPortalTx(actor.schoolId, async (tx) => {
        return tx.studentHomeworkItem.findFirst({
          where: {
            id: input.homeworkId,
            schoolId: actor.schoolId,
            studentId: input.studentId,
          },
          select: { id: true },
        });
      });
      if (!existingHw) {
        throw new NotFoundError("Homework submission");
      }

      const phones = [student.guardianPhone].filter((p): p is string => Boolean(p?.trim()));
      const matchedUsers = await runTenantPortalTx(actor.schoolId, async (tx) => {
        if (phones.length === 0) return [];
        return tx.user.findMany({
          where: {
            schoolId: actor.schoolId,
            status: "ACTIVE",
            role: { in: ["STUDENT", "PARENT"] },
            phone: { in: phones },
          },
          select: { id: true },
          take: 10,
        });
      }).catch(() => []);
      for (const u of matchedUsers) {
        if (!targetUserIds.includes(u.id)) targetUserIds.push(u.id);
      }
    }

    const cleanTitle = input.homeworkTitle.trim();
    const cleanMsg =
      input.message?.trim() ||
      `Reminder: Homework submission for "${cleanTitle}" is pending. Please submit before the due date.`;

    if (targetUserIds.length > 0) {
      await portalCoreStore.addPortalNotifications({
        schoolId: actor.schoolId,
        items: targetUserIds.map((uid) => ({
          targetUserId: uid,
          title: `Homework Reminder · ${cleanTitle}`,
          message: cleanMsg,
          category: "HOMEWORK",
        })),
      });
    }

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "PORTAL_TEACHER_HOMEWORK_REMINDER_SENT",
      entityType: "student_homework_items",
      entityId: input.homeworkId,
      details: {
        studentId: input.studentId,
        studentName: student.studentName,
        homeworkTitle: cleanTitle,
        recipientCount: targetUserIds.length,
      },
    });

    return {
      sent: true,
      studentId: student.id,
      studentName: student.studentName,
      recipientCount: targetUserIds.length,
    };
  },

  async saveTeacherHomeworkSettings(
    actor: PortalActorContext,
    input: TeacherHomeworkSettingsState,
  ): Promise<TeacherHomeworkSettingsState> {
    const resolved = await resolveTeacherActorAndAssertScope(actor);
    const saved = await portalCoreStore.saveHomeworkSettings({
      schoolId: actor.schoolId,
      teacherId: resolved.teacherId,
      settings: input,
    });

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "PORTAL_TEACHER_HOMEWORK_SETTINGS_SAVED",
      entityType: "teacher_homework_settings",
      entityId: resolved.teacherId,
      details: {
        creationPermission: saved.creationPermission,
        editAssigned: saved.editAssigned,
        cutoffTime: saved.cutoffTime,
        autoLock: saved.autoLock,
        maxFileSizeMb: saved.maxFileSizeMb,
        maxFilesPerSubmission: saved.maxFilesPerSubmission,
      },
    });

    return saved;
  },

  async updateTeacherHomeworkSubmissionStatus(
    actor: PortalActorContext,
    input: {
      homeworkIds: string[];
      status: "PENDING" | "SUBMITTED";
      remarks?: string | null;
    },
  ): Promise<{ updatedCount: number; status: "PENDING" | "SUBMITTED" }> {
    const upperRole = actor.role.toUpperCase();
    const isLeadership = isSchoolLeadership(upperRole);
    if (!isLeadership && upperRole !== "TEACHER") {
      throw new AuthorizationError(
        "Forbidden: Only Teachers or School Admin can update homework submission status.",
      );
    }

    const ids = Array.from(new Set(input.homeworkIds.map((id) => id.trim()).filter(Boolean))).slice(
      0,
      300,
    );
    if (ids.length === 0) {
      throw new ValidationError("At least one homework submission ID is required.");
    }

    let teacherScope: ReturnType<typeof buildTeacherAssignmentScope> | null = null;
    if (!isLeadership) {
      const resolvedTeacher = await resolveTeacherProfileForActor(actor);
      if (!resolvedTeacher.teacher) {
        throw new AuthorizationError("Forbidden: Your account is not linked to a teacher profile.");
      }
      teacherScope = buildTeacherAssignmentScope(
        resolvedTeacher.teacher.allocations.map((a) => ({
          className: a.className,
          sectionName: a.sectionName,
          subjectName: a.subjectName,
        })),
        resolvedTeacher.teacher.assignedClasses,
        resolvedTeacher.teacher.subjects,
      );
    }

    let updatedCount = 0;
    if (canUseDb()) {
      const existingRows = await runTenantPortalTx(actor.schoolId, async (tx) => {
        return tx.studentHomeworkItem.findMany({
          where: {
            schoolId: actor.schoolId,
            id: { in: ids },
          },
          select: {
            id: true,
            studentId: true,
          },
        });
      });

      if (existingRows.length === 0) {
        throw new NotFoundError("Homework submission");
      }

      if (teacherScope && teacherScope.classNames.size > 0) {
        const studentSnap = await studentRepository.getSnapshot(actor.schoolId, {
          asPlatformAdmin: false,
        });
        const studentMap = new Map(studentSnap.students.map((s) => [s.id, s]));
        for (const row of existingRows) {
          const stu = studentMap.get(row.studentId);
          if (
            stu &&
            !matchesTeacherClassSection(
              teacherScope,
              stu.currentGrade,
              stu.currentSection || "A",
            )
          ) {
            throw new AuthorizationError(
              `Forbidden: You are not assigned to ${stu.currentGrade} - ${stu.currentSection || "A"}.`,
            );
          }
        }
      }

      const validIds = existingRows.map((r) => r.id);
      const res = await runTenantPortalTx(actor.schoolId, async (tx) => {
        return tx.studentHomeworkItem.updateMany({
          where: {
            schoolId: actor.schoolId,
            id: { in: validIds },
          },
          data: {
            status: input.status,
            ...(input.remarks !== undefined ? { remarks: input.remarks?.trim() || null } : {}),
          },
        });
      });
      updatedCount = res.count;
    }

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "PORTAL_TEACHER_HOMEWORK_STATUS_UPDATED",
      entityType: "student_homework_items",
      entityId: ids[0]!,
      details: {
        updatedCount,
        status: input.status,
      },
    });

    return { updatedCount, status: input.status };
  },

  async deleteTeacherClassHomework(
    actor: PortalActorContext,
    input: {
      className: string;
      sectionName: string;
      subject: string;
      title: string;
      assignedOn: string;
      dueDate: string;
    },
  ): Promise<{ deletedCount: number }> {
    const upperRole = actor.role.toUpperCase();
    const isLeadership = isSchoolLeadership(upperRole);
    if (!isLeadership && upperRole !== "TEACHER") {
      throw new AuthorizationError(
        "Forbidden: Only Teachers or School Admin can delete class homework.",
      );
    }

    const targetClass = input.className.trim();
    const targetSection = (input.sectionName || "A").trim() || "A";
    if (!isLeadership) {
      const resolvedTeacher = await resolveTeacherProfileForActor(actor);
      if (!resolvedTeacher.teacher) {
        throw new AuthorizationError("Forbidden: Your account is not linked to a teacher profile.");
      }
      const scope = buildTeacherAssignmentScope(
        resolvedTeacher.teacher.allocations.map((a) => ({
          className: a.className,
          sectionName: a.sectionName,
          subjectName: a.subjectName,
        })),
        resolvedTeacher.teacher.assignedClasses,
        resolvedTeacher.teacher.subjects,
      );
      if (
        scope.classNames.size > 0 &&
        !matchesTeacherClassSection(scope, targetClass, targetSection)
      ) {
        throw new AuthorizationError(
          `Forbidden: You are not assigned to ${targetClass} - ${targetSection}.`,
        );
      }
    }

    const studentSnap = await studentRepository.getSnapshot(actor.schoolId, {
      asPlatformAdmin: isLeadership,
    });
    const studentIds = studentSnap.students
      .filter(
        (s) =>
          s.currentGrade.trim().toLowerCase() === targetClass.toLowerCase() &&
          (s.currentSection || "A").trim().toLowerCase() === targetSection.toLowerCase(),
      )
      .map((s) => s.id);

    let deletedCount = 0;
    if (canUseDb() && studentIds.length > 0) {
      const res = await runTenantPortalTx(actor.schoolId, async (tx) => {
        return tx.studentHomeworkItem.deleteMany({
          where: {
            schoolId: actor.schoolId,
            studentId: { in: studentIds },
            subject: input.subject.trim(),
            title: input.title.trim(),
            assignedOn: new Date(`${input.assignedOn}T00:00:00.000Z`),
            dueDate: new Date(`${input.dueDate}T00:00:00.000Z`),
          },
        });
      });
      deletedCount = res.count;
    }

    await portalCoreStore.deleteHomeworkMeta({
      schoolId: actor.schoolId,
      key: buildHomeworkMetaKey(
        targetClass,
        targetSection,
        input.subject,
        input.title,
        input.assignedOn,
        input.dueDate,
      ),
    });

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "PORTAL_TEACHER_HOMEWORK_DELETED",
      entityType: "student_homework_items",
      entityId: `${targetClass}-${targetSection}`,
      details: {
        className: targetClass,
        sectionName: targetSection,
        subject: input.subject.trim(),
        title: input.title.trim(),
        assignedOn: input.assignedOn,
        dueDate: input.dueDate,
        deletedCount,
      },
    });

    return { deletedCount };
  },

  async addTeacherStudentRemark(
    actor: PortalActorContext,
    input: {
      studentId: string;
      kind: "REMARK" | "TASK" | "ACHIEVEMENT";
      title?: string | null;
      body: string;
    },
  ): Promise<{ updated: boolean }> {
    const upperRole = actor.role.toUpperCase();
    const isLeadership = isSchoolLeadership(upperRole);
    if (!isLeadership && upperRole !== "TEACHER") {
      throw new AuthorizationError("Forbidden: Only Teachers or School Admin can add student remarks.");
    }

    const studentSnap = await studentRepository.getSnapshot(actor.schoolId, {
      asPlatformAdmin: isLeadership,
    });
    const student = studentSnap.students.find((s) => s.id === input.studentId);
    if (!student) {
      throw new ValidationError("Student not found in this school.");
    }

    if (!isLeadership) {
      const resolvedTeacher = await resolveTeacherProfileForActor(actor);
      if (!resolvedTeacher.teacher) {
        throw new AuthorizationError("Forbidden: Your account is not linked to a teacher profile.");
      }
      const scope = buildTeacherAssignmentScope(
        resolvedTeacher.teacher.allocations.map((a) => ({
          className: a.className,
          sectionName: a.sectionName,
          subjectName: a.subjectName,
        })),
        resolvedTeacher.teacher.assignedClasses,
        resolvedTeacher.teacher.subjects,
      );
      if (
        scope.classNames.size > 0 &&
        !matchesTeacherClassSection(scope, student.currentGrade, student.currentSection || "A")
      ) {
        throw new AuthorizationError("Forbidden: Student is not in your assigned classes.");
      }
    }

    const result = await studentDossierRepository.applyAction(
      actor.schoolId,
      student.id,
      {
        userId: actor.userId,
        userName: actor.userName,
        role: actor.role,
        asPlatformAdmin: isLeadership,
      },
      {
        action: "ADD_REMARK",
        tabScope: "ACADEMIC",
        kind: input.kind,
        title: input.title?.trim() || null,
        body: input.body.trim(),
      },
    );

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "PORTAL_TEACHER_STUDENT_REMARK_ADDED",
      entityType: "student_note_remarks",
      entityId: student.id,
      details: { kind: input.kind },
    });

    return result;
  },

  async updateTeacherStudentPermittedFields(
    actor: PortalActorContext,
    input: {
      studentId: string;
      rollNumber?: string | null;
      status?: "ACTIVE" | "ON_LEAVE" | "INACTIVE";
    },
  ): Promise<{
    studentId: string;
    rollNumber: string | null;
    status: "ACTIVE" | "ON_LEAVE" | "INACTIVE";
  }> {
    const upperRole = actor.role.toUpperCase();
    const isLeadership = isSchoolLeadership(upperRole);
    if (!isLeadership && upperRole !== "TEACHER") {
      throw new AuthorizationError(
        "Forbidden: Only Teachers or School Administrators can update permitted student fields.",
      );
    }

    const studentSnap = await studentRepository.getSnapshot(actor.schoolId, {
      asPlatformAdmin: isLeadership,
    });
    const student = studentSnap.students.find((s) => s.id === input.studentId);
    if (!student) {
      throw new NotFoundError("Student");
    }

    if (!isLeadership) {
      const resolvedTeacher = await resolveTeacherProfileForActor(actor);
      if (!resolvedTeacher.teacher) {
        throw new AuthorizationError("Forbidden: Your account is not linked to a teacher profile.");
      }
      const scope = buildTeacherAssignmentScope(
        resolvedTeacher.teacher.allocations.map((a) => ({
          className: a.className,
          sectionName: a.sectionName,
          subjectName: a.subjectName,
        })),
        resolvedTeacher.teacher.assignedClasses,
        resolvedTeacher.teacher.subjects,
      );
      if (
        scope.classNames.size > 0 &&
        !matchesTeacherClassSection(scope, student.currentGrade, student.currentSection || "A")
      ) {
        throw new AuthorizationError("Forbidden: Student is not in your assigned classes.");
      }
    }

    const patch: {
      rollNumber?: string | null;
      status?: "ACTIVE" | "INACTIVE";
      inactiveReason?: string | null;
    } = {};

    if (input.rollNumber !== undefined) {
      const trimmed = (input.rollNumber ?? "").trim();
      patch.rollNumber = trimmed.length > 0 ? trimmed.slice(0, 30) : null;
    }
    if (input.status !== undefined) {
      if (input.status === "ON_LEAVE") {
        patch.status = "ACTIVE";
        patch.inactiveReason = "ON_LEAVE";
      } else if (input.status === "INACTIVE") {
        patch.status = "INACTIVE";
        patch.inactiveReason = "MARKED_INACTIVE_BY_TEACHER";
      } else {
        patch.status = "ACTIVE";
        patch.inactiveReason = null;
      }
    }

    const updated = await studentRepository.updateStudent(
      actor.schoolId,
      student.id,
      { userId: actor.userId, userName: actor.userName },
      patch,
      { asPlatformAdmin: isLeadership },
    );

    const effectiveStatus: "ACTIVE" | "ON_LEAVE" | "INACTIVE" =
      updated.inactiveReason === "ON_LEAVE"
        ? "ON_LEAVE"
        : updated.status === "INACTIVE"
          ? "INACTIVE"
          : "ACTIVE";

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "TEACHER_STUDENT_PERMITTED_UPDATE",
      entityType: "Student",
      entityId: student.id,
      details: {
        updatedFields: Object.keys(input).filter((k) => k !== "studentId"),
        rollNumber: updated.currentRollNumber,
        status: effectiveStatus,
      },
    });

    return {
      studentId: updated.id,
      rollNumber: updated.currentRollNumber ?? null,
      status: effectiveStatus,
    };
  },

  async saveTeacherLessonPlan(
    actor: PortalActorContext,
    input: {
      id?: string | null;
      academicYear: string;
      className: string;
      sectionName: string;
      subjectName: string;
      chapter: string;
      topicTitle: string;
      plannedDate: string;
      periodsCount: number;
      teachingMethod: string;
      objectives: string[];
      resources?: string | null;
      timeline: Array<{ label: string; durationMins: number }>;
      status: "DRAFT" | "PENDING" | "IN_PROGRESS" | "COMPLETED";
      templateKey?: string | null;
    },
  ) {
    const upperRole = actor.role.toUpperCase();
    const isLeadership = isSchoolLeadership(upperRole);
    if (!isLeadership && upperRole !== "TEACHER") {
      throw new AuthorizationError("Forbidden: Only Teachers or School Admin can manage lesson plans.");
    }
    const resolvedTeacher = await resolveTeacherProfileForActor(actor);
    const teacherId = resolvedTeacher.teacher?.id ?? actor.userId;
    const teacherName = resolvedTeacher.teacher?.fullName ?? actor.userName;
    if (!isLeadership && resolvedTeacher.teacher) {
      const scope = buildTeacherAssignmentScope(
        resolvedTeacher.teacher.allocations.map((a) => ({
          className: a.className,
          sectionName: a.sectionName,
          subjectName: a.subjectName,
        })),
        resolvedTeacher.teacher.assignedClasses,
        resolvedTeacher.teacher.subjects,
      );
      if (
        scope.classNames.size > 0 &&
        !matchesTeacherClassSection(scope, input.className, input.sectionName || "A")
      ) {
        throw new AuthorizationError("Forbidden: You are not assigned to this class/section.");
      }
    }
    const saved = await portalCoreStore.saveLessonPlan({
      schoolId: actor.schoolId,
      teacherId,
      teacherName,
      isLeadership,
      ...input,
    });
    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "TEACHER_LESSON_PLAN_SAVED",
      entityType: "teacher_lesson_plans",
      entityId: saved.id,
      details: {
        className: saved.className,
        sectionName: saved.sectionName,
        subjectName: saved.subjectName,
        status: saved.status,
      },
    });
    return saved;
  },

  async updateTeacherLessonPlanStatus(
    actor: PortalActorContext,
    input: {
      planId: string;
      status: "DRAFT" | "PENDING" | "IN_PROGRESS" | "COMPLETED";
    },
  ) {
    const upperRole = actor.role.toUpperCase();
    const isLeadership = isSchoolLeadership(upperRole);
    if (!isLeadership && upperRole !== "TEACHER") {
      throw new AuthorizationError("Forbidden: Only Teachers or School Admin can update lesson plans.");
    }
    const resolvedTeacher = await resolveTeacherProfileForActor(actor);
    const teacherId = resolvedTeacher.teacher?.id ?? actor.userId;
    const updated = await portalCoreStore.updateLessonPlanStatus({
      schoolId: actor.schoolId,
      teacherId,
      isLeadership,
      planId: input.planId,
      status: input.status,
    });
    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "TEACHER_LESSON_PLAN_STATUS_UPDATED",
      entityType: "teacher_lesson_plans",
      entityId: updated.id,
      details: { status: updated.status },
    });
    return updated;
  },

  async deleteTeacherLessonPlan(
    actor: PortalActorContext,
    input: { planId: string },
  ) {
    const upperRole = actor.role.toUpperCase();
    const isLeadership = isSchoolLeadership(upperRole);
    if (!isLeadership && upperRole !== "TEACHER") {
      throw new AuthorizationError("Forbidden: Only Teachers or School Admin can delete lesson plans.");
    }
    const resolvedTeacher = await resolveTeacherProfileForActor(actor);
    const teacherId = resolvedTeacher.teacher?.id ?? actor.userId;
    const res = await portalCoreStore.deleteLessonPlan({
      schoolId: actor.schoolId,
      teacherId,
      isLeadership,
      planId: input.planId,
    });
    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "TEACHER_LESSON_PLAN_DELETED",
      entityType: "teacher_lesson_plans",
      entityId: input.planId,
    });
    return res;
  },

  async saveTeacherSyllabusUnit(
    actor: PortalActorContext,
    input: {
      id?: string | null;
      academicYear: string;
      className: string;
      sectionName: string;
      subjectName: string;
      subjectCode?: string | null;
      unitTitle: string;
      targetDate?: string | null;
      topics: Array<{ id?: string; title: string; periods: number; status?: "PENDING" | "IN_PROGRESS" | "COMPLETED" }>;
    },
  ) {
    const upperRole = actor.role.toUpperCase();
    const isLeadership = isSchoolLeadership(upperRole);
    if (!isLeadership && upperRole !== "TEACHER") {
      throw new AuthorizationError("Forbidden: Only Teachers or School Admin can manage syllabus units.");
    }
    const resolvedTeacher = await resolveTeacherProfileForActor(actor);
    if (!isLeadership && resolvedTeacher.teacher) {
      const scope = buildTeacherAssignmentScope(
        resolvedTeacher.teacher.allocations.map((a) => ({
          className: a.className,
          sectionName: a.sectionName,
          subjectName: a.subjectName,
        })),
        resolvedTeacher.teacher.assignedClasses,
        resolvedTeacher.teacher.subjects,
      );
      if (
        scope.classNames.size > 0 &&
        !matchesTeacherClassSection(scope, input.className, input.sectionName || "A")
      ) {
        throw new AuthorizationError("Forbidden: You are not assigned to this class/section.");
      }
    }
    const saved = await portalCoreStore.saveSyllabusUnit({
      schoolId: actor.schoolId,
      teacherId: resolvedTeacher.teacher?.id ?? actor.userId,
      teacherName: resolvedTeacher.teacher?.fullName ?? actor.userName,
      isLeadership,
      ...input,
    });
    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "TEACHER_SYLLABUS_UNIT_SAVED",
      entityType: "syllabus_units",
      entityId: saved.id,
      details: {
        className: saved.className,
        sectionName: saved.sectionName,
        subjectName: saved.subjectName,
        topicsCount: saved.topics.length,
      },
    });
    return saved;
  },

  async updateTeacherSyllabusTopicStatus(
    actor: PortalActorContext,
    input: {
      unitId: string;
      topicId: string;
      status: "PENDING" | "IN_PROGRESS" | "COMPLETED";
    },
  ) {
    const upperRole = actor.role.toUpperCase();
    const isLeadership = isSchoolLeadership(upperRole);
    if (!isLeadership && upperRole !== "TEACHER") {
      throw new AuthorizationError("Forbidden: Only Teachers or School Admin can update syllabus progress.");
    }
    const updated = await portalCoreStore.updateSyllabusTopicStatus({
      schoolId: actor.schoolId,
      unitId: input.unitId,
      topicId: input.topicId,
      status: input.status,
    });
    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "TEACHER_SYLLABUS_TOPIC_UPDATED",
      entityType: "syllabus_units",
      entityId: updated.id,
      details: { topicId: input.topicId, status: input.status },
    });
    return updated;
  },

  async updateTeacherSyllabusUnitDates(
    actor: PortalActorContext,
    input: {
      updates: Array<{ unitId: string; targetDate: string | null }>;
    },
  ) {
    const upperRole = actor.role.toUpperCase();
    if (!isSchoolLeadership(upperRole) && upperRole !== "TEACHER") {
      throw new AuthorizationError("Forbidden: Only Teachers or School Admin can update syllabus schedule.");
    }
    const res = await portalCoreStore.updateSyllabusUnitDates({
      schoolId: actor.schoolId,
      updates: input.updates,
    });
    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "TEACHER_SYLLABUS_SCHEDULE_UPDATED",
      entityType: "syllabus_units",
      entityId: actor.schoolId,
      details: { updatedCount: res.updatedCount },
    });
    return res;
  },

  async deleteTeacherSyllabusUnit(
    actor: PortalActorContext,
    input: { unitId: string },
  ) {
    const upperRole = actor.role.toUpperCase();
    if (!isSchoolLeadership(upperRole) && upperRole !== "TEACHER") {
      throw new AuthorizationError("Forbidden: Only Teachers or School Admin can delete syllabus units.");
    }
    const res = await portalCoreStore.deleteSyllabusUnit({
      schoolId: actor.schoolId,
      unitId: input.unitId,
    });
    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "TEACHER_SYLLABUS_UNIT_DELETED",
      entityType: "syllabus_units",
      entityId: input.unitId,
    });
    return res;
  },

  async logTeacherDailyClass(
    actor: PortalActorContext,
    input: {
      sessionDate: string;
      periodNumber: number;
      className: string;
      sectionName: string;
      subjectName: string;
      topicTaught: string;
      summary?: string | null;
      homeworkNote?: string | null;
    },
  ): Promise<TeacherDailyClassLogItem> {
    const resolved = await resolveTeacherActorAndAssertScope(
      actor,
      input.className,
      input.sectionName,
      input.subjectName,
    );

    const logItem = await portalCoreStore.upsertDailyClassLog({
      schoolId: actor.schoolId,
      teacherId: resolved.teacherId,
      teacherName: resolved.teacherName,
      sessionDate: input.sessionDate,
      periodNumber: input.periodNumber,
      className: input.className,
      sectionName: input.sectionName,
      subjectName: input.subjectName,
      topicTaught: input.topicTaught,
      summary: input.summary,
      homeworkNote: input.homeworkNote,
    });

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "PORTAL_TEACHER_DAILY_CLASS_LOGGED",
      entityType: "teacher_daily_class_logs",
      entityId: logItem.id,
      details: {
        sessionDate: logItem.sessionDate,
        periodNumber: logItem.periodNumber,
        className: logItem.className,
        sectionName: logItem.sectionName,
        subjectName: logItem.subjectName,
      },
    });

    return logItem;
  },

  async saveTeacherMockExam(
    actor: PortalActorContext,
    input: {
      id?: string | null;
      title: string;
      examType?: string | null;
      academicSession?: string | null;
      className: string;
      sectionName: string;
      subjectName: string;
      scheduledDate: string;
      startTime?: string | null;
      endTime?: string | null;
      venue?: string | null;
      durationMinutes: number;
      examMode?: "Offline" | "Online" | "Hybrid" | null;
      totalMarks: number;
      passingMarks: number;
      gradingSystem?: string | null;
      shuffleQuestions?: boolean;
      showResultsToStudents?: boolean;
      addToExamSchedule?: boolean;
      showInstructionsBeforeStart?: boolean;
      allowAttachments?: boolean;
      preventSwitching?: boolean;
      instructionDisplayTime?: string | null;
      examLanguage?: string | null;
      additionalGuidelines?: string | null;
      instructions?: string | null;
      status: TeacherMockExamStatus;
      questions: Array<{
        id?: string;
        prompt: string;
        questionType: "MCQ" | "SHORT" | "LONG" | "NUMERICAL" | "TRUE_FALSE" | "FILL_BLANK";
        marks: number;
        options?: string[];
        correctAnswer?: string | null;
      }>;
    },
  ): Promise<TeacherMockExamItem> {
    if (input.passingMarks > input.totalMarks) {
      throw new ValidationError("Passing marks cannot exceed total marks.");
    }
    const resolved = await resolveTeacherActorAndAssertScope(
      actor,
      input.className,
      input.sectionName,
      input.subjectName,
    );

    if (input.id) {
      const existing = await portalCoreStore.findMockExamById({
        schoolId: actor.schoolId,
        mockExamId: input.id,
      });
      if (!existing) throw new ValidationError("Mock exam not found.");
      if (!resolved.isLeadership && existing.teacherId !== resolved.teacherId) {
        throw new AuthorizationError("Forbidden: You can only edit mock exams you created.");
      }
    }

    const normalizedQuestions: TeacherMockQuestionItem[] = input.questions.map((q) => ({
      id: q.id?.trim() || randomUUID(),
      prompt: q.prompt.trim(),
      questionType: q.questionType,
      marks: q.marks,
      options: q.options?.map((o) => o.trim()).filter(Boolean),
      correctAnswer: q.correctAnswer?.trim() || null,
    }));

    const saved = await portalCoreStore.saveMockExam({
      id: input.id,
      schoolId: actor.schoolId,
      teacherId: resolved.teacherId,
      teacherName: resolved.teacherName,
      title: input.title,
      examType: input.examType,
      academicSession: input.academicSession,
      className: input.className,
      sectionName: input.sectionName,
      subjectName: input.subjectName,
      scheduledDate: input.scheduledDate,
      startTime: input.startTime,
      endTime: input.endTime,
      venue: input.venue,
      durationMinutes: input.durationMinutes,
      examMode: input.examMode,
      totalMarks: input.totalMarks,
      passingMarks: input.passingMarks,
      gradingSystem: input.gradingSystem,
      shuffleQuestions: input.shuffleQuestions,
      showResultsToStudents: input.showResultsToStudents,
      addToExamSchedule: input.addToExamSchedule,
      showInstructionsBeforeStart: input.showInstructionsBeforeStart,
      allowAttachments: input.allowAttachments,
      preventSwitching: input.preventSwitching,
      instructionDisplayTime: input.instructionDisplayTime,
      examLanguage: input.examLanguage,
      additionalGuidelines: input.additionalGuidelines,
      instructions: input.instructions,
      status: input.status,
      questions: normalizedQuestions,
    });

    // Sync linked exam schedule paper for student/parent portal visibility when addToExamSchedule is enabled
    const mockPaperId = `mock-paper-${saved.id}`;
    const mockExamRecordId = `mock-exam-${saved.id}`;
    const syncStart = saved.startTime?.trim() || "10:00";
    const syncEnd = saved.endTime?.trim() || "11:00";
    const hasValidTimes =
      /^\d{2}:\d{2}$/.test(syncStart) && /^\d{2}:\d{2}$/.test(syncEnd) && syncEnd > syncStart;
    const mappedExamType: ExamType =
      (saved.examType ?? "").toLowerCase().includes("unit")
        ? "UNIT_TEST"
        : (saved.examType ?? "").toLowerCase().includes("practical")
          ? "PRACTICAL"
          : "TERM_EXAM";

    if (saved.addToExamSchedule !== false && hasValidTimes) {
      let syncedSchedule = false;
      await examsRepository.saveState(actor.schoolId, (state) => {
        const cleanSection = saved.sectionName.trim() || "A";
        const otherPapers = state.papers.filter((p) => p.id !== mockPaperId);
        const hasClash = otherPapers.some(
          (existing) =>
            existing.className.trim().toLowerCase() === saved.className.trim().toLowerCase() &&
            (existing.sectionName.trim().toLowerCase() === cleanSection.toLowerCase() ||
              existing.sectionName.trim().toLowerCase() === "all" ||
              cleanSection.toLowerCase() === "all") &&
            existing.examDate === saved.scheduledDate &&
            syncStart < existing.endTime &&
            syncEnd > existing.startTime,
        );
        if (hasClash) {
          return state;
        }
        syncedSchedule = true;
        const exams = [...state.exams];
        const exIdx = exams.findIndex((e) => e.id === mockExamRecordId);
        const exStatus =
          saved.status === "DRAFT"
            ? "DRAFT"
            : saved.status === "COMPLETED"
              ? "PUBLISHED"
              : "SCHEDULED";
        const nextExamRecord: ExamRecord = {
          id: mockExamRecordId,
          schoolId: actor.schoolId,
          title: saved.title,
          examType: mappedExamType,
          academicYear: saved.academicSession?.trim() || "2026 – 2027",
          term: saved.examType?.trim() || saved.title,
          classScope: saved.className,
          startDate: saved.scheduledDate,
          endDate: saved.scheduledDate,
          description: saved.instructions,
          status: exStatus,
          publishedAt:
            saved.status === "DRAFT"
              ? null
              : (exIdx >= 0 ? exams[exIdx]!.publishedAt : null) ?? saved.updatedAt,
          publishedByName: saved.status === "DRAFT" ? null : saved.teacherName,
          createdByName: exIdx >= 0 ? exams[exIdx]!.createdByName : saved.teacherName,
          createdAt: exIdx >= 0 ? exams[exIdx]!.createdAt : saved.createdAt,
          updatedAt: saved.updatedAt,
        };
        if (exIdx >= 0) exams[exIdx] = nextExamRecord;
        else exams.unshift(nextExamRecord);

        const papers = [...state.papers];
        const pIdx = papers.findIndex((p) => p.id === mockPaperId);
        const nextPaper: ExamTimetablePaperRecord = {
          id: mockPaperId,
          examId: mockExamRecordId,
          className: saved.className,
          sectionName: cleanSection,
          subjectName: saved.subjectName,
          examDate: saved.scheduledDate,
          startTime: syncStart,
          endTime: syncEnd,
          roomName: saved.venue?.trim() || "Exam Hall – A",
          invigilatorName: saved.teacherName,
          maxMarks: saved.totalMarks,
          passingMarks: saved.passingMarks,
          sortOrder: pIdx >= 0 ? papers[pIdx]!.sortOrder : papers.length + 1,
        };
        if (pIdx >= 0) papers[pIdx] = nextPaper;
        else papers.push(nextPaper);
        return { ...state, exams, papers };
      });
      if (syncedSchedule) {
        await portalCoreStore.upsertExamScheduleMeta({
          schoolId: actor.schoolId,
          records: [
            {
              paperId: mockPaperId,
              examId: mockExamRecordId,
              paperStatus: saved.status,
              examTypeLabel: saved.examType?.trim() || "Unit Test",
              instructions: saved.instructions,
              teacherId: resolved.teacherId,
            },
          ],
        });
      }
    } else if (saved.addToExamSchedule === false) {
      await examsRepository.saveState(actor.schoolId, (state) => ({
        ...state,
        exams: state.exams.filter((e) => e.id !== mockExamRecordId),
        papers: state.papers.filter((p) => p.id !== mockPaperId),
      }));
    }

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: input.id ? "PORTAL_TEACHER_MOCK_EXAM_UPDATED" : "PORTAL_TEACHER_MOCK_EXAM_CREATED",
      entityType: "teacher_mock_exams",
      entityId: saved.id,
      details: {
        title: saved.title,
        className: saved.className,
        sectionName: saved.sectionName,
        subjectName: saved.subjectName,
        totalMarks: saved.totalMarks,
        status: saved.status,
      },
    });

    return saved;
  },

  async deleteTeacherMockExam(
    actor: PortalActorContext,
    input: { mockExamId: string },
  ): Promise<{ deleted: true }> {
    const resolved = await resolveTeacherActorAndAssertScope(actor);
    const existing = await portalCoreStore.findMockExamById({
      schoolId: actor.schoolId,
      mockExamId: input.mockExamId,
    });
    if (!existing) throw new ValidationError("Mock exam not found.");
    if (!resolved.isLeadership && existing.teacherId !== resolved.teacherId) {
      throw new AuthorizationError("Forbidden: You can only delete mock exams you created.");
    }

    await portalCoreStore.deleteMockExam({
      schoolId: actor.schoolId,
      mockExamId: input.mockExamId,
    });

    const mockPaperId = `mock-paper-${input.mockExamId}`;
    const mockExamRecordId = `mock-exam-${input.mockExamId}`;
    await examsRepository.saveState(actor.schoolId, (state) => ({
      ...state,
      exams: state.exams.filter((e) => e.id !== mockExamRecordId),
      papers: state.papers.filter((p) => p.id !== mockPaperId),
    }));
    await portalCoreStore
      .deleteExamScheduleMeta({ schoolId: actor.schoolId, paperId: mockPaperId })
      .catch(() => undefined);

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "PORTAL_TEACHER_MOCK_EXAM_DELETED",
      entityType: "teacher_mock_exams",
      entityId: input.mockExamId,
      details: { title: existing.title },
    });

    return { deleted: true };
  },

  async saveTeacherMockExamMarks(
    actor: PortalActorContext,
    input: {
      mockExamId: string;
      entries: Array<{
        studentId: string;
        marksObtained: number | null;
        isAbsent: boolean;
        remarks?: string | null;
      }>;
    },
  ): Promise<TeacherMockExamItem> {
    const existing = await portalCoreStore.findMockExamById({
      schoolId: actor.schoolId,
      mockExamId: input.mockExamId,
    });
    if (!existing) {
      throw new ValidationError("Mock exam not found.");
    }

    const resolved = await resolveTeacherActorAndAssertScope(
      actor,
      existing.className,
      existing.sectionName,
      existing.subjectName,
    );
    if (!resolved.isLeadership && existing.teacherId !== resolved.teacherId) {
      throw new AuthorizationError("Forbidden: You can only enter marks for your own mock exams.");
    }

    for (const entry of input.entries) {
      if (!entry.isAbsent && entry.marksObtained !== null && entry.marksObtained > existing.totalMarks) {
        throw new ValidationError(
          `Marks obtained (${entry.marksObtained}) cannot exceed total marks (${existing.totalMarks}).`,
        );
      }
    }

    const studentSnap = await studentRepository.getSnapshot(actor.schoolId, {
      asPlatformAdmin: resolved.isLeadership,
    });
    const studentById = new Map(studentSnap.students.map((s) => [s.id, s]));

    const hydratedEntries = input.entries.map((entry) => {
      const stu = studentById.get(entry.studentId);
      if (!stu) {
        throw new ValidationError("One or more students do not belong to this school.");
      }
      if (stu.currentGrade.trim().toLowerCase() !== existing.className.trim().toLowerCase()) {
        throw new AuthorizationError(
          `Forbidden: Student ${stu.studentName} is not enrolled in ${existing.className}.`,
        );
      }
      return {
        studentId: stu.id,
        studentName: stu.studentName,
        marksObtained: entry.marksObtained,
        isAbsent: entry.isAbsent,
        remarks: entry.remarks ?? null,
      };
    });

    const updated = await portalCoreStore.saveMockExamMarks({
      schoolId: actor.schoolId,
      mockExamId: input.mockExamId,
      entries: hydratedEntries,
    });

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "PORTAL_TEACHER_MOCK_MARKS_SAVED",
      entityType: "teacher_mock_exams",
      entityId: updated.id,
      details: { count: hydratedEntries.length, title: updated.title },
    });

    return updated;
  },

  async saveTeacherQuestionPaper(
    actor: PortalActorContext,
    input: {
      id?: string | null;
      examId?: string | null;
      paperId?: string | null;
      title: string;
      term: string;
      academicYear: string;
      className: string;
      sectionName: string;
      subjectName: string;
      durationMinutes: number;
      maxMarks: number;
      instructions?: string | null;
      status: TeacherQuestionPaperStatus;
      setType?: TeacherQuestionSetType | null;
      sections: Array<{
        id?: string;
        title: string;
        instructions?: string | null;
        questions: Array<{
          id?: string;
          sourceQuestionBankId?: string | null;
          prompt: string;
          questionType: "MCQ" | "SHORT" | "LONG" | "NUMERICAL" | "TRUE_FALSE" | "FILL_BLANK";
          marks: number;
          options?: string[];
          answerKey?: string | null;
        }>;
      }>;
    },
  ): Promise<TeacherQuestionPaperItem> {
    const resolved = await resolveTeacherActorAndAssertScope(
      actor,
      input.className,
      input.sectionName,
      input.subjectName,
    );

    if (input.id) {
      const existing = await portalCoreStore.findQuestionPaperById({
        schoolId: actor.schoolId,
        questionPaperId: input.id,
      });
      if (!existing) throw new ValidationError("Question paper not found.");
      if (!resolved.isLeadership && existing.teacherId !== resolved.teacherId) {
        throw new AuthorizationError("Forbidden: You can only edit question papers you created.");
      }
    }

    const normalizedSections: TeacherQuestionPaperSection[] = input.sections.map((sec) => ({
      id: sec.id?.trim() || randomUUID(),
      title: sec.title.trim(),
      instructions: sec.instructions?.trim() || null,
      questions: sec.questions.map((q) => ({
        id: q.id?.trim() || randomUUID(),
        sourceQuestionBankId: q.sourceQuestionBankId?.trim() || null,
        prompt: q.prompt.trim(),
        questionType: q.questionType,
        marks: q.marks,
        options: q.options?.map((o) => o.trim()).filter(Boolean),
        answerKey: q.answerKey?.trim() || null,
      })),
    }));

    const totalSectionMarks = normalizedSections.reduce(
      (sum, s) => sum + s.questions.reduce((qSum, q) => qSum + q.marks, 0),
      0,
    );
    if (totalSectionMarks > input.maxMarks) {
      throw new ValidationError(
        `Total question marks (${totalSectionMarks}) exceed paper max marks (${input.maxMarks}).`,
      );
    }

    const saved = await portalCoreStore.saveQuestionPaper({
      id: input.id,
      schoolId: actor.schoolId,
      teacherId: resolved.teacherId,
      teacherName: resolved.teacherName,
      examId: input.examId,
      paperId: input.paperId,
      title: input.title,
      term: input.term,
      academicYear: input.academicYear,
      className: input.className,
      sectionName: input.sectionName,
      subjectName: input.subjectName,
      durationMinutes: input.durationMinutes,
      maxMarks: input.maxMarks,
      instructions: input.instructions,
      status: input.status,
      setType: input.setType,
      sections: normalizedSections,
    });

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: input.id
        ? "PORTAL_TEACHER_QUESTION_PAPER_UPDATED"
        : "PORTAL_TEACHER_QUESTION_PAPER_CREATED",
      entityType: "teacher_question_papers",
      entityId: saved.id,
      details: {
        title: saved.title,
        term: saved.term,
        className: saved.className,
        subjectName: saved.subjectName,
        maxMarks: saved.maxMarks,
        status: saved.status,
      },
    });

    return saved;
  },

  async deleteTeacherQuestionPaper(
    actor: PortalActorContext,
    input: { questionPaperId: string },
  ): Promise<{ deleted: true }> {
    const resolved = await resolveTeacherActorAndAssertScope(actor);
    const existing = await portalCoreStore.findQuestionPaperById({
      schoolId: actor.schoolId,
      questionPaperId: input.questionPaperId,
    });
    if (!existing) throw new ValidationError("Question paper not found.");
    if (!resolved.isLeadership && existing.teacherId !== resolved.teacherId) {
      throw new AuthorizationError("Forbidden: You can only delete question papers you created.");
    }

    await portalCoreStore.deleteQuestionPaper({
      schoolId: actor.schoolId,
      questionPaperId: input.questionPaperId,
    });

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "PORTAL_TEACHER_QUESTION_PAPER_DELETED",
      entityType: "teacher_question_papers",
      entityId: input.questionPaperId,
      details: { title: existing.title },
    });

    return { deleted: true };
  },

  async saveTeacherQuestionBankItem(
    actor: PortalActorContext,
    input: {
      id?: string | null;
      prompt: string;
      questionType: TeacherQuestionType;
      difficulty: TeacherQuestionDifficulty;
      className: string;
      sectionName: string;
      subjectName: string;
      marks: number;
      options?: string[];
      singleCorrect?: boolean;
      correctOptionIndices?: number[];
      answerKey?: string | null;
      explanation?: string | null;
      imageDataUrl?: string | null;
      explanationImageDataUrl?: string | null;
      tags: string[];
      category: TeacherQuestionBankCategory;
      isFavorite: boolean;
    },
  ): Promise<TeacherQuestionBankItem> {
    const resolved = await resolveTeacherActorAndAssertScope(
      actor,
      input.className,
      input.sectionName,
      input.subjectName,
    );

    if (input.id) {
      const existing = await portalCoreStore.findQuestionBankItemById({
        schoolId: actor.schoolId,
        questionId: input.id,
      });
      if (!existing) throw new ValidationError("Question bank item not found.");
      if (!resolved.isLeadership && existing.teacherId !== resolved.teacherId) {
        throw new AuthorizationError("Forbidden: You can only edit questions you created.");
      }
    }

    const saved = await portalCoreStore.saveQuestionBankItem({
      id: input.id,
      schoolId: actor.schoolId,
      teacherId: resolved.teacherId,
      teacherName: resolved.teacherName,
      prompt: input.prompt,
      questionType: input.questionType,
      difficulty: input.difficulty,
      className: input.className,
      sectionName: input.sectionName,
      subjectName: input.subjectName,
      marks: input.marks,
      options: input.options?.map((o) => o.trim()).filter(Boolean),
      singleCorrect: input.singleCorrect,
      correctOptionIndices: input.correctOptionIndices,
      answerKey: input.answerKey,
      explanation: input.explanation,
      imageDataUrl: input.imageDataUrl,
      explanationImageDataUrl: input.explanationImageDataUrl,
      tags: Array.from(new Set(input.tags.map((t) => t.trim()).filter(Boolean))),
      category: input.category,
      isFavorite: input.isFavorite,
    });

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: input.id
        ? "PORTAL_TEACHER_QUESTION_BANK_UPDATED"
        : "PORTAL_TEACHER_QUESTION_BANK_CREATED",
      entityType: "teacher_question_bank_items",
      entityId: saved.id,
      details: {
        questionType: saved.questionType,
        difficulty: saved.difficulty,
        className: saved.className,
        subjectName: saved.subjectName,
        category: saved.category,
      },
    });

    return saved;
  },

  async deleteTeacherQuestionBankItem(
    actor: PortalActorContext,
    input: { questionId: string },
  ): Promise<{ deleted: true }> {
    const resolved = await resolveTeacherActorAndAssertScope(actor);
    const existing = await portalCoreStore.findQuestionBankItemById({
      schoolId: actor.schoolId,
      questionId: input.questionId,
    });
    if (!existing) throw new ValidationError("Question bank item not found.");
    if (!resolved.isLeadership && existing.teacherId !== resolved.teacherId) {
      throw new AuthorizationError("Forbidden: You can only delete questions you created.");
    }

    await portalCoreStore.deleteQuestionBankItem({
      schoolId: actor.schoolId,
      questionId: input.questionId,
    });

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "PORTAL_TEACHER_QUESTION_BANK_DELETED",
      entityType: "teacher_question_bank_items",
      entityId: input.questionId,
      details: { subjectName: existing.subjectName, className: existing.className },
    });

    return { deleted: true };
  },

  async bulkTeacherQuestionBankAction(
    actor: PortalActorContext,
    input: {
      questionIds: string[];
      operation: "ARCHIVE" | "RESTORE" | "DELETE" | "FAVORITE" | "UNFAVORITE";
    },
  ): Promise<{ affected: number }> {
    const resolved = await resolveTeacherActorAndAssertScope(actor);
    const affected = await portalCoreStore.bulkUpdateQuestionBankItems({
      schoolId: actor.schoolId,
      teacherId: resolved.teacherId,
      isLeadership: resolved.isLeadership,
      questionIds: input.questionIds,
      operation: input.operation,
    });

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: `PORTAL_TEACHER_QUESTION_BANK_BULK_${input.operation}`,
      entityType: "teacher_question_bank_items",
      entityId: input.questionIds[0] ?? "bulk",
      details: { count: affected, requested: input.questionIds.length },
    });

    return { affected };
  },

  async saveTeacherExamSchedule(
    actor: PortalActorContext,
    input: {
      examId?: string | null;
      paperId?: string | null;
      examName: string;
      examType: "Written" | "Unit Test" | "Practical" | "Oral / Viva";
      academicYear: string;
      className: string;
      sectionName: string;
      instructions?: string | null;
      targetStatus: "DRAFT" | "PUBLISHED" | "COMPLETED";
      papers: Array<{
        id?: string | null;
        subjectName: string;
        examDate: string;
        startTime: string;
        endTime: string;
        roomName: string;
        maxMarks: number;
        passingMarks: number;
      }>;
    },
  ): Promise<{ examId: string; paperIds: string[] }> {
    const cleanExamName = input.examName.trim();
    const cleanYear = input.academicYear.trim() || "2026 – 2027";
    const cleanClass = input.className.trim();
    const cleanSection = input.sectionName.trim() || "A";
    const cleanInstructions = input.instructions?.trim() || null;

    if (!cleanExamName) throw new ValidationError("Examination Name is required.");
    if (input.papers.length === 0) {
      throw new ValidationError("Add at least one subject schedule.");
    }

    let resolvedActor!: Awaited<ReturnType<typeof resolveTeacherActorAndAssertScope>>;
    for (const p of input.papers) {
      if (p.endTime <= p.startTime) {
        throw new ValidationError(`${p.subjectName}: End time must be after start time.`);
      }
      if (p.passingMarks > p.maxMarks) {
        throw new ValidationError(`${p.subjectName}: Passing marks cannot exceed max marks.`);
      }
      resolvedActor = await resolveTeacherActorAndAssertScope(
        actor,
        cleanClass,
        cleanSection,
        p.subjectName,
      );
    }

    const mappedExamType: ExamType =
      input.examType === "Unit Test"
        ? "UNIT_TEST"
        : input.examType === "Practical" || input.examType === "Oral / Viva"
          ? "PRACTICAL"
          : "TERM_EXAM";

    const existingMeta = await portalCoreStore.listExamScheduleMeta({ schoolId: actor.schoolId });
    const nowIso = new Date().toISOString();
    let targetExamId = "";
    const savedPaperIds: string[] = [];

    await examsRepository.saveState(actor.schoolId, (state) => {
      const normalizedPapers = [...state.papers];
      const normalizedExams = [...state.exams];

      // Determine or create target ExamRecord matching (title, academicYear) or examId when single-exam edit
      let targetExam: ExamRecord | undefined;
      if (input.examId) {
        const byId = normalizedExams.find((e) => e.id === input.examId);
        if (
          byId &&
          byId.title.trim().toLowerCase() === cleanExamName.toLowerCase() &&
          byId.academicYear.trim() === cleanYear
        ) {
          targetExam = byId;
        }
      }
      if (!targetExam) {
        targetExam = normalizedExams.find(
          (e) =>
            e.title.trim().toLowerCase() === cleanExamName.toLowerCase() &&
            e.academicYear.trim() === cleanYear,
        );
      }

      const sortedDates = input.papers.map((p) => p.examDate).sort();
      const batchStart = sortedDates[0]!;
      const batchEnd = sortedDates[sortedDates.length - 1]!;

      if (!targetExam) {
        targetExam = {
          id: randomUUID(),
          schoolId: actor.schoolId,
          title: cleanExamName,
          examType: mappedExamType,
          academicYear: cleanYear,
          term: cleanExamName,
          classScope: cleanClass,
          startDate: batchStart,
          endDate: batchEnd,
          description: cleanInstructions,
          status: input.targetStatus === "DRAFT" ? "DRAFT" : "SCHEDULED",
          publishedAt: input.targetStatus === "DRAFT" ? null : nowIso,
          publishedByName: input.targetStatus === "DRAFT" ? null : resolvedActor.teacherName,
          createdByName: resolvedActor.teacherName,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        normalizedExams.unshift(targetExam);
      }
      targetExamId = targetExam.id;

      // Conflict detection across active papers + batch papers
      for (let i = 0; i < input.papers.length; i++) {
        const candidate = input.papers[i]!;
        const targetPaperId =
          (i === 0 ? input.paperId?.trim() : null) || candidate.id?.trim() || randomUUID();

        const checkAgainst = normalizedPapers.filter((existing) => existing.id !== targetPaperId);
        const dupSubject = checkAgainst.find(
          (existing) =>
            existing.examId === targetExamId &&
            existing.className.trim().toLowerCase() === cleanClass.toLowerCase() &&
            (existing.sectionName.trim().toLowerCase() === cleanSection.toLowerCase() ||
              existing.sectionName.trim().toLowerCase() === "all" ||
              cleanSection.toLowerCase() === "all") &&
            existing.subjectName.trim().toLowerCase() === candidate.subjectName.trim().toLowerCase(),
        );
        if (dupSubject) {
          throw new ValidationError(
            `${candidate.subjectName} is already scheduled in "${cleanExamName}" for ${cleanClass} – ${cleanSection}.`,
          );
        }

        const timeOverlap = checkAgainst.find(
          (existing) =>
            existing.className.trim().toLowerCase() === cleanClass.toLowerCase() &&
            (existing.sectionName.trim().toLowerCase() === cleanSection.toLowerCase() ||
              existing.sectionName.trim().toLowerCase() === "all" ||
              cleanSection.toLowerCase() === "all") &&
            existing.examDate === candidate.examDate &&
            candidate.startTime < existing.endTime &&
            candidate.endTime > existing.startTime,
        );
        if (timeOverlap) {
          throw new ValidationError(
            `Schedule conflict with ${timeOverlap.subjectName} on ${candidate.examDate} (${timeOverlap.startTime}–${timeOverlap.endTime}).`,
          );
        }

        const idx = normalizedPapers.findIndex((p) => p.id === targetPaperId);
        const nextPaper: ExamTimetablePaperRecord = {
          id: targetPaperId,
          examId: targetExamId,
          className: cleanClass,
          sectionName: cleanSection,
          subjectName: candidate.subjectName.trim(),
          examDate: candidate.examDate,
          startTime: candidate.startTime,
          endTime: candidate.endTime,
          roomName: candidate.roomName.trim(),
          invigilatorName: idx >= 0 ? normalizedPapers[idx]!.invigilatorName ?? null : null,
          maxMarks: candidate.maxMarks,
          passingMarks: candidate.passingMarks,
          sortOrder: idx >= 0 ? normalizedPapers[idx]!.sortOrder : normalizedPapers.length + 1,
        };
        if (idx >= 0) normalizedPapers[idx] = nextPaper;
        else normalizedPapers.push(nextPaper);
        savedPaperIds.push(targetPaperId);
      }

      // Recompute target exam date range and status
      const examPapers = normalizedPapers.filter((p) => p.examId === targetExamId);
      const dates = examPapers.map((p) => p.examDate).sort();
      const anyNonDraft = examPapers.some((p) => {
        if (savedPaperIds.includes(p.id)) return input.targetStatus !== "DRAFT";
        const m = existingMeta[p.id];
        return m ? m.paperStatus !== "DRAFT" : targetExam!.status !== "DRAFT";
      });

      const examIdx = normalizedExams.findIndex((e) => e.id === targetExamId);
      if (examIdx >= 0) {
        const prevEx = normalizedExams[examIdx]!;
        normalizedExams[examIdx] = {
          ...prevEx,
          examType: mappedExamType,
          startDate: dates[0] ?? prevEx.startDate,
          endDate: dates[dates.length - 1] ?? prevEx.endDate,
          description: cleanInstructions ?? prevEx.description,
          status:
            prevEx.status === "PUBLISHED"
              ? "PUBLISHED"
              : anyNonDraft
                ? "SCHEDULED"
                : "DRAFT",
          publishedAt: anyNonDraft ? prevEx.publishedAt ?? nowIso : null,
          publishedByName: anyNonDraft ? prevEx.publishedByName ?? resolvedActor.teacherName : null,
          updatedAt: nowIso,
        };
      }

      return { ...state, exams: normalizedExams, papers: normalizedPapers };
    });

    await portalCoreStore.upsertExamScheduleMeta({
      schoolId: actor.schoolId,
      records: savedPaperIds.map((paperId) => ({
        paperId,
        examId: targetExamId,
        paperStatus: input.targetStatus,
        examTypeLabel: input.examType,
        instructions: cleanInstructions,
        teacherId: resolvedActor.teacherId,
      })),
    });

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: input.paperId
        ? "PORTAL_TEACHER_EXAM_SCHEDULE_UPDATED"
        : "PORTAL_TEACHER_EXAM_SCHEDULE_CREATED",
      entityType: "exam_timetable_papers",
      entityId: savedPaperIds[0] ?? targetExamId,
      details: {
        examName: cleanExamName,
        className: cleanClass,
        sectionName: cleanSection,
        targetStatus: input.targetStatus,
        paperCount: savedPaperIds.length,
      },
    });

    return { examId: targetExamId, paperIds: savedPaperIds };
  },

  async deleteTeacherExamSchedule(
    actor: PortalActorContext,
    input: { examId: string; paperId: string },
  ): Promise<{ deleted: true }> {
    const ws = await examsRepository.getState(actor.schoolId);
    const paper = ws.papers.find((p) => p.id === input.paperId && p.examId === input.examId);
    if (!paper) throw new ValidationError("Exam schedule not found.");

    const resolved = await resolveTeacherActorAndAssertScope(
      actor,
      paper.className,
      paper.sectionName,
      paper.subjectName,
    );
    const meta = (await portalCoreStore.listExamScheduleMeta({ schoolId: actor.schoolId }))[
      paper.id
    ];
    if (!resolved.isLeadership && meta?.teacherId && meta.teacherId !== resolved.teacherId) {
      throw new AuthorizationError("Forbidden: You can only delete exam schedules you created.");
    }

    await examsRepository.saveState(actor.schoolId, (state) => {
      const nextPapers = state.papers.filter((p) => p.id !== input.paperId);
      const nextMarks = state.marks.filter((m) => m.paperId !== input.paperId);
      const remainingForExam = nextPapers.some((p) => p.examId === input.examId);
      const hasMarksForExam = nextMarks.some((m) => m.examId === input.examId);
      const nextExams =
        !remainingForExam && !hasMarksForExam
          ? state.exams.filter((e) => e.id !== input.examId)
          : state.exams;
      return {
        ...state,
        exams: nextExams,
        papers: nextPapers,
        marks: nextMarks,
      };
    });

    await portalCoreStore.deleteExamScheduleMeta({
      schoolId: actor.schoolId,
      paperId: input.paperId,
    });

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "PORTAL_TEACHER_EXAM_SCHEDULE_DELETED",
      entityType: "exam_timetable_papers",
      entityId: input.paperId,
      details: {
        examId: input.examId,
        subjectName: paper.subjectName,
        className: paper.className,
      },
    });

    return { deleted: true };
  },

  resolveTeacherScope(
    actor: PortalActorContext,
    targetClass?: string,
    targetSection?: string,
    targetSubject?: string,
  ) {
    return resolveTeacherActorAndAssertScope(actor, targetClass, targetSection, targetSubject);
  },
};
