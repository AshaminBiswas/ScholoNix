export type SchoolEventsSubTab =
  | "overview"
  | "all"
  | "create"
  | "categories"
  | "schedule"
  | "participants"
  | "competitions"
  | "venues"
  | "budget"
  | "reports"
  | "settings";

export type SchoolEventCategoryColor =
  | "violet"
  | "amber"
  | "emerald"
  | "sky"
  | "rose"
  | "slate";

export type SchoolEventTypeCode =
  | "SCHOOL_EVENT"
  | "ACTIVITY"
  | "COMPETITION"
  | "WORKSHOP"
  | "CELEBRATION";

export type SchoolEventStatusCode =
  | "PLANNED"
  | "UPCOMING"
  | "ONGOING"
  | "COMPLETED"
  | "CANCELLED";

export type SchoolEventAudienceRole =
  | "ALL"
  | "STUDENTS"
  | "TEACHERS"
  | "PARENTS"
  | "ADMIN_STAFF";

export interface SchoolEventCategoryRecord {
  id: string;
  schoolId: string;
  name: string;
  description: string;
  color: SchoolEventCategoryColor;
  icon: string;
  status: "ACTIVE" | "INACTIVE";
  eventsCount?: number;
}

export interface SchoolEventRecord {
  id: string;
  schoolId: string;
  categoryId: string | null;
  calendarEventId: string | null;
  roomId: string | null;
  academicYear: string;
  title: string;
  categoryName: string;
  eventType: SchoolEventTypeCode;
  startDate: string;
  endDate: string;
  startTime: string | null;
  endTime: string | null;
  isAllDay: boolean;
  venueName: string | null;
  classScope: string | null;
  audienceRoles: SchoolEventAudienceRole[];
  organizerName: string | null;
  maxCapacity: number | null;
  expectedParticipants: number;
  registeredParticipantsCount?: number;
  budgetPaise: number;
  spentPaise?: number;
  bannerTheme: string;
  isFeatured: boolean;
  syncToCalendar: boolean;
  status: SchoolEventStatusCode;
  description: string | null;
}

export interface SchoolEventScheduleRecord {
  id: string;
  schoolId: string;
  eventId: string;
  eventTitle?: string;
  sessionTitle: string;
  scheduleDate: string;
  startTime: string;
  endTime: string;
  venueName: string | null;
  coordinatorName: string | null;
  status: "SCHEDULED" | "ONGOING" | "COMPLETED" | "CANCELLED";
  notes: string | null;
}

export interface SchoolEventParticipantRecord {
  id: string;
  schoolId: string;
  eventId: string;
  eventTitle?: string;
  studentId: string | null;
  participantName: string;
  role: "STUDENT" | "TEACHER" | "PARENT" | "STAFF" | "GUEST";
  className: string | null;
  houseOrTeam: string | null;
  attendanceStatus: "REGISTERED" | "CONFIRMED" | "PRESENT" | "ABSENT";
  remarks: string | null;
}

export interface SchoolEventCompetitionRecord {
  id: string;
  schoolId: string;
  eventId: string | null;
  eventTitle?: string | null;
  name: string;
  competitionType: "INDIVIDUAL" | "TEAM" | "INTER_HOUSE" | "INTER_CLASS";
  teamName: string | null;
  houseName: string | null;
  categoryTier: string | null;
  judgeName: string | null;
  winnerName: string | null;
  scorePoints: number;
  status: "UPCOMING" | "ONGOING" | "COMPLETED";
}

export interface SchoolEventWinnerRecord {
  id: string;
  schoolId: string;
  eventId: string;
  eventTitle?: string;
  competitionId: string | null;
  competitionName?: string | null;
  studentId: string | null;
  winnerName: string;
  className: string | null;
  houseOrTeam: string | null;
  position: "1ST" | "2ND" | "3RD" | "SPECIAL";
  awardTitle: string | null;
  scorePoints: number;
  isPublished: boolean;
  remarks: string | null;
}

export interface SchoolEventVolunteerRecord {
  id: string;
  schoolId: string;
  eventId: string;
  eventTitle?: string;
  volunteerName: string;
  role: "TEACHER" | "PARENT" | "STUDENT" | "STAFF";
  dutyTitle: string;
  assignedVenue: string | null;
  shiftTime: string | null;
  contactPhone: string | null;
  status: "ASSIGNED" | "CHECKED_IN" | "COMPLETED";
  notes: string | null;
}

export interface SchoolEventVenueRecord {
  id: string;
  schoolId: string;
  roomId: string | null;
  eventId: string | null;
  eventTitle?: string | null;
  name: string;
  venueType: "Auditorium" | "Ground" | "Hall" | "Lab" | "Classroom" | "Outdoor";
  capacity: number;
  location: string;
  resourcesSummary: string | null;
  bookingDate: string | null;
  bookingSlot: string | null;
  status: "AVAILABLE" | "BOOKED" | "MAINTENANCE";
}

export interface SchoolEventExpenseRecord {
  id: string;
  schoolId: string;
  eventId: string | null;
  eventTitle?: string | null;
  title: string;
  expenseCategory: string;
  vendorName: string | null;
  amountPaise: number;
  expenseDate: string;
  paymentStatus: "PLANNED" | "APPROVED" | "PAID" | "REIMBURSED";
  notes: string | null;
}

export interface SchoolEventSettingsRecord {
  autoSyncCalendar: boolean;
  allowClassWiseEvents: boolean;
  requireApproval: boolean;
  lockCompletedEvents: boolean;
  enableCompetitions: boolean;
  enableBudgetTracking: boolean;
  defaultCurrency: "INR" | "USD";
  notifyStudents: boolean;
  notifyParents: boolean;
  notifyTeachers: boolean;
  notifyViaEmail: boolean;
  notifyViaInApp: boolean;
  notifyViaSms: boolean;
}

export const DEFAULT_SCHOOL_EVENT_SETTINGS: SchoolEventSettingsRecord = {
  autoSyncCalendar: true,
  allowClassWiseEvents: true,
  requireApproval: false,
  lockCompletedEvents: false,
  enableCompetitions: true,
  enableBudgetTracking: true,
  defaultCurrency: "INR",
  notifyStudents: true,
  notifyParents: true,
  notifyTeachers: true,
  notifyViaEmail: true,
  notifyViaInApp: true,
  notifyViaSms: false,
};

export interface SchoolEventsWorkspaceKpis {
  totalEvents: number;
  upcomingEvents: number;
  completedEvents: number;
  totalParticipants: number;
  competitionsCount: number;
  totalBudgetPaise: number;
  totalSpentPaise: number;
}

export interface SchoolEventsWorkspaceSnapshot {
  schoolId: string;
  academicYear: string;
  categories: SchoolEventCategoryRecord[];
  events: SchoolEventRecord[];
  schedules: SchoolEventScheduleRecord[];
  participants: SchoolEventParticipantRecord[];
  competitions: SchoolEventCompetitionRecord[];
  winners: SchoolEventWinnerRecord[];
  volunteers: SchoolEventVolunteerRecord[];
  venues: SchoolEventVenueRecord[];
  expenses: SchoolEventExpenseRecord[];
  settings: SchoolEventSettingsRecord;
  kpis: SchoolEventsWorkspaceKpis;
}

/**
 * Formats integer minor units (paise/cents) into display currency without floating-point drift.
 */
export function formatEventCurrencyFromPaise(
  amountPaise: number,
  currency: "INR" | "USD" = "INR",
): string {
  const safe = Number.isFinite(amountPaise) ? Math.round(amountPaise) : 0;
  const symbol = currency === "USD" ? "$" : "₹";
  const major = Math.trunc(safe / 100);
  const minor = Math.abs(safe % 100);
  const formattedMajor = major.toLocaleString(currency === "USD" ? "en-US" : "en-IN");
  return minor === 0
    ? `${symbol}${formattedMajor}`
    : `${symbol}${formattedMajor}.${String(minor).padStart(2, "0")}`;
}

/**
 * Parses a decimal string or number (major currency units) cleanly into integer minor units.
 */
export function majorAmountToPaise(raw: string | number): number {
  const num = typeof raw === "number" ? raw : Number(String(raw).trim());
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.min(2_000_000_000, Math.round(num * 100));
}
