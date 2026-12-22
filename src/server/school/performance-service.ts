import "server-only";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { AuthorizationError } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { logAuditEvent } from "@/server/security/audit-logger";
import { safePdfFilename } from "@/server/pdf/core";
import type { PerformanceAction, PerformanceQuery } from "@/modules/performance/schemas";
import type {
  PerformanceGradeBandDTO,
  PerformanceReportType,
  PerformanceStudentRowDTO,
  PerformanceSubjectComparisonDTO,
  PerformanceTrendPointDTO,
  PerformanceWorkspaceResponse,
} from "@/modules/performance/types";
import { assessmentsRepository } from "@/server/school/assessments-repository";
import { parentRepository } from "@/server/school/parent-repository";
import { performanceRepository } from "@/server/school/performance-repository";
import { performanceStorage } from "@/server/school/performance-storage";
import { studentRepository } from "@/server/school/student-repository";
import { teacherRepository } from "@/server/school/teacher-repository";

export interface PerformanceActorContext {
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

const REPORT_TITLES: Record<PerformanceReportType, string> = {
  CLASS_SUMMARY: "Class Performance Summary",
  STUDENT_PROGRESS: "Student-wise Progress Sheet",
  AT_RISK: "At-Risk Students Report",
};

function normalizeClassKey(value: string): string {
  return value
    .toLowerCase()
    .replace(/^class\s+/i, "")
    .replace(/[^a-z0-9]/g, "")
    .trim();
}

function normalizeYear(value?: string | null): string {
  if (!value) return "";
  return value.replace(/\s+/g, "").replace(/[–—]/g, "-").trim();
}

function formatClassLabel(className: string, sectionName: string): string {
  const sec = sectionName?.trim() || "A";
  return /^class\b/i.test(className) ? `${className} – ${sec}` : `Class ${className} – ${sec}`;
}

function isSchoolAdminActor(role: string): boolean {
  const r = role.toUpperCase();
  return r === "SCHOOL_ADMIN" || r === "PRINCIPAL" || r === "PLATFORM_SUPER_ADMIN";
}

function isStudentOrParentActor(role: string): boolean {
  const r = role.toUpperCase();
  return r === "STUDENT" || r === "PARENT" || r === "GUARDIAN";
}

function gradeFromPct(pct: number): string {
  if (pct >= 90) return "A+";
  if (pct >= 80) return "A";
  if (pct >= 70) return "B";
  if (pct >= 60) return "C";
  return "D";
}

function shortAssessmentLabel(title: string): string {
  const clean = title.trim();
  const colonIdx = clean.indexOf("–");
  if (colonIdx > 0 && colonIdx <= 14) return clean.slice(0, colonIdx).trim();
  const parts = clean.split(/\s+/);
  return parts.slice(0, 2).join(" ").slice(0, 14);
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? "" : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

function generateCsvBuffer(
  reportType: PerformanceReportType,
  students: PerformanceStudentRowDTO[],
): Buffer {
  const targetRows =
    reportType === "AT_RISK" ? students.filter((s) => s.averagePct < 60) : students;

  if (reportType === "STUDENT_PROGRESS") {
    const assessmentTitles = Array.from(
      new Set(targetRows.flatMap((s) => s.assessments.map((a) => a.title))),
    );
    const headers = [
      "Rank",
      "Roll No",
      "Admission No",
      "Student Name",
      "Class",
      "Section",
      ...assessmentTitles,
      "Average %",
      "Grade",
      "Trend",
    ];
    const lines = [headers.map(escapeCsvCell).join(",")];
    for (const s of targetRows) {
      const byTitle = new Map(s.assessments.map((a) => [a.title, `${a.percentage}%`]));
      lines.push(
        [
          s.rank,
          s.rollNumber,
          s.admissionNumber,
          s.studentName,
          s.className,
          s.sectionName,
          ...assessmentTitles.map((t) => byTitle.get(t) ?? ""),
          `${s.averagePct}%`,
          s.grade,
          s.trendLabel,
        ]
          .map(escapeCsvCell)
          .join(","),
      );
    }
    return Buffer.from(`\uFEFF${lines.join("\r\n")}`, "utf8");
  }

  const headers = [
    "Rank",
    "Roll No",
    "Admission No",
    "Student Name",
    "Class",
    "Section",
    "Assessments Count",
    "Average %",
    "Grade",
    "Trend",
  ];
  const lines = [headers.map(escapeCsvCell).join(",")];
  for (const s of targetRows) {
    lines.push(
      [
        s.rank,
        s.rollNumber,
        s.admissionNumber,
        s.studentName,
        s.className,
        s.sectionName,
        s.assessments.length,
        `${s.averagePct}%`,
        s.grade,
        s.trendLabel,
      ]
        .map(escapeCsvCell)
        .join(","),
    );
  }
  return Buffer.from(`\uFEFF${lines.join("\r\n")}`, "utf8");
}

async function generatePdfBuffer(params: {
  schoolName: string;
  reportTitle: string;
  academicYear: string;
  classLabel: string;
  subjectLabel: string;
  stats: PerformanceWorkspaceResponse["stats"];
  rows: PerformanceStudentRowDTO[];
}): Promise<Buffer> {
  const pdfDoc = await PDFDocument.create();
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  let page = pdfDoc.addPage([595, 842]);
  let y = 795;

  const drawHeader = () => {
    page.drawRectangle({ x: 36, y: y - 48, width: 523, height: 64, color: rgb(0.28, 0.13, 0.72) });
    page.drawText(`${params.schoolName.replace(/[^\x20-\x7E]/g, "")} - ${params.reportTitle}`, {
      x: 50,
      y: y - 10,
      size: 14,
      font: bold,
      color: rgb(1, 1, 1),
    });
    page.drawText(
      `${params.classLabel} | ${params.subjectLabel} | ${params.academicYear}`,
      { x: 50, y: y - 30, size: 10, font, color: rgb(0.92, 0.9, 1) },
    );
    y -= 72;
  };

  drawHeader();
  page.drawText(
    `Students: ${params.stats.totalStudents}   Class Avg: ${params.stats.classAverage}%   Above 75%: ${params.stats.above75}   Below 60%: ${params.stats.below60}   Pass Rate: ${params.stats.passRate}%`,
    { x: 40, y, size: 10, font: bold, color: rgb(0.1, 0.1, 0.2) },
  );
  y -= 26;

  page.drawText("Rank", { x: 40, y, size: 9, font: bold, color: rgb(0.35, 0.35, 0.45) });
  page.drawText("Roll", { x: 82, y, size: 9, font: bold, color: rgb(0.35, 0.35, 0.45) });
  page.drawText("Student Name", { x: 130, y, size: 9, font: bold, color: rgb(0.35, 0.35, 0.45) });
  page.drawText("Avg %", { x: 350, y, size: 9, font: bold, color: rgb(0.35, 0.35, 0.45) });
  page.drawText("Grade", { x: 420, y, size: 9, font: bold, color: rgb(0.35, 0.35, 0.45) });
  page.drawText("Trend", { x: 485, y, size: 9, font: bold, color: rgb(0.35, 0.35, 0.45) });
  y -= 8;
  page.drawLine({
    start: { x: 36, y },
    end: { x: 559, y },
    thickness: 0.8,
    color: rgb(0.82, 0.84, 0.9),
  });
  y -= 14;

  for (const r of params.rows) {
    if (y < 52) {
      page = pdfDoc.addPage([595, 842]);
      y = 795;
      drawHeader();
    }
    const cleanName = r.studentName.replace(/[^\x20-\x7E]/g, "");
    page.drawText(`#${r.rank}`, { x: 40, y, size: 9, font, color: rgb(0.2, 0.2, 0.3) });
    page.drawText(r.rollNumber || "-", { x: 82, y, size: 9, font, color: rgb(0.2, 0.2, 0.3) });
    page.drawText(cleanName.slice(0, 32), { x: 130, y, size: 9, font, color: rgb(0.1, 0.1, 0.2) });
    page.drawText(`${r.averagePct}%`, { x: 350, y, size: 9, font: bold, color: rgb(0.1, 0.1, 0.2) });
    page.drawText(r.grade, {
      x: 420,
      y,
      size: 9,
      font: bold,
      color: r.averagePct >= 60 ? rgb(0.04, 0.5, 0.35) : rgb(0.75, 0.15, 0.3),
    });
    page.drawText(r.trendLabel, { x: 485, y, size: 9, font, color: rgb(0.25, 0.25, 0.35) });
    y -= 17;
  }

  const bytes = await pdfDoc.save();
  return Buffer.from(bytes);
}

interface TeacherScopeInfo {
  classKeys: Set<string>;
  classes: Array<{ className: string; sectionName: string; label: string }>;
  subjects: Set<string>;
}

async function resolveTeacherScope(actor: PerformanceActorContext): Promise<TeacherScopeInfo> {
  if (isSchoolAdminActor(actor.role)) {
    return { classKeys: new Set(), classes: [], subjects: new Set() };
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
  if (!matched) return { classKeys: new Set(), classes: [], subjects: new Set() };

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

export const performanceService = {
  async getWorkspace(
    actor: PerformanceActorContext,
    query: PerformanceQuery,
  ): Promise<PerformanceWorkspaceResponse> {
    const isAdmin = isSchoolAdminActor(actor.role);
    const isLearner = isStudentOrParentActor(actor.role);
    const storage = performanceStorage.getStorageInfo();

    const [rawAssess, studentSnap, teacherScope, parentSnap] = await Promise.all([
      assessmentsRepository.listAllRaw(actor.schoolId),
      studentRepository.getSnapshot(actor.schoolId).catch(() => null),
      isLearner ? Promise.resolve(null) : resolveTeacherScope(actor),
      isLearner && actor.role.toUpperCase() !== "STUDENT"
        ? parentRepository.getSnapshot(actor.schoolId).catch(() => null)
        : Promise.resolve(null),
    ]);

    const allStudents = studentSnap?.students ?? [];
    const rosterById = new Map(allStudents.map((st) => [st.id, st]));

    const yearNorm = normalizeYear(query.academicYear);
    const classNorm =
      query.className && query.className !== "ALL" ? normalizeClassKey(query.className) : "";
    const secNorm =
      query.sectionName && query.sectionName !== "ALL"
        ? query.sectionName.trim().toLowerCase()
        : "";
    const subjNorm =
      query.subjectName && query.subjectName !== "ALL"
        ? query.subjectName.trim().toLowerCase()
        : "";

    // Build chronological graded assessments
    const sortedAssessments = [...rawAssess.assessments].sort((a, b) =>
      a.dueDate.localeCompare(b.dueDate),
    );
    const scopedAllSubjects = sortedAssessments.filter((a) => {
      if (yearNorm && normalizeYear(a.academicYear) !== yearNorm) return false;
      if (classNorm && normalizeClassKey(a.className) !== classNorm) return false;
      if (secNorm && a.sectionName.trim().toLowerCase() !== secNorm) return false;
      return true;
    });
    const scopedAssessments = scopedAllSubjects.filter((a) => {
      if (subjNorm && a.subjectName.trim().toLowerCase() !== subjNorm) return false;
      return true;
    });

    const scopedIds = new Set(scopedAssessments.map((a) => a.id));
    const assessmentById = new Map(scopedAssessments.map((a) => [a.id, a]));
    const gradedSubs = rawAssess.submissions.filter(
      (s) => scopedIds.has(s.assessmentId) && s.marksObtained !== null,
    );

    // Trend points across assessments
    const trendAll: PerformanceTrendPointDTO[] = [];
    for (const a of scopedAssessments) {
      const aSubs = gradedSubs.filter((s) => s.assessmentId === a.id);
      if (aSubs.length === 0 || a.totalMarks <= 0) continue;
      const avg = Math.round(
        (aSubs.reduce((sum, s) => sum + Number(s.marksObtained ?? 0), 0) /
          aSubs.length /
          a.totalMarks) *
          100,
      );
      const prev = trendAll[trendAll.length - 1];
      const delta = prev ? avg - prev.averagePct : 0;
      trendAll.push({
        id: a.id,
        label: shortAssessmentLabel(a.title),
        fullTitle: a.title,
        date: a.dueDate,
        averagePct: avg,
        deltaValue: delta,
        deltaLabel: !prev ? "Baseline" : `${delta >= 0 ? "+" : ""}${delta}%`,
      });
    }

    const trendSlice =
      query.trendRange === "4" ? trendAll.slice(-4) : query.trendRange === "5" ? trendAll.slice(-5) : trendAll;

    // Aggregate per student
    const byStudent = new Map<
      string,
      Array<{
        assessmentId: string;
        title: string;
        subjectName: string;
        percentage: number;
        marksObtained: number;
        totalMarks: number;
        dueDate: string;
      }>
    >();

    for (const s of gradedSubs) {
      const a = assessmentById.get(s.assessmentId);
      if (!a || a.totalMarks <= 0) continue;
      const pct = Math.round((Number(s.marksObtained ?? 0) / a.totalMarks) * 100);
      const list = byStudent.get(s.studentId) ?? [];
      list.push({
        assessmentId: a.id,
        title: a.title,
        subjectName: a.subjectName,
        percentage: pct,
        marksObtained: Number(s.marksObtained ?? 0),
        totalMarks: a.totalMarks,
        dueDate: a.dueDate,
      });
      byStudent.set(s.studentId, list);
    }

    const buildStudentRow = (studentId: string): PerformanceStudentRowDTO | null => {
      const items = byStudent.get(studentId) ?? [];
      if (items.length === 0) return null;
      items.sort((x, y) => x.dueDate.localeCompare(y.dueDate));
      const avg = Math.round(items.reduce((sum, i) => sum + i.percentage, 0) / items.length);
      const delta =
        items.length >= 2 ? items[items.length - 1]!.percentage - items[0]!.percentage : 0;
      const st = rosterById.get(studentId);
      const sampleSub = gradedSubs.find((x) => x.studentId === studentId);
      return {
        rank: 0,
        studentId,
        studentName: st?.studentName ?? sampleSub?.studentName ?? "Student",
        admissionNumber: st?.admissionNumber ?? sampleSub?.admissionNumber ?? "",
        rollNumber: st?.currentRollNumber ?? sampleSub?.rollNumber ?? "",
        className: st?.currentGrade ?? "",
        sectionName: st?.currentSection ?? "",
        averagePct: avg,
        grade: gradeFromPct(avg),
        trendDelta: delta,
        trendLabel: `${delta >= 0 ? "+" : ""}${delta}%`,
        attendancePct: null,
        assessments: items,
      };
    };

    // Student & Parent path — strictly own data only (zero peer rankings/leakage)
    if (isLearner) {
      const emailLower = actor.userEmail?.trim().toLowerCase() || "";
      const phoneDigits = (actor.userPhone || "").replace(/\D/g, "");
      let targetStudent = allStudents.find(
        (st) =>
          (query.studentId && st.id === query.studentId) ||
          (emailLower && st.email?.trim().toLowerCase() === emailLower) ||
          (phoneDigits && st.phone?.replace(/\D/g, "") === phoneDigits) ||
          st.id === actor.userId,
      );
      if (!targetStudent && actor.role.toUpperCase() !== "STUDENT") {
        const guardian = (parentSnap?.guardians ?? []).find(
          (g) =>
            g.userId === actor.userId ||
            (emailLower && g.email?.trim().toLowerCase() === emailLower) ||
            (phoneDigits && g.phone?.replace(/\D/g, "") === phoneDigits),
        );
        const wardIds = new Set((guardian?.wards ?? []).map((w) => w.studentId));
        targetStudent = allStudents.find(
          (st) =>
            (query.studentId && st.id === query.studentId && (wardIds.size === 0 || wardIds.has(st.id))) ||
            wardIds.has(st.id) ||
            (emailLower && st.guardianEmail?.trim().toLowerCase() === emailLower) ||
            (phoneDigits && st.guardianPhone?.replace(/\D/g, "") === phoneDigits),
        );
      }

      const myPerformance = targetStudent ? buildStudentRow(targetStudent.id) : null;
      return {
        canManage: false,
        storage,
        filters: {
          academicYear: query.academicYear || "2026-2027",
          className: targetStudent?.currentGrade || "ALL",
          sectionName: targetStudent?.currentSection || "ALL",
          subjectName: query.subjectName || "ALL",
          band: "all",
          sort: "rank",
          search: "",
          trendRange: query.trendRange,
        },
        filterOptions: {
          academicYears: Array.from(
            new Set([...DEFAULT_ACADEMIC_YEARS, ...rawAssess.assessments.map((a) => a.academicYear)]),
          ),
          classes: [],
          subjects: Array.from(new Set(scopedAllSubjects.map((a) => a.subjectName))).sort(),
        },
        stats: {
          totalStudents: myPerformance ? 1 : 0,
          classAverage: myPerformance?.averagePct ?? 0,
          above75: myPerformance && myPerformance.averagePct >= 75 ? 1 : 0,
          mid60to74:
            myPerformance && myPerformance.averagePct >= 60 && myPerformance.averagePct < 75
              ? 1
              : 0,
          below60: myPerformance && myPerformance.averagePct < 60 ? 1 : 0,
          termGain: myPerformance?.trendDelta ?? 0,
          peakAvg:
            myPerformance && myPerformance.assessments.length > 0
              ? Math.max(...myPerformance.assessments.map((a) => a.percentage))
              : 0,
          passRate: myPerformance ? (myPerformance.averagePct >= 40 ? 100 : 0) : 0,
        },
        gradeDistribution: [],
        trend: trendSlice.filter((t) =>
          myPerformance ? myPerformance.assessments.some((a) => a.assessmentId === t.id) : false,
        ),
        subjectComparison: [],
        topPerformers: [],
        students: [],
        exports: [],
        myPerformance,
      };
    }

    // Teacher / Admin path
    const allStudentRows = Array.from(byStudent.keys())
      .map(buildStudentRow)
      .filter((r): r is PerformanceStudentRowDTO => r !== null)
      .sort((a, b) => b.averagePct - a.averagePct || a.studentName.localeCompare(b.studentName))
      .map((row, idx) => ({ ...row, rank: idx + 1 }));

    const totalStudents = allStudentRows.length;
    const classAverage =
      totalStudents > 0
        ? Math.round(allStudentRows.reduce((s, r) => s + r.averagePct, 0) / totalStudents)
        : 0;
    const above75 = allStudentRows.filter((r) => r.averagePct >= 75).length;
    const mid60to74 = allStudentRows.filter((r) => r.averagePct >= 60 && r.averagePct < 75).length;
    const below60 = allStudentRows.filter((r) => r.averagePct < 60).length;
    const passRate =
      totalStudents > 0
        ? Math.round((allStudentRows.filter((r) => r.averagePct >= 40).length / totalStudents) * 100)
        : 0;
    const termGain =
      trendAll.length >= 2 ? trendAll[trendAll.length - 1]!.averagePct - trendAll[0]!.averagePct : 0;
    const peakAvg = trendAll.length > 0 ? Math.max(...trendAll.map((t) => t.averagePct)) : 0;

    const bandDef: Array<{
      grade: string;
      label: string;
      tone: PerformanceGradeBandDTO["tone"];
      match: (p: number) => boolean;
    }> = [
      { grade: "A+", label: "A+ (90–100)", tone: "success", match: (p) => p >= 90 },
      { grade: "A", label: "A (80–89)", tone: "blue", match: (p) => p >= 80 && p < 90 },
      { grade: "B", label: "B (70–79)", tone: "primary", match: (p) => p >= 70 && p < 80 },
      { grade: "C", label: "C (60–69)", tone: "warning", match: (p) => p >= 60 && p < 70 },
      { grade: "D", label: "D (Below 60)", tone: "pink", match: (p) => p < 60 },
    ];
    const gradeDistribution: PerformanceGradeBandDTO[] = bandDef.map((b) => {
      const count = allStudentRows.filter((r) => b.match(r.averagePct)).length;
      return {
        grade: b.grade,
        label: b.label,
        count,
        pct: totalStudents > 0 ? Math.round((count / totalStudents) * 100) : 0,
        tone: b.tone,
      };
    });

    // Subject comparison across current class scope
    const subjectBuckets = new Map<string, { ids: string[]; avgs: number[] }>();
    for (const a of scopedAllSubjects) {
      const aSubs = rawAssess.submissions.filter(
        (s) => s.assessmentId === a.id && s.marksObtained !== null,
      );
      if (aSubs.length === 0 || a.totalMarks <= 0) continue;
      const avg = Math.round(
        (aSubs.reduce((sum, s) => sum + Number(s.marksObtained ?? 0), 0) /
          aSubs.length /
          a.totalMarks) *
          100,
      );
      const bucket = subjectBuckets.get(a.subjectName) ?? { ids: [], avgs: [] };
      bucket.ids.push(a.id);
      bucket.avgs.push(avg);
      subjectBuckets.set(a.subjectName, bucket);
    }
    const subjectComparison: PerformanceSubjectComparisonDTO[] = Array.from(
      subjectBuckets.entries(),
    )
      .map(([subjectName, b]) => {
        const avg = Math.round(b.avgs.reduce((x, y) => x + y, 0) / b.avgs.length);
        const delta = b.avgs.length >= 2 ? b.avgs[b.avgs.length - 1]! - b.avgs[0]! : 0;
        return {
          subjectName,
          averagePct: avg,
          deltaLabel: `${delta >= 0 ? "+" : ""}${delta}%`,
          assessmentsCount: b.ids.length,
        };
      })
      .sort((a, b) => b.averagePct - a.averagePct);

    // Search + band filter + sort
    const searchLower = query.search?.trim().toLowerCase() || "";
    const filteredStudents = allStudentRows
      .filter((s) => {
        if (query.band === "above75" && s.averagePct < 75) return false;
        if (query.band === "mid" && (s.averagePct < 60 || s.averagePct >= 75)) return false;
        if (query.band === "below60" && s.averagePct >= 60) return false;
        if (searchLower) {
          return `${s.studentName} ${s.rollNumber} ${s.admissionNumber}`
            .toLowerCase()
            .includes(searchLower);
        }
        return true;
      })
      .sort((a, b) =>
        query.sort === "lowest" ? a.averagePct - b.averagePct : a.rank - b.rank,
      );

    // Dynamic filter options
    const scope = teacherScope!;
    const classMap = new Map<string, { className: string; sectionName: string; label: string }>();
    for (const c of scope.classes) classMap.set(`${c.className}::${c.sectionName}`, c);
    for (const a of rawAssess.assessments) {
      if (!isAdmin && scope.classKeys.size > 0) {
        const exact = `${normalizeClassKey(a.className)}::${a.sectionName.toLowerCase()}`;
        if (!scope.classKeys.has(exact) && !scope.classKeys.has(normalizeClassKey(a.className))) {
          continue;
        }
      }
      const k = `${a.className}::${a.sectionName || "A"}`;
      if (!classMap.has(k)) {
        classMap.set(k, {
          className: a.className,
          sectionName: a.sectionName || "A",
          label: formatClassLabel(a.className, a.sectionName || "A"),
        });
      }
    }
    const subjectsSet = new Set<string>([
      ...scope.subjects,
      ...rawAssess.assessments.map((a) => a.subjectName),
    ]);
    const exportsList = await performanceRepository.listArtifacts(actor.schoolId);

    return {
      canManage: true,
      storage,
      filters: {
        academicYear: query.academicYear || "2026-2027",
        className: query.className || "ALL",
        sectionName: query.sectionName || "ALL",
        subjectName: query.subjectName || "ALL",
        band: query.band,
        sort: query.sort,
        search: query.search ?? "",
        trendRange: query.trendRange,
      },
      filterOptions: {
        academicYears: Array.from(
          new Set([
            ...DEFAULT_ACADEMIC_YEARS,
            ...rawAssess.assessments.map((a) => a.academicYear),
          ]),
        )
          .sort()
          .reverse(),
        classes: Array.from(classMap.values()),
        subjects: Array.from(subjectsSet).filter(Boolean).sort(),
      },
      stats: {
        totalStudents,
        classAverage,
        above75,
        mid60to74,
        below60,
        termGain,
        peakAvg,
        passRate,
      },
      gradeDistribution,
      trend: trendSlice,
      subjectComparison,
      topPerformers: allStudentRows.slice(0, 3),
      students: filteredStudents,
      exports: exportsList,
      myPerformance: null,
    };
  },

  async exportReport(actor: PerformanceActorContext, input: PerformanceAction) {
    if (isStudentOrParentActor(actor.role)) {
      throw new AuthorizationError(
        "Forbidden: Students and parents cannot export class performance reports.",
      );
    }

    const ws = await this.getWorkspace(actor, {
      academicYear: input.academicYear,
      className: input.className,
      sectionName: input.sectionName,
      subjectName: input.subjectName,
      band: input.reportType === "AT_RISK" ? "below60" : "all",
      sort: input.reportType === "AT_RISK" ? "lowest" : "rank",
      trendRange: "term",
    });

    const reportTitle = REPORT_TITLES[input.reportType];
    const classLabel =
      input.className && input.className !== "ALL"
        ? formatClassLabel(input.className, input.sectionName || "A")
        : "All Classes";
    const subjectLabel =
      input.subjectName && input.subjectName !== "ALL" ? input.subjectName : "All Subjects";
    const isPdf = input.format === "PDF";
    const baseName = safePdfFilename(
      `performance-${input.reportType.toLowerCase()}-${classLabel}-${subjectLabel}`,
    );

    const buffer = isPdf
      ? await generatePdfBuffer({
          schoolName: actor.schoolName,
          reportTitle,
          academicYear: ws.filters.academicYear,
          classLabel,
          subjectLabel,
          stats: ws.stats,
          rows: ws.students,
        })
      : generateCsvBuffer(input.reportType, ws.students);

    const fileName = `${baseName}.${isPdf ? "pdf" : "csv"}`;
    const mimeType = isPdf ? "application/pdf" : "text/csv; charset=utf-8";
    const stored = await performanceStorage.saveExportBuffer({
      schoolId: actor.schoolId,
      fileName,
      mimeType,
      buffer,
      format: input.format,
      reportType: input.reportType,
    });

    const artifact = await performanceRepository.createArtifact({
      schoolId: actor.schoolId,
      reportType: input.reportType,
      reportTitle,
      academicYear: ws.filters.academicYear,
      className: input.className || "ALL",
      sectionName: input.sectionName || "ALL",
      subjectName: input.subjectName || "ALL",
      format: input.format,
      fileName: stored.fileName,
      mimeType: stored.mimeType,
      fileSizeBytes: stored.fileSizeBytes,
      rowCount: ws.students.length,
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
      action: "PERFORMANCE_REPORT_EXPORTED",
      entityType: "performance_report_artifacts",
      entityId: artifact.id,
      details: {
        reportType: input.reportType,
        format: input.format,
        storageProvider: stored.storageProvider,
        rowCount: ws.students.length,
      },
    });
    logger.info(
      { schoolId: actor.schoolId, artifactId: artifact.id, provider: stored.storageProvider },
      "Performance report exported",
    );

    return {
      statusCode: 201,
      artifact,
      storageProvider: stored.storageProvider,
    };
  },

  async readExportDownload(params: {
    actor: PerformanceActorContext;
    artifactId: string;
  }): Promise<{ buffer: Buffer; mimeType: string; fileName: string; provider: string }> {
    if (isStudentOrParentActor(params.actor.role)) {
      throw new AuthorizationError(
        "Forbidden: Students and parents cannot download class performance reports.",
      );
    }
    const artifact = await performanceRepository.requireArtifact(
      params.actor.schoolId,
      params.artifactId,
    );
    const read = await performanceStorage.readExportBuffer({
      schoolId: params.actor.schoolId,
      storageKey: artifact.storageKey,
      provider: artifact.storageProvider,
    });
    return {
      buffer: read.buffer,
      mimeType: artifact.mimeType,
      fileName: artifact.fileName,
      provider: read.provider,
    };
  },
};
