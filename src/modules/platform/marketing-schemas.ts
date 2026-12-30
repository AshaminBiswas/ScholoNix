import { z } from "zod";
import {
  MARKETING_CHANNELS,
  MARKETING_SEGMENTS,
  MARKETING_STATUSES,
} from "./marketing-types";

export const marketingAnalyticsQuerySchema = z.object({
  range: z.enum(["30", "q3", "90", "fy"]).default("30"),
  channel: z.string().trim().min(1).max(80).default("ALL"),
  attribution: z.enum(["MULTI_TOUCH", "FIRST_TOUCH", "LAST_TOUCH"]).default("MULTI_TOUCH"),
  segment: z.string().trim().min(1).max(80).default("ALL"),
  status: z.enum(["ALL", ...MARKETING_STATUSES]).default("ALL"),
  q: z.string().trim().max(120).default(""),
});

export type MarketingAnalyticsQueryInput = z.infer<typeof marketingAnalyticsQuerySchema>;

export const createMarketingCampaignSchema = z.object({
  name: z.string().trim().min(2, "Campaign name is required").max(160),
  channel: z.enum(MARKETING_CHANNELS),
  segment: z.enum(MARKETING_SEGMENTS).default("All Segments"),
  status: z.enum(MARKETING_STATUSES).default("ACTIVE"),
  spendRupees: z.number().finite().min(0).max(500_000_000).default(0),
  budgetRupees: z.number().finite().min(0).max(500_000_000).default(0),
  mqlCount: z.number().int().min(0).max(1_000_000).default(0),
  demosBooked: z.number().int().min(0).max(500_000).default(0),
  attributedArrRupees: z.number().finite().min(0).max(5_000_000_000).default(0),
  landingPage: z.string().trim().max(120).nullable().optional(),
  promoCode: z.string().trim().max(40).nullable().optional(),
  idempotencyKey: z.string().trim().min(6).max(80).optional(),
});

export type CreateMarketingCampaignInput = z.infer<typeof createMarketingCampaignSchema>;

export const updateMarketingCampaignSchema = z.object({
  status: z.enum(MARKETING_STATUSES).optional(),
  spendRupees: z.number().finite().min(0).max(500_000_000).optional(),
  budgetRupees: z.number().finite().min(0).max(500_000_000).optional(),
  mqlCount: z.number().int().min(0).max(1_000_000).optional(),
  demosBooked: z.number().int().min(0).max(500_000).optional(),
  attributedArrRupees: z.number().finite().min(0).max(5_000_000_000).optional(),
});

export type UpdateMarketingCampaignInput = z.infer<typeof updateMarketingCampaignSchema>;
