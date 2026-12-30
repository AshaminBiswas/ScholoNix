export type ReportRange = "30" | "q4" | "fy" | "365";
export type ReportDomain =
  | "REVENUE_BILLING"
  | "SCHOOLS_COHORTS"
  | "SALES_CRM"
  | "SUPPORT_INFRA";
export type ReportGroupBy = "region" | "plan";
export type ReportMetricKey =
  | "schools"
  | "mrr"
  | "nrr"
  | "growth"
  | "health";
export type ReportSchedule =
  | "ON_DEMAND"
  | "DAILY_0800"
  | "WEEKLY_MON"
  | "MONTHLY_1ST";
export type ReportFormat = "CSV" | "PDF" | "XLSX" | "WEBHOOK";
export type ReportStatus = "SCHEDULED" | "ON_DEMAND" | "PAUSED";
export type ReportStatusFilter = "ALL" | ReportStatus;

export const REPORT_DOMAIN_LABELS: Record<ReportDomain, string> = {
  REVENUE_BILLING: "Revenue & Billing",
  SCHOOLS_COHORTS: "Schools & Cohorts",
  SALES_CRM: "Sales & CRM",
  SUPPORT_INFRA: "Support & Infra",
};

export const REPORT_METRIC_LABELS: Record<ReportMetricKey, string> = {
  schools: "Count",
  mrr: "Value (INR)",
  nrr: "Rate / SLA",
  growth: "Share / Win",
  health: "Open / Health",
};

export const REPORT_SCHEDULE_LABELS: Record<ReportSchedule, string> = {
  ON_DEMAND: "On-Demand Only",
  DAILY_0800: "Daily (08:00 IST)",
  WEEKLY_MON: "Weekly (Mon 08:00 IST)",
  MONTHLY_1ST: "Monthly (1st 09:00 IST)",
};

export interface ReportPreviewSegment {
  segment: string;
  schools: string;
  mrr: string;
  nrr: string;
  growth: string;
  health: string;
  chartValue: number;
  chartDisplay: string;
  pctOfMax: number;
}

export interface ReportPreviewResult {
  domain: ReportDomain;
  domainLabel: string;
  groupBy: ReportGroupBy;
  metrics: ReportMetricKey[];
  executionMs: number;
  stats: {
    totalRowsLabel: string;
    primaryValueLabel: string;
    rateLabel: string;
  };
  headers: string[];
  csvRows: string[][];
  segments: ReportPreviewSegment[];
}

export interface SavedCustomReport {
  id: string;
  reportCode: string;
  name: string;
  domain: ReportDomain;
  domainLabel: string;
  groupBy: ReportGroupBy;
  metrics: ReportMetricKey[];
  schedule: ReportSchedule;
  scheduleLabel: string;
  format: ReportFormat;
  status: ReportStatus;
  ownerName: string;
  recipients: string;
  querySummary: string;
  lastRunAt: string | null;
  runCount: number;
  createdAt: string;
}

export interface CustomReportsFilters {
  range: ReportRange;
  domain: "ALL" | ReportDomain;
  format: "ALL" | ReportFormat;
  status: ReportStatusFilter;
  q: string;
}

export interface CustomReportsSnapshot {
  generatedAtIso: string;
  timezone: "Asia/Kolkata";
  window: {
    label: string;
    startIso: string;
    endIso: string;
  };
  filters: CustomReportsFilters;
  kpis: {
    savedReportsCount: number;
    scheduledCount: number;
    exportsInWindow: number;
    avgRunMs: number | null;
    uniqueRecipientsCount: number;
    hasScheduledWorker: boolean;
  };
  defaultPreview: ReportPreviewResult;
  reports: {
    totalInScope: number;
    matchingCount: number;
    rows: SavedCustomReport[];
  };
}
