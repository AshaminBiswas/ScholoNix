import { z } from "zod";

export const infrastructureQuerySchema = z.object({
  range: z.enum(["30", "q3", "90", "fy"]).default("30"),
  category: z.string().trim().min(1).max(60).default("ALL"),
  status: z.enum(["ALL", "OPTIMAL", "NEAR_BUDGET", "OVER_BUDGET"]).default("ALL"),
  q: z.string().trim().max(120).default(""),
});

export const infraFinOpsMutationSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("SET_BUDGET"),
    monthlyBudgetPaise: z.number().int().min(100).max(1_000_000_000_000),
  }),
  z.object({
    kind: z.literal("UPDATE_ACTION"),
    actionKey: z.string().trim().min(2).max(80),
    title: z.string().trim().min(2).max(160),
    status: z.enum(["AVAILABLE", "QUEUED", "APPLIED"]),
  }),
]);

export type InfrastructureQueryInput = z.infer<typeof infrastructureQuerySchema>;
export type InfraFinOpsMutationInput = z.infer<typeof infraFinOpsMutationSchema>;
