export type GradeResultRoundingMode = "NONE" | "NEAREST" | "FLOOR" | "CEIL";
export type GradeResultExportFormat = "PDF" | "CSV";
export type GradeResultStorageProvider = "imagekit" | "r2" | "local" | "memory";

export interface GradeResultBandDTO {
  id: string;
  grade: string;
  minPercentage: number;
  maxPercentage: number;
  gradePoint: number;
  remark: string;
  isPassing: boolean;
}

export interface GradeResultScaleDTO {
  roundingMode: GradeResultRoundingMode;
  overallPassPercentage: number;
  bands: GradeResultBandDTO[];
  updatedAt: string;
  updatedByName: string;
}

export interface GradeResultDistributionRow {
  grade: string;
  rangeLabel: string;
  count: number;
  isPassing: boolean;
}

export interface GradeResultSubjectSummary {
  paperId: string;
  subjectName: string;
  maxMarks: number;
  passingMarks: number;
  averagePct: number;
  highestMarks: number;
  lowestMarks: number;
  evaluatedCount: number;
  grade: string;
}

export interface GradeResultMarksEntryRow {
  studentId: string;
  studentName: string;
  admissionNumber: string;
  rollNumber: string;
  paperId: string;
  subjectName: string;
  maxMarks: number;
  passingMarks: number;
  marksObtained: number | null;
  isAbsent: boolean;
  grade: string;
  passed: boolean;
  remarks: string | null;
}

export interface GradeResultStudentRow {
  studentId: string;
  studentName: string;
  admissionNumber: string;
  rollNumber: string;
  className: string;
  sectionName: string;
  totalObtained: number;
  totalMax: number;
  percentage: number;
  grade: string;
  gradePoint: number;
  overallStatus: "PASS" | "FAIL" | "INCOMPLETE";
  classRank: number | null;
  subjects: Array<{
    paperId: string;
    subjectName: string;
    maxMarks: number;
    passingMarks: number;
    marksObtained: number | null;
    isAbsent: boolean;
    percentage: number | null;
    grade: string;
    status: "PASS" | "FAIL" | "ABSENT" | "PENDING";
  }>;
}

export interface GradeResultExportArtifactDTO {
  id: string;
  schoolId: string;
  examId: string;
  examTitle: string;
  academicYear: string;
  className: string;
  sectionName: string;
  format: GradeResultExportFormat;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  rowCount: number;
  passRatePct: number;
  classAvgPct: number;
  storageProvider: GradeResultStorageProvider;
  storageKey: string;
  fileId: string | null;
  storageUrl: string | null;
  downloadUrl: string;
  createdByUserId: string;
  createdByName: string;
  createdAt: string;
}

export interface GradeResultsWorkspaceResponse {
  canManageGrading: boolean;
  canPublishResults: boolean;
  storage: {
    activeProvider: GradeResultStorageProvider;
    imagekitConfigured: boolean;
    r2Configured: boolean;
  };
  filters: {
    academicYear: string;
    className: string;
    sectionName: string;
    examId: string;
    subjectName: string;
    search: string;
  };
  filterOptions: {
    academicYears: string[];
    classes: Array<{ className: string; sectionName: string; label: string }>;
    exams: Array<{ id: string; title: string; academicYear: string; status: string }>;
    subjects: Array<{ paperId: string; subjectName: string; maxMarks: number; passingMarks: number }>;
  };
  selectedExam: {
    id: string;
    title: string;
    academicYear: string;
    term: string;
    status: "DRAFT" | "SCHEDULED" | "PUBLISHED";
    publishedAt: string | null;
  } | null;
  stats: {
    students: number;
    passed: number;
    failed: number;
    classAverage: number;
    passRate: number;
  };
  gradeDistribution: GradeResultDistributionRow[];
  subjects: GradeResultSubjectSummary[];
  gradingScale: GradeResultScaleDTO;
  marksMatrix: GradeResultMarksEntryRow[];
  results: GradeResultStudentRow[];
  exports: GradeResultExportArtifactDTO[];
  studentResults: Array<{
    examId: string;
    examTitle: string;
    academicYear: string;
    term: string;
    publishedAt: string | null;
    result: GradeResultStudentRow;
  }>;
}
