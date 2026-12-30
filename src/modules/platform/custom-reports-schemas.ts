import { z } from "zod";

const reportDomainEnum = z.enum([
  "REVENUE_BILLING",
  "SCHOOLS_COHORTS",
  "SALES_CRM",
  "SUPPORT_INFRA",
]);

const reportMetricEnum = z.enum(["schools", "mrr", "nrr", "growth", "health"]);

export const customReportsQuerySchema = z.object({
  range: z.enum(["30", "q4", "fy", "365"]).default("30"),
  domain: z
    .enum(["ALL", "REVENUE_BILLING", "SCHOOLS_COHORTS", "SALES_CRM", "SUPPORT_INFRA"])
    .default("ALL"),
  format: z.enum(["ALL", "CSV", "PDF", "XLSX", "WEBHOOK"]).default("ALL"),
  status: z.enum(["ALL", "SCHEDULED", "ON_DEMAND", "PAUSED"]).default("ALL"),
  q: z.string().trim().max(120).default(""),
});

export const reportPreviewSchema = z.object({
  range: z.enum(["30", "q4", "fy", "365"]).default("30"),
  domain: reportDomainEnum.default("REVENUE_BILLING"),
  groupBy: z.enum(["region", "plan"]).default("region"),
  metrics: z.array(reportMetricEnum).min(1).max(5).default(["schools", "mrr", "nrr", "growth"]),
});

export const createCustomReportSchema = z.object({
  name: z.string().trim().min(2).max(120),
  domain: reportDomainEnum,
  groupBy: z.enum(["region", "plan"]).default("region"),
  metrics: z.array(reportMetricEnum).min(1).max(5),
  schedule: z.enum(["ON_DEMAND", "DAILY_0800", "WEEKLY_MON", "MONTHLY_1ST"]).default("ON_DEMAND"),
  format: z.enum(["CSV", "PDF", "XLSX", "WEBHOOK"]).default("CSV"),
  recipients: z.string().trim().max(240).default(""),
});

export const updateCustomReportSchema = z.object({
  action: z.enum(["RUN_NOW", "TOGGLE_STATUS"]),
  status: z.enum(["SCHEDULED", "ON_DEMAND", "PAUSED"]).optional(),
  range: z.enum(["30", "q4", "fy", "365"]).default("30"),
});

export type CustomReportsQueryInput = z.infer<typeof customReportsQuerySchema>;
export type ReportPreviewInput = z.infer<typeof reportPreviewSchema>;
export type CreateCustomReportInput = z.infer<typeof createCustomReportSchema>;
export type UpdateCustomReportInput = z.infer<typeof updateCustomReportSchema>;
