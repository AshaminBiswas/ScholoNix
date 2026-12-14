import { z } from "zod";

const CLEAN_TEXT = (max: number) => z.string().trim().min(1).max(max);
const OPT_TEXT = (max: number) => z.string().trim().max(max).optional().nullable();
const ISO_DATE = z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format");
const TIME_HM = z.string().trim().regex(/^\d{2}:\d{2}$/, "Use HH:MM format");

export const SCHOOL_EVENT_CATEGORY_COLORS = [
  "violet",
  "amber",
  "emerald",
  "sky",
  "rose",
  "slate",
] as const;

export const SCHOOL_EVENT_TYPES = [
  "SCHOOL_EVENT",
  "ACTIVITY",
  "COMPETITION",
  "WORKSHOP",
  "CELEBRATION",
] as const;

export const SCHOOL_EVENT_STATUSES = [
  "PLANNED",
  "UPCOMING",
  "ONGOING",
  "COMPLETED",
  "CANCELLED",
] as const;

export const upsertEventCategorySchema = z.object({
  action: z.literal("UPSERT_CATEGORY"),
  id: z.string().trim().max(80).optional(),
  name: CLEAN_TEXT(80),
  description: z.string().trim().max(240).default(""),
  color: z.enum(SCHOOL_EVENT_CATEGORY_COLORS).default("violet"),
  icon: z.string().trim().min(1).max(40).default("Calendar"),
  status: z.enum(["ACTIVE", "INACTIVE"]).default("ACTIVE"),
});

export const deleteEventCategorySchema = z.object({
  action: z.literal("DELETE_CATEGORY"),
  categoryId: CLEAN_TEXT(80),
});

export const upsertSchoolEventSchema = z.object({
  action: z.literal("UPSERT_EVENT"),
  id: z.string().trim().max(80).optional(),
  academicYear: CLEAN_TEXT(30).default("2026 – 2027"),
  categoryId: OPT_TEXT(80),
  roomId: OPT_TEXT(80),
  title: CLEAN_TEXT(160),
  categoryName: CLEAN_TEXT(80).default("Academic"),
  eventType: z.enum(SCHOOL_EVENT_TYPES).default("SCHOOL_EVENT"),
  startDate: ISO_DATE,
  endDate: ISO_DATE,
  startTime: TIME_HM.optional().nullable(),
  endTime: TIME_HM.optional().nullable(),
  isAllDay: z.boolean().default(false),
  venueName: OPT_TEXT(160),
  classScope: OPT_TEXT(160),
  audienceRoles: z
    .array(z.enum(["ALL", "STUDENTS", "TEACHERS", "PARENTS", "ADMIN_STAFF"]))
    .min(1)
    .max(5)
    .default(["ALL"]),
  organizerName: OPT_TEXT(150),
  maxCapacity: z.number().int().min(1).max(50000).optional().nullable(),
  expectedParticipants: z.number().int().min(0).max(50000).default(0),
  budgetPaise: z.number().int().min(0).max(2_000_000_000).default(0),
  bannerTheme: z.string().trim().max(40).default("violet"),
  isFeatured: z.boolean().default(false),
  syncToCalendar: z.boolean().default(true),
  status: z.enum(SCHOOL_EVENT_STATUSES).default("UPCOMING"),
  description: OPT_TEXT(2000),
});

export const deleteSchoolEventSchema = z.object({
  action: z.literal("DELETE_EVENT"),
  eventId: CLEAN_TEXT(80),
});

export const upsertEventScheduleSchema = z.object({
  action: z.literal("UPSERT_SCHEDULE"),
  id: z.string().trim().max(80).optional(),
  eventId: CLEAN_TEXT(80),
  sessionTitle: CLEAN_TEXT(160),
  scheduleDate: ISO_DATE,
  startTime: TIME_HM,
  endTime: TIME_HM,
  venueName: OPT_TEXT(160),
  coordinatorName: OPT_TEXT(150),
  status: z
    .enum(["SCHEDULED", "ONGOING", "COMPLETED", "CANCELLED"])
    .default("SCHEDULED"),
  notes: OPT_TEXT(400),
});

export const deleteEventScheduleSchema = z.object({
  action: z.literal("DELETE_SCHEDULE"),
  scheduleId: CLEAN_TEXT(80),
});

export const upsertEventParticipantSchema = z.object({
  action: z.literal("UPSERT_PARTICIPANT"),
  id: z.string().trim().max(80).optional(),
  eventId: CLEAN_TEXT(80),
  studentId: OPT_TEXT(80),
  participantName: CLEAN_TEXT(150),
  role: z.enum(["STUDENT", "TEACHER", "PARENT", "STAFF", "GUEST"]).default("STUDENT"),
  className: OPT_TEXT(60),
  houseOrTeam: OPT_TEXT(80),
  attendanceStatus: z
    .enum(["REGISTERED", "CONFIRMED", "PRESENT", "ABSENT"])
    .default("REGISTERED"),
  remarks: OPT_TEXT(255),
});

export const deleteEventParticipantSchema = z.object({
  action: z.literal("DELETE_PARTICIPANT"),
  participantId: CLEAN_TEXT(80),
});

export const upsertEventCompetitionSchema = z.object({
  action: z.literal("UPSERT_COMPETITION"),
  id: z.string().trim().max(80).optional(),
  eventId: OPT_TEXT(80),
  name: CLEAN_TEXT(160),
  competitionType: z
    .enum(["INDIVIDUAL", "TEAM", "INTER_HOUSE", "INTER_CLASS"])
    .default("INTER_HOUSE"),
  teamName: OPT_TEXT(100),
  houseName: OPT_TEXT(80),
  categoryTier: OPT_TEXT(60),
  judgeName: OPT_TEXT(150),
  winnerName: OPT_TEXT(150),
  scorePoints: z.number().int().min(0).max(10000).default(0),
  status: z.enum(["UPCOMING", "ONGOING", "COMPLETED"]).default("UPCOMING"),
});

export const deleteEventCompetitionSchema = z.object({
  action: z.literal("DELETE_COMPETITION"),
  competitionId: CLEAN_TEXT(80),
});

export const upsertEventVenueSchema = z.object({
  action: z.literal("UPSERT_VENUE"),
  id: z.string().trim().max(80).optional(),
  roomId: OPT_TEXT(80),
  eventId: OPT_TEXT(80),
  name: CLEAN_TEXT(140),
  venueType: z
    .enum(["Auditorium", "Ground", "Hall", "Lab", "Classroom", "Outdoor"])
    .default("Ground"),
  capacity: z.number().int().min(1).max(50000).default(100),
  location: z.string().trim().max(140).default("Main Campus"),
  resourcesSummary: OPT_TEXT(300),
  bookingDate: ISO_DATE.optional().nullable(),
  bookingSlot: OPT_TEXT(60),
  status: z.enum(["AVAILABLE", "BOOKED", "MAINTENANCE"]).default("AVAILABLE"),
});

export const deleteEventVenueSchema = z.object({
  action: z.literal("DELETE_VENUE"),
  venueId: CLEAN_TEXT(80),
});

export const upsertEventExpenseSchema = z.object({
  action: z.literal("UPSERT_EXPENSE"),
  id: z.string().trim().max(80).optional(),
  eventId: OPT_TEXT(80),
  title: CLEAN_TEXT(160),
  expenseCategory: CLEAN_TEXT(60).default("Stage & Decor"),
  vendorName: OPT_TEXT(140),
  amountPaise: z.number().int().min(0).max(2_000_000_000),
  expenseDate: ISO_DATE,
  paymentStatus: z.enum(["PLANNED", "APPROVED", "PAID", "REIMBURSED"]).default("PLANNED"),
  notes: OPT_TEXT(255),
});

export const deleteEventExpenseSchema = z.object({
  action: z.literal("DELETE_EXPENSE"),
  expenseId: CLEAN_TEXT(80),
});

export const upsertEventWinnerSchema = z.object({
  action: z.literal("UPSERT_WINNER"),
  id: z.string().trim().max(80).optional(),
  eventId: CLEAN_TEXT(80),
  competitionId: OPT_TEXT(80),
  studentId: OPT_TEXT(80),
  winnerName: CLEAN_TEXT(150),
  className: OPT_TEXT(60),
  houseOrTeam: OPT_TEXT(80),
  position: z.enum(["1ST", "2ND", "3RD", "SPECIAL"]).default("1ST"),
  awardTitle: OPT_TEXT(120),
  scorePoints: z.number().int().min(0).max(10000).default(0),
  isPublished: z.boolean().default(false),
  remarks: OPT_TEXT(255),
});

export const deleteEventWinnerSchema = z.object({
  action: z.literal("DELETE_WINNER"),
  winnerId: CLEAN_TEXT(80),
});

export const upsertEventVolunteerSchema = z.object({
  action: z.literal("UPSERT_VOLUNTEER"),
  id: z.string().trim().max(80).optional(),
  eventId: CLEAN_TEXT(80),
  volunteerName: CLEAN_TEXT(150),
  role: z.enum(["TEACHER", "PARENT", "STUDENT", "STAFF"]).default("TEACHER"),
  dutyTitle: CLEAN_TEXT(120),
  assignedVenue: OPT_TEXT(120),
  shiftTime: OPT_TEXT(60),
  contactPhone: OPT_TEXT(30),
  status: z.enum(["ASSIGNED", "CHECKED_IN", "COMPLETED"]).default("ASSIGNED"),
  notes: OPT_TEXT(255),
});

export const deleteEventVolunteerSchema = z.object({
  action: z.literal("DELETE_VOLUNTEER"),
  volunteerId: CLEAN_TEXT(80),
});

export const saveSchoolEventSettingsSchema = z.object({
  action: z.literal("SAVE_SETTINGS"),
  autoSyncCalendar: z.boolean().default(true),
  allowClassWiseEvents: z.boolean().default(true),
  requireApproval: z.boolean().default(false),
  lockCompletedEvents: z.boolean().default(false),
  enableCompetitions: z.boolean().default(true),
  enableBudgetTracking: z.boolean().default(true),
  defaultCurrency: z.enum(["INR", "USD"]).default("INR"),
  notifyStudents: z.boolean().default(true),
  notifyParents: z.boolean().default(true),
  notifyTeachers: z.boolean().default(true),
  notifyViaEmail: z.boolean().default(true),
  notifyViaInApp: z.boolean().default(true),
  notifyViaSms: z.boolean().default(false),
});

export const schoolEventMutationSchema = z.discriminatedUnion("action", [
  upsertEventCategorySchema,
  deleteEventCategorySchema,
  upsertSchoolEventSchema,
  deleteSchoolEventSchema,
  upsertEventScheduleSchema,
  deleteEventScheduleSchema,
  upsertEventParticipantSchema,
  deleteEventParticipantSchema,
  upsertEventCompetitionSchema,
  deleteEventCompetitionSchema,
  upsertEventWinnerSchema,
  deleteEventWinnerSchema,
  upsertEventVolunteerSchema,
  deleteEventVolunteerSchema,
  upsertEventVenueSchema,
  deleteEventVenueSchema,
  upsertEventExpenseSchema,
  deleteEventExpenseSchema,
  saveSchoolEventSettingsSchema,
]);

export type SchoolEventMutationInput = z.infer<typeof schoolEventMutationSchema>;
