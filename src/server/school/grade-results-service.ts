import "server-only";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { AuthorizationError, NotFoundError, ValidationError } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { logAuditEvent } from "@/server/security/audit-logger";
import type { GradeResultsAction, GradeResultsQuery } from "@/modules/grade-results/schemas";
import type {
  GradeResultDistributionRow,
  GradeResultMarksEntryRow,
  GradeResultStudentRow,
  GradeResultSubjectSummary,
  GradeResultsWorkspaceResponse,
} from "@/modules/grade-results/types";
import { examsService } from "@/server/school/exams-service";
import { gradeResultsRepository } from "@/server/school/grade-results-repository";
import { gradeResultsStorage } from "@/server/school/grade-results-storage";
import { safePdfFilename } from "@/server/pdf/core";

export interface GradeResultActorContext {
  userId: string;
  userName: string;
  role: string;
  schoolId: string;
  schoolSlug: string;
  schoolName: string;
}

function isLeadership(role: string): boolean {
  const upper = role.toUpperCase();
  return upper === "SCHOOL_ADMIN" || upper === "PRINCIPAL" || upper === "PLATFORM_SUPER_ADMIN";
}

function isLearner(role: string): boolean {
  const upper = role.toUpperCase();
  return upper === "STUDENT" || upper === "PARENT" || upper === "GUARDIAN";
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? "" : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

function resolveGradeFromScale(
  pct: number,
  bands: Array<{ grade: string; minPercentage: number; maxPercentage: number; isPassing: boolean }>,
  roundingMode: "NONE" | "NEAREST" | "FLOOR" | "CEIL",
): { grade: string; isPassing: boolean } {
  const adjusted =
    roundingMode === "NEAREST"
      ? Math.round(pct)
      : roundingMode === "FLOOR"
        ? Math.floor(pct)
        : roundingMode === "CEIL"
          ? Math.ceil(pct)
          : pct;
  const hit = bands.find((b) => adjusted >= b.minPercentage && adjusted <= b.maxPercentage);
  if (hit) return { grade: hit.grade, isPassing: hit.isPassing };
  const sorted = [...bands].sort((a, b) => b.minPercentage - a.minPercentage);
  for (const b of sorted) {
    if (adjusted >= b.minPercentage) return { grade: b.grade, isPassing: b.isPassing };
  }
  const lowest = sorted[sorted.length - 1];
  return { grade: lowest?.grade ?? "F", isPassing: false };
}

function formatClassLabel(className: string, sectionName: string): string {
  const sec = sectionName || "A";
  return /^class\b/i.test(className) ? `${className} – ${sec}` : `Class ${className} – ${sec}`;
}

async function generateSummaryPdfBuffer(params: {
  schoolName: string;
  examTitle: string;
  academicYear: string;
  classLabel: string;
  stats: { students: number; passed: number; failed: number; classAverage: number; passRate: number };
  results: GradeResultStudentRow[];
}): Promise<Buffer> {
  const pdfDoc = await PDFDocument.create();
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  let page = pdfDoc.addPage([595, 842]);
  let y = 795;

  const drawHeader = () => {
    page.drawRectangle({ x: 36, y: y - 48, width: 523, height: 64, color: rgb(0.28, 0.13, 0.72) });
    page.drawText(`${params.schoolName} — Grade & Result Report`, {
      x: 50,
      y: y - 10,
      size: 15,
      font: bold,
      color: rgb(1, 1, 1),
    });
    page.drawText(`${params.examTitle} | ${params.classLabel} | ${params.academicYear}`, {
      x: 50,
      y: y - 30,
      size: 10,
      font,
      color: rgb(0.92, 0.9, 1),
    });
    y -= 72;
  };

  drawHeader();

  page.drawText(
    `Students: ${params.stats.students}   Passed: ${params.stats.passed}   Failed: ${params.stats.failed}   Class Avg: ${params.stats.classAverage}%   Pass Rate: ${params.stats.passRate}%`,
    { x: 40, y, size: 10.5, font: bold, color: rgb(0.1, 0.1, 0.2) },
  );
  y -= 26;

  page.drawText("Adm / Roll", { x: 40, y, size: 9, font: bold, color: rgb(0.35, 0.35, 0.45) });
  page.drawText("Student Name", { x: 130, y, size: 9, font: bold, color: rgb(0.35, 0.35, 0.45) });
  page.drawText("Marks", { x: 325, y, size: 9, font: bold, color: rgb(0.35, 0.35, 0.45) });
  page.drawText("%", { x: 405, y, size: 9, font: bold, color: rgb(0.35, 0.35, 0.45) });
  page.drawText("Grade", { x: 455, y, size: 9, font: bold, color: rgb(0.35, 0.35, 0.45) });
  page.drawText("Status", { x: 505, y, size: 9, font: bold, color: rgb(0.35, 0.35, 0.45) });
  y -= 8;
  page.drawLine({
    start: { x: 36, y },
    end: { x: 559, y },
    thickness: 0.8,
    color: rgb(0.82, 0.84, 0.9),
  });
  y -= 14;

  for (const r of params.results) {
    if (y < 52) {
      page = pdfDoc.addPage([595, 842]);
      y = 795;
      drawHeader();
    }
    const cleanName = r.studentName.replace(/[^\x20-\x7E]/g, "");
    page.drawText(r.rollNumber || r.admissionNumber.slice(-8), {
      x: 40,
      y,
      size: 9,
      font,
      color: rgb(0.2, 0.2, 0.3),
    });
    page.drawText(cleanName.slice(0, 32), {
      x: 130,
      y,
      size: 9,
      font,
      color: rgb(0.1, 0.1, 0.2),
    });
    page.drawText(`${r.totalObtained} / ${r.totalMax}`, {
      x: 325,
      y,
      size: 9,
      font,
      color: rgb(0.1, 0.1, 0.2),
    });
    page.drawText(`${r.percentage}%`, {
      x: 405,
      y,
      size: 9,
      font,
      color: rgb(0.1, 0.1, 0.2),
    });
    page.drawText(r.grade, {
      x: 455,
      y,
      size: 9,
      font: bold,
      color: r.overallStatus === "PASS" ? rgb(0.04, 0.5, 0.35) : rgb(0.75, 0.15, 0.3),
    });
    page.drawText(r.overallStatus, {
      x: 505,
      y,
      size: 8.5,
      font,
      color: rgb(0.25, 0.25, 0.35),
    });
    y -= 17;
  }

  const bytes = await pdfDoc.save();
  return Buffer.from(bytes);
}

function generateCsvBuffer(results: GradeResultStudentRow[]): Buffer {
  const subjectSet = new Set<string>();
  for (const r of results) {
    for (const s of r.subjects) subjectSet.add(s.subjectName);
  }
  const subjects = Array.from(subjectSet).sort();
  const headers = [
    "Admission No",
    "Roll No",
    "Student Name",
    "Class",
    "Section",
    ...subjects,
    "Total Obtained",
    "Total Max",
    "Percentage",
    "Grade",
    "Rank",
    "Status",
  ];
  const lines = [headers.map(escapeCsvCell).join(",")];
  for (const r of results) {
    const map = new Map(r.subjects.map((s) => [s.subjectName, s]));
    const cells = subjects.map((subj) => {
      const s = map.get(subj);
      if (!s) return "";
      if (s.isAbsent) return "AB";
      return s.marksObtained ?? "";
    });
    lines.push(
      [
        r.admissionNumber,
        r.rollNumber,
        r.studentName,
        r.className,
        r.sectionName,
        ...cells,
        r.totalObtained,
        r.totalMax,
        `${r.percentage}%`,
        r.grade,
        r.classRank ?? "",
        r.overallStatus,
      ]
        .map(escapeCsvCell)
        .join(","),
    );
  }
  // UTF-8 BOM for clean Excel opening
  return Buffer.from(`\uFEFF${lines.join("\r\n")}`, "utf8");
}

export const gradeResultsService = {
  async getWorkspace(
    actor: GradeResultActorContext,
    query: GradeResultsQuery,
  ): Promise<GradeResultsWorkspaceResponse> {
    const canManage = isLeadership(actor.role);
    const learner = isLearner(actor.role);
    const workspace = await examsService.getWorkspace(actor, {
      studentId: query.studentId ?? null,
    });
    const storage = gradeResultsStorage.getStorageInfo();

    const gradingScale = {
      roundingMode: workspace.gradingScale.roundingMode,
      overallPassPercentage: workspace.gradingScale.overallPassPercentage,
      bands: workspace.gradingScale.bands,
      updatedAt: workspace.gradingScale.updatedAt,
      updatedByName: workspace.gradingScale.updatedByName,
    };

    // For Students / Parents: STRICTLY return only published exam results (zero draft leakage)
    if (learner) {
      const publishedExams = workspace.exams.filter((e) => e.status === "PUBLISHED");
      const studentResults = publishedExams.flatMap((ex) => {
        const calc = workspace.calculatedResultsByExam[ex.id] ?? [];
        return calc.map((r) => ({
          examId: ex.id,
          examTitle: ex.title,
          academicYear: ex.academicYear,
          term: ex.term,
          publishedAt: ex.publishedAt,
          result: {
            studentId: r.studentId,
            studentName: r.studentName,
            admissionNumber: r.admissionNumber,
            rollNumber: r.admissionNumber.slice(-4),
            className: r.className,
            sectionName: r.sectionName,
            totalObtained: r.totalObtainedMarks,
            totalMax: r.totalMaxMarks,
            percentage: r.percentage,
            grade: r.grade,
            gradePoint: r.gradePoint,
            overallStatus: r.overallStatus,
            classRank: r.classRank,
            subjects: r.subjects.map((s) => ({
              paperId: s.paperId,
              subjectName: s.subjectName,
              maxMarks: s.maxMarks,
              passingMarks: s.passingMarks,
              marksObtained: s.marksObtained,
              isAbsent: s.isAbsent,
              percentage: s.percentage,
              grade: s.grade,
              status: s.status,
            })),
          },
        }));
      });

      return {
        canManageGrading: false,
        canPublishResults: false,
        storage,
        filters: {
          academicYear: query.academicYear || workspace.currentAcademicYear,
          className: "ALL",
          sectionName: "ALL",
          examId: publishedExams[0]?.id ?? "",
          subjectName: "",
          search: query.search ?? "",
        },
        filterOptions: {
          academicYears: Array.from(
            new Set([workspace.currentAcademicYear, ...publishedExams.map((e) => e.academicYear)]),
          ),
          classes: [],
          exams: publishedExams.map((e) => ({
            id: e.id,
            title: e.title,
            academicYear: e.academicYear,
            status: e.status,
          })),
          subjects: [],
        },
        selectedExam: publishedExams[0]
          ? {
              id: publishedExams[0].id,
              title: publishedExams[0].title,
              academicYear: publishedExams[0].academicYear,
              term: publishedExams[0].term,
              status: publishedExams[0].status,
              publishedAt: publishedExams[0].publishedAt,
            }
          : null,
        stats: { students: 0, passed: 0, failed: 0, classAverage: 0, passRate: 0 },
        gradeDistribution: [],
        subjects: [],
        gradingScale,
        marksMatrix: [],
        results: [],
        exports: [],
        studentResults,
      };
    }

    const academicYears = Array.from(
      new Set([workspace.currentAcademicYear, ...workspace.exams.map((e) => e.academicYear)]),
    ).filter(Boolean);
    const activeYear = query.academicYear?.trim() || workspace.currentAcademicYear;

    const yearExams = workspace.exams.filter(
      (e) => !activeYear || e.academicYear === activeYear || workspace.exams.length === 1,
    );
    const selectedExam =
      (query.examId ? workspace.exams.find((e) => e.id === query.examId) : null) ??
      yearExams[0] ??
      workspace.exams[0] ??
      null;

    // Class-section filter options from workspace classes + students
    const classMap = new Map<string, { className: string; sectionName: string; label: string }>();
    for (const c of workspace.classes) {
      for (const sec of c.sections.length > 0 ? c.sections : ["A"]) {
        const key = `${c.className}::${sec}`;
        if (!classMap.has(key)) {
          classMap.set(key, {
            className: c.className,
            sectionName: sec,
            label: formatClassLabel(c.className, sec),
          });
        }
      }
    }
    const classOptions = Array.from(classMap.values());
    const activeClass = query.className && query.className !== "ALL" ? query.className : "ALL";
    const activeSection = query.sectionName && query.sectionName !== "ALL" ? query.sectionName : "ALL";

    const rawCalc = selectedExam ? workspace.calculatedResultsByExam[selectedExam.id] ?? [] : [];
    const scopedCalc = rawCalc.filter((r) => {
      if (activeClass !== "ALL" && r.className !== activeClass) return false;
      if (activeSection !== "ALL" && r.sectionName !== activeSection) return false;
      return true;
    });

    const allPapers = selectedExam
      ? workspace.papers.filter((p) => {
          if (p.examId !== selectedExam.id) return false;
          if (activeClass !== "ALL" && p.className !== activeClass) return false;
          if (activeSection !== "ALL" && p.sectionName !== "ALL" && p.sectionName !== activeSection) {
            return false;
          }
          return true;
        })
      : [];

    // Summary stats & Grade Distribution
    const evaluated = scopedCalc.filter((r) => r.evaluatedCount > 0);
    const passed = evaluated.filter((r) => r.overallStatus === "PASS").length;
    const failed = evaluated.filter((r) => r.overallStatus === "FAIL").length;
    const classAverage =
      evaluated.length > 0
        ? Math.round(evaluated.reduce((sum, r) => sum + r.percentage, 0) / evaluated.length)
        : 0;
    const passRate = evaluated.length > 0 ? Math.round((passed / evaluated.length) * 100) : 0;

    const gradeDistribution: GradeResultDistributionRow[] = gradingScale.bands.map((band) => ({
      grade: band.grade,
      rangeLabel: `(${band.minPercentage} – ${band.maxPercentage})`,
      count: evaluated.filter((r) => r.grade === band.grade).length,
      isPassing: band.isPassing,
    }));

    // Subject-wise summary
    const subjects: GradeResultSubjectSummary[] = allPapers.map((paper) => {
      const marks = workspace.marks.filter(
        (m) =>
          m.paperId === paper.id &&
          !m.isAbsent &&
          m.marksObtained !== null &&
          (activeClass === "ALL" || m.className === activeClass) &&
          (activeSection === "ALL" || m.sectionName === activeSection),
      );
      const values = marks.map((m) => Number(m.marksObtained ?? 0));
      const avgPct =
        values.length > 0 && paper.maxMarks > 0
          ? Math.round((values.reduce((a, b) => a + b, 0) / values.length / paper.maxMarks) * 100)
          : 0;
      const g = resolveGradeFromScale(avgPct, gradingScale.bands, gradingScale.roundingMode);
      return {
        paperId: paper.id,
        subjectName: paper.subjectName,
        maxMarks: paper.maxMarks,
        passingMarks: paper.passingMarks,
        averagePct: avgPct,
        highestMarks: values.length > 0 ? Math.max(...values) : 0,
        lowestMarks: values.length > 0 ? Math.min(...values) : 0,
        evaluatedCount: values.length,
        grade: values.length > 0 ? g.grade : "—",
      };
    });

    // Marks Entry matrix for active subject paper
    const activePaper =
      (query.paperId ? allPapers.find((p) => p.id === query.paperId) : null) ??
      (query.subjectName
        ? allPapers.find((p) => p.subjectName.toLowerCase() === query.subjectName!.toLowerCase())
        : null) ??
      allPapers[0] ??
      null;

    const marksMatrix: GradeResultMarksEntryRow[] = [];
    if (activePaper) {
      const targetStudents = workspace.students.filter((st) => {
        if (activePaper.className && st.className !== activePaper.className) return false;
        if (
          activePaper.sectionName &&
          activePaper.sectionName !== "ALL" &&
          st.sectionName !== activePaper.sectionName
        ) {
          return false;
        }
        return true;
      });
      const existingByStudent = new Map(
        workspace.marks
          .filter((m) => m.paperId === activePaper.id)
          .map((m) => [m.studentId, m]),
      );
      for (const st of targetStudents) {
        const entry = existingByStudent.get(st.id);
        const val = entry?.marksObtained ?? null;
        const pct = val !== null && activePaper.maxMarks > 0 ? (val / activePaper.maxMarks) * 100 : 0;
        const g =
          val !== null && !entry?.isAbsent
            ? resolveGradeFromScale(pct, gradingScale.bands, gradingScale.roundingMode)
            : { grade: entry?.isAbsent ? "AB" : "—", isPassing: false };
        marksMatrix.push({
          studentId: st.id,
          studentName: st.studentName,
          admissionNumber: st.admissionNumber,
          rollNumber: st.admissionNumber.slice(-4),
          paperId: activePaper.id,
          subjectName: activePaper.subjectName,
          maxMarks: activePaper.maxMarks,
          passingMarks: activePaper.passingMarks,
          marksObtained: val,
          isAbsent: Boolean(entry?.isAbsent),
          grade: g.grade,
          passed: val !== null && !entry?.isAbsent && val >= activePaper.passingMarks,
          remarks: entry?.remarks ?? null,
        });
      }
    }

    // Student results list (filtered by search)
    const searchLower = query.search?.trim().toLowerCase() || "";
    const results: GradeResultStudentRow[] = scopedCalc
      .filter((r) => {
        if (!searchLower) return true;
        return `${r.studentName} ${r.admissionNumber}`.toLowerCase().includes(searchLower);
      })
      .map((r) => ({
        studentId: r.studentId,
        studentName: r.studentName,
        admissionNumber: r.admissionNumber,
        rollNumber: r.admissionNumber.slice(-4),
        className: r.className,
        sectionName: r.sectionName,
        totalObtained: r.totalObtainedMarks,
        totalMax: r.totalMaxMarks,
        percentage: r.percentage,
        grade: r.grade,
        gradePoint: r.gradePoint,
        overallStatus: r.overallStatus,
        classRank: r.classRank,
        subjects: r.subjects.map((s) => ({
          paperId: s.paperId,
          subjectName: s.subjectName,
          maxMarks: s.maxMarks,
          passingMarks: s.passingMarks,
          marksObtained: s.marksObtained,
          isAbsent: s.isAbsent,
          percentage: s.percentage,
          grade: s.grade,
          status: s.status,
        })),
      }));

    const exportsList = await gradeResultsRepository.listArtifacts(
      actor.schoolId,
      selectedExam?.id,
    );

    return {
      canManageGrading: canManage,
      canPublishResults: canManage,
      storage,
      filters: {
        academicYear: activeYear,
        className: activeClass,
        sectionName: activeSection,
        examId: selectedExam?.id ?? "",
        subjectName: activePaper?.subjectName ?? "",
        search: query.search ?? "",
      },
      filterOptions: {
        academicYears,
        classes: classOptions,
        exams: yearExams.map((e) => ({
          id: e.id,
          title: e.title,
          academicYear: e.academicYear,
          status: e.status,
        })),
        subjects: allPapers.map((p) => ({
          paperId: p.id,
          subjectName: p.subjectName,
          maxMarks: p.maxMarks,
          passingMarks: p.passingMarks,
        })),
      },
      selectedExam: selectedExam
        ? {
            id: selectedExam.id,
            title: selectedExam.title,
            academicYear: selectedExam.academicYear,
            term: selectedExam.term,
            status: selectedExam.status,
            publishedAt: selectedExam.publishedAt,
          }
        : null,
      stats: {
        students: scopedCalc.length,
        passed,
        failed,
        classAverage,
        passRate,
      },
      gradeDistribution,
      subjects,
      gradingScale,
      marksMatrix,
      results,
      exports: exportsList,
      studentResults: [],
    };
  },

  async applyAction(actor: GradeResultActorContext, input: GradeResultsAction) {
    if (isLearner(actor.role)) {
      throw new AuthorizationError("Forbidden: Students and parents cannot modify grades or results.");
    }

    if (input.action === "UPDATE_GRADING_SCALE") {
      if (!isLeadership(actor.role)) {
        throw new AuthorizationError(
          "Forbidden: Only School Admins or Principals can update grading rules.",
        );
      }
      if (input.bands.length < 2) {
        throw new ValidationError("Provide at least 2 grade bands.");
      }
      const res = await examsService.applyAction(actor, {
        action: "UPDATE_GRADING_SCALE",
        roundingMode: input.roundingMode,
        overallPassPercentage: input.overallPassPercentage,
        bands: input.bands,
      });
      return { statusCode: 200, ...res };
    }

    if (input.action === "SAVE_MARKS") {
      const res = await examsService.applyAction(actor, {
        action: "SAVE_SUBJECT_MARKS",
        examId: input.examId,
        paperId: input.paperId,
        reason: input.reason ?? "Marks entry via Grade & Result",
        entries: input.entries,
      });
      return { statusCode: 200, ...res };
    }

    if (input.action === "PUBLISH_RESULTS") {
      if (!isLeadership(actor.role)) {
        throw new AuthorizationError(
          "Forbidden: Only School Admins or Principals can publish exam results.",
        );
      }
      const res = await examsService.applyAction(actor, {
        action: "PUBLISH_EXAM",
        examId: input.examId,
      });
      return { statusCode: 200, ...res };
    }

    // EXPORT_REPORT: generates PDF or CSV & persists snapshot in ImageKit today / R2 ready
    const ws = await this.getWorkspace(actor, {
      examId: input.examId,
      className: input.className,
      sectionName: input.sectionName,
    });
    if (!ws.selectedExam) {
      throw new NotFoundError("Examination not found.");
    }

    const classLabel =
      input.className && input.className !== "ALL"
        ? formatClassLabel(input.className, input.sectionName || "A")
        : "All Classes";
    const baseName = safePdfFilename(`grade-result-${ws.selectedExam.title}-${classLabel}`);
    const isPdf = input.format === "PDF";
    const buffer = isPdf
      ? await generateSummaryPdfBuffer({
          schoolName: actor.schoolName,
          examTitle: ws.selectedExam.title,
          academicYear: ws.selectedExam.academicYear,
          classLabel,
          stats: ws.stats,
          results: ws.results,
        })
      : generateCsvBuffer(ws.results);

    const fileName = `${baseName}.${isPdf ? "pdf" : "csv"}`;
    const mimeType = isPdf ? "application/pdf" : "text/csv; charset=utf-8";
    const stored = await gradeResultsStorage.saveExportBuffer({
      schoolId: actor.schoolId,
      fileName,
      mimeType,
      buffer,
      format: input.format,
    });

    const artifact = await gradeResultsRepository.createArtifact({
      schoolId: actor.schoolId,
      examId: ws.selectedExam.id,
      examTitle: ws.selectedExam.title,
      academicYear: ws.selectedExam.academicYear,
      className: input.className || "ALL",
      sectionName: input.sectionName || "ALL",
      format: input.format,
      fileName: stored.fileName,
      mimeType: stored.mimeType,
      fileSizeBytes: stored.fileSizeBytes,
      rowCount: ws.results.length,
      passRatePct: ws.stats.passRate,
      classAvgPct: ws.stats.classAverage,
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
      action: "GRADE_RESULT_REPORT_EXPORTED",
      entityType: "result_export_artifacts",
      entityId: artifact.id,
      details: {
        examId: ws.selectedExam.id,
        format: input.format,
        storageProvider: stored.storageProvider,
        rowCount: ws.results.length,
      },
    });
    logger.info(
      { schoolId: actor.schoolId, artifactId: artifact.id, provider: stored.storageProvider },
      "Grade & result export stored",
    );

    return {
      statusCode: 201,
      artifact,
      storageProvider: stored.storageProvider,
    };
  },

  async readExportDownload(params: {
    actor: GradeResultActorContext;
    artifactId?: string;
    examId?: string;
    className?: string;
    sectionName?: string;
    format?: "PDF" | "CSV";
  }): Promise<{ buffer: Buffer; mimeType: string; fileName: string; provider: string }> {
    if (isLearner(params.actor.role)) {
      throw new AuthorizationError("Forbidden: Students and parents cannot download class result sheets.");
    }
    if (params.artifactId) {
      const artifact = await gradeResultsRepository.requireArtifact(
        params.actor.schoolId,
        params.artifactId,
      );
      const read = await gradeResultsStorage.readExportBuffer({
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
    }

    // On-demand fallback download (also stores artifact on ImageKit/R2)
    const exp = await this.applyAction(params.actor, {
      action: "EXPORT_REPORT",
      examId: params.examId || "",
      className: params.className,
      sectionName: params.sectionName,
      format: params.format ?? "CSV",
    });
    const artifact = (exp as { artifact: { id: string; storageKey: string; storageProvider: string; mimeType: string; fileName: string } }).artifact;
    const read = await gradeResultsStorage.readExportBuffer({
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
