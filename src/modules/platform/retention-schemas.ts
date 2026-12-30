import { z } from "zod";
import {
  RETENTION_RISK_DRIVERS,
  RETENTION_SAVE_PLAYS,
  RETENTION_STATUSES,
} from "./retention-types";

export const retentionAnalyticsQuerySchema = z.object({
  range: z.enum(["30", "q3", "90", "fy"]).default("30"),
  plan: z
    .enum(["ALL", "ENTERPRISE", "PROFESSIONAL", "ESSENTIAL", "CUSTOM"])
    .default("ALL"),
  csm: z.string().trim().min(1).max(100).default("ALL"),
  reason: z.string().trim().min(1).max(80).default("ALL"),
  status: z.enum(["ALL", ...RETENTION_STATUSES]).default("ALL"),
  q: z.string().trim().max(120).default(""),
});

export type RetentionAnalyticsQueryInput = z.infer<typeof retentionAnalyticsQuerySchema>;

export const saveRetentionActionSchema = z.object({
  schoolId: z.string().trim().min(1, "School ID is required").max(120),
  csmOwner: z.string().trim().min(2, "CSM owner name is required").max(100),
  status: z.enum(RETENTION_STATUSES),
  riskDriver: z.enum(RETENTION_RISK_DRIVERS),
  savePlay: z.enum(RETENTION_SAVE_PLAYS).nullable().optional(),
  notes: z.string().trim().max(300).optional(),
});

export type SaveRetentionActionInput = z.infer<typeof saveRetentionActionSchema>;
