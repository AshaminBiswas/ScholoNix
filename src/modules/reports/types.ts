export type ReportDomain = "STUDENTS" | "ATTENDANCE" | "EXAMINATIONS" | "FEES" | "STAFF";

export type ReportExportFormat = "pdf" | "excel" | "csv";

export interface ReportKpiMetric {
  label: string;
  value: string;
}

export interface ReportTableSection {
  domain: ReportDomain;
  title: string;
  subtitle: string;
  kpis: ReportKpiMetric[];
  columns: string[];
  rows: string[][];
}

export interface ReportsWorkspaceSnapshot {
  schoolId: string;
  schoolName: string;
  schoolSlug: string;
  month: string;
  viewerRole: string;
  canExportReports: boolean;
  permittedDomains: ReportDomain[];
  sections: Record<ReportDomain, ReportTableSection | null>;
}
