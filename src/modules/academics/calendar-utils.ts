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

export interface TimetablePeriodConfigItem {
  id: string;
  name: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  type: "Academic" | "Break" | "Lunch";
  appliesTo?: string;
  enabled: boolean;
}

export interface TimetableClassWorkingDayRule {
  id: string;
  className: string;
  sectionLabel: string;
  workingDays: AcademicWeekdayKey[];
}

export interface TimetableHolidayItem {
  id: string;
  name: string;
  date: string;
  type: "National" | "Festival" | "School Event" | "Other";
  appliesTo: string;
}

export interface TimetableCustomRuleItem {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
}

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
  periodItems?: TimetablePeriodConfigItem[];
  // Break & Lunch
  includeBreak: boolean;
  breakAfterPeriod: number;
  breakDurationMinutes: number;
  includeLunchBreak: boolean;
  lunchAfterPeriod: number;
  lunchDurationMinutes: number;
  includeBreaksInPeriodCount: boolean;
  applyBreaksToAllClasses: boolean;
  lockBreakTiming: boolean;
  ruleNoBreakOverlap: boolean;
  ruleLunchBetweenPeriods: boolean;
  ruleMinBreak5Mins: boolean;
  allowPerClassBreakTiming: boolean;
  // Working Days extra
  halfDayWeekday: "NONE" | AcademicWeekdayKey;
  halfDayMaxPeriods: number;
  weeklyHolidayDay: "SUNDAY" | "SATURDAY" | "FRIDAY" | "SAT_SUN" | "NONE";
  enableRotationalHoliday: boolean;
  applyWorkingDaysToAllClasses: boolean;
  validateTimetableOnWorkingDaysChange: boolean;
  allowClassWiseWorkingDays: boolean;
  classWorkingDays?: TimetableClassWorkingDayRule[];
  additionalHolidays?: TimetableHolidayItem[];
  // Timetable Rules
  ruleOneTeacherOneClass: boolean;
  ruleOneClassOneSubject: boolean;
  ruleSubjectByClass: boolean;
  ruleRespectTeacherAvailability: boolean;
  ruleRespectRoomAllocation: boolean;
  maxPeriodsTeacherPerWeek: number;
  maxConsecutivePeriods: number;
  minGapBetweenSameSubject: number;
  maxPeriodsSubjectPerDay: number;
  allowSameSubjectConsecutiveDays: boolean;
  balanceTeacherWorkloadEvenly: boolean;
  spreadCoreSubjectsAcrossWeek: boolean;
  enforceBreakBetweenDoubles: boolean;
  preferDedicatedLabRooms: boolean;
  enforceRoomCapacityCheck: boolean;
  customRules?: TimetableCustomRuleItem[];
  maxConsecutiveTeacherPeriods: number;
  maxConsecutiveSameSubject: number;
  avoidHeavyEdgePeriods: boolean;
  lockPublishedEdits: boolean;
  // Conflict Settings
  blockTeacherOverlap: boolean;
  blockRoomOverlap: boolean;
  blockClassDoubleBooking: boolean;
  blockSubjectClash: boolean;
  warnDailyTeacherCap: boolean;
  detectConsecutiveViolation: boolean;
  maxTeacherPeriodsPerDay: number;
  conflictCheckMode: "REAL_TIME" | "ON_SAVE" | "MANUAL";
  preventSaveOnConflict: boolean;
  showConflictSuggestions: boolean;
  conflictSeverityPolicy: "STRICT_BLOCK" | "WARN_NON_CRITICAL";
  highlightConflictCells: boolean;
  allowDraftSaveWithWarnings: boolean;
  validateBreaksAndDaysConflicts: boolean;
  conflictResolutionStrategy:
    | "PREFER_SAME_SUBJECT_TEACHER"
    | "PREFER_FREE_ROOM"
    | "MINIMIZE_MOVE";
  autoSuggestFreeSlots: boolean;
  preserveHomeroomOnResolve: boolean;
  notifyAdminOnBlockedPublish: boolean;
  sendDailyConflictDigest: boolean;
  // Auto Assignment
  autoAssignStrategy: "BALANCED" | "MORNING_CORE" | "AVAILABILITY_FIRST";
  respectWeeklyTargets: boolean;
  preferHomeroom: boolean;
  preferSubjectDefaultTeacher: boolean;
  autoApplyFor: string;
  autoSchedulingMode: "AUTO_RECOMMENDED" | "BALANCED" | "STRICT_RULES" | "FAST_FILL";
  autoBalanceTeacherWorkload: boolean;
  autoAvoidConflicts: boolean;
  autoRespectTeacherAvailability: boolean;
  autoFollowTimetableRules: boolean;
  autoOptimizePeriodDistribution: boolean;
  autoIncludeAllClasses: boolean;
  autoIncludeAllSections: boolean;
  autoIncludeAllSubjects: boolean;
  autoIncludeRooms: boolean;
  autoRegenerateExisting: boolean;
  // Display & Print
  timeFormat: "12H" | "24H";
  showTeacherInCell: boolean;
  showRoomInCell: boolean;
  showSubjectCodeInPrint: boolean;
  printOrientation: "LANDSCAPE" | "PORTRAIT";
  defaultTimetableView: "WEEKLY" | "DAILY" | "TEACHER" | "ROOM";
  defaultStartDay: AcademicWeekdayKey;
  showSubjectTypeInCell: boolean;
  showPeriodDurationInCell: boolean;
  showBreaksInGrid: boolean;
  showLunchInGrid: boolean;
  showPeriodTimeInGrid: boolean;
  highlightCurrentPeriod: boolean;
  colorBySubject: boolean;
  printPaperSize: "A4" | "A4_LANDSCAPE" | "LETTER";
  printFontFamily: "INTER" | "POPPINS" | "ROBOTO" | "SYSTEM";
  printFontSize: "11px" | "12px" | "13px" | "14px";
  printIncludeLogo: boolean;
  printIncludeSchoolName: boolean;
  printIncludeAcademicMeta: boolean;
  printIncludeClassSection: boolean;
  printIncludeGeneratedDate: boolean;
  printIncludeSignature: boolean;
  displayTemplate:
    | "CLASSIC_GRID"
    | "MODERN_PASTEL"
    | "COMPACT_PRINT"
    | "TEACHER_WORKLOAD"
    | "EXECUTIVE_MINIMAL";
  printHeaderText: string;
  printFooterLeftLabel: string;
  printFooterRightLabel: string;
  enablePrintPdfExport: boolean;
  allowPublicTimetableView: boolean;
  watermarkOnPrint: boolean;
  // Notifications
  notifyTeachersOnPublish: boolean;
  notifyStudentsOnChange: boolean;
  sendConflictSummaryToAdmin: boolean;
  reminderLeadMinutes: number;
  notifEventPublished: boolean;
  notifEventUpdated: boolean;
  notifEventRoomChange: boolean;
  notifEventCancellation: boolean;
  notifEventExtraClass: boolean;
  notifEventGeneralAlert: boolean;
  notifChannelEmail: boolean;
  notifChannelInApp: boolean;
  notifChannelSms: boolean;
  notifRecipientStudents: boolean;
  notifRecipientTeachers: boolean;
  notifRecipientParents: boolean;
  notifAutoEnabled: boolean;
  notifSendRealtimeAlerts: boolean;
  notifBatchNotifications: boolean;
  notifTemplateSubject: string;
  notifTemplateBody: string;
  // Advanced
  defaultPublishStatus: "DRAFT" | "PUBLISHED";
  lockPublishedTimetable: boolean;
  requireApprovalForChanges: boolean;
  allowDraftTimetable: boolean;
  enableTimetableVersioning: boolean;
  conflictRecheckOnUpdate: boolean;
  autoRegenerateOnRuleChange: boolean;
  scheduledPublishEnabled: boolean;
  scheduledPublishTime: string;
  autoNotifyAfterPublish: boolean;
  advSyncAttendance: boolean;
  advIntCalendar: boolean;
  advIntAttendance: boolean;
  advIntExams: boolean;
  advIntEvents: boolean;
  enableTimetableCache: boolean;
  dataRetentionMonths: number;
  autoBackupTimetableData: boolean;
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
  includeBreaksInPeriodCount: false,
  applyBreaksToAllClasses: true,
  lockBreakTiming: false,
  ruleNoBreakOverlap: true,
  ruleLunchBetweenPeriods: true,
  ruleMinBreak5Mins: true,
  allowPerClassBreakTiming: false,
  halfDayWeekday: "NONE",
  halfDayMaxPeriods: 4,
  weeklyHolidayDay: "SUNDAY",
  enableRotationalHoliday: false,
  applyWorkingDaysToAllClasses: true,
  validateTimetableOnWorkingDaysChange: true,
  allowClassWiseWorkingDays: false,
  classWorkingDays: [],
  additionalHolidays: [],
  ruleOneTeacherOneClass: true,
  ruleOneClassOneSubject: true,
  ruleSubjectByClass: true,
  ruleRespectTeacherAvailability: true,
  ruleRespectRoomAllocation: true,
  maxPeriodsTeacherPerWeek: 30,
  maxConsecutivePeriods: 2,
  minGapBetweenSameSubject: 1,
  maxPeriodsSubjectPerDay: 2,
  allowSameSubjectConsecutiveDays: true,
  balanceTeacherWorkloadEvenly: true,
  spreadCoreSubjectsAcrossWeek: true,
  enforceBreakBetweenDoubles: true,
  preferDedicatedLabRooms: true,
  enforceRoomCapacityCheck: true,
  customRules: [],
  maxConsecutiveTeacherPeriods: 3,
  maxConsecutiveSameSubject: 2,
  avoidHeavyEdgePeriods: true,
  lockPublishedEdits: false,
  blockTeacherOverlap: true,
  blockRoomOverlap: true,
  blockClassDoubleBooking: true,
  blockSubjectClash: true,
  warnDailyTeacherCap: true,
  detectConsecutiveViolation: true,
  maxTeacherPeriodsPerDay: 6,
  conflictCheckMode: "REAL_TIME",
  preventSaveOnConflict: true,
  showConflictSuggestions: true,
  conflictSeverityPolicy: "STRICT_BLOCK",
  highlightConflictCells: true,
  allowDraftSaveWithWarnings: true,
  validateBreaksAndDaysConflicts: true,
  conflictResolutionStrategy: "PREFER_SAME_SUBJECT_TEACHER",
  autoSuggestFreeSlots: true,
  preserveHomeroomOnResolve: true,
  notifyAdminOnBlockedPublish: true,
  sendDailyConflictDigest: false,
  autoAssignStrategy: "BALANCED",
  respectWeeklyTargets: true,
  preferHomeroom: true,
  preferSubjectDefaultTeacher: true,
  autoApplyFor: "All Classes",
  autoSchedulingMode: "AUTO_RECOMMENDED",
  autoBalanceTeacherWorkload: true,
  autoAvoidConflicts: true,
  autoRespectTeacherAvailability: true,
  autoFollowTimetableRules: true,
  autoOptimizePeriodDistribution: true,
  autoIncludeAllClasses: true,
  autoIncludeAllSections: true,
  autoIncludeAllSubjects: true,
  autoIncludeRooms: false,
  autoRegenerateExisting: false,
  timeFormat: "12H",
  showTeacherInCell: true,
  showRoomInCell: true,
  showSubjectCodeInPrint: true,
  printOrientation: "LANDSCAPE",
  defaultTimetableView: "WEEKLY",
  defaultStartDay: "MON",
  showSubjectTypeInCell: false,
  showPeriodDurationInCell: false,
  showBreaksInGrid: true,
  showLunchInGrid: true,
  showPeriodTimeInGrid: true,
  highlightCurrentPeriod: true,
  colorBySubject: true,
  printPaperSize: "A4",
  printFontFamily: "INTER",
  printFontSize: "12px",
  printIncludeLogo: true,
  printIncludeSchoolName: true,
  printIncludeAcademicMeta: true,
  printIncludeClassSection: true,
  printIncludeGeneratedDate: true,
  printIncludeSignature: false,
  displayTemplate: "CLASSIC_GRID",
  printHeaderText: "Class Timetable",
  printFooterLeftLabel: "Class Teacher Signature",
  printFooterRightLabel: "Principal Signature",
  enablePrintPdfExport: true,
  allowPublicTimetableView: true,
  watermarkOnPrint: false,
  notifyTeachersOnPublish: true,
  notifyStudentsOnChange: false,
  sendConflictSummaryToAdmin: true,
  reminderLeadMinutes: 10,
  notifEventPublished: true,
  notifEventUpdated: true,
  notifEventRoomChange: true,
  notifEventCancellation: true,
  notifEventExtraClass: true,
  notifEventGeneralAlert: false,
  notifChannelEmail: true,
  notifChannelInApp: true,
  notifChannelSms: false,
  notifRecipientStudents: true,
  notifRecipientTeachers: true,
  notifRecipientParents: true,
  notifAutoEnabled: true,
  notifSendRealtimeAlerts: true,
  notifBatchNotifications: false,
  notifTemplateSubject: "Timetable Update – {{class}} ({{term}})",
  notifTemplateBody:
    "Your timetable has been published or updated. Please review updated periods, teachers, and room allocations.",
  defaultPublishStatus: "DRAFT",
  lockPublishedTimetable: true,
  requireApprovalForChanges: true,
  allowDraftTimetable: true,
  enableTimetableVersioning: true,
  conflictRecheckOnUpdate: true,
  autoRegenerateOnRuleChange: false,
  scheduledPublishEnabled: false,
  scheduledPublishTime: "09:00",
  autoNotifyAfterPublish: true,
  advSyncAttendance: true,
  advIntCalendar: true,
  advIntAttendance: true,
  advIntExams: false,
  advIntEvents: false,
  enableTimetableCache: true,
  dataRetentionMonths: 12,
  autoBackupTimetableData: true,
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
