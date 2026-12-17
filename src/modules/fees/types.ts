export type FeeHeadCategory =
  | "TUITION"
  | "ADMISSION"
  | "TRANSPORT"
  | "EXAM"
  | "LIBRARY"
  | "LABORATORY"
  | "SPORTS"
  | "MISCELLANEOUS";

export type FeeHeadFrequency =
  | "MONTHLY"
  | "QUARTERLY"
  | "TERM"
  | "ANNUAL"
  | "ONE_TIME";

export type FeePaymentMode =
  | "CASH"
  | "UPI"
  | "CARD"
  | "BANK_TRANSFER"
  | "CHEQUE"
  | "NETBANKING";

export type FeePaymentAllocationType = "FULL" | "PARTIAL" | "ADVANCE";

export type FeePaymentReceiverType = "UPI_ID" | "MOBILE_UPI" | "GATEWAY_PSP";
export type FeePaymentSettlementMode = "DIRECT_UPI_UTR" | "PSP_WEBHOOK" | "SANDBOX_INSTANT";
export type FeePaymentPspProvider = "DIRECT_UPI" | "PHONEPE" | "PAYTM" | "RAZORPAY";

export interface SchoolPaymentReceiverConfig {
  receiverType: FeePaymentReceiverType;
  upiId: string | null;
  merchantPhone: string | null;
  upiHandle: string | null;
  payeeName: string;
  settlementMode: FeePaymentSettlementMode;
  pspProvider: FeePaymentPspProvider;
  isUpiActive: boolean;
  verifiedAt?: string | null;
  updatedAt?: string | null;
  updatedBy?: string | null;
}

export type FeePaymentOrderStatus =
  | "CREATED"
  | "INITIATED"
  | "AWAITING_VERIFICATION"
  | "PAID"
  | "FAILED"
  | "CANCELLED"
  | "EXPIRED"
  | "AMOUNT_MISMATCH";

export interface FeePaymentOrderRecord {
  id: string;
  schoolId: string;
  orderId: string;
  studentId: string;
  studentName: string;
  admissionNumber: string;
  className: string;
  sectionName: string;
  payerUserId: string;
  payerName: string;
  idempotencyKey: string;
  feeLabels: string[];
  assignmentIds: string[];
  categories: string[];
  amountPaise: number;
  paymentMode: "UPI" | "CARD" | "NETBANKING";
  receiverUpiId: string | null;
  receiverPhone: string | null;
  receiverName: string | null;
  upiUri: string | null;
  pspProvider: string;
  providerOrderId: string | null;
  providerTxnId: string | null;
  submittedUtr: string | null;
  status: FeePaymentOrderStatus;
  failureCode: string | null;
  failureReason: string | null;
  receiptNumber: string | null;
  verifiedBy: string | null;
  expiresAt: string;
  settledAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export type StudentFeeLedgerStatus =
  | "UNASSIGNED"
  | "PAID"
  | "PARTIAL"
  | "PENDING"
  | "OVERDUE"
  | "ADVANCE";

export interface FeeHeadRecord {
  id: string;
  schoolId: string;
  code: string;
  name: string;
  category: FeeHeadCategory;
  frequency: FeeHeadFrequency;
  defaultAmountPaise: number;
  description: string | null;
  isActive: boolean;
  applicableFor?: string;
  billingType?: string;
  includeInStructure?: boolean;
  allowConcession?: boolean;
  allowPartialPayment?: boolean;
  recurringAutoGenerate?: boolean;
  createdAt: string;
}

export interface FeeStructureLineRecord {
  id: string;
  feeHeadId: string;
  feeHeadName: string;
  category: FeeHeadCategory;
  amountPaise: number;
  dueDate: string; // YYYY-MM-DD
}

export interface FeeStructureRecord {
  id: string;
  schoolId: string;
  name: string;
  academicYear: string;
  className: string; // "ALL" or specific class
  frequency?: FeeHeadFrequency;
  isActive?: boolean;
  description?: string | null;
  allowPartialPayment?: boolean;
  allowConcession?: boolean;
  enableInstallments?: boolean;
  lines: FeeStructureLineRecord[];
  totalAmountPaise: number;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface StudentFeeAssignmentRecord {
  id: string;
  schoolId: string;
  studentId: string;
  academicYear: string;
  feeHeadId: string;
  feeHeadName: string;
  category: FeeHeadCategory;
  sourceStructureId: string | null;
  amountPaise: number;
  dueDate: string; // YYYY-MM-DD
  assignedByName: string;
  assignedAt: string;
}

export interface FeeConcessionRecord {
  id: string;
  schoolId: string;
  studentId: string;
  academicYear: string;
  concessionType: "FLAT_PAISE" | "PERCENTAGE";
  inputValue: number; // paise if FLAT_PAISE, basis points (100 = 1%) or % if PERCENTAGE
  amountPaise: number;
  reason: string;
  appliedByName: string;
  appliedAt: string;
}

export interface FeeReceiptPaymentRecord {
  id: string;
  schoolId: string;
  studentId: string;
  studentName: string;
  admissionNumber: string;
  className: string;
  sectionName: string;
  academicYear: string;
  receiptNumber: string;
  idempotencyKey: string;
  feeHeadLabel: string;
  paymentType: FeePaymentAllocationType;
  amountPaise: number;
  paymentDate: string; // YYYY-MM-DD
  paymentMode: FeePaymentMode;
  referenceNo: string | null;
  remarks: string | null;
  isReversed: boolean;
  reversedReason: string | null;
  reversedAt: string | null;
  recordedByName: string;
  createdAt: string;
}

export interface StudentFeeLedgerSummary {
  studentId: string;
  studentName: string;
  admissionNumber: string;
  className: string;
  sectionName: string;
  academicYear: string;
  grossFeePaise: number;
  concessionPaise: number;
  netPayablePaise: number;
  paidPaise: number;
  outstandingPaise: number;
  overduePaise: number;
  advanceBalancePaise: number;
  nextDueDate: string | null;
  status: StudentFeeLedgerStatus;
  assignmentsCount: number;
  lastPaymentDate: string | null;
}

export interface DailyCollectionModeBreakdown {
  paymentMode: FeePaymentMode;
  receiptsCount: number;
  collectedPaise: number;
}

export interface DailyCollectionSummary {
  reportDate: string;
  receiptsCount: number;
  totalCollectedPaise: number;
  advanceCollectedPaise: number;
  byPaymentMode: DailyCollectionModeBreakdown[];
}

export interface ClassFeeReportRow {
  className: string;
  studentsCount: number;
  grossBilledPaise: number;
  concessionPaise: number;
  collectedPaise: number;
  outstandingPaise: number;
  overduePaise: number;
  collectionRatePct: number;
}

export interface FeesRosterStudentOption {
  id: string;
  studentName: string;
  admissionNumber: string;
  className: string;
  sectionName: string;
  academicYear: string;
}

export interface FeeCategoryRecord {
  id: string;
  name: string;
  code: string;
  description?: string;
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
}

export interface FeeConcessionRuleRecord {
  id: string;
  name: string;
  concessionCategory: "SCHOLARSHIP" | "DISCOUNT" | "WAIVER";
  valueType: "PERCENTAGE" | "FLAT_PAISE";
  value: number;
  applicableFor: string;
  validFrom: string;
  validTo: string;
  isActive: boolean;
  createdAt: string;
}

export interface FeeActivityRecord {
  id: string;
  name: string;
  activityType: "SPORTS" | "EVENT" | "TRIP" | "COMPETITION" | "CLUB" | "OTHER";
  applicableFor: string;
  academicYear: string;
  amountPaise: number;
  dueDate: string;
  isActive: boolean;
  assignedStudentIds: string[];
  description?: string;
  createdAt: string;
}

export interface FeePaymentMethodConfig {
  id: string;
  name: string;
  type: "ONLINE" | "OFFLINE";
  providerDetails: string;
  description?: string;
  isActive: boolean;
  isDefault: boolean;
  upiId?: string;
  qrFileName?: string;
}

export interface FeeReminderRuleConfig {
  id: string;
  label: string;
  triggerText: string;
  channels: string[];
  isActive: boolean;
}

export interface FeeLateFeeRuleConfig {
  id: string;
  name: string;
  applicability: string;
  chargeType: "PERCENTAGE" | "FLAT";
  value: number;
  graceDays: number;
  isActive: boolean;
}

export interface FeeRoleDefinition {
  id: string;
  name: string;
  usersCount: number;
  description: string;
  isCustom: boolean;
  isActive: boolean;
}

export interface FeeCustomPermission {
  id: string;
  name: string;
  module: string;
  description: string;
  isActive: boolean;
}

export interface FeeInstallmentScheduleItem {
  id: string;
  name: string;
  dueDate: string;
  percentage: number;
  lateFeeRule: string;
  isActive: boolean;
}

export interface FeeInstallmentPlanConfig {
  id: string;
  name: string;
  installmentsCount: number;
  frequency: string;
  applicableFor: string;
  isActive: boolean;
  assignedClassOrStudent?: string;
  schedule: FeeInstallmentScheduleItem[];
}

export interface FeeSettingsConfig {
  receiptPrefix: string;
  defaultDueDays: number;
  allowPartialPayments: boolean;
  allowAdvancePayments: boolean;
  autoGenerateReceipts: boolean;
  lateFeeEnabled: boolean;
  lateFeeAmountPaise: number;
  feeModuleEnabled?: boolean;
  defaultAcademicYear?: string;
  feeCalculationBasis?: "CLASS_WISE" | "STUDENT_WISE" | "HYBRID";
  showOutstandingOnParentLogin?: boolean;
  enabledPaymentMethods?: string[];
  paymentMethodConfigs?: FeePaymentMethodConfig[];
  receiptStartingNumber?: number;
  receiptNumberFormat?: string;
  receiptNumberLength?: number;
  receiptResetRule?: "ACADEMIC_YEAR" | "FINANCIAL_YEAR" | "NEVER";
  allowReceiptReprint?: boolean;
  showQrOnReceipt?: boolean;
  includeSchoolSeal?: boolean;
  receiptTemplateId?: "TEMPLATE_1" | "TEMPLATE_2" | "TEMPLATE_3";
  receiptSchoolAddress?: string;
  receiptSchoolPhone?: string;
  receiptSchoolEmail?: string;
  receiptSchoolWebsite?: string;
  displayOutstandingOnReceipt?: boolean;
  displayConcessionOnReceipt?: boolean;
  displayPreviousDuesOnReceipt?: boolean;
  showPaymentReferenceOnReceipt?: boolean;
  sendReceiptToParent?: boolean;
  paymentReminderEnabled?: boolean;
  dueDateReminderEnabled?: boolean;
  overdueReminderEnabled?: boolean;
  reminderChannels?: string[];
  reminderSchedule?: string;
  reminderRules?: FeeReminderRuleConfig[];
  reminderDefaultTime?: string;
  reminderRetryFrequency?: string;
  reminderMaxRetries?: number;
  reminderAllowedDays?: string[];
  reminderTemplates?: Record<string, string>;
  lateFeeType?: "PERCENTAGE" | "FLAT";
  lateFeePercent?: number;
  lateFeeGraceDays?: number;
  lateFeeApplyOn?: "OUTSTANDING" | "TOTAL_DEMAND" | "TUITION_ONLY";
  lateFeeCompounding?: "NON_COMPOUNDING" | "DAILY" | "MONTHLY";
  lateFeeMaxPaise?: number;
  lateFeeRules?: FeeLateFeeRuleConfig[];
  lateFeeWaiverAllowed?: boolean;
  lateFeeWaiverRequiresApproval?: boolean;
  lateFeeWaiverLimitPaise?: number;
  lateFeeWaiverApprovalRole?: string;
  lateFeeAutoApply?: boolean;
  lateFeeShowInLedger?: boolean;
  lateFeeAllowPartialWaiver?: boolean;
  lateFeeApplyToInstallments?: boolean;
  lateFeeApplyToActivities?: boolean;
  installmentsEnabled?: boolean;
  defaultInstallmentPlan?: "QUARTERLY" | "MONTHLY" | "HALF_YEARLY";
  allowCustomInstallments?: boolean;
  minInstallmentAmountPaise?: number;
  dueDateGeneration?: "FROM_ASSIGNMENT" | "FIXED_DAY";
  installmentCalculation?: "EQUAL" | "CUSTOM";
  installmentApplyLateFee?: boolean;
  installmentIncludeInDemand?: boolean;
  installmentShowBreakdown?: boolean;
  installmentAllowPartial?: boolean;
  installmentAutoUpdateOutstanding?: boolean;
  installmentSendReminders?: boolean;
  installmentIncludeInLedger?: boolean;
  installmentAllowReschedule?: boolean;
  installmentPlans?: FeeInstallmentPlanConfig[];
  roleDefinitions?: FeeRoleDefinition[];
  permissionMatrix?: Record<string, string[]>;
  customPermissions?: FeeCustomPermission[];
  paymentReceiverConfig?: SchoolPaymentReceiverConfig;
}

export interface FeesWorkspaceSnapshot {
  schoolId: string;
  schoolName: string;
  schoolSlug: string;
  currency: "INR";
  currentAcademicYear: string;
  reportDate: string;
  nextReceiptPreview: string;
  classes: string[];
  students: FeesRosterStudentOption[];
  feeCategories?: FeeCategoryRecord[];
  feeSettings?: FeeSettingsConfig;
  paymentReceiverConfig?: SchoolPaymentReceiverConfig;
  paymentOrders?: FeePaymentOrderRecord[];
  concessionRules?: FeeConcessionRuleRecord[];
  activityFees?: FeeActivityRecord[];
  feeHeads: FeeHeadRecord[];
  feeStructures: FeeStructureRecord[];
  assignments: StudentFeeAssignmentRecord[];
  concessions: FeeConcessionRecord[];
  payments: FeeReceiptPaymentRecord[];
  studentLedgers: StudentFeeLedgerSummary[];
  totals: {
    grossBilledPaise: number;
    concessionPaise: number;
    netPayablePaise: number;
    collectedPaise: number;
    outstandingPaise: number;
    overduePaise: number;
    advanceBalancePaise: number;
    collectionRatePct: number;
  };
  dailySummary: DailyCollectionSummary;
  classReport: ClassFeeReportRow[];
}
