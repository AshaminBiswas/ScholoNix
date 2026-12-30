import type {
  PlatformTicketPriorityValue,
  PlatformTicketSourceValue,
  PlatformTicketStatusValue,
} from "./types";

export type SupportRange = "30" | "q3" | "90" | "fy";
export type SupportPriorityFilter = "ALL" | PlatformTicketPriorityValue;
export type SupportSourceFilter = "ALL" | PlatformTicketSourceValue;
export type SupportStatusFilter =
  | "ALL"
  | "SLA_RISK"
  | PlatformTicketStatusValue;

export interface SupportAnalyticsFilters {
  range: SupportRange;
  module: string; // "ALL" or exact module/category name
  priority: SupportPriorityFilter;
  source: SupportSourceFilter;
  status: SupportStatusFilter;
  q: string;
}

export interface SupportMonthlyPoint {
  key: string;
  label: string;
  shortLabel: string;
  totalTickets: number;
  resolvedTickets: number;
  slaCompliancePct: number | null;
  csatPct: number | null;
}

export interface SupportModuleHotspot {
  module: string;
  count: number;
  sharePct: number;
  openCount: number;
}

export interface SupportChannelRow {
  source: PlatformTicketSourceValue;
  label: string;
  count: number;
  sharePct: number;
  avgResolutionHours: number | null;
  csatPct: number | null;
}

export interface SupportTicketRow {
  id: string;
  referenceCode: string;
  schoolId: string | null;
  schoolName: string;
  subject: string;
  message: string;
  module: string;
  category: string;
  priority: PlatformTicketPriorityValue;
  source: PlatformTicketSourceValue;
  channelLabel: string;
  status: PlatformTicketStatusValue;
  rating: number | null;
  sentiment: string | null;
  slaTargetHours: number;
  ageHours: number;
  isSlaRisk: boolean;
  isSlaBreached: boolean;
  slaRemainingMinutes: number | null;
  resolutionNotes: string | null;
  resolvedAt: string | null;
  createdAt: string;
}

export interface SupportAnalyticsSnapshot {
  generatedAtIso: string;
  timezone: "Asia/Kolkata";
  window: {
    label: string;
    startIso: string;
    endIso: string;
  };
  filters: SupportAnalyticsFilters;
  availableModules: string[];
  dataFlags: {
    hasResolvedTimestamps: boolean;
    hasRatings: boolean;
    hasFirstResponseTelemetry: boolean;
    hasBotDeflectionTelemetry: boolean;
  };
  kpis: {
    totalTickets: number;
    resolvedCount: number;
    openBacklogCount: number;
    slaCompliancePct: number | null;
    firstResponseMinutes: number | null;
    avgResolutionHours: number | null;
    fcrRatePct: number | null;
    csatPct: number | null;
    avgRating: number | null;
    ratedCount: number;
  };
  opsStrip: {
    activeSchoolsCount: number;
    activeUrgentHighCount: number;
    botDeflectionPct: number | null;
    reopenRatePct: number | null;
    costPerTicketPaise: number | null;
  };
  monthlySeries: SupportMonthlyPoint[];
  modules: SupportModuleHotspot[];
  channels: SupportChannelRow[];
  escalations: SupportTicketRow[];
  tickets: {
    totalInScope: number;
    matchingCount: number;
    rows: SupportTicketRow[];
  };
}
