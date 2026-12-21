export type ExamSubmissionStatus = "SUBMITTED" | "PENDING" | "NOT_ATTEMPTED";
export type ExamSubmissionSource = "mock" | "paper";
export type ExamSubmissionExportFormat = "pdf" | "excel" | "student" | "class" | "answers";

export interface ExamSubmissionAnswerItem {
  questionId: string;
  prompt: string;
  questionType: string;
  responseText: string;
  maxMarks: number;
  obtainedMarks?: number | null;
  isCorrect?: boolean | null;
}

export interface ExamSubmissionStudentRow {
  id: string;
  examId: string;
  examSource: ExamSubmissionSource;
  studentId: string;
  admissionNumber: string;
  studentName: string;
  rollNumber: string;
  className: string;
  sectionName: string;
  photoUrl: string | null;
  status: ExamSubmissionStatus;
  submittedAt: string | null;
  submittedLabel: string;
  questionsAttempted: number;
  totalQuestions: number;
  timeSpentMinutes: number;
  marksObtained: number | null;
  totalMarks: number;
  answers: ExamSubmissionAnswerItem[];
  teacherFeedback: string | null;
  reminderSentAt: string | null;
  reminderCount: number;
}

export interface ExamSubmissionSummaryStats {
  totalStudents: number;
  submittedCount: number;
  pendingCount: number;
  notAttemptedCount: number;
  submittedPct: number;
  pendingPct: number;
  notAttemptedPct: number;
  averageTimeMinutes: number;
}

export interface ExamSubmissionTrendPoint {
  label: string;
  count: number;
  pctOfMax: number;
}

export interface ExamSubmissionClassRow {
  className: string;
  sectionName: string;
  label: string;
  totalStudents: number;
  submittedCount: number;
  pendingCount: number;
  notAttemptedCount: number;
  submissionRatePct: number;
}

export interface ExamSubmissionExamOption {
  id: string;
  source: ExamSubmissionSource;
  examId: string;
  paperId: string | null;
  title: string;
  subjectName: string;
  className: string;
  sectionName: string;
  examType: string;
  status: string;
  scheduledDate: string;
  startTime: string | null;
  endTime: string | null;
  totalMarks: number;
  passingMarks: number;
  totalQuestions: number;
  acceptingSubmissions: boolean;
}

export interface ExamSubmissionsWorkspaceResponse {
  selectedExam: ExamSubmissionExamOption | null;
  availableExams: ExamSubmissionExamOption[];
  summary: ExamSubmissionSummaryStats;
  trend: ExamSubmissionTrendPoint[];
  trendDateLabel: string;
  classBreakdown: ExamSubmissionClassRow[];
  rows: ExamSubmissionStudentRow[];
  totalFiltered: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface StoredExamSubmissionRecord {
  id: string;
  examKey: string;
  examId: string;
  examSource: ExamSubmissionSource;
  studentId: string;
  status: ExamSubmissionStatus;
  submittedAt: string | null;
  questionsAttempted: number;
  timeSpentMinutes: number;
  answers: ExamSubmissionAnswerItem[];
  teacherFeedback: string | null;
  reminderSentAt: string | null;
  reminderCount: number;
  updatedAt: string;
}
