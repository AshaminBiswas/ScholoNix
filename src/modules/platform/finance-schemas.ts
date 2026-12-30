import { z } from "zod";
import { FINANCE_COST_CENTERS } from "./finance-types";

export const financeAnalyticsQuerySchema = z.object({
  range: z.enum(["30", "fy", "q3", "90", "365"]).default("30"),
  basis: z.enum(["ACCRUAL", "CASH"]).default("ACCRUAL"),
  costCenter: z.string().trim().min(1).max(80).default("ALL"),
  account: z.string().trim().min(1).max(80).default("ALL"),
  type: z.enum(["ALL", "INCOME", "EXPENSE", "TAX"]).default("ALL"),
  q: z.string().trim().max(120).default(""),
});

export type FinanceAnalyticsQueryInput = z.infer<typeof financeAnalyticsQuerySchema>;

export const createFinanceVoucherSchema = z.object({
  entryType: z.enum(["EXPENSE", "TAX"]),
  party: z.string().trim().min(2, "Description / party name is required").max(180),
  costCenter: z.enum(FINANCE_COST_CENTERS),
  account: z.string().trim().min(2, "Account name is required").max(80),
  amountRupees: z.number().finite().positive("Amount must be greater than zero").max(100_000_000),
  gstRupees: z.number().finite().min(0).max(100_000_000).default(0),
  postingDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD date format")
    .optional(),
  idempotencyKey: z.string().trim().min(6).max(80).optional(),
  notes: z.string().trim().max(400).optional(),
});

export type CreateFinanceVoucherInput = z.infer<typeof createFinanceVoucherSchema>;
