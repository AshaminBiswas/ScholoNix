export type CalendarAudienceRole =
  | "ALL"
  | "ADMIN_STAFF"
  | "TEACHERS"
  | "STUDENTS"
  | "PARENTS";

export const CALENDAR_AUDIENCE_ROLES: readonly CalendarAudienceRole[] = [
  "ALL",
  "ADMIN_STAFF",
  "TEACHERS",
  "STUDENTS",
  "PARENTS",
] as const;

export type AcademicWeekdayKey =
  | "MON"
  | "TUE"
  | "WED"
  | "THU"
  | "FRI"
  | "SAT"
  | "SUN";

export const TIMETABLE_DAYS: readonly AcademicWeekdayKey[] = [
  "MON",
  "TUE",
  "WED",
  "THU",
  "FRI",
  "SAT",
] as const;

export interface TimetableExtendedSettings {
  academicYear: string;
  defaultTerm: string;
  defaultTimetableType: "CLASS" | "TEACHER" | "ROOM" | "COMBINED";
  timetableCycle: "WEEKLY_MON_SAT" | "WEEKLY_MON_FRI" | "BI_WEEKLY";
  schoolEndTime: string;
  // Additional options
  enableRoomAllocation: boolean;
  allowConflictsCheck: boolean;
  enableTeacherWorkload: boolean;
  enableAutoSaveDraft: boolean;
  // Period Configuration
  periodLabelStyle: "NUMERIC" | "PREFIXED";
  includeZeroPeriod: boolean;
  zeroPeriodMinutes: number;
  // Break & Lunch
  includeBreak: boolean;
  breakAfterPeriod: number;
  breakDurationMinutes: number;
  includeLunchBreak: boolean;
  lunchAfterPeriod: number;
  lunchDurationMinutes: number;
  // Working Days extra
  halfDayWeekday: "NONE" | AcademicWeekdayKey;
  halfDayMaxPeriods: number;
  // Timetable Rules
  maxConsecutiveTeacherPeriods: number;
  maxConsecutiveSameSubject: number;
  avoidHeavyEdgePeriods: boolean;
  lockPublishedEdits: boolean;
  // Conflict Settings
  blockTeacherOverlap: boolean;
  blockRoomOverlap: boolean;
  blockClassDoubleBooking: boolean;
  warnDailyTeacherCap: boolean;
  maxTeacherPeriodsPerDay: number;
  // Auto Assignment
  autoAssignStrategy: "BALANCED" | "MORNING_CORE" | "AVAILABILITY_FIRST";
  respectWeeklyTargets: boolean;
  preferHomeroom: boolean;
  preferSubjectDefaultTeacher: boolean;
  // Display & Print
  timeFormat: "12H" | "24H";
  showTeacherInCell: boolean;
  showRoomInCell: boolean;
  showSubjectCodeInPrint: boolean;
  printOrientation: "LANDSCAPE" | "PORTRAIT";
  // Notifications
  notifyTeachersOnPublish: boolean;
  notifyStudentsOnChange: boolean;
  sendConflictSummaryToAdmin: boolean;
  reminderLeadMinutes: number;
  // Advanced
  defaultPublishStatus: "DRAFT" | "PUBLISHED";
}

export const DEFAULT_TIMETABLE_EXTENDED_SETTINGS: TimetableExtendedSettings = {
  academicYear: "2026 – 2027",
  defaultTerm: "Term 1",
  defaultTimetableType: "CLASS",
  timetableCycle: "WEEKLY_MON_SAT",
  schoolEndTime: "14:30",
  enableRoomAllocation: true,
  allowConflictsCheck: true,
  enableTeacherWorkload: true,
  enableAutoSaveDraft: true,
  periodLabelStyle: "NUMERIC",
  includeZeroPeriod: false,
  zeroPeriodMinutes: 15,
  includeBreak: true,
  breakAfterPeriod: 3,
  breakDurationMinutes: 15,
  includeLunchBreak: true,
  lunchAfterPeriod: 5,
  lunchDurationMinutes: 30,
  halfDayWeekday: "NONE",
  halfDayMaxPeriods: 4,
  maxConsecutiveTeacherPeriods: 3,
  maxConsecutiveSameSubject: 2,
  avoidHeavyEdgePeriods: true,
  lockPublishedEdits: false,
  blockTeacherOverlap: true,
  blockRoomOverlap: true,
  blockClassDoubleBooking: true,
  warnDailyTeacherCap: true,
  maxTeacherPeriodsPerDay: 6,
  autoAssignStrategy: "BALANCED",
  respectWeeklyTargets: true,
  preferHomeroom: true,
  preferSubjectDefaultTeacher: true,
  timeFormat: "12H",
  showTeacherInCell: true,
  showRoomInCell: true,
  showSubjectCodeInPrint: false,
  printOrientation: "LANDSCAPE",
  notifyTeachersOnPublish: true,
  notifyStudentsOnChange: false,
  sendConflictSummaryToAdmin: true,
  reminderLeadMinutes: 10,
  defaultPublishStatus: "DRAFT",
};

export interface AcademicWorkingDaysConfig {
  workingWeekdays: AcademicWeekdayKey[];
  alternateSaturdaysOff: boolean;
  periodsPerDay: number;
  periodDurationMinutes: number;
  schoolStartTime: string;
  extended?: TimetableExtendedSettings;
}

export const DEFAULT_WORKING_DAYS_CONFIG: AcademicWorkingDaysConfig = {
  workingWeekdays: ["MON", "TUE", "WED", "THU", "FRI", "SAT"],
  alternateSaturdaysOff: false,
  periodsPerDay: 7,
  periodDurationMinutes: 45,
  schoolStartTime: "08:00",
  extended: { ...DEFAULT_TIMETABLE_EXTENDED_SETTINGS },
};

const JS_DAY_TO_WEEKDAY: readonly AcademicWeekdayKey[] = [
  "SUN",
  "MON",
  "TUE",
  "WED",
  "THU",
  "FRI",
  "SAT",
];

/**
 * Computes total calendar days, working days, weekend offs, and holidays
 * across an inclusive YYYY-MM-DD range for a tenant's Working Days config.
 */
export function calculateWorkingDaysSummary(params: {
  startDateIso: string;
  endDateIso: string;
  config: AcademicWorkingDaysConfig;
  holidayEvents: Array<{ startDate: string; endDate: string; eventType: string }>;
}): {
  totalDays: number;
  workingDays: number;
  holidayDays: number;
  weekendOffDays: number;
} {
  const startMs = Date.parse(`${params.startDateIso.slice(0, 10)}T00:00:00Z`);
  const endMs = Date.parse(`${params.endDateIso.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs < startMs) {
    return { totalDays: 0, workingDays: 0, holidayDays: 0, weekendOffDays: 0 };
  }

  const workingSet = new Set<AcademicWeekdayKey>(params.config.workingWeekdays);
  const holidayDates = new Set<string>();
  for (const ev of params.holidayEvents) {
    if (ev.eventType !== "HOLIDAY") continue;
    const evStart = Date.parse(`${ev.startDate.slice(0, 10)}T00:00:00Z`);
    const evEnd = Date.parse(`${ev.endDate.slice(0, 10)}T00:00:00Z`);
    if (Number.isNaN(evStart) || Number.isNaN(evEnd)) continue;
    for (let t = evStart; t <= evEnd; t += 86_400_000) {
      holidayDates.add(new Date(t).toISOString().slice(0, 10));
    }
  }

  let totalDays = 0;
  let workingDays = 0;
  let holidayDays = 0;
  let weekendOffDays = 0;

  for (let t = startMs; t <= endMs; t += 86_400_000) {
    totalDays += 1;
    const d = new Date(t);
    const iso = d.toISOString().slice(0, 10);
    const weekday = JS_DAY_TO_WEEKDAY[d.getUTCDay()]!;
    const dayOfMonth = d.getUTCDate();
    const nthOccurrence = Math.ceil(dayOfMonth / 7);
    const isAltSatOff =
      params.config.alternateSaturdaysOff &&
      weekday === "SAT" &&
      (nthOccurrence === 2 || nthOccurrence === 4);

    if (!workingSet.has(weekday) || isAltSatOff) {
      weekendOffDays += 1;
    } else if (holidayDates.has(iso)) {
      holidayDays += 1;
    } else {
      workingDays += 1;
    }
  }

  return { totalDays, workingDays, holidayDays, weekendOffDays };
}

/**
 * Server + Client safe role/audience + classScope visibility rule for school calendar events.
 */
export function isCalendarEventVisibleToRole(params: {
  audienceRoles?: CalendarAudienceRole[] | null;
  classScope?: string | null;
  viewerRole: string;
  viewerClassNames?: string[];
}): boolean {
  const role = params.viewerRole.toUpperCase();
  const isLeadershipOrAdmin =
    role === "SCHOOL_ADMIN" ||
    role === "PRINCIPAL" ||
    role === "PLATFORM_SUPER_ADMIN" ||
    role === "SUPER_ADMIN";

  if (isLeadershipOrAdmin) {
    return true;
  }

  const allowedAudiences =
    params.audienceRoles && params.audienceRoles.length > 0
      ? params.audienceRoles
      : (["ALL"] as CalendarAudienceRole[]);

  if (!allowedAudiences.includes("ALL")) {
    if (role === "TEACHER") {
      if (!allowedAudiences.includes("TEACHERS") && !allowedAudiences.includes("ADMIN_STAFF")) {
        return false;
      }
    } else if (role === "STUDENT") {
      if (!allowedAudiences.includes("STUDENTS")) {
        return false;
      }
    } else if (role === "PARENT" || role === "GUARDIAN") {
      if (!allowedAudiences.includes("PARENTS")) {
        return false;
      }
    } else {
      // Other permitted school staff (ACCOUNTANT, STAFF, HR, etc.)
      if (!allowedAudiences.includes("ADMIN_STAFF")) {
        return false;
      }
    }
  }

  const scope = params.classScope?.trim();
  if (
    scope &&
    scope.toLowerCase() !== "all" &&
    scope.toLowerCase() !== "all classes" &&
    (role === "STUDENT" || role === "PARENT" || role === "GUARDIAN")
  ) {
    const classes = (params.viewerClassNames ?? []).map((c) => c.trim().toLowerCase());
    if (classes.length === 0) return false;
    const scopeLower = scope.toLowerCase();
    return classes.some(
      (c) => scopeLower === c || scopeLower.split(",").map((p) => p.trim()).includes(c),
    );
  }

  return true;
}
