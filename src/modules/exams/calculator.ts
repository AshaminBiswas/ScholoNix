import type {
  CalculatedStudentExamResult,
  ExamMarkEntryRecord,
  ExamOverallStatus,
  ExamTimetablePaperRecord,
  ExamsRosterStudentOption,
  GradingScaleBand,
  GradingScaleConfig,
  RoundingMode,
  StudentSubjectResultLine,
} from "./types";

export const DEFAULT_GRADING_SCALE_BANDS: GradingScaleBand[] = [
  { id: "band-aplus", grade: "A+", minPercentage: 90, maxPercentage: 100, gradePoint: 10, remark: "Outstanding", isPassing: true },
  { id: "band-a", grade: "A", minPercentage: 80, maxPercentage: 89.99, gradePoint: 9, remark: "Excellent", isPassing: true },
  { id: "band-b", grade: "B", minPercentage: 70, maxPercentage: 79.99, gradePoint: 8, remark: "Very Good", isPassing: true },
  { id: "band-c", grade: "C", minPercentage: 55, maxPercentage: 69.99, gradePoint: 7, remark: "Good", isPassing: true },
  { id: "band-d", grade: "D", minPercentage: 33, maxPercentage: 54.99, gradePoint: 5, remark: "Pass", isPassing: true },
  { id: "band-f", grade: "F", minPercentage: 0, maxPercentage: 32.99, gradePoint: 0, remark: "Needs Improvement", isPassing: false },
];

export function createDefaultGradingScale(updatedByName = "System Default"): GradingScaleConfig {
  return {
    roundingMode: "NONE",
    overallPassPercentage: 33,
    bands: DEFAULT_GRADING_SCALE_BANDS.map((b) => ({ ...b })),
    updatedAt: new Date(0).toISOString(),
    updatedByName,
  };
}

export function roundPercentage(rawPercentage: number, mode: RoundingMode): number {
  const clamped = Math.max(0, Math.min(100, rawPercentage));
  if (mode === "NEAREST") return Math.round(clamped);
  if (mode === "FLOOR") return Math.floor(clamped);
  if (mode === "CEIL") return Math.ceil(clamped);
  return Math.round(clamped * 100) / 100;
}

export function validateGradingBands(bands: GradingScaleBand[]): string | null {
  if (bands.length < 2) {
    return "At least two grading bands are required.";
  }
  const sorted = [...bands].sort((a, b) => b.minPercentage - a.minPercentage);
  for (let i = 0; i < sorted.length; i++) {
    const current = sorted[i]!;
    if (current.maxPercentage < current.minPercentage) {
      return `Grade ${current.grade} has max percentage below min percentage.`;
    }
    const next = sorted[i + 1];
    if (next && next.maxPercentage >= current.minPercentage) {
      return `Grade bands ${current.grade} and ${next.grade} overlap.`;
    }
  }
  return null;
}

export function resolveGradeBand(
  percentage: number,
  scale: GradingScaleConfig,
): GradingScaleBand {
  const sorted = [...scale.bands].sort((a, b) => b.minPercentage - a.minPercentage);
  for (const band of sorted) {
    if (percentage >= band.minPercentage && percentage <= band.maxPercentage) {
      return band;
    }
  }
  const byThreshold = sorted.find((b) => percentage >= b.minPercentage);
  if (byThreshold) return byThreshold;
  return (
    sorted[sorted.length - 1] ?? {
      id: "fallback-f",
      grade: "F",
      minPercentage: 0,
      maxPercentage: 100,
      gradePoint: 0,
      remark: "Needs Improvement",
      isPassing: false,
    }
  );
}

export function doesPaperApplyToStudent(
  paper: ExamTimetablePaperRecord,
  student: Pick<ExamsRosterStudentOption, "className" | "sectionName">,
): boolean {
  if (paper.className.trim().toLowerCase() !== student.className.trim().toLowerCase()) {
    return false;
  }
  if (!paper.sectionName || paper.sectionName.toUpperCase() === "ALL") {
    return true;
  }
  return paper.sectionName.trim().toLowerCase() === student.sectionName.trim().toLowerCase();
}

export function calculateExamResultsForExam(params: {
  examId: string;
  papers: ExamTimetablePaperRecord[];
  marks: ExamMarkEntryRecord[];
  students: ExamsRosterStudentOption[];
  gradingScale: GradingScaleConfig;
}): CalculatedStudentExamResult[] {
  const { examId, papers, marks, students, gradingScale } = params;
  const examPapers = papers
    .filter((p) => p.examId === examId)
    .sort((a, b) => a.examDate.localeCompare(b.examDate) || a.startTime.localeCompare(b.startTime));

  if (examPapers.length === 0 || students.length === 0) {
    return [];
  }

  const markByKey = new Map<string, ExamMarkEntryRecord>();
  for (const entry of marks) {
    if (entry.examId === examId) {
      markByKey.set(`${entry.paperId}::${entry.studentId}`, entry);
    }
  }

  const results: CalculatedStudentExamResult[] = [];

  for (const student of students) {
    const applicablePapers = examPapers.filter((p) => doesPaperApplyToStudent(p, student));
    if (applicablePapers.length === 0) continue;

    let totalMaxMarks = 0;
    let totalObtainedMarks = 0;
    let evaluatedCount = 0;
    let passedSubjects = 0;
    let failedSubjects = 0;
    let absentSubjects = 0;

    const subjects: StudentSubjectResultLine[] = applicablePapers.map((paper) => {
      totalMaxMarks += paper.maxMarks;
      const entry = markByKey.get(`${paper.id}::${student.id}`);

      if (!entry) {
        return {
          paperId: paper.id,
          subjectName: paper.subjectName,
          examDate: paper.examDate,
          maxMarks: paper.maxMarks,
          passingMarks: paper.passingMarks,
          marksObtained: null,
          isAbsent: false,
          percentage: null,
          grade: "—",
          status: "PENDING",
          remarks: null,
        };
      }

      evaluatedCount += 1;
      if (entry.isAbsent) {
        absentSubjects += 1;
        return {
          paperId: paper.id,
          subjectName: paper.subjectName,
          examDate: paper.examDate,
          maxMarks: paper.maxMarks,
          passingMarks: paper.passingMarks,
          marksObtained: null,
          isAbsent: true,
          percentage: 0,
          grade: "AB",
          status: "ABSENT",
          remarks: entry.remarks ?? "Absent",
        };
      }

      const obtained = Number(entry.marksObtained ?? 0);
      totalObtainedMarks += obtained;
      const subjRawPct = paper.maxMarks > 0 ? (obtained / paper.maxMarks) * 100 : 0;
      const subjPct = roundPercentage(subjRawPct, gradingScale.roundingMode);
      const band = resolveGradeBand(subjPct, gradingScale);
      const isPass = obtained >= paper.passingMarks && band.isPassing;
      if (isPass) passedSubjects += 1;
      else failedSubjects += 1;

      return {
        paperId: paper.id,
        subjectName: paper.subjectName,
        examDate: paper.examDate,
        maxMarks: paper.maxMarks,
        passingMarks: paper.passingMarks,
        marksObtained: obtained,
        isAbsent: false,
        percentage: subjPct,
        grade: band.grade,
        status: isPass ? "PASS" : "FAIL",
        remarks: entry.remarks ?? null,
      };
    });

    const rawOverallPct = totalMaxMarks > 0 ? (totalObtainedMarks / totalMaxMarks) * 100 : 0;
    const percentage = roundPercentage(rawOverallPct, gradingScale.roundingMode);
    const overallBand = resolveGradeBand(percentage, gradingScale);

    let overallStatus: ExamOverallStatus;
    if (evaluatedCount < applicablePapers.length) {
      overallStatus = "INCOMPLETE";
    } else if (
      failedSubjects === 0 &&
      absentSubjects === 0 &&
      percentage >= gradingScale.overallPassPercentage &&
      overallBand.isPassing
    ) {
      overallStatus = "PASS";
    } else {
      overallStatus = "FAIL";
    }

    results.push({
      examId,
      studentId: student.id,
      studentName: student.studentName,
      admissionNumber: student.admissionNumber,
      className: student.className,
      sectionName: student.sectionName,
      totalMaxMarks: Math.round(totalMaxMarks * 100) / 100,
      totalObtainedMarks: Math.round(totalObtainedMarks * 100) / 100,
      percentage,
      grade: evaluatedCount === 0 ? "—" : overallStatus === "FAIL" && percentage < gradingScale.overallPassPercentage ? "F" : overallBand.grade,
      gradePoint: evaluatedCount === 0 ? 0 : overallBand.gradePoint,
      overallStatus,
      subjectsCount: applicablePapers.length,
      evaluatedCount,
      passedSubjects,
      failedSubjects,
      absentSubjects,
      classRank: null,
      subjects,
    });
  }

  // Assign deterministic competition classRank (1, 1, 3...) per className among evaluated students
  const byClass = new Map<string, CalculatedStudentExamResult[]>();
  for (const row of results) {
    if (row.evaluatedCount === 0) continue;
    const key = row.className.trim().toLowerCase();
    const list = byClass.get(key) ?? [];
    list.push(row);
    byClass.set(key, list);
  }

  for (const group of byClass.values()) {
    group.sort(
      (a, b) =>
        b.percentage - a.percentage ||
        b.totalObtainedMarks - a.totalObtainedMarks ||
        a.studentName.localeCompare(b.studentName),
    );
    let lastPct = -1;
    let currentRank = 0;
    group.forEach((row, index) => {
      if (index === 0 || row.percentage < lastPct) {
        currentRank = index + 1;
        lastPct = row.percentage;
      }
      row.classRank = currentRank;
    });
  }

  return results.sort(
    (a, b) =>
      a.className.localeCompare(b.className) ||
      a.sectionName.localeCompare(b.sectionName) ||
      a.studentName.localeCompare(b.studentName),
  );
}
