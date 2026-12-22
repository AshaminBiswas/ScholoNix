export type PerformanceStorageProvider = "imagekit" | "r2" | "local" | "memory";
export type PerformanceReportType = "CLASS_SUMMARY" | "STUDENT_PROGRESS" | "AT_RISK";
export type PerformanceExportFormat = "PDF" | "CSV";
export type PerformanceBandFilter = "all" | "above75" | "mid" | "below60";

export interface PerformanceGradeBandDTO {
  grade: string;
  label: string;
  count: number;
  pct: number;
  tone: "success" | "blue" | "primary" | "warning" | "pink";
}

export interface PerformanceTrendPointDTO {
  id: string;
  label: string;
  fullTitle: string;
  date: string;
  averagePct: number;
  deltaLabel: string;
  deltaValue: number;
}

export interface PerformanceStudentRowDTO {
  rank: number;
  studentId: string;
  studentName: string;
  admissionNumber: string;
  rollNumber: string;
  className: string;
  sectionName: string;
  averagePct: number;
  grade: string;
  trendDelta: number;
  trendLabel: string;
  attendancePct: number | null;
  assessments: Array<{
    assessmentId: string;
    title: string;
    subjectName: string;
    percentage: number;
    marksObtained: number;
    totalMarks: number;
    dueDate: string;
  }>;
}

export interface PerformanceSubjectComparisonDTO {
  subjectName: string;
  averagePct: number;
  deltaLabel: string;
  assessmentsCount: number;
}

export interface PerformanceReportArtifactDTO {
  id: string;
  schoolId: string;
  reportType: PerformanceReportType;
  reportTitle: string;
  academicYear: string;
  className: string;
  sectionName: string;
  subjectName: string;
  format: PerformanceExportFormat;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  rowCount: number;
  storageProvider: PerformanceStorageProvider;
  storageKey: string;
  fileId: string | null;
  storageUrl: string | null;
  downloadUrl: string;
  createdByUserId: string;
  createdByName: string;
  createdAt: string;
}

export interface PerformanceWorkspaceResponse {
  canManage: boolean;
  storage: {
    activeProvider: PerformanceStorageProvider;
    imagekitConfigured: boolean;
    r2Configured: boolean;
  };
  filters: {
    academicYear: string;
    className: string;
    sectionName: string;
    subjectName: string;
    band: PerformanceBandFilter;
    sort: "rank" | "lowest";
    search: string;
    trendRange: "5" | "4" | "term";
  };
  filterOptions: {
    academicYears: string[];
    classes: Array<{ className: string; sectionName: string; label: string }>;
    subjects: string[];
  };
  stats: {
    totalStudents: number;
    classAverage: number;
    above75: number;
    mid60to74: number;
    below60: number;
    termGain: number;
    peakAvg: number;
    passRate: number;
  };
  gradeDistribution: PerformanceGradeBandDTO[];
  trend: PerformanceTrendPointDTO[];
  subjectComparison: PerformanceSubjectComparisonDTO[];
  topPerformers: PerformanceStudentRowDTO[];
  students: PerformanceStudentRowDTO[];
  exports: PerformanceReportArtifactDTO[];
  myPerformance: PerformanceStudentRowDTO | null;
}
