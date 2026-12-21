import type {
  ExamSubmissionExamOption,
  ExamSubmissionSource,
} from "@/modules/exam-submissions/types";

export type StudentEvaluationStatus = "EVALUATED" | "PENDING" | "NOT_ATTEMPTED";
export type StudentEvaluationResult = "PASSED" | "FAILED" | "PENDING" | "NOT_ATTEMPTED";
export type EvaluationExportFormat = "pdf" | "excel" | "summary" | "pending";
export type EvaluationSortBy = "roll" | "name" | "status" | "marks";

export interface EvaluationQuestionDetail {
  questionId: string;
  prompt: string;
  questionType: string;
  isObjective: boolean;
  maxMarks: number;
  awardedMarks: number;
  studentResponse: string;
  answerKey: string | null;
}

export interface StudentEvaluationRow {
  id: string;
  examId: string;
  examSource: ExamSubmissionSource;
  studentId: string;
  admissionNumber: string;
  studentName: string;
  rollNumber: string;
  className: string;
  sectionName: string;
  status: StudentEvaluationStatus;
  isDraft: boolean;
  reviewed: boolean;
  marksObtained: number | null;
  totalMarks: number;
  percentage: number | null;
  grade: string | null;
  result: StudentEvaluationResult;
  submittedLabel: string;
  evaluatedAt: string | null;
  teacherFeedback: string;
  questions: EvaluationQuestionDetail[];
}

export interface EvaluationGradeBucket {
  grade: "A+" | "A" | "B" | "C" | "D";
  rangeLabel: string;
  minScore: number;
  maxScore: number;
  count: number;
  pct: number;
  color: string;
}

export interface EvaluationOverviewStats {
  totalStudents: number;
  evaluatedCount: number;
  pendingCount: number;
  notAttemptedCount: number;
  evaluatedPct: number;
  pendingPct: number;
  notAttemptedPct: number;
  awardedMarksSum: number;
  possibleMarksSum: number;
  passedCount: number;
  failedCount: number;
  passedPct: number;
  failedPct: number;
  highestMarks: number;
  lowestMarks: number;
  averageMarks: number;
  passPercentage: number;
}

export interface EvaluationWorkspaceResponse {
  selectedExam: ExamSubmissionExamOption | null;
  availableExams: ExamSubmissionExamOption[];
  overview: EvaluationOverviewStats;
  gradeBuckets: EvaluationGradeBucket[];
  resultsPublished: boolean;
  rows: StudentEvaluationRow[];
  totalFiltered: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface StoredEvaluationRecord {
  id: string;
  examKey: string;
  examId: string;
  examSource: ExamSubmissionSource;
  studentId: string;
  questionMarks: Record<string, number>;
  totalMarksObtained: number;
  isDraft: boolean;
  reviewed: boolean;
  teacherFeedback: string;
  evaluatedByName: string;
  evaluatedAt: string | null;
  updatedAt: string;
}
