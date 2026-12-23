export const DUTY_CATEGORIES = [
  "Assembly Duty",
  "Examination Duty",
  "Transport Duty",
  "Discipline Duty",
  "Campus Supervision",
  "Event Duty",
  "Library Duty",
  "Break Supervision",
  "Substitution Duty",
  "Other Duties",
] as const;

export const DUTY_STATUSES = [
  "Scheduled",
  "In Progress",
  "Completed",
  "Upcoming",
  "Pending",
  "Cancelled",
] as const;

export type DutyCategory = (typeof DUTY_CATEGORIES)[number];
export type DutyStatus = (typeof DUTY_STATUSES)[number];
export type DutyRangeMode = "this-week" | "this-month" | "custom" | "all";

export interface DutyAssignmentDTO {
  id: string;
  referenceCode: string;
  title: string;
  category: string;
  teacherUserId: string | null;
  teacherName: string;
  assignedByName: string;
  dutyDate: string; // YYYY-MM-DD
  dayShort: string;
  dateShort: string;
  fullDate: string;
  startTime: string;
  endTime: string;
  timeLabel: string;
  location: string;
  locationDetail: string;
  status: string;
  instructions: string;
  remarks: string;
  attachment: {
    fileName: string;
    mimeType: string;
    fileSizeBytes: number;
    storageKey: string;
    storageProvider: string;
    previewUrl: string;
    downloadUrl: string;
  } | null;
}

export interface DutyRosterWorkspaceDTO {
  canManage: boolean; // true only for School Admin / Principal; false for Teachers
  storage: {
    activeProvider: "imagekit" | "r2" | "local" | "memory";
    imagekitConfigured: boolean;
    r2Configured: boolean;
    maxFileSizeBytes: number;
  };
  week: {
    startDate: string;
    endDate: string;
    label: string;
  };
  todayDate: string;
  todayDuties: DutyAssignmentDTO[];
  weeklyDuties: DutyAssignmentDTO[];
  summary: {
    total: number;
    completed: number;
    upcoming: number;
    pending: number;
  };
  teacherOptions: string[];
  allDuties: DutyAssignmentDTO[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}
