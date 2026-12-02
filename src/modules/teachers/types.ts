export type TeacherNavSection = "directory" | "assignments" | "workload" | "profile";

export type TeacherPortalStatus = "NOT_INVITED" | "INVITED" | "ACTIVE" | "SUSPENDED";
export type TeacherLifecycleStatus = "ACTIVE" | "ON_LEAVE" | "INACTIVE" | "ARCHIVED";

export type TeacherSortField =
  | "fullName"
  | "employeeCode"
  | "department"
  | "weeklyLoadPeriods"
  | "status"
  | "createdAt";

export interface TeacherClassAllocation {
  className: string;
  sectionName: string;
  subjectName?: string | null;
  isClassTeacher: boolean;
  weeklyPeriods: number;
}

export interface TeacherStudentLinkRecord {
  id: string;
  schoolId: string;
  teacherId: string;
  studentId: string;
  studentName: string;
  admissionNumber: string | null;
  guardianId: string | null;
  guardianName: string | null;
  academicYear: string | null;
  className: string | null;
  sectionName: string | null;
  subjectName: string | null;
  relationType: string;
  isClassTeacher: boolean;
  isActive: boolean;
  linkedAt: string;
}

export interface TeacherGuardianLinkRecord {
  id: string;
  schoolId: string;
  teacherId: string;
  guardianId: string;
  guardianName: string;
  guardianPhone: string | null;
  guardianEmail: string | null;
  studentId: string | null;
  studentName: string | null;
  relationType: string;
  canCommunicate: boolean;
  isActive: boolean;
  linkedAt: string;
}

export type TeacherDocumentCategory =
  | "QUALIFICATION_CERTIFICATE"
  | "EXPERIENCE_LETTER"
  | "ID_PROOF"
  | "APPOINTMENT_LETTER"
  | "RESUME"
  | "OTHER";

export interface TeacherDocumentSummary {
  id: string;
  teacherId: string;
  title: string;
  category: TeacherDocumentCategory;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedByName: string;
  uploadedAt: string;
}

export interface TeacherEmploymentDetails {
  employmentType: string | null;
  specialization: string | null;
  institution: string | null;
  yearOfPassing: string | null;
  percentageOrCgpa: string | null;
  workLocation: string | null;
  previousOrganization: string | null;
  teacherRole: string | null;
  hodDepartment: string | null;
  timetableGroup: string | null;
}

export interface TeacherTimetableSlotSummary {
  id: string;
  className: string;
  sectionName: string;
  dayOfWeek: string;
  periodNumber: number;
  startTime: string;
  endTime: string;
  subjectName: string;
  roomNumber: string | null;
}

export interface TeacherRecord {
  id: string;
  schoolId: string;
  userId: string | null;
  employeeCode: string;
  fullName: string;
  phone: string;
  email: string | null;
  gender: string | null;
  department: string;
  designation: string;
  qualification: string | null;
  experienceYears: number;
  joiningDate: string | null;
  subjects: string[];
  allocations: TeacherClassAllocation[];
  weeklyLoadPeriods: number;
  portalStatus: TeacherPortalStatus;
  status: TeacherLifecycleStatus;
  notes: string | null;
  studentLinks?: TeacherStudentLinkRecord[];
  guardianLinks?: TeacherGuardianLinkRecord[];
  documents?: TeacherDocumentSummary[];
  employmentDetails?: TeacherEmploymentDetails | null;
  timetableSlots?: TeacherTimetableSlotSummary[];
  createdAt: string;
  updatedAt: string;
}

export interface TeacherFilterParams {
  search?: string;
  department?: string;
  status?: "ALL" | TeacherLifecycleStatus;
  portalStatus?: "ALL" | TeacherPortalStatus;
  classTeacherOnly?: boolean;
  sortBy?: TeacherSortField;
  sortDir?: "asc" | "desc";
  page?: number;
  pageSize?: number;
}

export interface TeacherDashboardAnalytics {
  kpis: {
    totalTeachers: number;
    activeTeachers: number;
    onLeaveCount: number;
    classTeachersCount: number;
    avgWeeklyPeriods: number;
    portalActivated: number;
    portalActivationPct: number;
  };
  departmentSlices: Array<{ label: string; count: number; percentage: number; color: string }>;
  portalSlices: Array<{ label: string; count: number; percentage: number; color: string }>;
  departmentWorkload: Array<{
    department: string;
    teacherCount: number;
    totalPeriods: number;
    avgPeriods: number;
  }>;
}

export interface TeacherWorkspaceSnapshot {
  schoolId: string;
  schoolName: string;
  schoolSlug: string;
  teachers: TeacherRecord[];
  availableClasses: string[];
  availableSections: string[];
  availableSubjects: string[];
  departments: string[];
}
