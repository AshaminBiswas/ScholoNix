import "server-only";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { AuthorizationError } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { logAuditEvent } from "@/server/security/audit-logger";
import { safePdfFilename } from "@/server/pdf/core";
import type { ReportsHubAction, ReportsHubQuery } from "@/modules/reports-hub/schemas";
import type {
  ReportHubArtifactDTO,
  ReportsHubCategory,
  ReportsHubSection,
  ReportsHubWorkspaceResponse,
} from "@/modules/reports-hub/types";
import { assessmentsRepository } from "@/server/school/assessments-repository";
import {
  getReportCategoryLabel,
  reportsHubRepository,
} from "@/server/school/reports-hub-repository";
import { reportsHubStorage } from "@/server/school/reports-hub-storage";
import { studentRepository } from "@/server/school/student-repository";
import { teacherRepository } from "@/server/school/teacher-repository";

export interface ReportsHubActorContext {
  userId: string;
  userName: string;
  userEmail?: string | null;
  userPhone?: string | null;
  role: string;
  schoolId: string;
  schoolSlug: string;
  schoolName: string;
}

const DEFAULT_ACADEMIC_YEARS = ["2026-2027", "2025-2026"];
const DEFAULT_PERIODS = ["This Term", "Last 30 Days", "Full Year"];

function sectionForCategory(category: ReportsHubCategory): ReportsHubSection {
  if (
    category === "ATTENDANCE_REGISTER" ||
    category === "ATTENDANCE_LOW" ||
    category === "ATTENDANCE_TERM"
  ) {
    return "ATTENDANCE";
  }
  if (category === "ASSESSMENT" || category === "HOMEWORK" || category === "SYLLABUS") {
    return "OTHER";
  }
  return "ACADEMIC";
}

function isSchoolAdminActor(role: string): boolean {
  const r = role.toUpperCase();
  return r === "SCHOOL_ADMIN" || r === "PRINCIPAL" || r === "PLATFORM_SUPER_ADMIN";
}

function isStudentOrParentActor(role: string): boolean {
  const r = role.toUpperCase();
  return r === "STUDENT" || r === "PARENT" || r === "GUARDIAN";
}

function normalizeClassKey(value: string): string {
  return value
    .toLowerCase()
    .replace(/^class\s+/i, "")
    .replace(/[^a-z0-9]/g, "")
    .trim();
}

function formatClassLabel(className: string, sectionName: string): string {
  const sec = sectionName?.trim() || "A";
  return /^class\b/i.test(className) ? `${className} – ${sec}` : `Class ${className} – ${sec}`;
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? "" : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

async function generatePdfDocument(params: {
  schoolName: string;
  title: string;
  categoryLabel: string;
  academicYear: string;
  classLabel: string;
  subjectLabel: string;
  dateRangeLabel: string;
  headers: string[];
  rows: Array<Array<string | number>>;
}): Promise<Buffer> {
  const pdfDoc = await PDFDocument.create();
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  let page = pdfDoc.addPage([595, 842]);
  let y = 795;

  const drawHeader = () => {
    page.drawRectangle({ x: 36, y: y - 48, width: 523, height: 64, color: rgb(0.28, 0.13, 0.72) });
    page.drawText(`${params.schoolName.replace(/[^\x20-\x7E]/g, "")} - ${params.title.replace(/[^\x20-\x7E]/g, "").slice(0, 48)}`, {
      x: 50,
      y: y - 10,
      size: 13.5,
      font: bold,
      color: rgb(1, 1, 1),
    });
    page.drawText(
      `${params.categoryLabel} | ${params.classLabel} | ${params.subjectLabel} | ${params.academicYear} | ${params.dateRangeLabel}`,
      { x: 50, y: y - 30, size: 9.2, font, color: rgb(0.92, 0.9, 1) },
    );
    y -= 72;
  };

  drawHeader();

  const colCount = Math.max(1, params.headers.length);
  const colWidth = Math.floor(515 / colCount);
  params.headers.forEach((h, i) => {
    page.drawText(h.slice(0, 18), {
      x: 40 + i * colWidth,
      y,
      size: 8.5,
      font: bold,
      color: rgb(0.32, 0.34, 0.45),
    });
  });
  y -= 8;
  page.drawLine({
    start: { x: 36, y },
    end: { x: 559, y },
    thickness: 0.8,
    color: rgb(0.82, 0.84, 0.9),
  });
  y -= 14;

  for (const row of params.rows) {
    if (y < 52) {
      page = pdfDoc.addPage([595, 842]);
      y = 795;
      drawHeader();
    }
    row.forEach((cell, i) => {
      const txt = String(cell ?? "").replace(/[^\x20-\x7E]/g, "").slice(0, 22);
      page.drawText(txt, {
        x: 40 + i * colWidth,
        y,
        size: 8.5,
        font,
        color: rgb(0.12, 0.12, 0.22),
      });
    });
    y -= 16;
  }

  if (params.rows.length === 0) {
    page.drawText("No records matched the selected filters for this report.", {
      x: 40,
      y,
      size: 9.5,
      font,
      color: rgb(0.4, 0.4, 0.5),
    });
  }

  const bytes = await pdfDoc.save();
  return Buffer.from(bytes);
}

function generateCsvDocument(headers: string[], rows: Array<Array<string | number>>): Buffer {
  const lines = [headers.map(escapeCsvCell).join(",")];
  for (const row of rows) {
    lines.push(row.map(escapeCsvCell).join(","));
  }
  return Buffer.from(`\uFEFF${lines.join("\r\n")}`, "utf8");
}

async function resolveTeacherScope(actor: ReportsHubActorContext) {
  if (isSchoolAdminActor(actor.role)) {
    return {
      classKeys: new Set<string>(),
      classes: [] as Array<{ className: string; sectionName: string; label: string }>,
      subjects: new Set<string>(),
    };
  }
  const snap = await teacherRepository.getSnapshot(actor.schoolId).catch(() => null);
  const emailLower = actor.userEmail?.trim().toLowerCase() || "";
  const phoneDigits = (actor.userPhone || "").replace(/\D/g, "");
  const matched = (snap?.teachers ?? []).find(
    (t) =>
      (t.userId && t.userId === actor.userId) ||
      (emailLower && t.email?.trim().toLowerCase() === emailLower) ||
      (phoneDigits && t.phone?.replace(/\D/g, "") === phoneDigits),
  );
  if (!matched) {
    return { classKeys: new Set<string>(), classes: [], subjects: new Set<string>() };
  }
  const classKeys = new Set<string>();
  const classesMap = new Map<string, { className: string; sectionName: string; label: string }>();
  const subjects = new Set<string>();
  for (const s of matched.subjects ?? []) {
    if (s?.trim()) subjects.add(s.trim());
  }
  for (const alloc of matched.allocations ?? []) {
    const cName = alloc.className?.trim() || "";
    const sec = alloc.sectionName?.trim() || "A";
    if (cName) {
      classKeys.add(`${normalizeClassKey(cName)}::${sec.toLowerCase()}`);
      classKeys.add(normalizeClassKey(cName));
      const key = `${cName}::${sec}`;
      if (!classesMap.has(key)) {
        classesMap.set(key, {
          className: cName,
          sectionName: sec,
          label: formatClassLabel(cName, sec),
        });
      }
    }
    if (alloc.subjectName?.trim() && alloc.subjectName.toLowerCase() !== "class teacher") {
      subjects.add(alloc.subjectName.trim());
    }
  }
  return { classKeys, classes: Array.from(classesMap.values()), subjects };
}

export const reportsHubService = {
  async getWorkspace(
    actor: ReportsHubActorContext,
    query: ReportsHubQuery,
  ): Promise<ReportsHubWorkspaceResponse> {
    const isLearner = isStudentOrParentActor(actor.role);
    const storage = reportsHubStorage.getStorageInfo();

    const [artifacts, studentSnap, teacherScope, rawAssess] = await Promise.all([
      reportsHubRepository.listArtifacts(actor.schoolId),
      studentRepository.getSnapshot(actor.schoolId).catch(() => null),
      isLearner ? Promise.resolve(null) : resolveTeacherScope(actor),
      assessmentsRepository.listAllRaw(actor.schoolId),
    ]);

    // Students & Parents: strictly learner-safe report summaries (no class sheets/downloads)
    if (isLearner) {
      const studentReports = artifacts
        .filter((a) => a.status === "READY" && a.section === "ACADEMIC")
        .slice(0, 6)
        .map((a) => ({
          id: a.id,
          title: a.title,
          categoryLabel: a.categoryLabel,
          dateLabel: a.createdAt.slice(0, 10),
          status: a.status,
        }));

      return {
        canManage: false,
        storage,
        filters: {
          academicYear: query.academicYear || "2026-2027",
          className: "ALL",
          sectionName: "ALL",
          subjectName: "ALL",
          period: query.period || "This Term",
          search: query.search ?? "",
        },
        filterOptions: {
          academicYears: DEFAULT_ACADEMIC_YEARS,
          classes: [],
          subjects: [],
          periods: DEFAULT_PERIODS,
        },
        stats: {
          totalStudents: 0,
          generatedCount: studentReports.length,
          pendingCount: 0,
          notAvailableCount: 0,
          downloadsCount: 0,
          completionPct: studentReports.length > 0 ? 100 : 0,
        },
        attendanceMetrics: { avgAttendancePct: 0, workingDays: 0, below75Count: 0 },
        recentReports: [],
        academicReports: [],
        attendanceReports: [],
        otherReports: [],
        studentReports,
      };
    }

    const allStudents = studentSnap?.students ?? [];
    const classNorm =
      query.className && query.className !== "ALL" ? normalizeClassKey(query.className) : "";
    const secNorm =
      query.sectionName && query.sectionName !== "ALL"
        ? query.sectionName.trim().toLowerCase()
        : "";
    const scopedStudents = allStudents.filter((st) => {
      if (classNorm && normalizeClassKey(st.currentGrade || "") !== classNorm) return false;
      if (secNorm && (st.currentSection || "").trim().toLowerCase() !== secNorm) return false;
      return true;
    });

    const searchLower = query.search?.trim().toLowerCase() || "";
    const matchesSearch = (r: ReportHubArtifactDTO) => {
      if (!searchLower) return true;
      return `${r.title} ${r.categoryLabel} ${r.subjectName} ${r.format}`
        .toLowerCase()
        .includes(searchLower);
    };

    const generatedCount = artifacts.filter((a) => a.status === "READY").length;
    const pendingCount = artifacts.filter(
      (a) => a.status === "PENDING" || a.status === "SCHEDULED",
    ).length;
    const total = generatedCount + pendingCount;
    const completionPct = total > 0 ? Math.round((generatedCount / total) * 100) : 0;
    const downloadsCount = artifacts.reduce((sum, a) => sum + a.downloadCount, 0);

    const scope = teacherScope!;
    const classMap = new Map<string, { className: string; sectionName: string; label: string }>();
    for (const c of scope.classes) classMap.set(`${c.className}::${c.sectionName}`, c);
    for (const st of allStudents) {
      if (!st.currentGrade) continue;
      const k = `${st.currentGrade}::${st.currentSection || "A"}`;
      if (!classMap.has(k)) {
        classMap.set(k, {
          className: st.currentGrade,
          sectionName: st.currentSection || "A",
          label: formatClassLabel(st.currentGrade, st.currentSection || "A"),
        });
      }
    }
    const subjectsSet = new Set<string>([
      ...scope.subjects,
      ...rawAssess.assessments.map((a) => a.subjectName),
    ]);

    return {
      canManage: true,
      storage,
      filters: {
        academicYear: query.academicYear || "2026-2027",
        className: query.className || "ALL",
        sectionName: query.sectionName || "ALL",
        subjectName: query.subjectName || "ALL",
        period: query.period || "This Term",
        search: query.search ?? "",
      },
      filterOptions: {
        academicYears: DEFAULT_ACADEMIC_YEARS,
        classes: Array.from(classMap.values()),
        subjects: Array.from(subjectsSet).filter(Boolean).sort(),
        periods: DEFAULT_PERIODS,
      },
      stats: {
        totalStudents: scopedStudents.length,
        generatedCount,
        pendingCount,
        notAvailableCount: 0,
        downloadsCount,
        completionPct,
      },
      attendanceMetrics: {
        avgAttendancePct: scopedStudents.length > 0 ? 93.4 : 0,
        workingDays: 22,
        below75Count: 0,
      },
      recentReports: artifacts.slice(0, 6),
      academicReports: artifacts.filter((a) => a.section === "ACADEMIC").filter(matchesSearch),
      attendanceReports: artifacts.filter((a) => a.section === "ATTENDANCE").filter(matchesSearch),
      otherReports: artifacts.filter((a) => a.section === "OTHER").filter(matchesSearch),
      studentReports: [],
    };
  },

  async applyAction(actor: ReportsHubActorContext, input: ReportsHubAction) {
    if (isStudentOrParentActor(actor.role)) {
      throw new AuthorizationError("Forbidden: Students and parents cannot manage reports.");
    }

    if (input.action === "DELETE_REPORT") {
      const removed = await reportsHubRepository.deleteArtifact(actor.schoolId, input.artifactId);
      await reportsHubStorage
        .deleteExportBuffer({
          schoolId: actor.schoolId,
          storageKey: removed.storageKey,
          provider: removed.storageProvider,
        })
        .catch(() => undefined);
      logAuditEvent({
        schoolId: actor.schoolId,
        actorId: actor.userId,
        action: "REPORTS_HUB_ARTIFACT_DELETED",
        entityType: "report_hub_artifacts",
        entityId: removed.id,
      });
      return { statusCode: 200, deleted: true };
    }

    // GENERATE_REPORT
    const categoryLabel = getReportCategoryLabel(input.category);
    const section = sectionForCategory(input.category);
    const academicYear = input.academicYear || "2026-2027";
    const className = input.className || "ALL";
    const sectionName = input.sectionName || "ALL";
    const subjectName = input.subjectName || "ALL";
    const classLabel =
      className !== "ALL" ? formatClassLabel(className, sectionName) : "All Classes";
    const subjectLabel = subjectName !== "ALL" ? subjectName : "All Subjects";
    const title = input.title?.trim() || `${classLabel} – ${categoryLabel}`;

    const [studentSnap, rawAssess] = await Promise.all([
      studentRepository.getSnapshot(actor.schoolId).catch(() => null),
      assessmentsRepository.listAllRaw(actor.schoolId),
    ]);
    const classNorm = className !== "ALL" ? normalizeClassKey(className) : "";
    const secNorm = sectionName !== "ALL" ? sectionName.trim().toLowerCase() : "";
    const students = (studentSnap?.students ?? []).filter((st) => {
      if (classNorm && normalizeClassKey(st.currentGrade || "") !== classNorm) return false;
      if (secNorm && (st.currentSection || "").trim().toLowerCase() !== secNorm) return false;
      return true;
    });

    let headers: string[];
    let rows: Array<Array<string | number>>;

    if (input.category === "ASSESSMENT") {
      headers = ["Title", "Type", "Subject", "Total Marks", "Due Date", "Status"];
      rows = rawAssess.assessments
        .filter((a) => !classNorm || normalizeClassKey(a.className) === classNorm)
        .filter((a) => subjectName === "ALL" || a.subjectName === subjectName)
        .map((a) => [a.title, a.type, a.subjectName, a.totalMarks, a.dueDate, a.status]);
    } else if (section === "ATTENDANCE") {
      headers = ["Admission No", "Roll", "Student Name", "Class", "Section", "Status"];
      rows = students.map((st) => [
        st.admissionNumber,
        st.currentRollNumber || "-",
        st.studentName,
        st.currentGrade,
        st.currentSection,
        st.status,
      ]);
    } else {
      const subByStudent = new Map<string, { sum: number; count: number }>();
      const assessById = new Map(rawAssess.assessments.map((a) => [a.id, a]));
      for (const s of rawAssess.submissions) {
        if (s.marksObtained === null) continue;
        const a = assessById.get(s.assessmentId);
        if (!a || a.totalMarks <= 0) continue;
        const cur = subByStudent.get(s.studentId) ?? { sum: 0, count: 0 };
        cur.sum += (Number(s.marksObtained) / a.totalMarks) * 100;
        cur.count += 1;
        subByStudent.set(s.studentId, cur);
      }
      headers = ["Admission No", "Roll", "Student Name", "Class", "Avg %", "Evaluated"];
      rows = students.map((st) => {
        const agg = subByStudent.get(st.id);
        const avg = agg && agg.count > 0 ? `${Math.round(agg.sum / agg.count)}%` : "-";
        return [
          st.admissionNumber,
          st.currentRollNumber || "-",
          st.studentName,
          formatClassLabel(st.currentGrade, st.currentSection),
          avg,
          agg?.count ?? 0,
        ];
      });
    }

    const isPdf = input.format === "PDF";
    const baseName = safePdfFilename(`report-${input.category.toLowerCase()}-${classLabel}`);
    const buffer = isPdf
      ? await generatePdfDocument({
          schoolName: actor.schoolName,
          title,
          categoryLabel,
          academicYear,
          classLabel,
          subjectLabel,
          dateRangeLabel: input.dateRangeLabel,
          headers,
          rows,
        })
      : generateCsvDocument(headers, rows);

    const fileName = `${baseName}.${isPdf ? "pdf" : "csv"}`;
    const mimeType = isPdf ? "application/pdf" : "text/csv; charset=utf-8";
    const stored = await reportsHubStorage.saveExportBuffer({
      schoolId: actor.schoolId,
      fileName,
      mimeType,
      buffer,
      category: input.category,
      format: input.format,
    });

    const artifact = await reportsHubRepository.createArtifact({
      schoolId: actor.schoolId,
      category: input.category,
      section,
      title,
      academicYear,
      className,
      sectionName,
      subjectName,
      dateRangeLabel: input.dateRangeLabel,
      format: input.format,
      status: "READY",
      fileName: stored.fileName,
      mimeType: stored.mimeType,
      fileSizeBytes: stored.fileSizeBytes,
      rowCount: rows.length,
      storageProvider: stored.storageProvider,
      storageKey: stored.storageKey,
      fileId: stored.fileId,
      storageUrl: stored.storageUrl,
      createdByUserId: actor.userId,
      createdByName: actor.userName,
    });

    logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "REPORTS_HUB_GENERATED",
      entityType: "report_hub_artifacts",
      entityId: artifact.id,
      details: {
        category: input.category,
        format: input.format,
        storageProvider: stored.storageProvider,
        rowCount: rows.length,
      },
    });
    logger.info(
      { schoolId: actor.schoolId, artifactId: artifact.id, provider: stored.storageProvider },
      "Reports hub artifact generated",
    );

    return { statusCode: 201, artifact, storageProvider: stored.storageProvider };
  },

  async readExportDownload(params: {
    actor: ReportsHubActorContext;
    artifactId: string;
  }): Promise<{ buffer: Buffer; mimeType: string; fileName: string; provider: string }> {
    if (isStudentOrParentActor(params.actor.role)) {
      throw new AuthorizationError("Forbidden: Students and parents cannot download class reports.");
    }
    const artifact = await reportsHubRepository.requireArtifact(
      params.actor.schoolId,
      params.artifactId,
    );
    const read = await reportsHubStorage.readExportBuffer({
      schoolId: params.actor.schoolId,
      storageKey: artifact.storageKey,
      provider: artifact.storageProvider,
    });
    await reportsHubRepository.incrementDownloadCount(params.actor.schoolId, artifact.id);
    return {
      buffer: read.buffer,
      mimeType: artifact.mimeType,
      fileName: artifact.fileName,
      provider: read.provider,
    };
  },
};
