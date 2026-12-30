import { z } from "zod";

export const forecastingQuerySchema = z.object({
  horizon: z.enum(["q4", "6m", "12m", "24m"]).default("12m"),
  scenario: z.enum(["base", "bull", "bear"]).default("base"),
  plan: z
    .enum(["ALL", "ENTERPRISE", "PROFESSIONAL", "ESSENTIAL", "CUSTOM"])
    .default("ALL"),
  status: z.enum(["ALL", "HIGH_CONFIDENCE", "STRETCH"]).default("ALL"),
  q: z.string().trim().max(120).default(""),
});

export type ForecastingQueryInput = z.infer<typeof forecastingQuerySchema>;
