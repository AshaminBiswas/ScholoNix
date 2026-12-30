import { z } from "zod";
import {
  SALES_LEAD_SOURCES,
  SALES_REGIONS,
  SALES_STAGES,
} from "./sales-types";

export const salesAnalyticsQuerySchema = z.object({
  range: z.enum(["30", "q3", "90", "fy"]).default("30"),
  rep: z.string().trim().min(1).max(100).default("ALL"),
  source: z.string().trim().min(1).max(80).default("ALL"),
  region: z.string().trim().min(1).max(60).default("ALL"),
  stage: z.enum(["ALL", ...SALES_STAGES]).default("ALL"),
  q: z.string().trim().max(120).default(""),
});

export type SalesAnalyticsQueryInput = z.infer<typeof salesAnalyticsQuerySchema>;

export const createSalesDealSchema = z.object({
  schoolName: z.string().trim().min(2, "School / Trust name is required").max(180),
  schoolId: z.string().trim().min(1).max(120).nullable().optional(),
  linkedTicketId: z.string().trim().min(1).max(120).nullable().optional(),
  repName: z.string().trim().min(2, "Sales rep name is required").max(100),
  leadSource: z.enum(SALES_LEAD_SOURCES),
  region: z.enum(SALES_REGIONS),
  stage: z.enum(SALES_STAGES).default("LEAD"),
  amountRupees: z
    .number()
    .finite()
    .positive("Deal value must be greater than zero")
    .max(500_000_000),
  targetDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD date format")
    .optional(),
  statusNote: z.string().trim().max(240).optional(),
  driverTag: z.string().trim().max(80).nullable().optional(),
  contactEmail: z.string().trim().email("Enter a valid contact email").nullable().optional().or(z.literal("")),
  idempotencyKey: z.string().trim().min(6).max(80).optional(),
});

export type CreateSalesDealInput = z.infer<typeof createSalesDealSchema>;

export const updateSalesDealSchema = z.object({
  stage: z.enum(SALES_STAGES).optional(),
  repName: z.string().trim().min(2).max(100).optional(),
  region: z.enum(SALES_REGIONS).optional(),
  amountRupees: z.number().finite().positive().max(500_000_000).optional(),
  targetDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD date format")
    .optional(),
  statusNote: z.string().trim().max(240).optional(),
  driverTag: z.string().trim().max(80).nullable().optional(),
});

export type UpdateSalesDealInput = z.infer<typeof updateSalesDealSchema>;

export const updateSalesQuotaSchema = z.object({
  monthlyQuotaRupees: z
    .number()
    .finite()
    .min(0, "Quota cannot be negative")
    .max(5_000_000_000),
});

export type UpdateSalesQuotaInput = z.infer<typeof updateSalesQuotaSchema>;
