import type { ReportCardCustomizationConfig } from "./report-card-themes";

export type ExamStatus = "DRAFT" | "SCHEDULED" | "PUBLISHED";

export type ExamType = "UNIT_TEST" | "TERM_EXAM" | "FINAL_EXAM" | "PRACTICAL";

export type ExamTypeCategory = "Formative" | "Summative" | "Practical" | "Annual";

export interface ExamTypeDefinitionRecord {
  id: string;
  name: string;
  code?: string | null;
  category?: ExamTypeCategory;
  durationMinutes?: number | null;
  description: string | null;
  weightage: number | null;
  isActive: boolean;
  sortOrder: number;
  linkedSchedulesCount?: number;
}

export interface ExamCustomResultRule {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
  createdAt: string;
}

export interface ExamResultRulesConfig {
  overallMinPct: number;
  subjectMinPct: number;
  subjectWisePassing: boolean;
  graceMarksEnabled: boolean;
  maxGraceMarks: number;
  graceEligibility: "MAX_1_SUBJECT" | "MAX_2_SUBJECTS";
  attendanceEligibilityEnabled: boolean;
  minAttendancePct: number;
  absentHandling: "MARK_AB_ZERO" | "EXCLUDE_FROM_TOTAL";
  optionalSubjectExclusion: boolean;
  teacherVerificationRequired: boolean;
  adminApprovalRequired: boolean;
  customRules: ExamCustomResultRule[];
}

export interface ExamReportCardTemplateRecord {
  id: string;
  name: string;
  schoolName: string;
  schoolAddress: string;
  description: string;
  includeRankAndAttendance: boolean;
  includeRemarks: boolean;
  includeSignatures: boolean;
  isDefault: boolean;
  status: "Active" | "Inactive";
  updatedAt: string;
}

export interface ExamSettingsExtendedConfig {
  defaultAcademicYear?: string;
  defaultExamType: string;
  defaultMaxMarks: number;
  defaultPassingMarks: number;
  resultCalculation: "PERCENTAGE" | "GPA" | "MANUAL";
  resultCalculationMode?: "TOTAL_MARKS" | "SUBJECT_WISE_PCT" | "WEIGHTED_AVG";
  decimalPlaces: number;
  useGradingScale: boolean;
  gradingScaleLabel: string;
  gradingScalePreset?: "STANDARD_7" | "SENIOR_9" | "CUSTOM";
  gradingScaleEnabled?: boolean;
  calculateGpa: boolean;
  includeGradeInResult: boolean;
  includeOverallPercentage: boolean;
  passGradeLabel: string;
  failGradeLabel: string;
  preventMarksAboveMax: boolean;
  preventNegativeMarks: boolean;
  allowZeroMarks: boolean;
  markAbsentWhenNotAttended: boolean;
  allowMarksCorrectionAfterSubmission: boolean;
  requireReasonForCorrection: boolean;
  autoCalculateAfterMarksEntry: boolean;
  allowResultRepublication: boolean;
  showResultsToStudents: boolean;
  showResultsToParents: boolean;
  showSubjectWiseMarks: boolean;
  reportCardTemplate: string;
  includeAttendanceOnReportCard: boolean;
  includeGradeAndGpOnReportCard: boolean;
  includeRemarksOnReportCard: boolean;
  signatureClassTeacher: boolean;
  signaturePrincipal: boolean;
  signatureAcademicHead: boolean;
  notifyOnResultPublication: boolean;
  notifyOnMarksCorrection: boolean;
  sendReportCardToParents: boolean;
  examTimetableReminders: boolean;
  resultRules?: ExamResultRulesConfig;
  reportCardTemplates?: ExamReportCardTemplateRecord[];
  activeReportCardTheme?: ReportCardCustomizationConfig;
  customReportCardThemes?: ReportCardCustomizationConfig[];
  reportCardThemeRevision?: number;
  scheduledPublishAtMap?: Record<string, string>;
  examTypeMeta?: Record<
    string,
    { code?: string | null; category?: ExamTypeCategory; durationMinutes?: number | null }
  >;
  settingsVersion?: number;
  updatedAt?: string;
}

export interface ExamSettingsConfig {
  allowTeacherMarksEntry: boolean;
  requireApprovalBeforePublish: boolean;
  lockMarksAfterPublish: boolean;
  showRankOnReportCard: boolean;
  showClassAverage: boolean;
  notifyParentsOnPublish: boolean;
  extended?: ExamSettingsExtendedConfig;
}

export type RoundingMode = "NONE" | "NEAREST" | "FLOOR" | "CEIL";

export interface GradingScaleBand {
  id: string;
  grade: string;
  minPercentage: number;
  maxPercentage: number;
  gradePoint: number;
  remark: string;
  isPassing: boolean;
}

export interface GradingScaleExtraSettings {
  gradingMethod: "PERCENTAGE" | "GPA" | "LETTER";
  defaultTotalMarks: number;
  passGrade: string;
  failGrade: string;
  autoCalculatePercentage: boolean;
  autoAssignGrade: boolean;
  calculateGpa: boolean;
  includeInOverallResult: boolean;
}

export interface GradingScaleConfig {
  roundingMode: RoundingMode;
  overallPassPercentage: number;
  bands: GradingScaleBand[];
  settings?: GradingScaleExtraSettings;
  updatedAt: string;
  updatedByName: string;
}

export interface ExamRecord {
  id: string;
  schoolId: string;
  title: string;
  examType?: ExamType;
  academicYear: string;
  term: string;
  classScope: string; // e.g. "ALL" or "Class V"
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  description: string | null;
  status: ExamStatus;
  scheduledPublishAt?: string | null;
  publishedAt: string | null;
  publishedByName: string | null;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface ExamTimetablePaperRecord {
  id: string;
  examId: string;
  className: string;
  sectionName: string; // "ALL" or specific section e.g. "A"
  subjectName: string;
  examDate: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  roomName: string | null;
  invigilatorName?: string | null;
  maxMarks: number;
  passingMarks: number;
  sortOrder: number;
}

export interface ExamMarkEntryRecord {
  id: string;
  examId: string;
  paperId: string;
  studentId: string;
  studentName: string;
  admissionNumber: string;
  className: string;
  sectionName: string;
  subjectName: string;
  maxMarks: number;
  passingMarks: number;
  marksObtained: number | null;
  isAbsent: boolean;
  remarks: string | null;
  updatedByName: string;
  updatedAt: string;
}

export interface ExamAuditChangeRecord {
  id: string;
  examId: string;
  paperId: string;
  subjectName: string;
  studentId: string;
  studentName: string;
  previousMarks: number | null;
  nextMarks: number | null;
  previousAbsent: boolean;
  nextAbsent: boolean;
  changedByName: string;
  changedAt: string;
  reason: string | null;
}

export type ExamSubjectResultStatus = "PASS" | "FAIL" | "ABSENT" | "PENDING";

export interface StudentSubjectResultLine {
  paperId: string;
  subjectName: string;
  examDate: string;
  maxMarks: number;
  passingMarks: number;
  marksObtained: number | null;
  isAbsent: boolean;
  percentage: number | null;
  grade: string;
  status: ExamSubjectResultStatus;
  remarks: string | null;
}

export type ExamOverallStatus = "PASS" | "FAIL" | "INCOMPLETE";

export interface CalculatedStudentExamResult {
  examId: string;
  studentId: string;
  studentName: string;
  admissionNumber: string;
  className: string;
  sectionName: string;
  totalMaxMarks: number;
  totalObtainedMarks: number;
  percentage: number;
  grade: string;
  gradePoint: number;
  overallStatus: ExamOverallStatus;
  subjectsCount: number;
  evaluatedCount: number;
  passedSubjects: number;
  failedSubjects: number;
  absentSubjects: number;
  classRank: number | null;
  subjects: StudentSubjectResultLine[];
}

export interface StudentPublishedHistoryItem {
  examId: string;
  examTitle: string;
  academicYear: string;
  term: string;
  publishedAt: string;
  totalMaxMarks: number;
  totalObtainedMarks: number;
  percentage: number;
  grade: string;
  overallStatus: ExamOverallStatus;
  classRank: number | null;
  subjects: StudentSubjectResultLine[];
}

export interface ExamsRosterStudentOption {
  id: string;
  studentName: string;
  admissionNumber: string;
  className: string;
  sectionName: string;
  academicYear: string;
}

export interface ExamsClassOption {
  className: string;
  sections: string[];
  subjects: string[];
}

export interface ExamsWorkspaceSnapshot {
  schoolId: string;
  schoolName: string;
  schoolSlug: string;
  currentAcademicYear: string;
  terms: string[];
  classes: ExamsClassOption[];
  students: ExamsRosterStudentOption[];
  exams: ExamRecord[];
  papers: ExamTimetablePaperRecord[];
  marks: ExamMarkEntryRecord[];
  gradingScale: GradingScaleConfig;
  examSettings?: ExamSettingsConfig;
  examTypes?: ExamTypeDefinitionRecord[];
  recentChanges: ExamAuditChangeRecord[];
  calculatedResultsByExam: Record<string, CalculatedStudentExamResult[]>;
  studentHistory: StudentPublishedHistoryItem[];
  selectedStudentId: string | null;
}
