import { z } from "zod";

export const revenueAnalyticsQuerySchema = z.object({
  range: z.enum(["30", "fy", "q3", "90", "365"]).default("30"),
  granularity: z.enum(["monthly", "weekly", "quarterly"]).default("monthly"),
  plan: z
    .enum(["ALL", "ESSENTIAL", "PROFESSIONAL", "ENTERPRISE", "CUSTOM"])
    .default("ALL"),
  cycle: z.enum(["ALL", "MONTHLY", "YEARLY"]).default("ALL"),
  state: z.string().trim().min(1).max(100).default("ALL"),
  status: z.enum(["ALL", "PAID", "PENDING", "OVERDUE"]).default("ALL"),
  aging: z.enum(["ALL", "0_15", "16_30", "31_60", "60_PLUS"]).default("ALL"),
  q: z.string().trim().max(120).default(""),
});

export type RevenueAnalyticsQueryInput = z.infer<typeof revenueAnalyticsQuerySchema>;

export const sendInvoiceReminderSchema = z.object({
  invoiceId: z.string().trim().min(1).max(120),
});
