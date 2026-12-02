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
