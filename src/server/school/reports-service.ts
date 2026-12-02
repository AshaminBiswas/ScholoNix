import "server-only";
import { authorize, hasPermission } from "@/server/authorization/permissions";
import { logAuditEvent } from "@/server/security/audit-logger";
import { logger } from "@/lib/logger";
import { AuthorizationError } from "@/lib/errors";
import { studentRepository } from "@/server/school/student-repository";
import { attendanceExtensionService } from "@/server/school/attendance-extension-service";
import { examsService } from "@/server/school/exams-service";
import { feesService } from "@/server/school/fees-service";
import { teacherRepository } from "@/server/school/teacher-repository";
import { staffRepository } from "@/server/school/staff-repository";
import type {
  ReportDomain,
  ReportExportFormat,
  ReportTableSection,
  ReportsWorkspaceSnapshot,
} from "@/modules/reports/types";
import {
  buildReportCsv,
  buildReportExcelXml,
  buildReportPdfBytes,
} from "./report-export-generator";

export interface ReportsActorContext {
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

const ALL_DOMAINS: readonly ReportDomain[] = [
  "STUDENTS",
  "ATTENDANCE",
  "EXAMINATIONS",
  "FEES",
  "STAFF",
];

function isPlatformOrAdmin(role: string): boolean {
  const upper = role.toUpperCase();
  return upper === "PLATFORM_SUPER_ADMIN" || upper === "SCHOOL_ADMIN" || upper === "PRINCIPAL";
}

function formatInr(paise: number): string {
  return `INR ${(paise / 100).toFixed(2)}`;
}

export function isDomainPermittedForActor(
  actor: Pick<ReportsActorContext, "userId" | "role" | "schoolId">,
  domain: ReportDomain,
): boolean {
  const authActor = { id: actor.userId, role: actor.role, schoolId: actor.schoolId };
  if (!hasPermission(authActor, "reports:view")) return false;
  if (domain === "STUDENTS") return hasPermission(authActor, "students:read");
  if (domain === "ATTENDANCE") return hasPermission(authActor, "attendance:read");
  if (domain === "EXAMINATIONS") return hasPermission(authActor, "exams:read");
  if (domain === "FEES") return hasPermission(authActor, "fees:read");
  if (domain === "STAFF") {
    return hasPermission(authActor, "staff:read") || hasPermission(authActor, "teachers:read");
  }
  return false;
}

async function buildStudentSection(actor: ReportsActorContext): Promise<ReportTableSection> {
  const snap = await studentRepository.getSnapshot(actor.schoolId, {
    asPlatformAdmin: isPlatformOrAdmin(actor.role),
  });
  const active = snap.students.filter((s) => s.status === "ACTIVE").length;
  const classes = new Set(snap.students.map((s) => s.currentGrade)).size;

  return {
    domain: "STUDENTS",
    title: "Student Enrolment Report",
    subtitle: "Active roster, admission numbers, classes, and enrollment status.",
    kpis: [
      { label: "Total Students", value: String(snap.students.length) },
      { label: "Active Enrolled", value: String(active) },
      { label: "Inactive / Left", value: String(snap.students.length - active) },
      { label: "Active Classes", value: String(classes) },
    ],
    columns: ["Admission No", "Student Name", "Class", "Section", "Academic Year", "Status"],
    rows: snap.students.map((s) => [
      s.admissionNumber,
      s.studentName,
      s.currentGrade,
      s.currentSection || "A",
      s.currentAcademicYear,
      s.status,
    ]),
  };
}

async function buildAttendanceSection(
  actor: ReportsActorContext,
  month: string,
): Promise<ReportTableSection> {
  const report = await attendanceExtensionService.getMonthlyReport(actor, { month });
  const totalPresent = report.rows.reduce((sum, r) => sum + r.presentCount, 0);
  const totalAbsent = report.rows.reduce((sum, r) => sum + r.absentCount, 0);

  return {
    domain: "ATTENDANCE",
    title: `Monthly Attendance Report (${report.month})`,
    subtitle: "Class-wise monthly attendance registers and overall presence rate.",
    kpis: [
      { label: "Month", value: report.month },
      { label: "Sessions Marked", value: String(report.sessionsCount) },
      { label: "Overall Attendance", value: `${report.overallPresentPct}%` },
      { label: "Present / Absent Marks", value: `${totalPresent} / ${totalAbsent}` },
    ],
    columns: [
      "Admission No",
      "Student Name",
      "Present",
      "Absent",
      "Late",
      "Leave",
      "Marked Days",
      "Attendance %",
    ],
    rows: report.rows.map((r) => [
      r.admissionNumber,
      r.studentName,
      String(r.presentCount),
      String(r.absentCount),
      String(r.lateCount),
      String(r.leaveCount),
      String(r.totalMarkedDays),
      `${r.attendancePct}%`,
    ]),
  };
}

async function buildExamsSection(actor: ReportsActorContext): Promise<ReportTableSection> {
  const ws = await examsService.getWorkspace(actor);
  const published = ws.exams.filter((e) => e.status === "PUBLISHED").length;
  const scheduled = ws.exams.filter((e) => e.status === "SCHEDULED").length;

  return {
    domain: "EXAMINATIONS",
    title: "Examination & Result Summary Report",
    subtitle: "Scheduled & published exams, subject papers, and pass criteria overview.",
    kpis: [
      { label: "Total Exams", value: String(ws.exams.length) },
      { label: "Published", value: String(published) },
      { label: "Scheduled", value: String(scheduled) },
      { label: "Exam Papers", value: String(ws.papers.length) },
    ],
    columns: ["Exam Title", "Term", "Academic Year", "Class Scope", "Start Date", "Status"],
    rows: ws.exams.map((e) => [
      e.title,
      e.term,
      e.academicYear,
      e.classScope,
      e.startDate,
      e.status,
    ]),
  };
}

async function buildFeesSection(actor: ReportsActorContext): Promise<ReportTableSection> {
  const ws = await feesService.getWorkspace(actor);

  return {
    domain: "FEES",
    title: "Fee Collection & Dues Report",
    subtitle: "Billed fees, concessions, collected amounts, and outstanding student dues.",
    kpis: [
      { label: "Gross Billed", value: formatInr(ws.totals.grossBilledPaise) },
      { label: "Net Collected", value: formatInr(ws.totals.collectedPaise) },
      { label: "Outstanding Dues", value: formatInr(ws.totals.outstandingPaise) },
      { label: "Collection Rate", value: `${ws.totals.collectionRatePct}%` },
    ],
    columns: [
      "Admission No",
      "Student Name",
      "Class",
      "Net Payable",
      "Paid",
      "Outstanding",
      "Status",
    ],
    rows: ws.studentLedgers.map((l) => [
      l.admissionNumber,
      l.studentName,
      `${l.className} - ${l.sectionName}`,
      formatInr(l.netPayablePaise),
      formatInr(l.paidPaise),
      formatInr(l.outstandingPaise),
      l.status,
    ]),
  };
}

async function buildStaffSection(actor: ReportsActorContext): Promise<ReportTableSection> {
  const [teacherSnap, staffSnap] = await Promise.all([
    teacherRepository.getSnapshot(actor.schoolId, { asPlatformAdmin: isPlatformOrAdmin(actor.role) }).catch(() => null),
    staffRepository.getSnapshot(actor.schoolId, { asPlatformAdmin: isPlatformOrAdmin(actor.role) }).catch(() => null),
  ]);

  const rows: string[][] = [];
  const seenCodes = new Set<string>();

  for (const t of teacherSnap?.teachers ?? []) {
    seenCodes.add(t.employeeCode);
    rows.push([t.employeeCode, t.fullName, "TEACHER", t.department, t.designation, t.status]);
  }
  for (const s of staffSnap?.staff ?? []) {
    if (seenCodes.has(s.employeeCode)) continue;
    rows.push([
      s.employeeCode,
      s.fullName,
      s.staffCategory,
      s.department,
      s.designation,
      s.status,
    ]);
  }

  const activeCount = rows.filter((r) => r[5] === "ACTIVE").length;

  return {
    domain: "STAFF",
    title: "Teacher & Staff Directory Report",
    subtitle: "Teaching faculty and operational staff roster, departments, and status.",
    kpis: [
      { label: "Total Personnel", value: String(rows.length) },
      { label: "Teachers", value: String(teacherSnap?.teachers.length ?? 0) },
      { label: "Support / Admin Staff", value: String(Math.max(0, rows.length - (teacherSnap?.teachers.length ?? 0))) },
      { label: "Active Records", value: String(activeCount) },
    ],
    columns: ["Employee Code", "Full Name", "Category", "Department", "Designation", "Status"],
    rows,
  };
}

export const reportsService = {
  async getSection(
    actor: ReportsActorContext,
    domain: ReportDomain,
    month: string,
  ): Promise<ReportTableSection> {
    if (!isDomainPermittedForActor(actor, domain)) {
      throw new AuthorizationError(`Forbidden: You do not have permission to access ${domain} reports.`);
    }
    if (domain === "STUDENTS") return buildStudentSection(actor);
    if (domain === "ATTENDANCE") return buildAttendanceSection(actor, month);
    if (domain === "EXAMINATIONS") return buildExamsSection(actor);
    if (domain === "FEES") return buildFeesSection(actor);
    return buildStaffSection(actor);
  },

  async getWorkspace(
    actor: ReportsActorContext,
    opts?: { month?: string },
  ): Promise<ReportsWorkspaceSnapshot> {
    authorize(
      { id: actor.userId, role: actor.role, schoolId: actor.schoolId },
      "reports:view",
    );

    const month =
      opts?.month && /^\d{4}-\d{2}$/.test(opts.month)
        ? opts.month
        : new Date().toISOString().slice(0, 7);

    const permittedDomains = ALL_DOMAINS.filter((d) => isDomainPermittedForActor(actor, d));

    const results = await Promise.all(
      ALL_DOMAINS.map(async (domain) => {
        if (!permittedDomains.includes(domain)) return [domain, null] as const;
        try {
          const sec = await this.getSection(actor, domain, month);
          return [domain, sec] as const;
        } catch {
          return [domain, null] as const;
        }
      }),
    );

    const sections = Object.fromEntries(results) as Record<ReportDomain, ReportTableSection | null>;

    logger.info(
      {
        schoolId: actor.schoolId,
        actorId: actor.userId,
        permittedDomains,
      },
      "Reports workspace loaded",
    );

    return {
      schoolId: actor.schoolId,
      schoolName: actor.schoolName,
      schoolSlug: actor.schoolSlug,
      month,
      viewerRole: actor.role,
      canExportReports: permittedDomains.length > 0,
      permittedDomains,
      sections,
    };
  },

  async exportReport(
    actor: ReportsActorContext,
    params: { domain: ReportDomain; format: ReportExportFormat; month?: string },
  ): Promise<{
    contentType: string;
    fileName: string;
    body: Uint8Array | string;
  }> {
    const month =
      params.month && /^\d{4}-\d{2}$/.test(params.month)
        ? params.month
        : new Date().toISOString().slice(0, 7);

    const section = await this.getSection(actor, params.domain, month);
    const generatedAtIso = new Date().toISOString();
    const baseName = `${actor.schoolSlug}-${params.domain.toLowerCase()}-report-${month}`;

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "REPORT_EXPORTED",
      entityType: "school_reports",
      entityId: params.domain,
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
      details: {
        domain: params.domain,
        format: params.format,
        rowsCount: section.rows.length,
      },
    });

    if (params.format === "pdf") {
      const pdfBytes = await buildReportPdfBytes({
        schoolName: actor.schoolName,
        generatedAtIso,
        section,
      });
      return {
        contentType: "application/pdf",
        fileName: `${baseName}.pdf`,
        body: pdfBytes,
      };
    }

    if (params.format === "excel") {
      const xml = buildReportExcelXml({
        schoolName: actor.schoolName,
        generatedAtIso,
        section,
      });
      return {
        contentType: "application/vnd.ms-excel; charset=utf-8",
        fileName: `${baseName}.xls`,
        body: xml,
      };
    }

    return {
      contentType: "text/csv; charset=utf-8",
      fileName: `${baseName}.csv`,
      body: buildReportCsv(section),
    };
  },
};
