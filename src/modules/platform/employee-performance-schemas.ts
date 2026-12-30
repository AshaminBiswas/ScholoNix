import { z } from "zod";

export const employeePerfQuerySchema = z.object({
  range: z.enum(["30", "q3", "90", "fy"]).default("30"),
  department: z.string().trim().min(1).max(80).default("ALL"),
  region: z.string().trim().min(1).max(60).default("ALL"),
  tier: z.enum(["ALL", "TOP_PERFORMER", "ON_TRACK", "COACHING"]).default("ALL"),
  q: z.string().trim().max(120).default(""),
});

export const logEmployeeCoachingSchema = z.object({
  employeeId: z.string().trim().min(1).max(120),
  employeeName: z.string().trim().min(1).max(160),
  topic: z.string().trim().min(2).max(160),
  status: z.enum(["SCHEDULED", "COMPLETED", "CANCELLED"]).default("SCHEDULED"),
  notes: z.string().trim().max(500).default(""),
});

export type EmployeePerfQueryInput = z.infer<typeof employeePerfQuerySchema>;
export type LogEmployeeCoachingInput = z.infer<typeof logEmployeeCoachingSchema>;
