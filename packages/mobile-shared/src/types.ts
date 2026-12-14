export type MobileAppSurface = "campus" | "driver";

export type CampusRole = "PARENT" | "GUARDIAN" | "TEACHER" | "STUDENT";

export type DriverRole = "DRIVER" | "STAFF" | "SCHOOL_ADMIN";

export type MobileLocale = "en" | "hi" | "ar";

export interface MobileEntitlementSnapshot {
  planTier: string;
  planCode: string;
  planName: string;
  modules: Record<string, boolean>;
  limits: Record<string, number>;
}

export interface MobileSubscriptionLifecycle {
  state: "TRIALING" | "ACTIVE" | "GRACE_PERIOD" | "PAST_DUE" | "SUSPENDED" | "CANCELLED";
  isOperationalAllowed: boolean;
  isExportAllowed: boolean;
  trialEndsAt: string | null;
}

export interface MobileSessionPayload {
  token: string;
  expiresAt: string;
  user: {
    id: string;
    loginId?: string | null;
    name: string;
    email: string | null;
    phone: string | null;
    role: string;
    authorizedRoles?: string[];
    activeRole?: string;
    schoolId: string;
    mustChangePassword?: boolean;
    passwordStatus?: string;
  };
  school: {
    id: string;
    name: string;
    slug: string;
    country: string;
    logoUrl?: string | null;
  };
  entitlements: MobileEntitlementSnapshot;
  lifecycle: MobileSubscriptionLifecycle;
}

export type CampusTabId =
  | "home"
  | "attendance"
  | "fees"
  | "bus"
  | "notices"
  | "marks"
  | "timetable"
  | "homework"
  | "results"
  | "chat";

export type DriverTabId = "route" | "passengers" | "trip" | "sos";

export interface MobileTabItem<T extends string = string> {
  id: T;
  labelKey: string;
  requiredModule?: string;
  enabled: boolean;
}

export interface MobileParentChildSummary {
  studentId: string;
  studentName: string;
  admissionNumber: string;
  rollNumber?: string | null;
  photoUrl?: string | null;
  grade: string;
  section: string;
  relation: string;
}

export interface MobileParentDashboardData {
  linked: boolean;
  guardian: {
    id: string;
    fullName: string;
    phone: string;
    email: string | null;
  } | null;
  children: MobileParentChildSummary[];
  selectedChild: {
    id: string;
    studentName: string;
    admissionNumber: string;
    grade: string;
    section: string;
    rollNumber?: string | null;
    status: string;
    photoUrl?: string | null;
  } | null;
  attendanceSummary?: {
    totalDays?: number;
    presentDays: number;
    absentDays: number;
    lateDays?: number;
    leaveDays?: number;
    attendancePercentage?: number;
    attendancePct?: number;
    recentRecords?: Array<{
      date: string;
      status: string;
    }>;
    recent?: Array<{
      date: string;
      status: string;
    }>;
  } | null;
  feeSummary?: {
    totalAmount?: number;
    paidAmount?: number;
    dueAmount?: number;
    pendingCount?: number;
    recentReceipts?: Array<{
      receiptNumber?: string;
      amount?: number;
      paidAt?: string;
      status?: string;
    }>;
  } | null;
  examResults?: Array<{
    examTitle: string;
    subjectName?: string;
    marksObtained?: number | null;
    maxMarks?: number | null;
    grade?: string | null;
    percentage?: number | null;
  }>;
  communications?: Array<{
    id: string;
    senderName: string;
    subject: string | null;
    body: string;
    channel: string;
    createdAt: string;
  }>;
  upcomingEvents?: Array<{
    id: string;
    title: string;
    eventType: string;
    startDate: string;
    venue?: string | null;
  }>;
  homework?: Array<{
    id: string;
    title: string;
    subjectName?: string;
    dueDate?: string | null;
    assignedAt?: string | null;
    teacherName?: string | null;
    description?: string | null;
    attachmentName?: string | null;
    attachmentSizeLabel?: string | null;
    submittedAt?: string | null;
    status?: string;
  }>;
  timetableSlots?: Array<{
    day: string;
    periodNumber: number;
    subjectName: string;
    teacherName?: string | null;
    startTime?: string;
    endTime?: string;
  }>;
  publishedExamSchedules?: Array<{
    id: string;
    title: string;
    examType?: string;
    academicYear?: string;
    term?: string;
    startDate: string;
    endDate: string;
    status?: string;
    papers?: Array<{
      id?: string;
      subjectName: string;
      examDate: string;
      startTime?: string;
      endTime?: string;
      roomName?: string | null;
    }>;
  }>;
}

export interface MobileTeacherDashboardData {
  linked: boolean;
  teacher: {
    id: string;
    employeeCode: string;
    fullName: string;
    email: string | null;
    phone: string;
    department: string;
    designation: string;
    weeklyLoadPeriods: number;
    subjects: string[];
    assignedClasses: string[];
  } | null;
  classAssignments: Array<{
    id: string;
    className: string;
    sectionName?: string;
    subjectName: string;
    academicYear: string;
    weeklyPeriods: number;
    isClassTeacher?: boolean;
  }>;
  linkedStudents: Array<{
    id: string;
    studentId: string;
    studentName: string;
    className: string | null;
    sectionName: string | null;
    subjectName: string | null;
    relationType: string;
    isClassTeacher: boolean;
  }>;
  timetableSlots?: Array<{
    day: string;
    periodNumber: number;
    subjectName: string;
    className: string;
    sectionName?: string;
    startTime?: string;
    endTime?: string;
  }>;
  assignedTasks?: Array<{
    id: string;
    title: string;
    dueDate?: string | null;
    status: string;
    priority?: string;
  }>;
  communications?: Array<{
    id: string;
    senderName: string;
    subject: string | null;
    body: string;
    createdAt: string;
  }>;
}

export interface MobileStudentDashboardData {
  linked: boolean;
  student: {
    id: string;
    studentName: string;
    admissionNumber: string;
    grade: string;
    section: string;
    rollNumber?: string | null;
    status: string;
    photoUrl?: string | null;
  } | null;
  attendanceSummary?: MobileParentDashboardData["attendanceSummary"];
  examResults?: MobileParentDashboardData["examResults"];
  feeSummary?: MobileParentDashboardData["feeSummary"];
  communications?: MobileParentDashboardData["communications"];
  homework?: MobileParentDashboardData["homework"];
  timetableSlots?: MobileParentDashboardData["timetableSlots"];
  publishedExamSchedules?: MobileParentDashboardData["publishedExamSchedules"];
}

export interface MobileStudyResourceItem {
  id: string;
  title: string;
  description: string | null;
  resourceType: "PDF" | "NOTES" | "WORKSHEET" | "PRESENTATION" | string;
  className: string;
  sectionName: string;
  subjectName: string;
  folderName: string;
  fileName: string | null;
  fileExtension: string | null;
  fileSizeBytes: number | null;
  noteContent: string | null;
  externalUrl: string | null;
  uploadedByName: string;
  downloadCount: number;
  uploadedAt: string;
}

export interface MobileStudyResourcesResponse {
  success: boolean;
  workspace: {
    items: MobileStudyResourceItem[];
  };
}

export interface MobileTransportData {
  assigned: boolean;
  busNumber: string;
  registrationNumber: string;
  capacity: number;
  routeName: string;
  routeCode: string;
  yourStop: string;
  pickupTime: string;
  dropTime: string;
  driverName: string;
  driverPhone: string | null;
  attendantName: string | null;
  attendantPhone: string | null;
  stops: Array<{
    id: string;
    stopName: string;
    pickupTime: string;
    dropTime: string;
    sequenceOrder: number;
  }>;
  activeTrip: {
    id: string;
    status: string;
    currentLat: number | null;
    currentLng: number | null;
    speedKmh: number | null;
    updatedAt: string;
  } | null;
}

export type RawAttendanceSummary = MobileParentDashboardData["attendanceSummary"];

export interface NormalizedAttendanceSummary {
  totalDays: number;
  presentDays: number;
  absentDays: number;
  lateDays: number;
  leaveDays: number;
  attendancePercentage: number;
  recentRecords: Array<{ date: string; status: string }>;
}

/** Returns a finite attendance percentage (0-100), handling backend `attendancePct` and avoiding `NaN`. */
export function getSafeAttendancePct(raw: RawAttendanceSummary | undefined): number {
  if (!raw) return 0;
  const candidate =
    typeof raw.attendancePercentage === "number" && Number.isFinite(raw.attendancePercentage)
      ? raw.attendancePercentage
      : typeof raw.attendancePct === "number" && Number.isFinite(raw.attendancePct)
        ? raw.attendancePct
        : null;
  if (candidate !== null) return Math.max(0, Math.min(100, candidate));

  const present = Number.isFinite(Number(raw.presentDays)) ? Number(raw.presentDays) : 0;
  const absent = Number.isFinite(Number(raw.absentDays)) ? Number(raw.absentDays) : 0;
  const late = Number.isFinite(Number(raw.lateDays)) ? Number(raw.lateDays) : 0;
  const leave = Number.isFinite(Number(raw.leaveDays)) ? Number(raw.leaveDays) : 0;
  const total =
    typeof raw.totalDays === "number" && Number.isFinite(raw.totalDays)
      ? raw.totalDays
      : present + absent + late + leave;
  if (total <= 0) return 0;
  return Math.round(((present + late) / total) * 100);
}

/** Normalizes `StudentPortalPayload` / `ParentPortalPayload` attendanceSummary into the mobile shape. */
export function normalizeAttendanceSummary(
  raw: RawAttendanceSummary | undefined,
): NormalizedAttendanceSummary | null {
  if (!raw) return null;
  const presentDays = Number.isFinite(Number(raw.presentDays)) ? Number(raw.presentDays) : 0;
  const absentDays = Number.isFinite(Number(raw.absentDays)) ? Number(raw.absentDays) : 0;
  const lateDays = Number.isFinite(Number(raw.lateDays)) ? Number(raw.lateDays) : 0;
  const leaveDays = Number.isFinite(Number(raw.leaveDays)) ? Number(raw.leaveDays) : 0;
  const totalDays =
    typeof raw.totalDays === "number" && Number.isFinite(raw.totalDays)
      ? raw.totalDays
      : presentDays + absentDays + lateDays + leaveDays;
  const recentRecords = Array.isArray(raw.recentRecords)
    ? raw.recentRecords
    : Array.isArray(raw.recent)
      ? raw.recent
      : [];

  return {
    totalDays,
    presentDays,
    absentDays,
    lateDays,
    leaveDays,
    attendancePercentage: getSafeAttendancePct(raw),
    recentRecords,
  };
}
