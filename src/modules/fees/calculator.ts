import type {
  ClassFeeReportRow,
  DailyCollectionSummary,
  FeeConcessionRecord,
  FeePaymentMode,
  FeeReceiptPaymentRecord,
  FeesRosterStudentOption,
  StudentFeeAssignmentRecord,
  StudentFeeLedgerStatus,
  StudentFeeLedgerSummary,
} from "./types";

export function formatInrFromPaise(paise: number): string {
  const rupees = paise / 100;
  const hasFraction = paise % 100 !== 0;
  return `₹${rupees.toLocaleString("en-IN", {
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}

export function formatReceiptNumber(year: number, seq: number): string {
  return `REC-${year}-${String(seq).padStart(4, "0")}`;
}

export function computeConcessionAmountPaise(params: {
  grossFeePaise: number;
  existingConcessionPaise: number;
  concessionType: "FLAT_PAISE" | "PERCENTAGE";
  value: number;
}): number {
  const remainingCap = Math.max(0, params.grossFeePaise - params.existingConcessionPaise);
  if (remainingCap === 0) return 0;

  let rawPaise: number;
  if (params.concessionType === "PERCENTAGE") {
    rawPaise = Math.round((params.grossFeePaise * params.value) / 100);
  } else {
    rawPaise = Math.round(params.value);
  }
  return Math.max(0, Math.min(remainingCap, rawPaise));
}

export function computeStudentFeeLedgerSummary(params: {
  student: FeesRosterStudentOption;
  assignments: StudentFeeAssignmentRecord[];
  concessions: FeeConcessionRecord[];
  payments: FeeReceiptPaymentRecord[];
  todayIso: string;
}): StudentFeeLedgerSummary {
  const { student, todayIso } = params;
  const stAssignments = params.assignments
    .filter((a) => a.studentId === student.id)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const stConcessions = params.concessions.filter((c) => c.studentId === student.id);
  const stPayments = params.payments
    .filter((p) => p.studentId === student.id && !p.isReversed)
    .sort((a, b) => b.paymentDate.localeCompare(a.paymentDate) || b.createdAt.localeCompare(a.createdAt));

  const grossFeePaise = stAssignments.reduce((sum, a) => sum + a.amountPaise, 0);
  const rawConcessionPaise = stConcessions.reduce((sum, c) => sum + c.amountPaise, 0);
  const concessionPaise = Math.min(grossFeePaise, rawConcessionPaise);
  const netPayablePaise = Math.max(0, grossFeePaise - concessionPaise);
  const paidPaise = stPayments.reduce((sum, p) => sum + p.amountPaise, 0);
  const outstandingPaise = Math.max(0, netPayablePaise - paidPaise);
  const advanceBalancePaise = Math.max(0, paidPaise - netPayablePaise);

  // Allocate concession + paidPaise across assignments ordered by dueDate to determine overdue balance & next due date
  let coveredPaise = concessionPaise + paidPaise;
  let overduePaise = 0;
  let nextDueDate: string | null = null;

  for (const item of stAssignments) {
    const applied = Math.min(item.amountPaise, coveredPaise);
    coveredPaise -= applied;
    const itemRemaining = item.amountPaise - applied;
    if (itemRemaining > 0) {
      if (item.dueDate < todayIso) {
        overduePaise += itemRemaining;
      }
      if (!nextDueDate || item.dueDate < nextDueDate) {
        nextDueDate = item.dueDate;
      }
    }
  }

  let status: StudentFeeLedgerStatus;
  if (advanceBalancePaise > 0) {
    status = "ADVANCE";
  } else if (grossFeePaise === 0) {
    status = "UNASSIGNED";
  } else if (outstandingPaise === 0) {
    status = "PAID";
  } else if (overduePaise > 0) {
    status = "OVERDUE";
  } else if (paidPaise > 0) {
    status = "PARTIAL";
  } else {
    status = "PENDING";
  }

  return {
    studentId: student.id,
    studentName: student.studentName,
    admissionNumber: student.admissionNumber,
    className: student.className,
    sectionName: student.sectionName,
    academicYear: student.academicYear,
    grossFeePaise,
    concessionPaise,
    netPayablePaise,
    paidPaise,
    outstandingPaise,
    overduePaise,
    advanceBalancePaise,
    nextDueDate,
    status,
    assignmentsCount: stAssignments.length,
    lastPaymentDate: stPayments[0]?.paymentDate ?? null,
  };
}

export function computeDailyCollectionSummary(params: {
  payments: FeeReceiptPaymentRecord[];
  reportDate: string;
}): DailyCollectionSummary {
  const onDate = params.payments.filter(
    (p) => !p.isReversed && p.paymentDate === params.reportDate,
  );
  const byMode = new Map<FeePaymentMode, { count: number; total: number }>();

  let totalCollectedPaise = 0;
  let advanceCollectedPaise = 0;

  for (const p of onDate) {
    totalCollectedPaise += p.amountPaise;
    if (p.paymentType === "ADVANCE") {
      advanceCollectedPaise += p.amountPaise;
    }
    const cur = byMode.get(p.paymentMode) ?? { count: 0, total: 0 };
    cur.count += 1;
    cur.total += p.amountPaise;
    byMode.set(p.paymentMode, cur);
  }

  return {
    reportDate: params.reportDate,
    receiptsCount: onDate.length,
    totalCollectedPaise,
    advanceCollectedPaise,
    byPaymentMode: Array.from(byMode.entries()).map(([paymentMode, v]) => ({
      paymentMode,
      receiptsCount: v.count,
      collectedPaise: v.total,
    })),
  };
}

export function computeClassFeeReport(
  ledgers: StudentFeeLedgerSummary[],
): ClassFeeReportRow[] {
  const byClass = new Map<
    string,
    {
      studentsCount: number;
      gross: number;
      concession: number;
      collected: number;
      outstanding: number;
      overdue: number;
    }
  >();

  for (const l of ledgers) {
    const cur = byClass.get(l.className) ?? {
      studentsCount: 0,
      gross: 0,
      concession: 0,
      collected: 0,
      outstanding: 0,
      overdue: 0,
    };
    cur.studentsCount += 1;
    cur.gross += l.grossFeePaise;
    cur.concession += l.concessionPaise;
    cur.collected += l.paidPaise;
    cur.outstanding += l.outstandingPaise;
    cur.overdue += l.overduePaise;
    byClass.set(l.className, cur);
  }

  return Array.from(byClass.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([className, agg]) => {
      const net = Math.max(0, agg.gross - agg.concession);
      const collectionRatePct =
        net > 0 ? Math.min(100, Math.round((agg.collected / net) * 1000) / 10) : 0;
      return {
        className,
        studentsCount: agg.studentsCount,
        grossBilledPaise: agg.gross,
        concessionPaise: agg.concession,
        collectedPaise: agg.collected,
        outstandingPaise: agg.outstanding,
        overduePaise: agg.overdue,
        collectionRatePct,
      };
    });
}

export interface PortalFeeBreakdownAssignmentInput {
  id: string;
  feeHeadId: string;
  feeHeadName: string;
  category: string;
  academicYear: string;
  amountPaise: number;
  dueDate: string;
  assignedAt: string;
}

export interface PortalFeeBreakdownPaymentInput {
  feeHeadLabel: string;
  amountPaise: number;
  isReversed?: boolean;
}

export interface PortalFeeBreakdownAssignmentOutput {
  id: string;
  feeHeadId: string;
  feeHeadName: string;
  category: string;
  academicYear: string;
  amountPaise: number;
  paidPaise: number;
  duePaise: number;
  dueDate: string;
  assignedAt: string;
}

export interface PortalFeeBreakdownInvoiceOutput {
  id: string;
  invoiceNumber: string;
  feeHeadName: string;
  category: string;
  academicYear: string;
  issueDate: string;
  dueDate: string;
  totalPaise: number;
  paidPaise: number;
  balancePaise: number;
  status: "PAID" | "PARTIAL" | "UNPAID" | "OVERDUE";
}

/**
 * Allocates student concessions and payments across fee assignments,
 * crediting category/head-targeted payments to matching heads first and
 * applying remaining payments/concessions FIFO by due date.
 */
export function buildPortalFeeBreakdownAndInvoices(params: {
  assignments: PortalFeeBreakdownAssignmentInput[];
  concessionPaise: number;
  paidPaise: number;
  payments?: PortalFeeBreakdownPaymentInput[];
  todayIso: string;
}): {
  feeAssignments: PortalFeeBreakdownAssignmentOutput[];
  invoices: PortalFeeBreakdownInvoiceOutput[];
} {
  const sorted = [...params.assignments].sort((a, b) =>
    a.dueDate.localeCompare(b.dueDate),
  );
  const paidByIdx = new Array<number>(sorted.length).fill(0);
  let unmatchedPaise = 0;

  if (params.payments && params.payments.length > 0) {
    let totalAccountedFromPayments = 0;
    for (const p of params.payments) {
      if (p.isReversed || p.amountPaise <= 0) continue;
      totalAccountedFromPayments += p.amountPaise;
      const tokens = p.feeHeadLabel
        .split(",")
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean);
      const exactFull = p.feeHeadLabel.trim().toLowerCase();

      let rem = p.amountPaise;
      if (tokens.length > 0) {
        for (let i = 0; i < sorted.length && rem > 0; i++) {
          const item = sorted[i]!;
          const headLower = item.feeHeadName.trim().toLowerCase();
          const catLower = item.category.trim().toLowerCase();
          const matches =
            tokens.includes(headLower) ||
            tokens.includes(catLower) ||
            exactFull === headLower ||
            exactFull === catLower;
          if (!matches) continue;
          const room = Math.max(0, item.amountPaise - paidByIdx[i]!);
          const applied = Math.min(room, rem);
          paidByIdx[i]! += applied;
          rem -= applied;
        }
      }
      unmatchedPaise += rem;
    }
    const diff = Math.max(0, params.paidPaise - totalAccountedFromPayments);
    unmatchedPaise += diff;
  } else {
    unmatchedPaise = Math.max(0, params.paidPaise);
  }

  let fifoPool = Math.max(0, params.concessionPaise + unmatchedPaise);
  for (let i = 0; i < sorted.length && fifoPool > 0; i++) {
    const item = sorted[i]!;
    const room = Math.max(0, item.amountPaise - paidByIdx[i]!);
    const applied = Math.min(room, fifoPool);
    paidByIdx[i]! += applied;
    fifoPool -= applied;
  }

  const feeAssignments: PortalFeeBreakdownAssignmentOutput[] = [];
  const invoices: PortalFeeBreakdownInvoiceOutput[] = [];

  sorted.forEach((a, idx) => {
    const applied = paidByIdx[idx]!;
    const duePaise = Math.max(0, a.amountPaise - applied);
    feeAssignments.push({
      id: a.id,
      feeHeadId: a.feeHeadId,
      feeHeadName: a.feeHeadName,
      category: a.category,
      academicYear: a.academicYear,
      amountPaise: a.amountPaise,
      paidPaise: applied,
      duePaise,
      dueDate: a.dueDate,
      assignedAt: a.assignedAt,
    });

    const yearDigits =
      a.academicYear.replace(/[^0-9]/g, "").slice(0, 4) ||
      a.dueDate.slice(0, 4) ||
      "2026";
    const status: "PAID" | "PARTIAL" | "UNPAID" | "OVERDUE" =
      duePaise === 0
        ? "PAID"
        : applied > 0
          ? "PARTIAL"
          : a.dueDate < params.todayIso
            ? "OVERDUE"
            : "UNPAID";

    invoices.push({
      id: `inv-${a.id}`,
      invoiceNumber: `INV-${yearDigits}-${String(idx + 1).padStart(3, "0")}`,
      feeHeadName: a.feeHeadName,
      category: a.category,
      academicYear: a.academicYear,
      issueDate: a.assignedAt.slice(0, 10) || a.dueDate,
      dueDate: a.dueDate,
      totalPaise: a.amountPaise,
      paidPaise: applied,
      balancePaise: duePaise,
      status,
    });
  });

  return { feeAssignments, invoices };
}
