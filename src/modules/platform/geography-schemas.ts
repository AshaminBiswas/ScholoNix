import { z } from "zod";

export const geographyAnalyticsQuerySchema = z.object({
  range: z.enum(["30", "q3", "90", "fy", "all"]).default("all"),
  zone: z
    .enum([
      "ALL",
      "West India",
      "South India",
      "North India",
      "East & NE",
      "International",
      "Unspecified",
    ])
    .default("ALL"),
  tier: z.enum(["ALL", "TIER_1", "TIER_2", "TIER_3"]).default("ALL"),
  plan: z
    .enum(["ALL", "ENTERPRISE", "PROFESSIONAL", "ESSENTIAL", "CUSTOM"])
    .default("ALL"),
  q: z.string().trim().max(120).default(""),
});

export type GeographyAnalyticsQueryInput = z.infer<typeof geographyAnalyticsQuerySchema>;
