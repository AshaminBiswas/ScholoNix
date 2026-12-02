import type { FeatureModuleKey } from "@/modules/platform/feature-engine";

export type SchoolPortalId = "student" | "parent" | "teacher" | "admin";

export interface SchoolPortalDefinition {
  id: SchoolPortalId;
  name: string;
  shortLabel: string;
  description: string;
  moduleKey: FeatureModuleKey;
  primaryRoles: readonly string[];
}

export const SCHOOL_PORTAL_DEFINITIONS: Record<SchoolPortalId, SchoolPortalDefinition> = {
  student: {
    id: "student",
    name: "Student Portal",
    shortLabel: "Student",
    description: "Academic profile, daily attendance, subjects, exams, fees, and notices.",
    moduleKey: "portalStudent",
    primaryRoles: ["STUDENT"],
  },
  parent: {
    id: "parent",
    name: "Parent Portal",
    shortLabel: "Parent",
    description: "Linked children switcher, attendance, fee dues & receipts, results, and messages.",
    moduleKey: "portalParent",
    primaryRoles: ["PARENT", "GUARDIAN"],
  },
  teacher: {
    id: "teacher",
    name: "Teacher Portal",
    shortLabel: "Teacher",
    description: "Assigned classes & subjects, student attendance, student links, and leave tools.",
    moduleKey: "portalTeacher",
    primaryRoles: ["TEACHER"],
  },
  admin: {
    id: "admin",
    name: "School Admin Portal",
    shortLabel: "School Admin",
    description: "Central tenant management across admissions, academics, staff, finance, and reports.",
    moduleKey: "portalAdmin",
    primaryRoles: ["SCHOOL_ADMIN", "PRINCIPAL", "ACCOUNTANT", "STAFF"],
  },
};

export function resolvePrimaryPortalForRole(role?: string | null): SchoolPortalId {
  const upper = String(role || "").trim().toUpperCase();
  if (upper === "STUDENT") return "student";
  if (upper === "PARENT" || upper === "GUARDIAN") return "parent";
  if (upper === "TEACHER") return "teacher";
  return "admin";
}

export function buildPortalPath(schoolSlug: string, portal: SchoolPortalId): string {
  const cleanSlug = schoolSlug.trim();
  if (portal === "admin") return `/${cleanSlug}`;
  return `/${cleanSlug}/${portal}`;
}

export function canRoleAccessPortal(role: string | undefined | null, portal: SchoolPortalId): boolean {
  const upper = String(role || "").trim().toUpperCase();
  if (
    upper === "PLATFORM_SUPER_ADMIN" ||
    upper === "SCHOOL_ADMIN" ||
    upper === "PRINCIPAL"
  ) {
    // School leadership and Platform Admins can access School Admin Portal and preview all portals
    return true;
  }

  if (upper === "ACCOUNTANT" || upper === "STAFF") {
    return portal === "admin";
  }

  if (upper === "TEACHER") {
    return portal === "teacher";
  }

  if (upper === "PARENT" || upper === "GUARDIAN") {
    return portal === "parent";
  }

  if (upper === "STUDENT") {
    return portal === "student";
  }

  return false;
}

export type PortalHelpdeskCategory =
  | "ATTENDANCE"
  | "EXAMS"
  | "FEES"
  | "TIMETABLE"
  | "TRANSPORT"
  | "GENERAL";

export type PortalHelpdeskStatus = "OPEN" | "IN_REVIEW" | "RESOLVED";

export interface PortalHelpdeskRequestItem {
  id: string;
  schoolId: string;
  requesterUserId: string;
  requesterRole: string;
  requesterName: string;
  studentId: string | null;
  studentName: string | null;
  category: PortalHelpdeskCategory;
  subject: string;
  message: string;
  status: PortalHelpdeskStatus;
  replyNote: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PortalNotificationItem {
  id: string;
  title: string;
  message: string;
  category: string;
  createdAt: string;
  isRead: boolean;
}

export interface PortalSchoolInfoSummary {
  name: string;
  code: string;
  category: string;
  affiliationBoard: string;
  city: string;
  state: string;
}

export interface PortalExamScheduleItem {
  id: string;
  examId: string;
  examTitle: string;
  term: string;
  subjectName: string;
  examDate: string;
  startTime: string;
  endTime: string;
  roomName: string | null;
  maxMarks: number;
}

export interface StudentPortalPayload {
  linked: boolean;
  isPreviewMode: boolean;
  schoolInfo?: PortalSchoolInfoSummary | null;
  studentOptions?: Array<{ id: string; studentName: string; grade: string; section: string }>;
  student: {
    id: string;
    admissionNumber: string;
    studentName: string;
    currentGrade: string;
    currentSection: string;
    currentAcademicYear: string;
    currentRollNumber: string | null;
    status: string;
    guardianName: string;
    guardianPhone: string;
  } | null;
  attendanceSummary: {
    presentDays: number;
    absentDays: number;
    lateDays?: number;
    leaveDays: number;
    attendancePct: number;
    publishedToParents?: boolean;
    recent: Array<{ id: string; date: string; status: string; remarks: string | null }>;
  };
  subjects: Array<{
    id: string;
    code: string;
    name: string;
    category: string;
    teacherName: string | null;
    weeklyPeriods: number;
  }>;
  homework: Array<{
    id: string;
    subject: string;
    title: string;
    dueDate: string;
    status: string;
  }>;
  examResults: Array<{
    id: string;
    term: string;
    subject: string;
    marksObtained: number;
    maxMarks: number;
    grade: string;
  }>;
  feeSummary: {
    totalFeePaise: number;
    concessionPaise: number;
    paidPaise: number;
    outstandingPaise: number;
    recentReceipts: Array<{
      id: string;
      receiptNumber: string;
      feeHead: string;
      amountPaise: number;
      paymentDate: string;
      paymentMode: string;
    }>;
  };
  notices: Array<{
    id: string;
    title: string;
    body: string;
    date: string;
    type: string;
    startTime?: string | null;
    endTime?: string | null;
    venue?: string | null;
    classScope?: string | null;
  }>;
  timetableSlots?: Array<{
    id: string;
    dayOfWeek: string;
    periodNumber: number;
    startTime: string;
    endTime: string;
    subjectName: string;
    teacherName: string | null;
    roomNumber: string | null;
  }>;
  publishedExamSchedules?: PortalExamScheduleItem[];
  notifications?: PortalNotificationItem[];
  helpdeskRequests?: PortalHelpdeskRequestItem[];
}

export interface ParentPortalPayload {
  linked: boolean;
  isPreviewMode: boolean;
  schoolInfo?: PortalSchoolInfoSummary | null;
  guardian: {
    id: string;
    fullName: string;
    phone: string;
    email: string | null;
  } | null;
  children: Array<{
    studentId: string;
    studentName: string;
    admissionNumber: string;
    grade: string;
    section: string;
    relation: string;
  }>;
  selectedChild: StudentPortalPayload["student"];
  attendanceSummary: StudentPortalPayload["attendanceSummary"];
  examResults: StudentPortalPayload["examResults"];
  homework: StudentPortalPayload["homework"];
  feeSummary: StudentPortalPayload["feeSummary"];
  communications: Array<{
    id: string;
    senderName: string;
    subject: string | null;
    body: string;
    channel: string;
    createdAt: string;
  }>;
  teachers: Array<{
    id: string;
    fullName: string;
    designation: string;
    subjectName: string | null;
    canCommunicate: boolean;
  }>;
  upcomingEvents?: Array<{
    id: string;
    title: string;
    eventType: string;
    startDate: string;
    startTime?: string | null;
    endTime?: string | null;
    venue?: string | null;
    description?: string | null;
    classScope?: string | null;
  }>;
  timetableSlots?: StudentPortalPayload["timetableSlots"];
  publishedExamSchedules?: PortalExamScheduleItem[];
  notifications?: PortalNotificationItem[];
  helpdeskRequests?: PortalHelpdeskRequestItem[];
}

export interface TeacherPortalPayload {
  linked: boolean;
  isPreviewMode: boolean;
  teacherOptions?: Array<{ id: string; fullName: string; department: string }>;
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
    subjectName: string;
    academicYear: string;
    weeklyPeriods: number;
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
  linkedGuardians: Array<{
    id: string;
    guardianId: string;
    guardianName: string;
    phone: string;
    relationType: string;
    canCommunicate: boolean;
  }>;
  upcomingEvents: Array<{
    id: string;
    title: string;
    eventType: string;
    startDate: string;
    startTime?: string | null;
    endTime?: string | null;
    venue?: string | null;
    description?: string | null;
    classScope?: string | null;
  }>;
  timetableSlots?: Array<{
    id: string;
    className: string;
    sectionName: string;
    dayOfWeek: string;
    periodNumber: number;
    startTime: string;
    endTime: string;
    subjectName: string;
    roomNumber: string | null;
  }>;
}
