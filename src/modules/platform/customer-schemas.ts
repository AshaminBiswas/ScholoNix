import { z } from "zod";

export const customerAnalyticsQuerySchema = z.object({
  range: z.enum(["30", "fy", "q3", "90", "365"]).default("30"),
  segment: z
    .enum(["ALL", "CBSE_ICSE", "MULTI_BRANCH", "STATE_BOARD", "PRE_SCHOOL"])
    .default("ALL"),
  plan: z
    .enum(["ALL", "ESSENTIAL", "PROFESSIONAL", "ENTERPRISE", "CUSTOM"])
    .default("ALL"),
  state: z.string().trim().min(1).max(100).default("ALL"),
  health: z.enum(["ALL", "HEALTHY", "WATCH", "AT_RISK"]).default("ALL"),
  q: z.string().trim().max(120).default(""),
});

export type CustomerAnalyticsQueryInput = z.infer<typeof customerAnalyticsQuerySchema>;

export const scheduleCsmCheckinSchema = z.object({
  schoolId: z.string().trim().min(1).max(120),
  note: z.string().trim().max(400).optional(),
});
