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
