import "server-only";
import { portalService, type PortalActorContext } from "@/server/school/portal-service";
import { portalCoreStore } from "@/server/school/portal-core-store";
import { examsRepository } from "@/server/school/exams-repository";
import {
  buildExamSubmissionKey,
  examSubmissionsRepository,
} from "@/server/school/exam-submissions-repository";
import { examSubmissionsService } from "@/server/school/exam-submissions-service";
import { examEvaluationRepository } from "@/server/school/exam-evaluation-repository";
import { logAuditEvent } from "@/server/security/audit-logger";
import { logger } from "@/lib/logger";
import { NotFoundError, ValidationError } from "@/lib/errors";
import type { ExamSubmissionSource } from "@/modules/exam-submissions/types";
import type {
  EvaluationExportFormat,
  EvaluationGradeBucket,
  EvaluationOverviewStats,
  EvaluationQuestionDetail,
  EvaluationSortBy,
  EvaluationWorkspaceResponse,
  StudentEvaluationResult,
  StudentEvaluationRow,
  StudentEvaluationStatus,
} from "@/modules/exam-evaluation/types";

const OBJECTIVE_TYPES = new Set(["MCQ", "TRUE_FALSE", "FILL_BLANK", "NUMERICAL"]);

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

function computeLetterGrade(pct: number): "A+" | "A" | "B" | "C" | "D" {
  if (pct >= 90) return "A+";
  if (pct >= 80) return "A";
  if (pct >= 60) return "B";
  if (pct >= 40) return "C";
  return "D";
}

function computeGradeBuckets(
  evaluatedRows: StudentEvaluationRow[],
  totalMarks: number,
): EvaluationGradeBucket[] {
  const defs: Array<{
    grade: "A+" | "A" | "B" | "C" | "D";
    minPct: number;
    maxPct: number;
    color: string;
  }> = [
    { grade: "A+", minPct: 90, maxPct: 100, color: "#0B825B" },
    { grade: "A", minPct: 80, maxPct: 89, color: "#2878F0" },
    { grade: "B", minPct: 60, maxPct: 79, color: "#7028E4" },
    { grade: "C", minPct: 40, maxPct: 59, color: "#F59E0B" },
    { grade: "D", minPct: 0, maxPct: 39, color: "#EC4899" },
  ];

  const totalEval = evaluatedRows.length;
  return defs.map((d) => {
    const minScore = Math.round((d.minPct / 100) * totalMarks);
    const maxScore = Math.round((d.maxPct / 100) * totalMarks);
    const count = evaluatedRows.filter((r) => r.grade === d.grade).length;
    const pct = totalEval > 0 ? Math.round((count / totalEval) * 100) : 0;
    const rangeLabel =
      d.grade === "A+"
        ? `≥${minScore}`
        : d.grade === "D"
          ? `<${Math.round((40 / 100) * totalMarks)}`
          : `${minScore}–${maxScore}`;
    return {
      grade: d.grade,
      rangeLabel,
      minScore,
      maxScore,
      count,
      pct,
      color: d.color,
    };
  });
}

export const examEvaluationService = {
  async getWorkspace(
    actor: PortalActorContext,
    query: {
      examId?: string;
      examSource?: ExamSubmissionSource;
      search?: string;
      status?: "all" | StudentEvaluationStatus;
      result?: "all" | "PASSED" | "FAILED";
      className?: string;
      sectionName?: string;
      sortBy?: EvaluationSortBy;
      page?: number;
      pageSize?: number;
    },
  ): Promise<EvaluationWorkspaceResponse> {
    const subWs = await examSubmissionsService.getWorkspace(actor, {
      examId: query.examId,
      examSource: query.examSource,
      page: 1,
      pageSize: 100,
    });

    if (!subWs.selectedExam) {
      return {
        selectedExam: null,
        availableExams: [],
        overview: {
          totalStudents: 0,
          evaluatedCount: 0,
          pendingCount: 0,
          notAttemptedCount: 0,
          evaluatedPct: 0,
          pendingPct: 0,
          notAttemptedPct: 0,
          awardedMarksSum: 0,
          possibleMarksSum: 0,
          passedCount: 0,
          failedCount: 0,
          passedPct: 0,
          failedPct: 0,
          highestMarks: 0,
          lowestMarks: 0,
          averageMarks: 0,
          passPercentage: 0,
        },
        gradeBuckets: computeGradeBuckets([], 50),
        resultsPublished: false,
        rows: [],
        totalFiltered: 0,
        page: 1,
        pageSize: query.pageSize ?? 10,
        totalPages: 1,
      };
    }

    const selectedExam = subWs.selectedExam;
    const examKey = buildExamSubmissionKey(selectedExam.source, selectedExam.id);
    const [portal, storedEvaluations] = await Promise.all([
      portalService.getTeacherPortalData(actor),
      examEvaluationRepository.listByExam({ schoolId: actor.schoolId, examKey }),
    ]);

    const evalByStudent = new Map(storedEvaluations.map((e) => [e.studentId, e]));
    const mockExam =
      selectedExam.source === "mock"
        ? (portal.mockExams ?? []).find((m) => m.id === selectedExam.id) ?? null
        : null;

    const resultsPublished =
      selectedExam.source === "mock"
        ? Boolean(mockExam?.showResultsToStudents && mockExam?.status === "COMPLETED")
        : selectedExam.status === "PUBLISHED" || selectedExam.status === "COMPLETED";

    const examQuestions = mockExam?.questions ?? [];

    const allRows: StudentEvaluationRow[] = subWs.rows.map((subRow) => {
      const storedEval = evalByStudent.get(subRow.studentId);
      const ansByQId = new Map(subRow.answers.map((a) => [a.questionId, a]));

      let questions: EvaluationQuestionDetail[];
      if (examQuestions.length > 0) {
        questions = examQuestions.map((q) => {
          const studentAns = ansByQId.get(q.id);
          const isObj = OBJECTIVE_TYPES.has(q.questionType);
          const responseText =
            subRow.status === "NOT_ATTEMPTED"
              ? ""
              : studentAns?.responseText ?? "";
          let defaultAwarded = 0;
          if (storedEval && typeof storedEval.questionMarks[q.id] === "number") {
            defaultAwarded = storedEval.questionMarks[q.id]!;
          } else if (typeof studentAns?.obtainedMarks === "number") {
            defaultAwarded = studentAns.obtainedMarks;
          } else if (
            isObj &&
            q.correctAnswer &&
            responseText.trim().toLowerCase() === q.correctAnswer.trim().toLowerCase()
          ) {
            defaultAwarded = q.marks;
          }
          return {
            questionId: q.id,
            prompt: q.prompt,
            questionType: q.questionType,
            isObjective: isObj,
            maxMarks: q.marks,
            awardedMarks: Math.min(q.marks, Math.max(0, defaultAwarded)),
            studentResponse: responseText,
            answerKey: q.correctAnswer ?? null,
          };
        });
      } else {
        questions = [
          {
            questionId: "overall",
            prompt: `${selectedExam.title} — Overall Assessment`,
            questionType: "OVERALL",
            isObjective: false,
            maxMarks: selectedExam.totalMarks,
            awardedMarks:
              storedEval?.totalMarksObtained ?? subRow.marksObtained ?? 0,
            studentResponse:
              subRow.status === "SUBMITTED"
                ? "Answer sheet submitted"
                : subRow.status === "PENDING"
                  ? "Awaiting submission / marks entry"
                  : "Not attempted",
            answerKey: null,
          },
        ];
      }

      let evalStatus: StudentEvaluationStatus = "PENDING";
      let marksObtained: number | null = null;
      const isDraft = Boolean(storedEval?.isDraft);
      const reviewed = Boolean(storedEval?.reviewed);

      if (subRow.status === "NOT_ATTEMPTED" && !storedEval) {
        evalStatus = "NOT_ATTEMPTED";
      } else if (storedEval && !storedEval.isDraft) {
        evalStatus = "EVALUATED";
        marksObtained = storedEval.totalMarksObtained;
      } else if (subRow.marksObtained !== null) {
        evalStatus = "EVALUATED";
        marksObtained = subRow.marksObtained;
      } else if (subRow.status === "NOT_ATTEMPTED") {
        evalStatus = "NOT_ATTEMPTED";
      }

      const pct =
        marksObtained !== null && selectedExam.totalMarks > 0
          ? Math.round((marksObtained / selectedExam.totalMarks) * 100)
          : null;
      const grade = pct !== null ? computeLetterGrade(pct) : null;

      let result: StudentEvaluationResult = "PENDING";
      if (evalStatus === "NOT_ATTEMPTED") {
        result = "NOT_ATTEMPTED";
      } else if (marksObtained !== null) {
        result = marksObtained >= selectedExam.passingMarks ? "PASSED" : "FAILED";
      }

      return {
        id: subRow.id,
        examId: selectedExam.id,
        examSource: selectedExam.source,
        studentId: subRow.studentId,
        admissionNumber: subRow.admissionNumber,
        studentName: subRow.studentName,
        rollNumber: subRow.rollNumber,
        className: subRow.className,
        sectionName: subRow.sectionName,
        status: evalStatus,
        isDraft,
        reviewed,
        marksObtained,
        totalMarks: selectedExam.totalMarks,
        percentage: pct,
        grade,
        result,
        submittedLabel: subRow.submittedLabel,
        evaluatedAt: storedEval?.evaluatedAt ?? null,
        teacherFeedback: storedEval?.teacherFeedback ?? subRow.teacherFeedback ?? "",
        questions,
      };
    });

    const totalStudents = allRows.length;
    const evaluatedRows = allRows.filter((r) => r.status === "EVALUATED");
    const evaluatedCount = evaluatedRows.length;
    const pendingCount = allRows.filter((r) => r.status === "PENDING").length;
    const notAttemptedCount = allRows.filter((r) => r.status === "NOT_ATTEMPTED").length;

    const evaluatedPct =
      totalStudents > 0 ? Math.round((evaluatedCount / totalStudents) * 100) : 0;
    const pendingPct =
      totalStudents > 0 ? Math.round((pendingCount / totalStudents) * 100) : 0;
    const notAttemptedPct =
      totalStudents > 0 ? Math.max(0, 100 - evaluatedPct - pendingPct) : 0;

    const scores = evaluatedRows
      .map((r) => r.marksObtained)
      .filter((m): m is number => m !== null);
    const awardedMarksSum = scores.reduce((a, b) => a + b, 0);
    const possibleMarksSum = evaluatedCount * selectedExam.totalMarks;
    const highestMarks = scores.length > 0 ? Math.max(...scores) : 0;
    const lowestMarks = scores.length > 0 ? Math.min(...scores) : 0;
    const averageMarks =
      scores.length > 0 ? Number((awardedMarksSum / scores.length).toFixed(1)) : 0;

    const passedCount = evaluatedRows.filter((r) => r.result === "PASSED").length;
    const failedCount = evaluatedRows.filter((r) => r.result === "FAILED").length;
    const passedPct =
      totalStudents > 0 ? Math.round((passedCount / totalStudents) * 100) : 0;
    const failedPct =
      totalStudents > 0 ? Math.round((failedCount / totalStudents) * 100) : 0;
    const passPercentage =
      evaluatedCount > 0 ? Math.round((passedCount / evaluatedCount) * 100) : 0;

    const overview: EvaluationOverviewStats = {
      totalStudents,
      evaluatedCount,
      pendingCount,
      notAttemptedCount,
      evaluatedPct,
      pendingPct,
      notAttemptedPct,
      awardedMarksSum,
      possibleMarksSum,
      passedCount,
      failedCount,
      passedPct,
      failedPct,
      highestMarks,
      lowestMarks,
      averageMarks,
      passPercentage,
    };

    const gradeBuckets = computeGradeBuckets(evaluatedRows, selectedExam.totalMarks);

    const searchQ = query.search?.trim().toLowerCase() ?? "";
    const statusFilter = query.status ?? "all";
    const resultFilter = query.result ?? "all";
    const classFilter = query.className?.trim().toLowerCase();
    const sectionFilter = query.sectionName?.trim().toLowerCase();

    const filtered = allRows.filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (resultFilter !== "all" && r.result !== resultFilter) return false;
      if (classFilter && classFilter !== "all" && r.className.toLowerCase() !== classFilter) {
        return false;
      }
      if (
        sectionFilter &&
        sectionFilter !== "all" &&
        r.sectionName.toLowerCase() !== sectionFilter
      ) {
        return false;
      }
      if (searchQ) {
        const hay = `${r.studentName} ${r.rollNumber} ${r.admissionNumber}`.toLowerCase();
        if (!hay.includes(searchQ)) return false;
      }
      return true;
    });

    const sortBy = query.sortBy ?? "roll";
    filtered.sort((a, b) => {
      if (sortBy === "name") return a.studentName.localeCompare(b.studentName);
      if (sortBy === "status") return a.status.localeCompare(b.status);
      if (sortBy === "marks") return (b.marksObtained ?? -1) - (a.marksObtained ?? -1);
      return a.rollNumber.localeCompare(b.rollNumber, undefined, { numeric: true });
    });

    const pageSize = Math.min(100, Math.max(1, query.pageSize ?? 10));
    const totalFiltered = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalFiltered / pageSize));
    const page = Math.min(totalPages, Math.max(1, query.page ?? 1));
    const start = (page - 1) * pageSize;

    logger.info(
      {
        schoolId: actor.schoolId,
        examId: selectedExam.id,
        totalStudents,
        evaluatedCount,
      },
      "Exam evaluation workspace loaded",
    );

    return {
      selectedExam,
      availableExams: subWs.availableExams,
      overview,
      gradeBuckets,
      resultsPublished,
      rows: filtered.slice(start, start + pageSize),
      totalFiltered,
      page,
      pageSize,
      totalPages,
    };
  },

  async saveEvaluation(
    actor: PortalActorContext,
    input: {
      examId: string;
      examSource: ExamSubmissionSource;
      studentId: string;
      questionMarks: Record<string, number>;
      totalMarksObtained?: number;
      isAbsent?: boolean;
      teacherFeedback: string;
      isDraft: boolean;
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

    const studentRow = ws.rows.find((r) => r.studentId === input.studentId);
    if (!studentRow) {
      throw new ValidationError("Student is not part of this exam's roster.");
    }

    const qSum = Object.values(input.questionMarks).reduce((acc, val) => acc + val, 0);
    const computedTotal = Math.min(
      ws.selectedExam.totalMarks,
      Math.max(0, input.totalMarksObtained ?? qSum),
    );

    const examKey = buildExamSubmissionKey(ws.selectedExam.source, ws.selectedExam.id);
    const saved = await examEvaluationRepository.upsertEvaluation({
      schoolId: actor.schoolId,
      examKey,
      examId: ws.selectedExam.id,
      examSource: ws.selectedExam.source,
      studentId: input.studentId,
      questionMarks: input.questionMarks,
      totalMarksObtained: input.isAbsent ? 0 : computedTotal,
      isDraft: input.isDraft,
      reviewed: !input.isDraft,
      teacherFeedback: input.teacherFeedback,
      evaluatedByName: actor.userName,
    });

    if (!input.isDraft) {
      // Sync marks to Mock Exam or Official Exam repository
      if (ws.selectedExam.source === "mock") {
        await portalService.saveTeacherMockExamMarks(actor, {
          mockExamId: ws.selectedExam.id,
          entries: [
            {
              studentId: input.studentId,
              marksObtained: input.isAbsent ? null : computedTotal,
              isAbsent: Boolean(input.isAbsent),
              remarks: input.teacherFeedback || null,
            },
          ],
        });
      } else if (ws.selectedExam.paperId) {
        await portalService.saveTeacherExamMarks(actor, {
          examId: ws.selectedExam.examId,
          paperId: ws.selectedExam.paperId,
          reason: input.teacherFeedback || "Evaluated in Evaluation workspace",
          entries: [
            {
              studentId: input.studentId,
              marksObtained: input.isAbsent ? null : computedTotal,
              isAbsent: Boolean(input.isAbsent),
              remarks: input.teacherFeedback || null,
            },
          ],
        });
      }

      // Sync submission record if needed
      await examSubmissionsRepository.upsertSubmission({
        schoolId: actor.schoolId,
        examKey,
        examId: ws.selectedExam.id,
        examSource: ws.selectedExam.source,
        studentId: input.studentId,
        status: input.isAbsent ? "NOT_ATTEMPTED" : "SUBMITTED",
        teacherFeedback: input.teacherFeedback || null,
      });
    }

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: input.isDraft ? "EXAM_EVALUATION_DRAFT_SAVED" : "EXAM_EVALUATION_SUBMITTED",
      entityType: "exam_evaluation",
      entityId: saved.id,
      details: {
        examId: ws.selectedExam.id,
        studentId: input.studentId,
        totalMarksObtained: saved.totalMarksObtained,
      },
    });

    return { evaluation: saved };
  },

  async bulkMarkReviewed(
    actor: PortalActorContext,
    input: {
      examId: string;
      examSource: ExamSubmissionSource;
      studentIds: string[];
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

    const rosterIds = new Set(ws.rows.map((r) => r.studentId));
    const validIds = input.studentIds.filter((id) => rosterIds.has(id));
    if (validIds.length === 0) {
      throw new ValidationError("No valid students from the exam roster were selected.");
    }

    const examKey = buildExamSubmissionKey(ws.selectedExam.source, ws.selectedExam.id);
    const updatedCount = await examEvaluationRepository.bulkMarkReviewed({
      schoolId: actor.schoolId,
      examKey,
      examId: ws.selectedExam.id,
      examSource: ws.selectedExam.source,
      studentIds: validIds,
      evaluatedByName: actor.userName,
    });

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "EXAM_EVALUATION_BULK_REVIEWED",
      entityType: "exam_evaluation",
      entityId: ws.selectedExam.id,
      details: { updatedCount },
    });

    return { updatedCount };
  },

  async publishResults(
    actor: PortalActorContext,
    input: {
      examId: string;
      examSource: ExamSubmissionSource;
      allowWithPending?: boolean;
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

    if (ws.overview.pendingCount > 0 && !input.allowWithPending) {
      throw new ValidationError(
        `${ws.overview.pendingCount} pending evaluation(s) remain. Complete all pending evaluations before publishing final results.`,
      );
    }

    const nowIso = new Date().toISOString();
    if (ws.selectedExam.source === "mock") {
      const existing = await portalCoreStore.findMockExamById({
        schoolId: actor.schoolId,
        mockExamId: ws.selectedExam.id,
      });
      if (!existing) throw new NotFoundError("Mock Exam");

      await portalCoreStore.saveMockExam({
        id: existing.id,
        schoolId: actor.schoolId,
        teacherId: existing.teacherId,
        teacherName: existing.teacherName,
        title: existing.title,
        examType: existing.examType,
        academicSession: existing.academicSession,
        className: existing.className,
        sectionName: existing.sectionName,
        subjectName: existing.subjectName,
        scheduledDate: existing.scheduledDate,
        startTime: existing.startTime,
        endTime: existing.endTime,
        venue: existing.venue,
        durationMinutes: existing.durationMinutes,
        examMode: existing.examMode,
        totalMarks: existing.totalMarks,
        passingMarks: existing.passingMarks,
        gradingSystem: existing.gradingSystem,
        shuffleQuestions: existing.shuffleQuestions,
        showResultsToStudents: true,
        addToExamSchedule: existing.addToExamSchedule,
        showInstructionsBeforeStart: existing.showInstructionsBeforeStart,
        allowAttachments: existing.allowAttachments,
        preventSwitching: existing.preventSwitching,
        instructionDisplayTime: existing.instructionDisplayTime,
        examLanguage: existing.examLanguage,
        additionalGuidelines: existing.additionalGuidelines,
        instructions: existing.instructions,
        status: "COMPLETED",
        questions: existing.questions,
      });
    } else {
      await examsRepository.saveState(actor.schoolId, (state) => ({
        ...state,
        exams: state.exams.map((ex) =>
          ex.id === ws.selectedExam!.examId
            ? {
                ...ex,
                status: "PUBLISHED",
                publishedAt: nowIso,
                publishedByName: actor.userName,
                updatedAt: nowIso,
              }
            : ex,
        ),
      }));
      if (ws.selectedExam.paperId) {
        await portalCoreStore.upsertExamScheduleMeta({
          schoolId: actor.schoolId,
          records: [
            {
              paperId: ws.selectedExam.paperId,
              examId: ws.selectedExam.examId,
              paperStatus: "COMPLETED",
              examTypeLabel: ws.selectedExam.examType,
            },
          ],
        });
      }
    }

    await logAuditEvent({
      schoolId: actor.schoolId,
      actorId: actor.userId,
      action: "EXAM_EVALUATION_RESULTS_PUBLISHED",
      entityType: "exam_evaluation",
      entityId: ws.selectedExam.id,
      details: {
        examTitle: ws.selectedExam.title,
        evaluatedCount: ws.overview.evaluatedCount,
        passedCount: ws.overview.passedCount,
      },
    });

    return { published: true, publishedAt: nowIso };
  },

  async buildExport(
    actor: PortalActorContext,
    params: {
      examId?: string;
      examSource?: ExamSubmissionSource;
      format: EvaluationExportFormat;
    },
  ) {
    const ws = await this.getWorkspace(actor, {
      examId: params.examId,
      examSource: params.examSource,
      page: 1,
      pageSize: 100,
    });
    if (!ws.selectedExam) {
      throw new NotFoundError("Exam");
    }

    const safeSlug =
      ws.selectedExam.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 48) || "evaluation-report";

    const lines: string[] = [];
    if (params.format === "summary") {
      lines.push(
        ["Grade", "Range", "Students", "Percentage"].map(escapeCsvCell).join(","),
      );
      for (const b of ws.gradeBuckets) {
        lines.push([b.grade, b.rangeLabel, b.count, `${b.pct}%`].map(escapeCsvCell).join(","));
      }
      lines.push("");
      lines.push(["Metric", "Value"].map(escapeCsvCell).join(","));
      lines.push(["Total Marks", ws.selectedExam.totalMarks].map(escapeCsvCell).join(","));
      lines.push(["Class Average", ws.overview.averageMarks].map(escapeCsvCell).join(","));
      lines.push(["Highest Marks", ws.overview.highestMarks].map(escapeCsvCell).join(","));
      lines.push(["Lowest Marks", ws.overview.lowestMarks].map(escapeCsvCell).join(","));
      lines.push(["Pass Percentage", `${ws.overview.passPercentage}%`].map(escapeCsvCell).join(","));
    } else {
      const targetRows =
        params.format === "pending"
          ? ws.rows.filter((r) => r.status === "PENDING")
          : ws.rows;
      lines.push(
        [
          "#",
          "Student Name",
          "Admission No",
          "Roll No",
          "Status",
          "Marks Obtained",
          "Total Marks",
          "Percentage",
          "Grade",
          "Result",
          "Teacher Feedback",
        ]
          .map(escapeCsvCell)
          .join(","),
      );
      targetRows.forEach((row, idx) => {
        lines.push(
          [
            idx + 1,
            row.studentName,
            row.admissionNumber,
            row.rollNumber,
            row.status,
            row.marksObtained ?? "",
            row.totalMarks,
            row.percentage !== null ? `${row.percentage}%` : "",
            row.grade ?? "",
            row.result,
            row.teacherFeedback,
          ]
            .map(escapeCsvCell)
            .join(","),
        );
      });
    }

    const htmlRows = ws.rows
      .map(
        (r, idx) =>
          `<tr><td>${idx + 1}</td><td>${escapeHtml(r.studentName)}</td><td>${escapeHtml(r.rollNumber)}</td><td>${r.marksObtained ?? "—"} / ${r.totalMarks}</td><td>${r.percentage !== null ? `${r.percentage}%` : "—"}</td><td>${escapeHtml(r.grade ?? "—")}</td><td>${escapeHtml(r.result)}</td></tr>`,
      )
      .join("");

    const htmlPreview = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escapeHtml(ws.selectedExam.title)} Evaluation Report</title><style>body{font-family:Inter,Arial,sans-serif;padding:24px;color:#17172E}h1{font-size:20px;margin:0 0 4px}p{color:#686B85;margin:0 0 16px}.stats{display:flex;gap:12px;margin-bottom:16px;flex-wrap:wrap}.stat{padding:10px 14px;border:1px solid #E5E7F5;border-radius:10px;background:#F7F8FF}table{width:100%;border-collapse:collapse;font-size:13px}th,td{padding:8px;border-bottom:1px solid #E5E7F5;text-align:left}th{color:#686B85;font-weight:600}</style></head><body><h1>${escapeHtml(ws.selectedExam.title)} — Evaluation Report</h1><p>${escapeHtml(ws.selectedExam.subjectName)} · ${escapeHtml(ws.selectedExam.className)} – ${escapeHtml(ws.selectedExam.sectionName)} · Pass Criteria ≥ ${ws.selectedExam.passingMarks}</p><div class="stats"><div class="stat"><strong>Evaluated:</strong> ${ws.overview.evaluatedCount}/${ws.overview.totalStudents} (${ws.overview.evaluatedPct}%)</div><div class="stat"><strong>Average:</strong> ${ws.overview.averageMarks}/${ws.selectedExam.totalMarks}</div><div class="stat"><strong>Highest:</strong> ${ws.overview.highestMarks}</div><div class="stat"><strong>Pass %:</strong> ${ws.overview.passPercentage}%</div></div><table><thead><tr><th>#</th><th>Student Name</th><th>Roll</th><th>Marks</th><th>%</th><th>Grade</th><th>Result</th></tr></thead><tbody>${htmlRows}</tbody></table></body></html>`;

    const isPdf = params.format === "pdf";
    return {
      format: params.format,
      filename: `${safeSlug}-${params.format}.${isPdf ? "html" : "csv"}`,
      mimeType: isPdf ? "text/html; charset=utf-8" : "text/csv; charset=utf-8",
      content: isPdf ? htmlPreview : lines.join("\r\n"),
      htmlPreview,
    };
  },
};
