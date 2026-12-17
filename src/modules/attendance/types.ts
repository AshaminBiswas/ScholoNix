import type {
  CalendarAudienceRole,
  EventSubType,
  ExamCategoryType,
  HolidayCategoryType,
} from "@/modules/academics/calendar-utils";

export type AttendanceNavSection =
  | "dashboard"
  | "mark"
  | "sessions"
  | "reports"
  | "calendar"
  | "corrections"
  | "leaves"
  | "settings";

export interface AttendanceCorrectionRequestRecord {
  id: string;
  schoolId: string;
  sessionId: string;
  studentId: string;
  studentName: string;
  className: string;
  sectionName: string;
  attendanceDate: string;
  previousStatus: StudentMarkStatus;
  requestedStatus: StudentMarkStatus;
  reason: string;
  requestedById: string;
  requestedByName: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  reviewedByName: string | null;
  reviewNote: string | null;
  createdAt: string;
  reviewedAt: string | null;
}

export interface MonthlyStudentAttendanceRow {
  studentId: string;
  admissionNumber: string;
  studentName: string;
  rollNumber: string | null;
  presentCount: number;
  absentCount: number;
  lateCount: number;
  leaveCount: number;
  halfDayCount: number;
  excusedCount: number;
  totalMarkedDays: number;
  attendancePct: number;
}

export interface MonthlyAttendanceReportData {
  month: string;
  className: string;
  sectionName: string;
  sessionsCount: number;
  overallPresentPct: number;
  rows: MonthlyStudentAttendanceRow[];
}

export type AttendancePolicyMode = "DAILY_START" | "EVERY_CLASS" | "BOTH";
export type AttendanceSessionMode = "DAILY_START" | "EVERY_CLASS";

export type StudentMarkStatus =
  | "PRESENT"
  | "ABSENT"
  | "LATE"
  | "HALF_DAY"
  | "EXCUSED"
  | "LEAVE"
  | "HOLIDAY";

export type CalendarEventType =
  | "HOLIDAY"
  | "EXAM"
  | "PTM"
  | "ACADEMIC"
  | "ACTIVITY";

export interface TeacherAssignedSlot {
  className: string;
  sectionName: string;
  subjectName: string;
  isClassTeacher: boolean;
  weeklyPeriods: number;
}

export interface AttendanceStudentItem {
  id: string;
  admissionNumber: string;
  studentName: string;
  currentGrade: string;
  currentSection: string;
  rollNumber: string | null;
}

export interface AttendanceSettingRecord {
  id: string;
  schoolId: string;
  attendanceMode: AttendancePolicyMode;
  schoolTimezone: string;
  requireReasonOnEdit: boolean;
  allowTeacherAllClasses: boolean;
  lockAfterDays: number;
  calendarFeedToken: string;
}

export interface AttendanceRolePermissionRecord {
  role: string;
  canMark: boolean;
  canEdit: boolean;
  canApprove: boolean;
  canViewReports: boolean;
}

export interface AttendanceExtendedPolicyConfig {
  attendanceMethod: string;
  workingDays: string[];
  workingDaysInMonth: number;
  excludeHolidays: boolean;
  excludeNonWorkingDays: boolean;
  lateThresholdMinutes: number;
  earlyDepartureMinutes: number;
  absentAfterMinutes: number;
  minimumAttendancePct: number;
  parentVisibility: {
    showToParents: boolean;
    showDaily: boolean;
    showPercentage: boolean;
    showLateLeave: boolean;
    onlyPublished: boolean;
  };
  notifications: {
    dailySummary: boolean;
    onAbsence: boolean;
    onLate: boolean;
    onLeaveApproval: boolean;
    monthlyReport: boolean;
  };
  integrations: {
    timetable: boolean;
    calendar: boolean;
    examinations: boolean;
    reports: boolean;
  };
  auditEnabled: boolean;
  rolePermissions: AttendanceRolePermissionRecord[];
}

export interface AttendanceEntryRecord {
  id: string;
  schoolId: string;
  sessionId: string;
  studentId: string;
  studentName: string;
  admissionNumber: string;
  rollNumber: string | null;
  status: StudentMarkStatus;
  remarks: string | null;
  markedByName: string;
}

export interface AttendanceSessionRecord {
  id: string;
  schoolId: string;
  academicYear: string;
  attendanceDate: string;
  mode: AttendanceSessionMode;
  className: string;
  sectionName: string;
  subjectName: string;
  periodLabel: string;
  teacherProfileId: string | null;
  teacherName: string | null;
  markedByName: string;
  totalStudents: number;
  presentCount: number;
  absentCount: number;
  lateCount: number;
  leaveCount: number;
  status: "SUBMITTED" | "LOCKED";
  updatedAt: string;
  entries?: AttendanceEntryRecord[];
}

export interface AttendanceCorrectionRecord {
  id: string;
  schoolId: string;
  sessionId: string;
  studentId: string;
  studentName: string;
  attendanceDate: string;
  previousStatus: StudentMarkStatus;
  newStatus: StudentMarkStatus;
  reason: string;
  correctedByName: string;
  createdAt: string;
}

export interface SchoolCalendarEventRecord {
  id: string;
  schoolId: string;
  title: string;
  eventType: CalendarEventType;
  startDate: string;
  endDate: string;
  isAllDay: boolean;
  startTime: string | null;
  endTime: string | null;
  description: string | null;
  classScope: string | null;
  venue?: string | null;
  audienceRoles?: CalendarAudienceRole[];
  holidayCategory?: HolidayCategoryType | null;
  examCategory?: ExamCategoryType | null;
  examTermName?: string | null;
  eventCategory?: string | null;
  eventSubType?: EventSubType | null;
  googleEventId: string | null;
  syncStatus: string;
  googleTemplateUrl: string;
}

export interface AttendanceAnalytics {
  totalSessionsOnDate: number;
  dailyStartSessionsCount: number;
  subjectSessionsCount: number;
  studentsMarkedOnDate: number;
  presentRatePct: number;
  absentCount: number;
  correctionsCount: number;
  upcomingHolidaysCount: number;
  isSelectedDateHoliday: boolean;
  selectedDateHolidayTitle: string | null;
}

export interface AttendanceWorkspaceSnapshot {
  schoolId: string;
  schoolName: string;
  schoolSlug: string;
  academicYear: string;
  selectedDate: string;
  setting: AttendanceSettingRecord;
  googleOAuthConfigured: boolean;
  teacherRestrictedView: boolean;
  teacherName: string | null;
  assignedSlots: TeacherAssignedSlot[];
  availableClasses: Array<{
    name: string;
    sections: string[];
    subjects: string[];
    classTeacherBySection?: Record<string, string>;
  }>;
  students: AttendanceStudentItem[];
  sessionsOnDate: AttendanceSessionRecord[];
  recentSessions: AttendanceSessionRecord[];
  corrections: AttendanceCorrectionRecord[];
  calendarEvents: SchoolCalendarEventRecord[];
  extendedPolicy?: AttendanceExtendedPolicyConfig;
  sessionNotes?: Record<string, string>;
}
