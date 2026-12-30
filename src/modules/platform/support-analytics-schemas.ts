import { z } from "zod";

export const supportAnalyticsQuerySchema = z.object({
  range: z.enum(["30", "q3", "90", "fy"]).default("30"),
  module: z.string().trim().min(1).max(100).default("ALL"),
  priority: z.enum(["ALL", "LOW", "MEDIUM", "HIGH", "URGENT"]).default("ALL"),
  source: z
    .enum(["ALL", "CONTACT_FORM", "FEEDBACK_FORM", "PORTAL_SUPPORT"])
    .default("ALL"),
  status: z
    .enum(["ALL", "SLA_RISK", "OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"])
    .default("ALL"),
  q: z.string().trim().max(120).default(""),
});

export type SupportAnalyticsQueryInput = z.infer<typeof supportAnalyticsQuerySchema>;
