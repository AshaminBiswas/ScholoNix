import { z } from "zod";
import {
  BUSINESS_ANALYTICS_SECTION_IDS,
  type BusinessAnalyticsSection,
} from "./analytics-types";

export const businessAnalyticsQuerySchema = z.object({
  range: z.enum(["7", "30", "90", "365", "fy"]).default("30"),
  granularity: z.enum(["daily", "weekly", "monthly", "quarterly"]).default("monthly"),
  compare: z.enum(["prev_period", "prev_year", "prev_quarter"]).default("prev_period"),
  state: z.string().trim().min(1).max(100).default("ALL"),
  plan: z
    .enum(["ALL", "ESSENTIAL", "PROFESSIONAL", "ENTERPRISE", "CUSTOM"])
    .default("ALL"),
  section: z
    .enum(BUSINESS_ANALYTICS_SECTION_IDS as [BusinessAnalyticsSection, ...BusinessAnalyticsSection[]])
    .default("overview"),
});

export type BusinessAnalyticsQueryInput = z.infer<typeof businessAnalyticsQuerySchema>;
