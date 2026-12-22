export type AssessmentType = "UNIT_TEST" | "ASSIGNMENT" | "QUIZ" | "WORKSHEET";
export type AssessmentStatus = "NOT_ASSIGNED" | "IN_PROGRESS" | "EVALUATED";
export type AssessmentSubmissionStatus = "SUBMITTED" | "LATE" | "PENDING";
export type AssessmentStorageProvider = "imagekit" | "r2" | "local" | "memory";

export interface AssessmentDTO {
  id: string;
  schoolId: string;
  academicYear: string;
  className: string;
  sectionName: string;
  subjectName: string;
  title: string;
  type: AssessmentType;
  totalMarks: number;
  passingMarks: number;
  dueDate: string;
  instructions: string | null;
  status: AssessmentStatus;
  assignedAt: string | null;
  submittedCount: number;
  totalStudents: number;
  averagePct: number | null;
  attachmentProvider: AssessmentStorageProvider | null;
  attachmentStorageKey: string | null;
  attachmentUrl: string | null;
  attachmentFileId: string | null;
  attachmentFileName: string | null;
  createdByUserId: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface AssessmentSubmissionDTO {
  id: string;
  schoolId: string;
  assessmentId: string;
  studentId: string;
  studentName: string;
  admissionNumber: string;
  rollNumber: string;
  status: AssessmentSubmissionStatus;
  submittedAt: string | null;
  marksObtained: number | null;
  remarks: string | null;
  attachmentProvider: AssessmentStorageProvider | null;
  attachmentStorageKey: string | null;
  attachmentUrl: string | null;
  attachmentFileId: string | null;
  attachmentFileName: string | null;
  evaluatedByUserId: string | null;
  evaluatedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AssessmentAnalyticsDTO {
  byType: Array<{
    type: AssessmentType;
    label: string;
    averagePct: number;
    count: number;
  }>;
  topPerformers: Array<{
    studentId: string;
    studentName: string;
    admissionNumber: string;
    averagePct: number;
    assessmentsCount: number;
  }>;
}

export interface StudentAssessmentItemDTO {
  assessment: AssessmentDTO;
  mySubmission: AssessmentSubmissionDTO | null;
}

export interface AssessmentsWorkspaceResponse {
  canManage: boolean;
  storage: {
    activeProvider: AssessmentStorageProvider;
    imagekitConfigured: boolean;
    r2Configured: boolean;
    maxFileSizeBytes: number;
  };
  filters: {
    academicYear: string;
    className: string;
    sectionName: string;
    subjectName: string;
    type: "ALL" | AssessmentType;
    submissionStatus: "ALL" | AssessmentSubmissionStatus;
    assessmentId: string;
    search: string;
  };
  filterOptions: {
    academicYears: string[];
    classes: Array<{ className: string; sectionName: string; label: string }>;
    subjects: string[];
  };
  stats: {
    total: number;
    assigned: number;
    evaluated: number;
    pending: number;
    inProgress: number;
    notAssigned: number;
    completionPct: number;
  };
  assessments: AssessmentDTO[];
  submissions: AssessmentSubmissionDTO[];
  analytics: AssessmentAnalyticsDTO;
  studentAssessments: StudentAssessmentItemDTO[];
}
