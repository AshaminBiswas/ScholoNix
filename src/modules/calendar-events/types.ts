export type CalendarEventCategoryFilter =
  | "all"
  | "academic"
  | "examination"
  | "event"
  | "holiday"
  | "meeting";

export type CalendarEventStatusFilter = "all" | "upcoming" | "ongoing" | "completed";
export type CalendarEventViewTab = "calendar" | "events" | "academic" | "holiday";

export interface CalendarEventAttachmentDTO {
  id: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  sizeKb: number;
  extension: string;
  storageKey: string;
  storageProvider: "imagekit" | "r2" | "local" | "memory";
  previewUrl: string;
  downloadUrl: string;
}

export interface CalendarEventItemDTO {
  id: string;
  title: string;
  description: string;
  categoryKey: Exclude<CalendarEventCategoryFilter, "all">;
  categoryLabel: string;
  statusKey: Exclude<CalendarEventStatusFilter, "all">;
  statusLabel: string;
  startDate: string;
  endDate: string;
  startTime: string | null;
  endTime: string | null;
  isAllDay: boolean;
  timeLabel: string;
  dateLabel: string;
  venueName: string;
  organizerName: string;
  classScope: string;
  sectionsLabel: string;
  academicYear: string;
  attachments: CalendarEventAttachmentDTO[];
}

export interface CalendarEventsWorkspaceDTO {
  canWrite: boolean;
  role: string;
  academicYear: string;
  storage: {
    activeProvider: "imagekit" | "r2" | "local" | "memory";
    imagekitConfigured: boolean;
    r2Configured: boolean;
    maxFileSizeBytes: number;
  };
  stats: {
    total: number;
    upcoming: number;
    ongoing: number;
    completed: number;
  };
  events: CalendarEventItemDTO[];
  upcomingEvents: CalendarEventItemDTO[];
  allFilteredEvents: CalendarEventItemDTO[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}
