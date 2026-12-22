export type ReportsHubStorageProvider = "imagekit" | "r2" | "local" | "memory";
export type ReportsHubSection = "ACADEMIC" | "ATTENDANCE" | "OTHER";
export type ReportsHubFormat = "PDF" | "CSV";
export type ReportsHubStatus = "READY" | "PENDING" | "SCHEDULED";

export type ReportsHubCategory =
  | "STUDENT_PROGRESS"
  | "SUBJECT_WISE"
  | "EXAM_RESULT"
  | "ATTENDANCE_REGISTER"
  | "ATTENDANCE_LOW"
  | "ATTENDANCE_TERM"
  | "ASSESSMENT"
  | "GRADE"
  | "HOMEWORK"
  | "SYLLABUS"
  | "CONSOLIDATED"
  | "CUSTOM";

export interface ReportHubArtifactDTO {
  id: string;
  schoolId: string;
  category: ReportsHubCategory;
  categoryLabel: string;
  section: ReportsHubSection;
  title: string;
  academicYear: string;
  className: string;
  sectionName: string;
  subjectName: string;
  dateRangeLabel: string;
  format: ReportsHubFormat;
  status: ReportsHubStatus;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  rowCount: number;
  downloadCount: number;
  storageProvider: ReportsHubStorageProvider;
  storageKey: string;
  fileId: string | null;
  storageUrl: string | null;
  downloadUrl: string;
  createdByUserId: string;
  createdByName: string;
  createdAt: string;
}

export interface ReportsHubWorkspaceResponse {
  canManage: boolean;
  storage: {
    activeProvider: ReportsHubStorageProvider;
    imagekitConfigured: boolean;
    r2Configured: boolean;
  };
  filters: {
    academicYear: string;
    className: string;
    sectionName: string;
    subjectName: string;
    period: string;
    search: string;
  };
  filterOptions: {
    academicYears: string[];
    classes: Array<{ className: string; sectionName: string; label: string }>;
    subjects: string[];
    periods: string[];
  };
  stats: {
    totalStudents: number;
    generatedCount: number;
    pendingCount: number;
    notAvailableCount: number;
    downloadsCount: number;
    completionPct: number;
  };
  attendanceMetrics: {
    avgAttendancePct: number;
    workingDays: number;
    below75Count: number;
  };
  recentReports: ReportHubArtifactDTO[];
  academicReports: ReportHubArtifactDTO[];
  attendanceReports: ReportHubArtifactDTO[];
  otherReports: ReportHubArtifactDTO[];
  studentReports: Array<{
    id: string;
    title: string;
    categoryLabel: string;
    dateLabel: string;
    status: ReportsHubStatus;
  }>;
}
