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
  includeBreak: z.boolean().optional(),
  breakAfterPeriod: z.number().int().min(1).max(11).optional(),
  breakDurationMinutes: z.number().int().min(5).max(60).optional(),
  includeLunchBreak: z.boolean().optional(),
  lunchAfterPeriod: z.number().int().min(1).max(11).optional(),
  lunchDurationMinutes: z.number().int().min(10).max(90).optional(),
  halfDayWeekday: z.enum(["NONE", "MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"]).optional(),
  halfDayMaxPeriods: z.number().int().min(1).max(8).optional(),
  maxConsecutiveTeacherPeriods: z.number().int().min(1).max(8).optional(),
  maxConsecutiveSameSubject: z.number().int().min(1).max(6).optional(),
  avoidHeavyEdgePeriods: z.boolean().optional(),
  lockPublishedEdits: z.boolean().optional(),
  blockTeacherOverlap: z.boolean().optional(),
  blockRoomOverlap: z.boolean().optional(),
  blockClassDoubleBooking: z.boolean().optional(),
  warnDailyTeacherCap: z.boolean().optional(),
  maxTeacherPeriodsPerDay: z.number().int().min(1).max(12).optional(),
  autoAssignStrategy: z.enum(["BALANCED", "MORNING_CORE", "AVAILABILITY_FIRST"]).optional(),
  respectWeeklyTargets: z.boolean().optional(),
  preferHomeroom: z.boolean().optional(),
  preferSubjectDefaultTeacher: z.boolean().optional(),
  timeFormat: z.enum(["12H", "24H"]).optional(),
  showTeacherInCell: z.boolean().optional(),
  showRoomInCell: z.boolean().optional(),
  showSubjectCodeInPrint: z.boolean().optional(),
  printOrientation: z.enum(["LANDSCAPE", "PORTRAIT"]).optional(),
  notifyTeachersOnPublish: z.boolean().optional(),
  notifyStudentsOnChange: z.boolean().optional(),
  sendConflictSummaryToAdmin: z.boolean().optional(),
  reminderLeadMinutes: z.number().int().min(0).max(60).optional(),
  defaultPublishStatus: z.enum(["DRAFT", "PUBLISHED"]).optional(),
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

export const academicMutationSchema = z.discriminatedUnion("action", [
  createAcademicSessionSchema,
  setCurrentSessionSchema,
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
]);

export type AcademicMutationInput = z.infer<typeof academicMutationSchema>;
