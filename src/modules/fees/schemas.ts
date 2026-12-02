import { z } from "zod";

const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

const feeHeadCategoryEnum = z.enum([
  "TUITION",
  "ADMISSION",
  "TRANSPORT",
  "EXAM",
  "LIBRARY",
  "LABORATORY",
  "SPORTS",
  "MISCELLANEOUS",
]);

const feeHeadFrequencyEnum = z.enum([
  "MONTHLY",
  "QUARTERLY",
  "TERM",
  "ANNUAL",
  "ONE_TIME",
]);

const paymentModeEnum = z.enum([
  "CASH",
  "UPI",
  "CARD",
  "BANK_TRANSFER",
  "CHEQUE",
  "NETBANKING",
]);

export const createFeeHeadSchema = z.object({
  action: z.literal("CREATE_FEE_HEAD"),
  code: z.string().trim().min(2, "Fee head code must be at least 2 characters.").max(24),
  name: z.string().trim().min(2, "Fee head name must be at least 2 characters.").max(80),
  category: feeHeadCategoryEnum,
  frequency: feeHeadFrequencyEnum,
  defaultAmountPaise: z.number().int("Amount must be exact integer paise.").min(0).max(500_000_000),
  description: z.string().trim().max(240).optional().nullable(),
});

export const feeStructureLineInputSchema = z.object({
  feeHeadId: z.string().trim().min(1),
  amountPaise: z.number().int("Line amount must be integer paise.").positive("Line amount must be positive.").max(500_000_000),
  dueDate: z.string().regex(dateRegex, "Due date must be YYYY-MM-DD."),
});

export const createFeeStructureSchema = z.object({
  action: z.literal("CREATE_FEE_STRUCTURE"),
  name: z.string().trim().min(2, "Structure name is required.").max(100),
  academicYear: z.string().trim().min(4).max(32),
  className: z.string().trim().min(1, "Class is required.").max(64),
  lines: z.array(feeStructureLineInputSchema).min(1, "Add at least one fee head line.").max(20),
});

export const assignClassFeeStructureSchema = z.object({
  action: z.literal("ASSIGN_CLASS_FEE_STRUCTURE"),
  structureId: z.string().trim().min(1),
  className: z.string().trim().min(1).max(64).optional(),
  sectionName: z.string().trim().max(32).optional().nullable(),
});

export const assignStudentFeeSchema = z.object({
  action: z.literal("ASSIGN_STUDENT_FEE"),
  studentId: z.string().trim().min(1),
  academicYear: z.string().trim().min(4).max(32),
  feeHeadId: z.string().trim().min(1),
  amountPaise: z.number().int("Amount must be integer paise.").positive("Amount must be positive.").max(500_000_000),
  dueDate: z.string().regex(dateRegex, "Due date must be YYYY-MM-DD."),
});

export const applyFeeConcessionSchema = z.object({
  action: z.literal("APPLY_CONCESSION"),
  studentId: z.string().trim().min(1),
  academicYear: z.string().trim().min(4).max(32),
  concessionType: z.enum(["FLAT_PAISE", "PERCENTAGE"]),
  value: z.number().finite().positive("Concession value must be positive."),
  reason: z.string().trim().min(3, "Concession reason is required.").max(240),
});

export const recordCounterPaymentSchema = z.object({
  action: z.literal("RECORD_COUNTER_PAYMENT"),
  studentId: z.string().trim().min(1),
  idempotencyKey: z.string().trim().min(6, "Idempotency key is required.").max(80),
  paymentType: z.enum(["FULL", "PARTIAL", "ADVANCE"]),
  amountPaise: z.number().int("Payment amount must be exact integer paise.").min(100, "Minimum payment is 100 paise (Rs 1).").max(500_000_000),
  paymentDate: z.string().regex(dateRegex, "Payment date must be YYYY-MM-DD."),
  paymentMode: paymentModeEnum,
  feeHeadLabel: z.string().trim().min(2).max(120),
  referenceNo: z.string().trim().max(120).optional().nullable(),
  remarks: z.string().trim().max(240).optional().nullable(),
});

export const reversePaymentSchema = z.object({
  action: z.literal("REVERSE_PAYMENT"),
  paymentId: z.string().trim().min(1),
  reason: z.string().trim().min(3, "Reversal reason is required.").max(240),
});

export const feeActionSchema = z
  .discriminatedUnion("action", [
    createFeeHeadSchema,
    createFeeStructureSchema,
    assignClassFeeStructureSchema,
    assignStudentFeeSchema,
    applyFeeConcessionSchema,
    recordCounterPaymentSchema,
    reversePaymentSchema,
  ])
  .superRefine((val, ctx) => {
    if (val.action === "APPLY_CONCESSION") {
      if (val.concessionType === "PERCENTAGE" && val.value > 100) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Percentage concession cannot exceed 100%.",
          path: ["value"],
        });
      }
      if (val.concessionType === "FLAT_PAISE" && !Number.isInteger(val.value)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Flat concession amount must be integer paise.",
          path: ["value"],
        });
      }
    }
  });

export type FeeActionInput = z.infer<typeof feeActionSchema>;
