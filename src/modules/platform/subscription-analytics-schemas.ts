import { z } from "zod";

export const subscriptionAnalyticsQuerySchema = z.object({
  range: z.enum(["30", "fy", "q3", "90", "365"]).default("30"),
  plan: z
    .enum(["ALL", "ESSENTIAL", "PROFESSIONAL", "ENTERPRISE", "CUSTOM"])
    .default("ALL"),
  cycle: z.enum(["ALL", "MONTHLY", "YEARLY"]).default("ALL"),
  renewal: z.enum(["ALL", "AUTO_RENEW", "MANUAL"]).default("ALL"),
  status: z
    .enum(["ALL", "ACTIVE", "TRIAL", "RENEWAL_DUE", "CANCELLED"])
    .default("ALL"),
  q: z.string().trim().max(120).default(""),
});

export type SubscriptionAnalyticsQueryInput = z.infer<
  typeof subscriptionAnalyticsQuerySchema
>;

export const sendRenewalLinkSchema = z.object({
  schoolId: z.string().trim().min(1).max(120),
  note: z.string().trim().max(400).optional(),
});
