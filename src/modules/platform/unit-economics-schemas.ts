import { z } from "zod";

export const unitEconomicsQuerySchema = z.object({
  range: z.enum(["30", "q3", "90", "fy"]).default("30"),
  plan: z
    .enum(["ALL", "ENTERPRISE", "PROFESSIONAL", "ESSENTIAL", "CUSTOM"])
    .default("ALL"),
  channel: z.string().trim().min(1).max(80).default("ALL"),
  region: z.string().trim().min(1).max(60).default("ALL"),
  status: z.enum(["ALL", "OPTIMAL", "HEALTHY", "WATCH"]).default("ALL"),
  q: z.string().trim().max(120).default(""),
});

export type UnitEconomicsQueryInput = z.infer<typeof unitEconomicsQuerySchema>;
