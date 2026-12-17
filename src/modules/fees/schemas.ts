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
  code: z.string().trim().max(24).optional(),
  name: z.string().trim().min(2, "Fee head name must be at least 2 characters.").max(80),
  category: feeHeadCategoryEnum,
  frequency: feeHeadFrequencyEnum,
  defaultAmountPaise: z.number().int("Amount must be exact integer paise.").min(0).max(500_000_000),
  description: z.string().trim().max(240).optional().nullable(),
  applicableFor: z.string().trim().max(64).optional(),
  billingType: z.string().trim().max(40).optional(),
  includeInStructure: z.boolean().optional(),
  isActive: z.boolean().optional(),
  allowConcession: z.boolean().optional(),
  allowPartialPayment: z.boolean().optional(),
  recurringAutoGenerate: z.boolean().optional(),
});

export const feeStructureLineInputSchema = z.object({
  feeHeadId: z.string().trim().min(1),
  amountPaise: z.number().int("Line amount must be integer paise.").positive("Line amount must be positive.").max(500_000_000),
  dueDate: z.string().regex(dateRegex, "Due date must be YYYY-MM-DD.").optional(),
});

export const createFeeStructureSchema = z.object({
  action: z.literal("CREATE_FEE_STRUCTURE"),
  name: z.string().trim().min(2, "Structure name is required.").max(100),
  academicYear: z.string().trim().min(4).max(32),
  className: z.string().trim().min(1, "Class is required.").max(64),
  frequency: feeHeadFrequencyEnum.optional(),
  isActive: z.boolean().optional(),
  description: z.string().trim().max(240).nullable().optional(),
  allowPartialPayment: z.boolean().optional(),
  allowConcession: z.boolean().optional(),
  enableInstallments: z.boolean().optional(),
  lines: z.array(feeStructureLineInputSchema).min(1, "Add at least one fee head line.").max(20),
});

export const updateFeeStructureSchema = z.object({
  action: z.literal("UPDATE_FEE_STRUCTURE"),
  structureId: z.string().trim().min(1),
  name: z.string().trim().min(2).max(100).optional(),
  academicYear: z.string().trim().min(4).max(32).optional(),
  className: z.string().trim().min(1).max(64).optional(),
  frequency: feeHeadFrequencyEnum.optional(),
  isActive: z.boolean().optional(),
  description: z.string().trim().max(240).nullable().optional(),
  allowPartialPayment: z.boolean().optional(),
  allowConcession: z.boolean().optional(),
  enableInstallments: z.boolean().optional(),
  lines: z.array(feeStructureLineInputSchema).min(1).max(20).optional(),
});

export const deleteFeeStructureSchema = z.object({
  action: z.literal("DELETE_FEE_STRUCTURE"),
  structureId: z.string().trim().min(1),
});

export const assignClassFeeStructureSchema = z.object({
  action: z.literal("ASSIGN_CLASS_FEE_STRUCTURE"),
  structureId: z.string().trim().min(1),
  className: z.string().trim().min(1).max(64).optional(),
  classNames: z.array(z.string().trim().min(1).max(64)).max(30).optional(),
  sectionName: z.string().trim().max(32).optional().nullable(),
  firstDueDate: z.string().regex(dateRegex, "Due date must be YYYY-MM-DD.").optional(),
  replaceExisting: z.boolean().optional(),
  generateDues: z.boolean().optional(),
  notifyParents: z.boolean().optional(),
  remarks: z.string().trim().max(240).optional(),
});

export const assignStudentFeeSchema = z.object({
  action: z.literal("ASSIGN_STUDENT_FEE"),
  studentId: z.string().trim().min(1),
  academicYear: z.string().trim().min(4).max(32),
  feeHeadId: z.string().trim().min(1),
  amountPaise: z.number().int("Amount must be integer paise.").positive("Amount must be positive.").max(500_000_000),
  dueDate: z.string().regex(dateRegex, "Due date must be YYYY-MM-DD."),
});

export const updateFeeAssignmentSchema = z.object({
  action: z.literal("UPDATE_FEE_ASSIGNMENT"),
  assignmentIds: z.array(z.string().trim().min(1)).min(1).max(500),
  dueDate: z.string().regex(dateRegex, "Due date must be YYYY-MM-DD.").optional(),
  amountPaise: z.number().int().positive().max(500_000_000).optional(),
});

export const deleteFeeAssignmentSchema = z.object({
  action: z.literal("DELETE_FEE_ASSIGNMENT"),
  assignmentIds: z.array(z.string().trim().min(1)).min(1).max(500),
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

export const createFeeCategorySchema = z.object({
  action: z.literal("CREATE_FEE_CATEGORY"),
  name: z.string().trim().min(2, "Category name is required.").max(80),
  code: z
    .string()
    .trim()
    .max(32)
    .transform((v) => v.toUpperCase().replace(/[^A-Z0-9_-]/g, ""))
    .optional(),
  description: z.string().trim().max(240).optional(),
  isActive: z.boolean().optional(),
  sortOrder: z.number().int().min(1).max(999).optional(),
});

export const updateFeeCategorySchema = z.object({
  action: z.literal("UPDATE_FEE_CATEGORY"),
  categoryId: z.string().trim().min(1),
  name: z.string().trim().min(2).max(80),
  code: z
    .string()
    .trim()
    .max(32)
    .transform((v) => v.toUpperCase().replace(/[^A-Z0-9_-]/g, ""))
    .optional(),
  description: z.string().trim().max(240).optional(),
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().min(1).max(999).optional(),
});

export const deleteFeeCategorySchema = z.object({
  action: z.literal("DELETE_FEE_CATEGORY"),
  categoryId: z.string().trim().min(1),
});

export const updateFeeHeadSchema = z.object({
  action: z.literal("UPDATE_FEE_HEAD"),
  headId: z.string().trim().min(1),
  code: z.string().trim().max(24).optional(),
  name: z.string().trim().min(2).max(80).optional(),
  category: feeHeadCategoryEnum.optional(),
  frequency: feeHeadFrequencyEnum.optional(),
  defaultAmountPaise: z.number().int().nonnegative().optional(),
  description: z.string().trim().max(240).nullable().optional(),
  applicableFor: z.string().trim().max(64).optional(),
  billingType: z.string().trim().max(40).optional(),
  includeInStructure: z.boolean().optional(),
  isActive: z.boolean().optional(),
  allowConcession: z.boolean().optional(),
  allowPartialPayment: z.boolean().optional(),
  recurringAutoGenerate: z.boolean().optional(),
});

export const deleteFeeHeadSchema = z.object({
  action: z.literal("DELETE_FEE_HEAD"),
  headId: z.string().trim().min(1),
});

export const createConcessionRuleSchema = z.object({
  action: z.literal("CREATE_CONCESSION_RULE"),
  name: z.string().trim().min(2, "Rule name is required.").max(80),
  concessionCategory: z.enum(["SCHOLARSHIP", "DISCOUNT", "WAIVER"]),
  valueType: z.enum(["PERCENTAGE", "FLAT_PAISE"]),
  value: z.number().int().positive(),
  applicableFor: z.string().trim().min(2).max(80),
  validFrom: z.string().regex(dateRegex, "Valid from must be YYYY-MM-DD."),
  validTo: z.string().regex(dateRegex, "Valid to must be YYYY-MM-DD."),
  isActive: z.boolean().optional(),
});

export const updateConcessionRuleSchema = z.object({
  action: z.literal("UPDATE_CONCESSION_RULE"),
  ruleId: z.string().trim().min(1),
  name: z.string().trim().min(2).max(80).optional(),
  concessionCategory: z.enum(["SCHOLARSHIP", "DISCOUNT", "WAIVER"]).optional(),
  valueType: z.enum(["PERCENTAGE", "FLAT_PAISE"]).optional(),
  value: z.number().int().positive().optional(),
  applicableFor: z.string().trim().min(2).max(80).optional(),
  validFrom: z.string().regex(dateRegex).optional(),
  validTo: z.string().regex(dateRegex).optional(),
  isActive: z.boolean().optional(),
});

export const deleteConcessionRuleSchema = z.object({
  action: z.literal("DELETE_CONCESSION_RULE"),
  ruleId: z.string().trim().min(1),
});

export const activityFeeTypeEnum = z.enum([
  "SPORTS",
  "EVENT",
  "TRIP",
  "COMPETITION",
  "CLUB",
  "OTHER",
]);

export const createActivityFeeSchema = z.object({
  action: z.literal("CREATE_ACTIVITY_FEE"),
  name: z.string().trim().min(2, "Activity name is required.").max(80),
  activityType: activityFeeTypeEnum,
  applicableFor: z.string().trim().min(2).max(80),
  academicYear: z.string().trim().min(4).max(24),
  amountPaise: z.number().int().positive("Fee amount must be greater than zero."),
  dueDate: z.string().regex(dateRegex, "Due date must be YYYY-MM-DD."),
  isActive: z.boolean().optional(),
  description: z.string().trim().max(240).optional(),
});

export const updateActivityFeeSchema = z.object({
  action: z.literal("UPDATE_ACTIVITY_FEE"),
  activityId: z.string().trim().min(1),
  name: z.string().trim().min(2).max(80).optional(),
  activityType: activityFeeTypeEnum.optional(),
  applicableFor: z.string().trim().min(2).max(80).optional(),
  academicYear: z.string().trim().min(4).max(24).optional(),
  amountPaise: z.number().int().positive().optional(),
  dueDate: z.string().regex(dateRegex).optional(),
  isActive: z.boolean().optional(),
  description: z.string().trim().max(240).optional(),
});

export const deleteActivityFeeSchema = z.object({
  action: z.literal("DELETE_ACTIVITY_FEE"),
  activityId: z.string().trim().min(1),
});

export const assignActivityFeeSchema = z.object({
  action: z.literal("ASSIGN_ACTIVITY_FEE"),
  activityId: z.string().trim().min(1),
  studentIds: z.array(z.string().trim().min(1)).min(1, "Select at least one student."),
});

export const updateFeeSettingsSchema = z.object({
  action: z.literal("UPDATE_FEE_SETTINGS"),
  receiptPrefix: z
    .string()
    .trim()
    .min(2)
    .max(20)
    .transform((v) => v.toUpperCase().replace(/[^A-Z0-9_/-]/g, "")),
  defaultDueDays: z.number().int().min(1).max(365),
  allowPartialPayments: z.boolean(),
  allowAdvancePayments: z.boolean(),
  autoGenerateReceipts: z.boolean(),
  lateFeeEnabled: z.boolean(),
  lateFeeAmountPaise: z.number().int().nonnegative(),
  feeModuleEnabled: z.boolean().optional(),
  defaultAcademicYear: z.string().trim().max(32).optional(),
  feeCalculationBasis: z.enum(["CLASS_WISE", "STUDENT_WISE", "HYBRID"]).optional(),
  showOutstandingOnParentLogin: z.boolean().optional(),
  enabledPaymentMethods: z.array(z.string().trim().min(1)).optional(),
  paymentMethodConfigs: z
    .array(
      z.object({
        id: z.string().trim().min(1),
        name: z.string().trim().min(1).max(64),
        type: z.enum(["ONLINE", "OFFLINE"]),
        providerDetails: z.string().trim().max(120),
        description: z.string().trim().max(240).optional(),
        isActive: z.boolean(),
        isDefault: z.boolean(),
        upiId: z.string().trim().max(80).optional(),
        qrFileName: z.string().trim().max(120).optional(),
      }),
    )
    .optional(),
  receiptStartingNumber: z.number().int().min(1).max(999999).optional(),
  receiptNumberFormat: z.string().trim().max(48).optional(),
  receiptNumberLength: z.number().int().min(4).max(8).optional(),
  receiptResetRule: z.enum(["ACADEMIC_YEAR", "FINANCIAL_YEAR", "NEVER"]).optional(),
  allowReceiptReprint: z.boolean().optional(),
  showQrOnReceipt: z.boolean().optional(),
  includeSchoolSeal: z.boolean().optional(),
  receiptTemplateId: z.enum(["TEMPLATE_1", "TEMPLATE_2", "TEMPLATE_3"]).optional(),
  receiptSchoolAddress: z.string().trim().max(200).optional(),
  receiptSchoolPhone: z.string().trim().max(40).optional(),
  receiptSchoolEmail: z.string().trim().max(120).optional(),
  receiptSchoolWebsite: z.string().trim().max(120).optional(),
  displayOutstandingOnReceipt: z.boolean().optional(),
  displayConcessionOnReceipt: z.boolean().optional(),
  displayPreviousDuesOnReceipt: z.boolean().optional(),
  showPaymentReferenceOnReceipt: z.boolean().optional(),
  sendReceiptToParent: z.boolean().optional(),
  paymentReminderEnabled: z.boolean().optional(),
  dueDateReminderEnabled: z.boolean().optional(),
  overdueReminderEnabled: z.boolean().optional(),
  reminderChannels: z.array(z.string().trim().min(1)).optional(),
  reminderSchedule: z.string().trim().max(64).optional(),
  reminderRules: z
    .array(
      z.object({
        id: z.string().trim().min(1),
        label: z.string().trim().min(1).max(64),
        triggerText: z.string().trim().min(1).max(120),
        channels: z.array(z.string().trim().min(1)),
        isActive: z.boolean(),
      }),
    )
    .optional(),
  reminderDefaultTime: z.string().trim().max(24).optional(),
  reminderRetryFrequency: z.string().trim().max(48).optional(),
  reminderMaxRetries: z.number().int().min(0).max(10).optional(),
  reminderAllowedDays: z.array(z.string().trim().min(1)).optional(),
  reminderTemplates: z.record(z.string(), z.string().max(1000)).optional(),
  lateFeeType: z.enum(["PERCENTAGE", "FLAT"]).optional(),
  lateFeePercent: z.number().min(0).max(100).optional(),
  lateFeeGraceDays: z.number().int().min(0).max(90).optional(),
  lateFeeApplyOn: z.enum(["OUTSTANDING", "TOTAL_DEMAND", "TUITION_ONLY"]).optional(),
  lateFeeCompounding: z.enum(["NON_COMPOUNDING", "DAILY", "MONTHLY"]).optional(),
  lateFeeMaxPaise: z.number().int().nonnegative().optional(),
  lateFeeRules: z
    .array(
      z.object({
        id: z.string().trim().min(1),
        name: z.string().trim().min(1).max(80),
        applicability: z.string().trim().min(1).max(80),
        chargeType: z.enum(["PERCENTAGE", "FLAT"]),
        value: z.number().nonnegative(),
        graceDays: z.number().int().min(0).max(90),
        isActive: z.boolean(),
      }),
    )
    .optional(),
  lateFeeWaiverAllowed: z.boolean().optional(),
  lateFeeWaiverRequiresApproval: z.boolean().optional(),
  lateFeeWaiverLimitPaise: z.number().int().nonnegative().optional(),
  lateFeeWaiverApprovalRole: z.string().trim().max(48).optional(),
  lateFeeAutoApply: z.boolean().optional(),
  lateFeeShowInLedger: z.boolean().optional(),
  lateFeeAllowPartialWaiver: z.boolean().optional(),
  lateFeeApplyToInstallments: z.boolean().optional(),
  lateFeeApplyToActivities: z.boolean().optional(),
  installmentsEnabled: z.boolean().optional(),
  defaultInstallmentPlan: z.enum(["QUARTERLY", "MONTHLY", "HALF_YEARLY"]).optional(),
  allowCustomInstallments: z.boolean().optional(),
  minInstallmentAmountPaise: z.number().int().nonnegative().optional(),
  dueDateGeneration: z.enum(["FROM_ASSIGNMENT", "FIXED_DAY"]).optional(),
  installmentCalculation: z.enum(["EQUAL", "CUSTOM"]).optional(),
  installmentApplyLateFee: z.boolean().optional(),
  installmentIncludeInDemand: z.boolean().optional(),
  installmentShowBreakdown: z.boolean().optional(),
  installmentAllowPartial: z.boolean().optional(),
  installmentAutoUpdateOutstanding: z.boolean().optional(),
  installmentSendReminders: z.boolean().optional(),
  installmentIncludeInLedger: z.boolean().optional(),
  installmentAllowReschedule: z.boolean().optional(),
  installmentPlans: z
    .array(
      z.object({
        id: z.string().trim().min(1),
        name: z.string().trim().min(1).max(80),
        installmentsCount: z.number().int().min(1).max(24),
        frequency: z.string().trim().min(1).max(32),
        applicableFor: z.string().trim().min(1).max(80),
        isActive: z.boolean(),
        assignedClassOrStudent: z.string().trim().max(120).optional(),
        schedule: z.array(
          z.object({
            id: z.string().trim().min(1),
            name: z.string().trim().min(1).max(64),
            dueDate: z.string().trim().min(4).max(32),
            percentage: z.number().min(0).max(100),
            lateFeeRule: z.string().trim().max(80),
            isActive: z.boolean(),
          }),
        ),
      }),
    )
    .optional(),
  roleDefinitions: z
    .array(
      z.object({
        id: z.string().trim().min(1),
        name: z.string().trim().min(1).max(48),
        usersCount: z.number().int().nonnegative(),
        description: z.string().trim().max(160),
        isCustom: z.boolean(),
        isActive: z.boolean(),
      }),
    )
    .optional(),
  permissionMatrix: z.record(z.string(), z.array(z.string())).optional(),
  customPermissions: z
    .array(
      z.object({
        id: z.string().trim().min(1),
        name: z.string().trim().min(1).max(64),
        module: z.string().trim().min(1).max(48),
        description: z.string().trim().max(160),
        isActive: z.boolean(),
      }),
    )
    .optional(),
  paymentReceiverConfig: z
    .object({
      receiverType: z.enum(["UPI_ID", "MOBILE_UPI", "GATEWAY_PSP"]).default("UPI_ID"),
      upiId: z.string().trim().max(120).nullable().optional(),
      merchantPhone: z.string().trim().max(20).nullable().optional(),
      upiHandle: z.string().trim().max(32).nullable().optional(),
      payeeName: z.string().trim().min(2).max(120),
      settlementMode: z
        .enum(["DIRECT_UPI_UTR", "PSP_WEBHOOK", "SANDBOX_INSTANT"])
        .default("DIRECT_UPI_UTR"),
      pspProvider: z.enum(["DIRECT_UPI", "PHONEPE", "PAYTM", "RAZORPAY"]).default("DIRECT_UPI"),
      isUpiActive: z.boolean(),
    })
    .optional(),
});

export const approveUpiPaymentOrderSchema = z.object({
  action: z.literal("APPROVE_UPI_PAYMENT_ORDER"),
  orderId: z.string().trim().min(1).max(64),
  verifiedReferenceNo: z.string().trim().min(4).max(64).optional(),
  remarks: z.string().trim().max(200).optional(),
});

export const rejectUpiPaymentOrderSchema = z.object({
  action: z.literal("REJECT_UPI_PAYMENT_ORDER"),
  orderId: z.string().trim().min(1).max(64),
  reason: z.string().trim().min(3).max(200),
});

export const quickBootstrapFeesSchema = z.object({
  action: z.literal("QUICK_BOOTSTRAP_FEES"),
  academicYear: z.string().trim().min(4).max(32).optional(),
  classNames: z.array(z.string().trim().min(1).max(40)).max(30).optional(),
  createStructures: z.boolean().optional(),
});

export const sendFeeReminderSchema = z.object({
  action: z.literal("SEND_FEE_REMINDER"),
  studentIds: z.array(z.string().trim().min(1).max(80)).min(1).max(200),
  customMessage: z.string().trim().max(240).optional(),
});

export const feeActionSchema = z
  .discriminatedUnion("action", [
    createFeeHeadSchema,
    createFeeStructureSchema,
    updateFeeStructureSchema,
    deleteFeeStructureSchema,
    assignClassFeeStructureSchema,
    assignStudentFeeSchema,
    updateFeeAssignmentSchema,
    deleteFeeAssignmentSchema,
    applyFeeConcessionSchema,
    recordCounterPaymentSchema,
    reversePaymentSchema,
    createFeeCategorySchema,
    updateFeeCategorySchema,
    deleteFeeCategorySchema,
    updateFeeHeadSchema,
    deleteFeeHeadSchema,
    createConcessionRuleSchema,
    updateConcessionRuleSchema,
    deleteConcessionRuleSchema,
    createActivityFeeSchema,
    updateActivityFeeSchema,
    deleteActivityFeeSchema,
    assignActivityFeeSchema,
    updateFeeSettingsSchema,
    approveUpiPaymentOrderSchema,
    rejectUpiPaymentOrderSchema,
    quickBootstrapFeesSchema,
    sendFeeReminderSchema,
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
