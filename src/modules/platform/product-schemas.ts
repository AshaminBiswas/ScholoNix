import { z } from "zod";

export const productAnalyticsQuerySchema = z.object({
  range: z.enum(["30", "q3", "90", "fy"]).default("30"),
  persona: z
    .enum(["ALL", "ADMINS", "TEACHERS", "PARENTS_STUDENTS", "ACCOUNTANTS_STAFF"])
    .default("ALL"),
  plan: z
    .enum(["ALL", "ENTERPRISE", "PROFESSIONAL", "ESSENTIAL", "CUSTOM"])
    .default("ALL"),
  platform: z.enum(["ALL", "WEB", "MOBILE"]).default("ALL"),
  category: z.enum(["ALL", "CORE", "ACADEMIC", "OPERATIONS", "PORTALS"]).default("ALL"),
  q: z.string().trim().max(120).default(""),
});

export type ProductAnalyticsQueryInput = z.infer<typeof productAnalyticsQuerySchema>;
