import { z } from "zod";

export const createAddonSchema = z.object({
  code: z.string().trim().min(2).max(60),
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(500).optional().nullable(),
  addonType: z.enum(["QUOTA", "FEATURE"]),
  targetKey: z.string().trim().min(2).max(60),
  quotaDelta: z.coerce.number().int().min(0).max(1_000_000).default(0),
  monthlyPricePaise: z.coerce.number().int().min(0).max(100_000_000).default(0),
  annualPricePaise: z.coerce.number().int().min(0).max(1_000_000_000).default(0),
  currency: z.string().trim().min(3).max(10).default("INR"),
  isActive: z.boolean().default(true),
});

export const assignSchoolAddonSchema = z.object({
  action: z.literal("ASSIGN_ADDON"),
  addonCode: z.string().trim().min(2).max(60),
  quantity: z.coerce.number().int().min(1).max(100).default(1),
  expiresAt: z.string().datetime().optional().nullable(),
  invoiceId: z.string().uuid().optional().nullable(),
});

export const paySuspendedInvoiceSchema = z.object({
  action: z.literal("PAY_INVOICE"),
  invoiceId: z.string().uuid(),
  paymentMode: z.enum(["RAZORPAY", "STRIPE", "UPI", "NEFT", "CARD"]).default("RAZORPAY"),
  paymentReference: z.string().trim().min(3).max(120),
});

export const syncUsageCounterSchema = z.object({
  action: z.literal("SYNC_USAGE"),
  metricKey: z.string().trim().min(2).max(60),
  periodKey: z.string().trim().min(1).max(24).default("LIFETIME"),
  currentValue: z.coerce.number().int().min(0).max(100_000_000),
  softLimit: z.coerce.number().int().min(0).optional().nullable(),
  hardLimit: z.coerce.number().int().min(0).optional().nullable(),
});

export const schoolBillingMutationSchema = z.discriminatedUnion("action", [
  assignSchoolAddonSchema,
  paySuspendedInvoiceSchema,
  syncUsageCounterSchema,
]);

export type SchoolBillingMutationInput = z.infer<typeof schoolBillingMutationSchema>;
