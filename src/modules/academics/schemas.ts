import { z } from "zod";

const CLEAN_TEXT = (max: number) => z.string().trim().min(1).max(max);
const OPT_TEXT = (max: number) => z.string().trim().max(max).optional().nullable();

export const createAcademicSessionSchema = z.object({
  action: z.literal("CREATE_SESSION"),
  name: CLEAN_TEXT(30),
  startDate: OPT_TEXT(20),
  endDate: OPT_TEXT(20),
  isCurrent: z.boolean().default(false),
  status: z.enum(["UPCOMING", "ACTIVE", "ARCHIVED"]).default("ACTIVE"),
});

export const setCurrentSessionSchema = z.object({
  action: z.literal("SET_CURRENT_SESSION"),
  sessionId: z.string().uuid(),
});

export const updateAcademicSessionSchema = z.object({
  action: z.literal("UPDATE_SESSION"),
  sessionId: CLEAN_TEXT(80),
  previousName: OPT_TEXT(30),
  name: CLEAN_TEXT(30),
  startDate: OPT_TEXT(20),
  endDate: OPT_TEXT(20),
  isCurrent: z.boolean().default(false),
  status: z.enum(["UPCOMING", "ACTIVE", "ARCHIVED"]).default("ACTIVE"),
});

export const createAcademicClassSchema = z.object({
  action: z.literal("CREATE_CLASS"),
  academicYear: CLEAN_TEXT(30),
  name: CLEAN_TEXT(60),
  code: OPT_TEXT(30),
  department: z.string().trim().max(60).default("General"),
  displayOrder: z.number().int().min(1).max(200).default(1),
  status: z.enum(["ACTIVE", "ARCHIVED"]).optional(),
  defaultSections: z.array(z.string().trim().min(1).max(20)).max(15).optional(),
});

export const createAcademicSectionSchema = z.object({
  action: z.literal("CREATE_SECTION"),
  classId: CLEAN_TEXT(80),
  className: OPT_TEXT(60),
  academicYear: CLEAN_TEXT(30),
  name: CLEAN_TEXT(20),
  capacity: z.number().int().min(1).max(200).default(40),
  roomNumber: OPT_TEXT(40),
  classTeacherName: OPT_TEXT(150),
});

export const updateSectionSchema = z.object({
  action: z.literal("UPDATE_SECTION"),
  sectionId: CLEAN_TEXT(80),
  capacity: z.number().int().min(1).max(200).optional(),
  roomNumber: OPT_TEXT(40),
  classTeacherName: OPT_TEXT(150),
  status: z.enum(["ACTIVE", "ARCHIVED"]).optional(),
});

export const createAcademicSubjectSchema = z.object({
  action: z.literal("CREATE_SUBJECT"),
  code: CLEAN_TEXT(30),
  name: CLEAN_TEXT(120),
  category: z.enum(["CORE", "ELECTIVE", "LAB", "CO_SCHOLASTIC"]).default("CORE"),
  defaultMaxMarks: z.number().int().min(1).max(1000).default(100),
  defaultPassMarks: z.number().int().min(0).max(1000).default(33),
  academicYear: OPT_TEXT(30),
  status: z.enum(["ACTIVE", "ARCHIVED"]).optional(),
  classIds: z.array(CLEAN_TEXT(80)).max(50).optional(),
  classNames: z.array(CLEAN_TEXT(60)).max(50).optional(),
});

export const assignClassSubjectSchema = z.object({
  action: z.literal("ASSIGN_CLASS_SUBJECT"),
  classId: CLEAN_TEXT(80),
  className: OPT_TEXT(60),
  subjectId: z.string().uuid(),
  academicYear: CLEAN_TEXT(30),
  teacherName: OPT_TEXT(150),
  weeklyPeriods: z.number().int().min(1).max(40).default(5),
  maxMarks: z.number().int().min(1).max(1000).default(100),
  passMarks: z.number().int().min(0).max(1000).default(33),
  isCompulsory: z.boolean().default(true),
});

export const removeClassSubjectSchema = z.object({
  action: z.literal("REMOVE_CLASS_SUBJECT"),
  assignmentId: z.string().uuid(),
});

export const updateAcademicSubjectSchema = z.object({
  action: z.literal("UPDATE_SUBJECT"),
  subjectId: CLEAN_TEXT(80),
  code: CLEAN_TEXT(30).optional(),
  name: CLEAN_TEXT(120).optional(),
  category: z.enum(["CORE", "ELECTIVE", "LAB", "CO_SCHOLASTIC"]).optional(),
  defaultMaxMarks: z.number().int().min(1).max(1000).optional(),
  defaultPassMarks: z.number().int().min(0).max(1000).optional(),
  status: z.enum(["ACTIVE", "ARCHIVED"]).optional(),
});

export const deleteAcademicSubjectSchema = z.object({
  action: z.literal("DELETE_SUBJECT"),
  subjectId: CLEAN_TEXT(80),
});

export const upsertAcademicTermSchema = z.object({
  action: z.literal("UPSERT_TERM"),
  id: z.string().trim().max(80).optional(),
  academicYear: CLEAN_TEXT(30),
  name: CLEAN_TEXT(80),
  code: CLEAN_TEXT(24),
  startDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD"),
  endDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD"),
  status: z.enum(["UPCOMING", "ACTIVE", "COMPLETED"]).default("UPCOMING"),
  isCurrent: z.boolean().default(false),
});

export const deleteAcademicTermSchema = z.object({
  action: z.literal("DELETE_TERM"),
  termId: CLEAN_TEXT(80),
});

export const upsertSubjectGroupSchema = z.object({
  action: z.literal("UPSERT_SUBJECT_GROUP"),
  id: z.string().trim().max(80).optional(),
  academicYear: CLEAN_TEXT(30),
  name: CLEAN_TEXT(100),
  code: CLEAN_TEXT(30),
  category: z.enum(["CORE", "ELECTIVE", "STREAM", "CO_SCHOLASTIC"]).default("STREAM"),
  subjectIds: z.array(z.string().trim().min(1)).max(40).default([]),
  classNames: z.array(CLEAN_TEXT(60)).max(40).default([]),
  description: OPT_TEXT(255),
  status: z.enum(["ACTIVE", "INACTIVE"]).optional(),
});

export const deleteSubjectGroupSchema = z.object({
  action: z.literal("DELETE_SUBJECT_GROUP"),
  groupId: CLEAN_TEXT(80),
});

export const timetablePeriodItemSchema = z.object({
  id: z.string().trim().min(1).max(80),
  name: z.string().trim().min(1).max(60),
  startTime: z.string().trim().regex(/^\d{2}:\d{2}$/),
  endTime: z.string().trim().regex(/^\d{2}:\d{2}$/),
  durationMinutes: z.number().int().min(1).max(180),
  type: z.enum(["Academic", "Break", "Lunch"]),
  appliesTo: z.string().trim().max(80).optional(),
  enabled: z.boolean().default(true),
});

export const timetableClassWorkingDayRuleSchema = z.object({
  id: z.string().trim().min(1).max(80),
  className: z.string().trim().min(1).max(80),
  sectionLabel: z.string().trim().min(1).max(60),
  workingDays: z
    .array(z.enum(["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"]))
    .min(1)
    .max(7),
});

export const timetableHolidayItemSchema = z.object({
  id: z.string().trim().min(1).max(80),
  name: z.string().trim().min(1).max(120),
  date: z.string().trim().min(4).max(30),
  type: z.enum(["National", "Festival", "School Event", "Other"]),
  appliesTo: z.string().trim().min(1).max(80),
});

export const timetableCustomRuleItemSchema = z.object({
  id: z.string().trim().min(1).max(80),
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(240).default(""),
  enabled: z.boolean().default(true),
});

export const timetableExtendedSettingsSchema = z.object({
  academicYear: z.string().trim().max(30).optional(),
  defaultTerm: z.string().trim().max(80).optional(),
  defaultTimetableType: z.enum(["CLASS", "TEACHER", "ROOM", "COMBINED"]).optional(),
  timetableCycle: z.enum(["WEEKLY_MON_SAT", "WEEKLY_MON_FRI", "BI_WEEKLY"]).optional(),
  schoolEndTime: z.string().trim().regex(/^\d{2}:\d{2}$/).optional(),
  enableRoomAllocation: z.boolean().optional(),
  allowConflictsCheck: z.boolean().optional(),
  enableTeacherWorkload: z.boolean().optional(),
  enableAutoSaveDraft: z.boolean().optional(),
  periodLabelStyle: z.enum(["NUMERIC", "PREFIXED"]).optional(),
  includeZeroPeriod: z.boolean().optional(),
  zeroPeriodMinutes: z.number().int().min(5).max(60).optional(),
  periodItems: z.array(timetablePeriodItemSchema).max(24).optional(),
  includeBreak: z.boolean().optional(),
  breakAfterPeriod: z.number().int().min(1).max(11).optional(),
  breakDurationMinutes: z.number().int().min(5).max(60).optional(),
  includeLunchBreak: z.boolean().optional(),
  lunchAfterPeriod: z.number().int().min(1).max(11).optional(),
  lunchDurationMinutes: z.number().int().min(10).max(90).optional(),
  includeBreaksInPeriodCount: z.boolean().optional(),
  applyBreaksToAllClasses: z.boolean().optional(),
  lockBreakTiming: z.boolean().optional(),
  ruleNoBreakOverlap: z.boolean().optional(),
  ruleLunchBetweenPeriods: z.boolean().optional(),
  ruleMinBreak5Mins: z.boolean().optional(),
  allowPerClassBreakTiming: z.boolean().optional(),
  halfDayWeekday: z.enum(["NONE", "MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"]).optional(),
  halfDayMaxPeriods: z.number().int().min(1).max(8).optional(),
  weeklyHolidayDay: z.enum(["SUNDAY", "SATURDAY", "FRIDAY", "SAT_SUN", "NONE"]).optional(),
  enableRotationalHoliday: z.boolean().optional(),
  applyWorkingDaysToAllClasses: z.boolean().optional(),
  validateTimetableOnWorkingDaysChange: z.boolean().optional(),
  allowClassWiseWorkingDays: z.boolean().optional(),
  classWorkingDays: z.array(timetableClassWorkingDayRuleSchema).max(50).optional(),
  additionalHolidays: z.array(timetableHolidayItemSchema).max(80).optional(),
  ruleOneTeacherOneClass: z.boolean().optional(),
  ruleOneClassOneSubject: z.boolean().optional(),
  ruleSubjectByClass: z.boolean().optional(),
  ruleRespectTeacherAvailability: z.boolean().optional(),
  ruleRespectRoomAllocation: z.boolean().optional(),
  maxPeriodsTeacherPerWeek: z.number().int().min(1).max(60).optional(),
  maxConsecutivePeriods: z.number().int().min(1).max(8).optional(),
  minGapBetweenSameSubject: z.number().int().min(0).max(6).optional(),
  maxPeriodsSubjectPerDay: z.number().int().min(1).max(8).optional(),
  allowSameSubjectConsecutiveDays: z.boolean().optional(),
  balanceTeacherWorkloadEvenly: z.boolean().optional(),
  spreadCoreSubjectsAcrossWeek: z.boolean().optional(),
  enforceBreakBetweenDoubles: z.boolean().optional(),
  preferDedicatedLabRooms: z.boolean().optional(),
  enforceRoomCapacityCheck: z.boolean().optional(),
  customRules: z.array(timetableCustomRuleItemSchema).max(30).optional(),
  maxConsecutiveTeacherPeriods: z.number().int().min(1).max(8).optional(),
  maxConsecutiveSameSubject: z.number().int().min(1).max(6).optional(),
  avoidHeavyEdgePeriods: z.boolean().optional(),
  lockPublishedEdits: z.boolean().optional(),
  blockTeacherOverlap: z.boolean().optional(),
  blockRoomOverlap: z.boolean().optional(),
  blockClassDoubleBooking: z.boolean().optional(),
  blockSubjectClash: z.boolean().optional(),
  warnDailyTeacherCap: z.boolean().optional(),
  detectConsecutiveViolation: z.boolean().optional(),
  maxTeacherPeriodsPerDay: z.number().int().min(1).max(12).optional(),
  conflictCheckMode: z.enum(["REAL_TIME", "ON_SAVE", "MANUAL"]).optional(),
  preventSaveOnConflict: z.boolean().optional(),
  showConflictSuggestions: z.boolean().optional(),
  conflictSeverityPolicy: z.enum(["STRICT_BLOCK", "WARN_NON_CRITICAL"]).optional(),
  highlightConflictCells: z.boolean().optional(),
  allowDraftSaveWithWarnings: z.boolean().optional(),
  validateBreaksAndDaysConflicts: z.boolean().optional(),
  conflictResolutionStrategy: z
    .enum(["PREFER_SAME_SUBJECT_TEACHER", "PREFER_FREE_ROOM", "MINIMIZE_MOVE"])
    .optional(),
  autoSuggestFreeSlots: z.boolean().optional(),
  preserveHomeroomOnResolve: z.boolean().optional(),
  notifyAdminOnBlockedPublish: z.boolean().optional(),
  sendDailyConflictDigest: z.boolean().optional(),
  autoAssignStrategy: z.enum(["BALANCED", "MORNING_CORE", "AVAILABILITY_FIRST"]).optional(),
  respectWeeklyTargets: z.boolean().optional(),
  preferHomeroom: z.boolean().optional(),
  preferSubjectDefaultTeacher: z.boolean().optional(),
  autoApplyFor: z.string().trim().max(80).optional(),
  autoSchedulingMode: z
    .enum(["AUTO_RECOMMENDED", "BALANCED", "STRICT_RULES", "FAST_FILL"])
    .optional(),
  autoBalanceTeacherWorkload: z.boolean().optional(),
  autoAvoidConflicts: z.boolean().optional(),
  autoRespectTeacherAvailability: z.boolean().optional(),
  autoFollowTimetableRules: z.boolean().optional(),
  autoOptimizePeriodDistribution: z.boolean().optional(),
  autoIncludeAllClasses: z.boolean().optional(),
  autoIncludeAllSections: z.boolean().optional(),
  autoIncludeAllSubjects: z.boolean().optional(),
  autoIncludeRooms: z.boolean().optional(),
  autoRegenerateExisting: z.boolean().optional(),
  timeFormat: z.enum(["12H", "24H"]).optional(),
  showTeacherInCell: z.boolean().optional(),
  showRoomInCell: z.boolean().optional(),
  showSubjectCodeInPrint: z.boolean().optional(),
  printOrientation: z.enum(["LANDSCAPE", "PORTRAIT"]).optional(),
  defaultTimetableView: z.enum(["WEEKLY", "DAILY", "TEACHER", "ROOM"]).optional(),
  defaultStartDay: z.enum(["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"]).optional(),
  showSubjectTypeInCell: z.boolean().optional(),
  showPeriodDurationInCell: z.boolean().optional(),
  showBreaksInGrid: z.boolean().optional(),
  showLunchInGrid: z.boolean().optional(),
  showPeriodTimeInGrid: z.boolean().optional(),
  highlightCurrentPeriod: z.boolean().optional(),
  colorBySubject: z.boolean().optional(),
  printPaperSize: z.enum(["A4", "A4_LANDSCAPE", "LETTER"]).optional(),
  printFontFamily: z.enum(["INTER", "POPPINS", "ROBOTO", "SYSTEM"]).optional(),
  printFontSize: z.enum(["11px", "12px", "13px", "14px"]).optional(),
  printIncludeLogo: z.boolean().optional(),
  printIncludeSchoolName: z.boolean().optional(),
  printIncludeAcademicMeta: z.boolean().optional(),
  printIncludeClassSection: z.boolean().optional(),
  printIncludeGeneratedDate: z.boolean().optional(),
  printIncludeSignature: z.boolean().optional(),
  displayTemplate: z
    .enum([
      "CLASSIC_GRID",
      "MODERN_PASTEL",
      "COMPACT_PRINT",
      "TEACHER_WORKLOAD",
      "EXECUTIVE_MINIMAL",
    ])
    .optional(),
  printHeaderText: z.string().trim().max(120).optional(),
  printFooterLeftLabel: z.string().trim().max(80).optional(),
  printFooterRightLabel: z.string().trim().max(80).optional(),
  enablePrintPdfExport: z.boolean().optional(),
  allowPublicTimetableView: z.boolean().optional(),
  watermarkOnPrint: z.boolean().optional(),
  notifyTeachersOnPublish: z.boolean().optional(),
  notifyStudentsOnChange: z.boolean().optional(),
  sendConflictSummaryToAdmin: z.boolean().optional(),
  reminderLeadMinutes: z.number().int().min(0).max(60).optional(),
  notifEventPublished: z.boolean().optional(),
  notifEventUpdated: z.boolean().optional(),
  notifEventRoomChange: z.boolean().optional(),
  notifEventCancellation: z.boolean().optional(),
  notifEventExtraClass: z.boolean().optional(),
  notifEventGeneralAlert: z.boolean().optional(),
  notifChannelEmail: z.boolean().optional(),
  notifChannelInApp: z.boolean().optional(),
  notifChannelSms: z.boolean().optional(),
  notifRecipientStudents: z.boolean().optional(),
  notifRecipientTeachers: z.boolean().optional(),
  notifRecipientParents: z.boolean().optional(),
  notifAutoEnabled: z.boolean().optional(),
  notifSendRealtimeAlerts: z.boolean().optional(),
  notifBatchNotifications: z.boolean().optional(),
  notifTemplateSubject: z.string().trim().max(160).optional(),
  notifTemplateBody: z.string().trim().max(500).optional(),
  defaultPublishStatus: z.enum(["DRAFT", "PUBLISHED"]).optional(),
  lockPublishedTimetable: z.boolean().optional(),
  requireApprovalForChanges: z.boolean().optional(),
  allowDraftTimetable: z.boolean().optional(),
  enableTimetableVersioning: z.boolean().optional(),
  conflictRecheckOnUpdate: z.boolean().optional(),
  autoRegenerateOnRuleChange: z.boolean().optional(),
  scheduledPublishEnabled: z.boolean().optional(),
  scheduledPublishTime: z.string().trim().regex(/^\d{2}:\d{2}$/).optional(),
  autoNotifyAfterPublish: z.boolean().optional(),
  advSyncAttendance: z.boolean().optional(),
  advIntCalendar: z.boolean().optional(),
  advIntAttendance: z.boolean().optional(),
  advIntExams: z.boolean().optional(),
  advIntEvents: z.boolean().optional(),
  enableTimetableCache: z.boolean().optional(),
  dataRetentionMonths: z.number().int().min(1).max(120).optional(),
  autoBackupTimetableData: z.boolean().optional(),
  academicSessionType: z
    .enum([
      "Annual",
      "Annual (Two Terms)",
      "Semester-based",
      "Trimester",
      "Quarter-based",
    ])
    .optional(),
  academicYearDescription: z.string().trim().max(250).optional(),
  allowClassWiseAcademicYear: z.boolean().optional(),
  enableTermStructure: z.boolean().optional(),
  autoCalculateInstructionalDays: z.boolean().optional(),
  preventChangesAfterPublishing: z.boolean().optional(),
  allowClassWiseTermSettings: z.boolean().optional(),
  lockTermAfterCompletion: z.boolean().optional(),
  carryForwardSessionSettings: z.boolean().optional(),
  sessionPublished: z.boolean().optional(),
  holidayAutoExcludeFromTimetable: z.boolean().optional(),
  holidayExcludeFromInstructionalDays: z.boolean().optional(),
  holidayApplyToAttendanceAutomatically: z.boolean().optional(),
  examEnableTermWise: z.boolean().optional(),
  examAllowClassWiseSchedule: z.boolean().optional(),
  examLockAfterPublishing: z.boolean().optional(),
  examIncludeInCalendar: z.boolean().optional(),
  examNotifyStakeholders: z.boolean().optional(),
  examGradingSystem: z
    .enum(["PERCENTAGE", "GPA_4", "CGPA_10", "LETTER_GRADES", "PASS_FAIL"])
    .optional(),
  examResultPublication: z
    .enum(["AFTER_EVALUATION", "MANUAL", "SCHEDULED", "IMMEDIATE"])
    .optional(),
  examEvaluationScheme: z
    .enum(["SUBJECT_WISE", "TERM_AGGREGATE", "CCE", "WEIGHTED"])
    .optional(),
  examAllowReExamination: z.boolean().optional(),
  examIncludeInReportCard: z.boolean().optional(),
  eventCategories: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(60),
        name: z.string().trim().min(1).max(60),
        description: z.string().trim().max(160).default(""),
        color: z.enum(["violet", "amber", "emerald", "sky", "rose", "slate"]).default("violet"),
        status: z.enum(["ACTIVE", "INACTIVE"]).default("ACTIVE"),
      }),
    )
    .max(30)
    .optional(),
  eventIncludeInCalendar: z.boolean().optional(),
  eventNotifyStakeholders: z.boolean().optional(),
  eventAllowClassWise: z.boolean().optional(),
  eventLockAfterCompletion: z.boolean().optional(),
  eventSyncWithTimetable: z.boolean().optional(),
  calName: z.string().trim().max(80).optional(),
  calDefaultView: z.enum(["month", "week", "list"]).optional(),
  calFirstDayOfWeek: z.enum(["SUN", "MON", "SAT"]).optional(),
  calInstructionalCalc: z
    .enum(["EXCLUDE_HOLIDAYS_BREAKS", "EXCLUDE_HOLIDAYS_ONLY", "ALL_WORKING_DAYS"])
    .optional(),
  calDescription: z.string().trim().max(250).optional(),
  calVisStudents: z.boolean().optional(),
  calVisParents: z.boolean().optional(),
  calVisTeachers: z.boolean().optional(),
  calVisStaff: z.boolean().optional(),
  calPreventOverlappingEvents: z.boolean().optional(),
  calCheckExamEventConflicts: z.boolean().optional(),
  calRequireApprovalForPublicEvents: z.boolean().optional(),
  calNotifNewEvent: z.boolean().optional(),
  calNotifEventUpdated: z.boolean().optional(),
  calNotifReminder: z.boolean().optional(),
  calNotifHolidayAnnouncement: z.boolean().optional(),
  calNotifChannelEmail: z.boolean().optional(),
  calNotifChannelInApp: z.boolean().optional(),
  calNotifChannelSms: z.boolean().optional(),
  calColorTheme: z.enum(["PURPLE", "BLUE", "EMERALD", "AMBER", "SLATE"]).optional(),
  calEventColorCoding: z
    .enum(["BY_CATEGORY", "BY_TYPE", "BY_STATUS", "UNIFORM"])
    .optional(),
  calShowHolidays: z.boolean().optional(),
  calShowExams: z.boolean().optional(),
  calShowEvents: z.boolean().optional(),
  calShowActivities: z.boolean().optional(),
  calShowTerms: z.boolean().optional(),
  calShowKeyDates: z.boolean().optional(),
  calShowInstructionalDays: z.boolean().optional(),
  calSyncAutoUpdate: z.boolean().optional(),
  calPermCreate: z
    .enum(["ADMIN_ONLY", "ADMIN_TEACHERS", "ADMIN_PRINCIPAL", "ALL_STAFF"])
    .optional(),
  calPermEdit: z
    .enum(["ADMIN_ONLY", "ADMIN_TEACHERS", "ADMIN_PRINCIPAL", "ALL_STAFF"])
    .optional(),
  calPermDelete: z
    .enum(["ADMIN_ONLY", "ADMIN_TEACHERS", "ADMIN_PRINCIPAL", "ALL_STAFF"])
    .optional(),
  calPermPublish: z
    .enum(["ADMIN_ONLY", "ADMIN_TEACHERS", "ADMIN_PRINCIPAL", "ALL_STAFF"])
    .optional(),
});

export const saveWorkingDaysConfigSchema = z.object({
  action: z.literal("SAVE_WORKING_DAYS"),
  workingWeekdays: z
    .array(z.enum(["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"]))
    .min(1)
    .max(7),
  alternateSaturdaysOff: z.boolean().default(false),
  periodsPerDay: z.number().int().min(1).max(12).default(7),
  periodDurationMinutes: z.number().int().min(20).max(120).default(45),
  schoolStartTime: z.string().trim().regex(/^\d{2}:\d{2}$/).default("08:00"),
  extended: timetableExtendedSettingsSchema.optional(),
});

export const upsertTimetableSlotSchema = z.object({
  action: z.literal("UPSERT_TIMETABLE_SLOT"),
  id: z.string().trim().max(80).optional(),
  academicYear: CLEAN_TEXT(30),
  className: CLEAN_TEXT(60),
  sectionName: z.string().trim().min(1).max(20).default("A"),
  dayOfWeek: z.enum(["MON", "TUE", "WED", "THU", "FRI", "SAT"]),
  periodNumber: z.number().int().min(1).max(12),
  startTime: z.string().trim().regex(/^\d{2}:\d{2}$/),
  endTime: z.string().trim().regex(/^\d{2}:\d{2}$/),
  subjectName: CLEAN_TEXT(120),
  subjectCode: z.string().trim().max(30).default(""),
  teacherName: OPT_TEXT(150),
  roomNumber: OPT_TEXT(40),
});

export const deleteTimetableSlotSchema = z.object({
  action: z.literal("DELETE_TIMETABLE_SLOT"),
  slotId: CLEAN_TEXT(80),
});

export const upsertRoomResourceSchema = z.object({
  action: z.literal("UPSERT_ROOM_RESOURCE"),
  id: z.string().trim().max(80).optional(),
  name: CLEAN_TEXT(60),
  type: z
    .enum(["Classroom", "Laboratory", "Computer Lab", "Other Resource"])
    .default("Classroom"),
  capacity: z.number().int().min(1).max(500).default(40),
  location: z.string().trim().max(120).default("Main Academic Block"),
  status: z.enum(["Active", "Inactive"]).default("Active"),
});

export const deleteRoomResourceSchema = z.object({
  action: z.literal("DELETE_ROOM_RESOURCE"),
  roomId: CLEAN_TEXT(80),
});

export const publishTimetableSchema = z.object({
  action: z.literal("PUBLISH_TIMETABLE"),
  status: z.enum(["DRAFT", "PUBLISHED"]).default("PUBLISHED"),
});

export const clearTimetableSchema = z.object({
  action: z.literal("CLEAR_TIMETABLE"),
});

export const academicMutationSchema = z.discriminatedUnion("action", [
  createAcademicSessionSchema,
  setCurrentSessionSchema,
  updateAcademicSessionSchema,
  createAcademicClassSchema,
  createAcademicSectionSchema,
  updateSectionSchema,
  createAcademicSubjectSchema,
  updateAcademicSubjectSchema,
  deleteAcademicSubjectSchema,
  assignClassSubjectSchema,
  removeClassSubjectSchema,
  upsertAcademicTermSchema,
  deleteAcademicTermSchema,
  upsertSubjectGroupSchema,
  deleteSubjectGroupSchema,
  upsertRoomResourceSchema,
  deleteRoomResourceSchema,
  saveWorkingDaysConfigSchema,
  upsertTimetableSlotSchema,
  deleteTimetableSlotSchema,
  publishTimetableSchema,
  clearTimetableSchema,
]);

export type AcademicMutationInput = z.infer<typeof academicMutationSchema>;
