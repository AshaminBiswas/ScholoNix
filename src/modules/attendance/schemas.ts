import { z } from "zod";

const CLEAN_TEXT = (max: number) => z.string().trim().min(1).max(max);
const OPT_TEXT = (max: number) => z.string().trim().max(max).optional().nullable();

export const STUDENT_MARK_STATUSES = [
  "PRESENT",
  "ABSENT",
  "LATE",
  "HALF_DAY",
  "EXCUSED",
  "LEAVE",
  "HOLIDAY",
] as const;

export const CALENDAR_EVENT_TYPES = [
  "HOLIDAY",
  "EXAM",
  "PTM",
  "ACADEMIC",
  "ACTIVITY",
] as const;

export const HOLIDAY_CATEGORY_TYPES = [
  "PUBLIC",
  "SCHOOL",
  "REGIONAL",
  "CUSTOM",
] as const;

export const EXAM_CATEGORY_TYPES = [
  "UNIT_TEST",
  "MID_TERM",
  "FINAL_EXAM",
  "PRACTICAL",
  "PRE_BOARD",
  "INTERNAL",
  "OTHER",
] as const;

export const EVENT_SUB_TYPES_SCHEMA = [
  "SCHOOL_EVENT",
  "ACTIVITY",
  "COMPETITION",
] as const;

export const saveAttendanceSessionSchema = z.object({
  academicYear: CLEAN_TEXT(30).optional(),
  attendanceDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD"),
  mode: z.enum(["DAILY_START", "EVERY_CLASS"]),
  className: CLEAN_TEXT(60),
  sectionName: z.string().trim().min(1).max(20).default("A"),
  subjectName: z.string().trim().min(1).max(120).default("DAY_START"),
  periodLabel: z.string().trim().min(1).max(30).default("DAY"),
  overrideHoliday: z.boolean().default(false),
  correctionReason: OPT_TEXT(400),
  notes: OPT_TEXT(250),
  entries: z
    .array(
      z.object({
        studentId: z.string().uuid(),
        status: z.enum(STUDENT_MARK_STATUSES),
        remarks: OPT_TEXT(255),
      }),
    )
    .min(1)
    .max(300),
});

export const attendanceRolePermissionSchema = z.object({
  role: CLEAN_TEXT(60),
  canMark: z.boolean(),
  canEdit: z.boolean(),
  canApprove: z.boolean(),
  canViewReports: z.boolean(),
});

export const attendanceExtendedPolicySchema = z.object({
  attendanceMethod: CLEAN_TEXT(60).default("manual"),
  workingDays: z.array(CLEAN_TEXT(10)).min(1).max(7).default(["Mon", "Tue", "Wed", "Thu", "Fri"]),
  workingDaysInMonth: z.number().int().min(1).max(31).default(22),
  excludeHolidays: z.boolean().default(true),
  excludeNonWorkingDays: z.boolean().default(true),
  lateThresholdMinutes: z.number().int().min(0).max(180).default(10),
  earlyDepartureMinutes: z.number().int().min(0).max(180).default(10),
  absentAfterMinutes: z.number().int().min(0).max(240).default(30),
  minimumAttendancePct: z.number().int().min(0).max(100).default(75),
  parentVisibility: z
    .object({
      showToParents: z.boolean().default(true),
      showDaily: z.boolean().default(true),
      showPercentage: z.boolean().default(true),
      showLateLeave: z.boolean().default(true),
      onlyPublished: z.boolean().default(true),
    })
    .default({
      showToParents: true,
      showDaily: true,
      showPercentage: true,
      showLateLeave: true,
      onlyPublished: true,
    }),
  notifications: z
    .object({
      dailySummary: z.boolean().default(true),
      onAbsence: z.boolean().default(true),
      onLate: z.boolean().default(true),
      onLeaveApproval: z.boolean().default(true),
      monthlyReport: z.boolean().default(true),
    })
    .default({
      dailySummary: true,
      onAbsence: true,
      onLate: true,
      onLeaveApproval: true,
      monthlyReport: true,
    }),
  integrations: z
    .object({
      timetable: z.boolean().default(true),
      calendar: z.boolean().default(true),
      examinations: z.boolean().default(true),
      reports: z.boolean().default(true),
    })
    .default({
      timetable: true,
      calendar: true,
      examinations: true,
      reports: true,
    }),
  auditEnabled: z.boolean().default(true),
  rolePermissions: z.array(attendanceRolePermissionSchema).max(20).default([]),
});

export const updateAttendanceSettingSchema = z.object({
  attendanceMode: z.enum(["DAILY_START", "EVERY_CLASS", "BOTH"]),
  schoolTimezone: CLEAN_TEXT(60).default("Asia/Kolkata"),
  requireReasonOnEdit: z.boolean().default(true),
  allowTeacherAllClasses: z.boolean().default(false),
  lockAfterDays: z.number().int().min(0).max(90).default(7),
  rotateCalendarToken: z.boolean().optional(),
  extendedPolicy: attendanceExtendedPolicySchema.optional(),
});

export const createCalendarEventSchema = z.object({
  title: CLEAN_TEXT(200),
  eventType: z.enum(CALENDAR_EVENT_TYPES).default("ACADEMIC"),
  startDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD"),
  endDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD"),
  isAllDay: z.boolean().default(true),
  startTime: z.string().trim().regex(/^\d{2}:\d{2}$/).optional().nullable(),
  endTime: z.string().trim().regex(/^\d{2}:\d{2}$/).optional().nullable(),
  venue: OPT_TEXT(160),
  description: OPT_TEXT(1500),
  classScope: OPT_TEXT(120),
  holidayCategory: z.enum(HOLIDAY_CATEGORY_TYPES).optional().nullable(),
  examCategory: z.enum(EXAM_CATEGORY_TYPES).optional().nullable(),
  examTermName: OPT_TEXT(80),
  eventCategory: OPT_TEXT(60),
  eventSubType: z.enum(EVENT_SUB_TYPES_SCHEMA).optional().nullable(),
  audienceRoles: z
    .array(z.enum(["ALL", "ADMIN_STAFF", "TEACHERS", "STUDENTS", "PARENTS"]))
    .min(1)
    .max(5)
    .default(["ALL"]),
});

export const updateCalendarEventSchema = createCalendarEventSchema.extend({
  id: CLEAN_TEXT(80),
});

export const createCorrectionRequestSchema = z.object({
  sessionId: CLEAN_TEXT(80),
  studentId: z.string().uuid(),
  requestedStatus: z.enum(STUDENT_MARK_STATUSES),
  reason: CLEAN_TEXT(400),
});

export const reviewCorrectionRequestSchema = z.object({
  requestId: CLEAN_TEXT(80),
  decision: z.enum(["APPROVED", "REJECTED"]),
  reviewNote: OPT_TEXT(400),
});

export type SaveAttendanceSessionInput = z.infer<typeof saveAttendanceSessionSchema>;
export type UpdateAttendanceSettingInput = z.infer<typeof updateAttendanceSettingSchema>;
export type CreateCalendarEventInput = z.infer<typeof createCalendarEventSchema>;
export type CreateCalendarEventPayload = z.input<typeof createCalendarEventSchema>;
export type UpdateCalendarEventInput = z.infer<typeof updateCalendarEventSchema>;
export type UpdateCalendarEventPayload = z.input<typeof updateCalendarEventSchema>;
export type CreateCorrectionRequestInput = z.infer<typeof createCorrectionRequestSchema>;
export type ReviewCorrectionRequestInput = z.infer<typeof reviewCorrectionRequestSchema>;
