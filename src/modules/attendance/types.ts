export type AttendanceNavSection =
  | "mark"
  | "sessions"
  | "calendar"
  | "corrections"
  | "settings";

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
}
