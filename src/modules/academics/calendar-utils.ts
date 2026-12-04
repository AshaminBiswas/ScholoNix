export type HolidayCategoryType = "PUBLIC" | "SCHOOL" | "REGIONAL" | "CUSTOM";

export const HOLIDAY_CATEGORIES: readonly HolidayCategoryType[] = [
  "PUBLIC",
  "SCHOOL",
  "REGIONAL",
  "CUSTOM",
] as const;

export const HOLIDAY_CATEGORY_LABELS: Record<HolidayCategoryType, string> = {
  PUBLIC: "Public Holiday",
  SCHOOL: "School Holiday",
  REGIONAL: "Regional Holiday",
  CUSTOM: "Custom Holiday",
};

export type ExamCategoryType =
  | "UNIT_TEST"
  | "MID_TERM"
  | "FINAL_EXAM"
  | "PRACTICAL"
  | "PRE_BOARD"
  | "INTERNAL"
  | "OTHER";

export const EXAM_CATEGORIES: readonly ExamCategoryType[] = [
  "UNIT_TEST",
  "MID_TERM",
  "FINAL_EXAM",
  "PRACTICAL",
  "PRE_BOARD",
  "INTERNAL",
  "OTHER",
] as const;

export const EXAM_CATEGORY_LABELS: Record<ExamCategoryType, string> = {
  UNIT_TEST: "Unit Test",
  MID_TERM: "Mid Term",
  FINAL_EXAM: "Final Exam",
  PRACTICAL: "Practical",
  PRE_BOARD: "Pre-Board",
  INTERNAL: "Internal Assessment",
  OTHER: "Other",
};

export type EventSubType = "SCHOOL_EVENT" | "ACTIVITY" | "COMPETITION";

export const EVENT_SUB_TYPES: readonly EventSubType[] = [
  "SCHOOL_EVENT",
  "ACTIVITY",
  "COMPETITION",
] as const;

export const EVENT_SUB_TYPE_LABELS: Record<EventSubType, string> = {
  SCHOOL_EVENT: "School Event",
  ACTIVITY: "Activity",
  COMPETITION: "Competition",
};

export interface EventCategoryItem {
  id: string;
  name: string;
  description: string;
  color: "violet" | "amber" | "emerald" | "sky" | "rose" | "slate";
  status: "ACTIVE" | "INACTIVE";
}

export const DEFAULT_EVENT_CATEGORIES: EventCategoryItem[] = [
  {
    id: "cat-academic",
    name: "Academic",
    description: "Exams, assessments, academic programs",
    color: "violet",
    status: "ACTIVE",
  },
  {
    id: "cat-celebration",
    name: "Celebration",
    description: "National, cultural and special day celebrations",
    color: "amber",
    status: "ACTIVE",
  },
  {
    id: "cat-sports",
    name: "Sports",
    description: "Sports events and competitions",
    color: "emerald",
    status: "ACTIVE",
  },
  {
    id: "cat-cocurricular",
    name: "Co-curricular",
    description: "Clubs, arts, literature and skill activities",
    color: "sky",
    status: "ACTIVE",
  },
  {
    id: "cat-other",
    name: "Other",
    description: "General and custom school events",
    color: "slate",
    status: "ACTIVE",
  },
];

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
  // Academic Year & Terms & Sessions configuration
  academicSessionType?:
    | "Annual"
    | "Annual (Two Terms)"
    | "Semester-based"
    | "Trimester"
    | "Quarter-based";
  academicYearDescription?: string;
  allowClassWiseAcademicYear?: boolean;
  enableTermStructure?: boolean;
  autoCalculateInstructionalDays?: boolean;
  preventChangesAfterPublishing?: boolean;
  allowClassWiseTermSettings?: boolean;
  lockTermAfterCompletion?: boolean;
  carryForwardSessionSettings?: boolean;
  sessionPublished?: boolean;
  // Holidays tab configuration
  holidayAutoExcludeFromTimetable?: boolean;
  holidayExcludeFromInstructionalDays?: boolean;
  holidayApplyToAttendanceAutomatically?: boolean;
  // Examinations & Assessment tab configuration
  examEnableTermWise?: boolean;
  examAllowClassWiseSchedule?: boolean;
  examLockAfterPublishing?: boolean;
  examIncludeInCalendar?: boolean;
  examNotifyStakeholders?: boolean;
  examGradingSystem?: "PERCENTAGE" | "GPA_4" | "CGPA_10" | "LETTER_GRADES" | "PASS_FAIL";
  examResultPublication?: "AFTER_EVALUATION" | "MANUAL" | "SCHEDULED" | "IMMEDIATE";
  examEvaluationScheme?: "SUBJECT_WISE" | "TERM_AGGREGATE" | "CCE" | "WEIGHTED";
  examAllowReExamination?: boolean;
  examIncludeInReportCard?: boolean;
  // Events & Activities tab configuration
  eventCategories?: EventCategoryItem[];
  eventIncludeInCalendar?: boolean;
  eventNotifyStakeholders?: boolean;
  eventAllowClassWise?: boolean;
  eventLockAfterCompletion?: boolean;
  eventSyncWithTimetable?: boolean;
  // Calendar Settings tab configuration
  calName?: string;
  calDefaultView?: "month" | "week" | "list";
  calFirstDayOfWeek?: "SUN" | "MON" | "SAT";
  calInstructionalCalc?: "EXCLUDE_HOLIDAYS_BREAKS" | "EXCLUDE_HOLIDAYS_ONLY" | "ALL_WORKING_DAYS";
  calDescription?: string;
  calVisStudents?: boolean;
  calVisParents?: boolean;
  calVisTeachers?: boolean;
  calVisStaff?: boolean;
  calPreventOverlappingEvents?: boolean;
  calCheckExamEventConflicts?: boolean;
  calRequireApprovalForPublicEvents?: boolean;
  calNotifNewEvent?: boolean;
  calNotifEventUpdated?: boolean;
  calNotifReminder?: boolean;
  calNotifHolidayAnnouncement?: boolean;
  calNotifChannelEmail?: boolean;
  calNotifChannelInApp?: boolean;
  calNotifChannelSms?: boolean;
  calColorTheme?: "PURPLE" | "BLUE" | "EMERALD" | "AMBER" | "SLATE";
  calEventColorCoding?: "BY_CATEGORY" | "BY_TYPE" | "BY_STATUS" | "UNIFORM";
  calShowHolidays?: boolean;
  calShowExams?: boolean;
  calShowEvents?: boolean;
  calShowActivities?: boolean;
  calShowTerms?: boolean;
  calShowKeyDates?: boolean;
  calShowInstructionalDays?: boolean;
  calSyncAutoUpdate?: boolean;
  calPermCreate?: "ADMIN_ONLY" | "ADMIN_TEACHERS" | "ADMIN_PRINCIPAL" | "ALL_STAFF";
  calPermEdit?: "ADMIN_ONLY" | "ADMIN_TEACHERS" | "ADMIN_PRINCIPAL" | "ALL_STAFF";
  calPermDelete?: "ADMIN_ONLY" | "ADMIN_TEACHERS" | "ADMIN_PRINCIPAL" | "ALL_STAFF";
  calPermPublish?: "ADMIN_ONLY" | "ADMIN_TEACHERS" | "ADMIN_PRINCIPAL" | "ALL_STAFF";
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
  academicSessionType: "Annual (Two Terms)",
  academicYearDescription: "",
  allowClassWiseAcademicYear: true,
  enableTermStructure: true,
  autoCalculateInstructionalDays: true,
  preventChangesAfterPublishing: false,
  allowClassWiseTermSettings: true,
  lockTermAfterCompletion: true,
  carryForwardSessionSettings: false,
  sessionPublished: false,
  holidayAutoExcludeFromTimetable: true,
  holidayExcludeFromInstructionalDays: true,
  holidayApplyToAttendanceAutomatically: true,
  examEnableTermWise: true,
  examAllowClassWiseSchedule: true,
  examLockAfterPublishing: false,
  examIncludeInCalendar: true,
  examNotifyStakeholders: true,
  examGradingSystem: "PERCENTAGE",
  examResultPublication: "AFTER_EVALUATION",
  examEvaluationScheme: "SUBJECT_WISE",
  examAllowReExamination: true,
  examIncludeInReportCard: true,
  eventCategories: DEFAULT_EVENT_CATEGORIES.map((c) => ({ ...c })),
  eventIncludeInCalendar: true,
  eventNotifyStakeholders: true,
  eventAllowClassWise: true,
  eventLockAfterCompletion: false,
  eventSyncWithTimetable: true,
  calName: "Academic Calendar",
  calDefaultView: "month",
  calFirstDayOfWeek: "MON",
  calInstructionalCalc: "EXCLUDE_HOLIDAYS_BREAKS",
  calDescription: "",
  calVisStudents: true,
  calVisParents: true,
  calVisTeachers: true,
  calVisStaff: false,
  calPreventOverlappingEvents: true,
  calCheckExamEventConflicts: true,
  calRequireApprovalForPublicEvents: true,
  calNotifNewEvent: true,
  calNotifEventUpdated: true,
  calNotifReminder: true,
  calNotifHolidayAnnouncement: true,
  calNotifChannelEmail: true,
  calNotifChannelInApp: true,
  calNotifChannelSms: false,
  calColorTheme: "PURPLE",
  calEventColorCoding: "BY_CATEGORY",
  calShowHolidays: true,
  calShowExams: true,
  calShowEvents: true,
  calShowActivities: true,
  calShowTerms: true,
  calShowKeyDates: true,
  calShowInstructionalDays: false,
  calSyncAutoUpdate: true,
  calPermCreate: "ADMIN_TEACHERS",
  calPermEdit: "ADMIN_TEACHERS",
  calPermDelete: "ADMIN_ONLY",
  calPermPublish: "ADMIN_ONLY",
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
 * Formats an ISO YYYY-MM-DD date string into readable DD MMM YYYY (UTC) or "Not Set".
 */
export function formatAcademicDateDisplay(iso: string | null | undefined): string {
  if (!iso) return "Not Set";
  const parsed = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

/**
 * Enumerates up to `maxDays` inclusive ISO dates for an event span.
 */
export function enumerateInclusiveDays(
  startIso: string,
  endIso: string,
  maxDays = 90,
): string[] {
  const startMs = Date.parse(`${startIso.slice(0, 10)}T00:00:00Z`);
  const endMs = Date.parse(`${endIso.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs < startMs) {
    return [startIso.slice(0, 10)];
  }
  const out: string[] = [];
  const cap = Math.min(endMs, startMs + maxDays * 86_400_000);
  for (let t = startMs; t <= cap; t += 86_400_000) {
    out.push(new Date(t).toISOString().slice(0, 10));
  }
  return out;
}

/**
 * Shared instructional-day calculator across an arbitrary date span (session or term).
 * `workingDays` matches calendar working days (after weekend offs & holidays), and
 * `instructionalDays` further excludes distinct examination dates when `autoDeductExams` is true.
 */
export function computeInstructionalDaysSummary(params: {
  startDateIso: string;
  endDateIso: string;
  config: AcademicWorkingDaysConfig;
  events: Array<{ startDate: string; endDate: string; eventType: string }>;
  autoDeductExams?: boolean;
}): {
  totalDays: number;
  workingDays: number;
  holidayDays: number;
  weekendOffDays: number;
  examDays: number;
  instructionalDays: number;
} {
  const raw = calculateWorkingDaysSummary({
    startDateIso: params.startDateIso,
    endDateIso: params.endDateIso,
    config: params.config,
    holidayEvents: params.events,
  });

  const startBound = params.startDateIso.slice(0, 10);
  const endBound = params.endDateIso.slice(0, 10);
  const workingSet = new Set<AcademicWeekdayKey>(params.config.workingWeekdays);
  const holidayDateSet = new Set<string>();
  const examDateSet = new Set<string>();

  for (const ev of params.events) {
    if (ev.eventType === "HOLIDAY") {
      for (const d of enumerateInclusiveDays(ev.startDate, ev.endDate)) {
        holidayDateSet.add(d);
      }
    }
  }

  for (const ev of params.events) {
    if (ev.eventType !== "EXAM") continue;
    for (const d of enumerateInclusiveDays(ev.startDate, ev.endDate)) {
      if (d < startBound || d > endBound) continue;
      if (holidayDateSet.has(d)) continue;
      const dt = new Date(`${d}T00:00:00Z`);
      if (Number.isNaN(dt.getTime())) continue;
      const wk = JS_DAY_TO_WEEKDAY[dt.getUTCDay()]!;
      if (workingSet.has(wk)) {
        examDateSet.add(d);
      }
    }
  }

  const autoDeduct = params.autoDeductExams ?? true;
  const excludeHolidays =
    params.config.extended?.holidayExcludeFromInstructionalDays ?? true;
  const adjustedBaseDays = excludeHolidays
    ? raw.workingDays
    : raw.workingDays + raw.holidayDays;
  const instructionalDays = autoDeduct
    ? Math.max(0, adjustedBaseDays - examDateSet.size)
    : adjustedBaseDays;

  return {
    ...raw,
    examDays: examDateSet.size,
    instructionalDays,
  };
}

/**
 * Formats an ISO date (or range) into short weekday label(s) such as "Fri" or "Mon – Fri".
 */
export function formatHolidayWeekdaySpan(startIso: string, endIso: string): string {
  const fmtDay = (iso: string): string => {
    const dt = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
    if (Number.isNaN(dt.getTime())) return "—";
    return dt.toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" });
  };
  const s = startIso.slice(0, 10);
  const e = (endIso || startIso).slice(0, 10);
  if (s === e) return fmtDay(s);
  return `${fmtDay(s)} – ${fmtDay(e)}`;
}

/**
 * Resolves a Holiday Category ("PUBLIC" | "SCHOOL" | "REGIONAL" | "CUSTOM")
 * from explicit metadata or TimetableHolidayItem label/type.
 */
export function inferHolidayCategoryFromEvent(ev: {
  holidayCategory?: HolidayCategoryType | null;
  venue?: string | null;
  title?: string;
}): HolidayCategoryType {
  if (ev.holidayCategory && HOLIDAY_CATEGORIES.includes(ev.holidayCategory)) {
    return ev.holidayCategory;
  }
  const hint = `${ev.venue ?? ""} ${ev.title ?? ""}`.toLowerCase();
  if (hint.includes("national") || hint.includes("republic") || hint.includes("independence") || hint.includes("gandhi") || hint.includes("christmas")) {
    return "PUBLIC";
  }
  if (hint.includes("festival") || hint.includes("regional") || hint.includes("janmashtami") || hint.includes("pongal") || hint.includes("onam")) {
    return "REGIONAL";
  }
  if (hint.includes("school") || hint.includes("break") || hint.includes("vacation")) {
    return "SCHOOL";
  }
  if (hint.includes("other") || hint.includes("custom")) {
    return "CUSTOM";
  }
  return "PUBLIC";
}

/**
 * Resolves an ExamCategoryType ("UNIT_TEST" | "MID_TERM" | ...) from explicit metadata or title hints.
 */
export function inferExamCategoryFromEvent(ev: {
  examCategory?: ExamCategoryType | null;
  title?: string;
}): ExamCategoryType {
  if (ev.examCategory && EXAM_CATEGORIES.includes(ev.examCategory)) {
    return ev.examCategory;
  }
  const t = (ev.title ?? "").toLowerCase();
  if (t.includes("half") || t.includes("mid")) return "MID_TERM";
  if (t.includes("annual") || t.includes("final")) return "FINAL_EXAM";
  if (t.includes("practical") || t.includes("lab")) return "PRACTICAL";
  if (t.includes("pre-board") || t.includes("preboard")) return "PRE_BOARD";
  if (t.includes("internal")) return "INTERNAL";
  return "UNIT_TEST";
}

/**
 * Resolves live examination lifecycle status from current UTC date vs exam span.
 */
export function computeExamScheduleStatus(
  startIso: string,
  endIso: string,
  todayIso: string,
): "ONGOING" | "UPCOMING" | "PLANNED" | "COMPLETED" {
  const s = startIso.slice(0, 10);
  const e = (endIso || startIso).slice(0, 10);
  if (todayIso >= s && todayIso <= e) return "ONGOING";
  if (todayIso > e) return "COMPLETED";
  const diffDays = Math.round(
    (Date.parse(`${s}T00:00:00Z`) - Date.parse(`${todayIso.slice(0, 10)}T00:00:00Z`)) /
      86_400_000,
  );
  if (!Number.isNaN(diffDays) && diffDays > 60) return "PLANNED";
  return "UPCOMING";
}

/**
 * Formats an ISO date span like "15 Aug 2025" or "20 Oct – 24 Oct 2025".
 */
export function formatAcademicDateSpan(startIso: string, endIso: string): string {
  const s = startIso.slice(0, 10);
  const e = (endIso || startIso).slice(0, 10);
  if (s === e) return formatAcademicDateDisplay(s);
  const sDate = new Date(`${s}T00:00:00Z`);
  if (Number.isNaN(sDate.getTime())) {
    return `${formatAcademicDateDisplay(s)} – ${formatAcademicDateDisplay(e)}`;
  }
  const sShort = sDate.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    timeZone: "UTC",
  });
  return `${sShort} – ${formatAcademicDateDisplay(e)}`;
}

/**
 * Formats a concise human label for `classScope` + `audienceRoles` on calendar tables.
 */
export function formatCalendarApplicableLabel(ev: {
  classScope?: string | null;
  audienceRoles?: CalendarAudienceRole[];
}): string {
  const scope = ev.classScope?.trim();
  if (scope && scope.toLowerCase() !== "all" && scope.toLowerCase() !== "all classes") {
    return scope;
  }
  const roles = ev.audienceRoles ?? ["ALL"];
  if (roles.includes("ALL")) return "All Classes";
  const mapped: string[] = [];
  if (roles.includes("STUDENTS")) mapped.push("Students");
  if (roles.includes("TEACHERS")) mapped.push("Teachers");
  if (roles.includes("PARENTS")) mapped.push("Parents");
  if (roles.includes("ADMIN_STAFF")) mapped.push("Staff");
  return mapped.length > 0 ? mapped.join(", ") : "All Classes";
}

/**
 * Resolves an Event Category name ("Academic", "Celebration", "Sports", ...) from explicit metadata or hints.
 */
export function inferEventCategoryName(
  ev: {
    eventCategory?: string | null;
    eventType?: string;
    title?: string;
  },
  categories: EventCategoryItem[] = DEFAULT_EVENT_CATEGORIES,
): string {
  if (ev.eventCategory?.trim()) return ev.eventCategory.trim();
  const titleLower = (ev.title ?? "").toLowerCase();
  if (
    titleLower.includes("sport") ||
    titleLower.includes("athletic") ||
    titleLower.includes("tournament")
  ) {
    return categories.find((c) => c.name.toLowerCase() === "sports")?.name ?? "Sports";
  }
  if (
    titleLower.includes("celebration") ||
    titleLower.includes("independence") ||
    titleLower.includes("teacher's day") ||
    titleLower.includes("annual day") ||
    titleLower.includes("foundation")
  ) {
    return (
      categories.find((c) => c.name.toLowerCase() === "celebration")?.name ??
      "Celebration"
    );
  }
  if (
    titleLower.includes("club") ||
    titleLower.includes("art") ||
    titleLower.includes("debate") ||
    titleLower.includes("music") ||
    titleLower.includes("drama")
  ) {
    return (
      categories.find((c) => c.name.toLowerCase() === "co-curricular")?.name ??
      "Co-curricular"
    );
  }
  if (ev.eventType === "ACADEMIC" || ev.eventType === "PTM") {
    return categories.find((c) => c.name.toLowerCase() === "academic")?.name ?? "Academic";
  }
  if (ev.eventType === "ACTIVITY") {
    return (
      categories.find((c) => c.name.toLowerCase() === "co-curricular")?.name ??
      "Co-curricular"
    );
  }
  return categories.find((c) => c.name.toLowerCase() === "other")?.name ?? "Other";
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
