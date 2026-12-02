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
