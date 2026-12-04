import "server-only";
import type {
  FeeConcessionRecord,
  FeeReceiptPaymentRecord,
  StudentFeeAssignmentRecord,
  StudentFeeLedgerSummary,
} from "@/modules/fees/types";
import {
  PDF_COLORS,
  UnifiedPdfComposer,
  formatInrPdf,
  resolveSchoolBrand,
  safePdfFilename,
  sanitizePdfText,
} from "../core";
import type { PdfGenerationResult, PdfSchoolBrand } from "../types";

export async function buildFeeReceiptPdf(params: {
  schoolId: string;
  schoolName: string;
  schoolSlug?: string;
  schoolBrand?: PdfSchoolBrand;
  payment: FeeReceiptPaymentRecord;
  ledger: StudentFeeLedgerSummary;
}): Promise<PdfGenerationResult> {
  const { payment, ledger } = params;
  const school =
    params.schoolBrand ??
    (await resolveSchoolBrand({
      schoolId: params.schoolId,
      fallbackName: params.schoolName,
      fallbackSlug: params.schoolSlug ?? "school",
    }));

  const composer = await UnifiedPdfComposer.create({
    school,
    documentTitle: "Official Fee Payment Receipt",
    documentSubtitle: `Academic Year ${payment.academicYear}  |  Counter & Online Fee Collection`,
    documentBadge: payment.isReversed ? "REVERSED RECEIPT" : payment.receiptNumber,
    rightMetaLines: [
      `Receipt: ${payment.receiptNumber}`,
      `Date: ${payment.paymentDate}`,
    ],
    paperSize: "A4",
    orientation: "PORTRAIT",
    watermarkText: payment.isReversed ? "REVERSED RECEIPT" : null,
  });

  composer.drawKpiStrip([
    { label: "Amount Received", value: formatInrPdf(payment.amountPaise), tone: payment.isReversed ? "rose" : "emerald" },
    { label: "Payment Mode", value: payment.paymentMode },
    { label: "Allocation Type", value: `${payment.paymentType} PAYMENT` },
    {
      label: ledger.advanceBalancePaise > 0 ? "Advance Credit" : "Balance Due",
      value: formatInrPdf(
        ledger.advanceBalancePaise > 0 ? ledger.advanceBalancePaise : ledger.outstandingPaise,
      ),
      tone: ledger.outstandingPaise > 0 ? "amber" : "emerald",
    },
  ]);

  composer.drawSectionTitle("Student & Transaction Details");
  composer.drawKeyValueGrid(
    [
      { label: "Student Name", value: payment.studentName },
      { label: "Receipt Number", value: payment.receiptNumber },
      { label: "Admission No.", value: payment.admissionNumber },
      { label: "Payment Date", value: payment.paymentDate },
      { label: "Class & Section", value: `${payment.className} - ${payment.sectionName}` },
      { label: "Reference / UTR", value: payment.referenceNo || "Counter Cash" },
      { label: "Academic Year", value: payment.academicYear },
      { label: "Collected By", value: payment.recordedByName },
    ],
    2,
  );

  composer.drawSectionTitle("Receipt Particulars");
  const cw = composer.contentWidth;
  composer.drawDataTable({
    headers: ["Particulars / Fee Head", "Payment Mode", "Allocation", "Amount (INR)"],
    colWidths: [cw * 0.44, cw * 0.18, cw * 0.18, cw * 0.2],
    rows: [
      [
        payment.feeHeadLabel,
        payment.paymentMode,
        payment.paymentType,
        formatInrPdf(payment.amountPaise),
      ],
    ],
  });

  composer.drawSectionTitle("Student Fee Ledger Position");
  composer.drawDataTable({
    headers: ["Ledger Summary Metric", "Status / Notes", "Amount (INR)"],
    colWidths: [cw * 0.45, cw * 0.35, cw * 0.2],
    rows: [
      ["Gross Assigned Fees", `${ledger.assignmentsCount} fee line item(s)`, formatInrPdf(ledger.grossFeePaise)],
      ["Concessions Applied", "Approved institutional waivers", formatInrPdf(ledger.concessionPaise)],
      ["Net Payable Fees", `Academic Year ${ledger.academicYear}`, formatInrPdf(ledger.netPayablePaise)],
      ["Total Paid (Net Posted)", ledger.lastPaymentDate ? `Last paid ${ledger.lastPaymentDate}` : "Counter posted", formatInrPdf(ledger.paidPaise)],
      [
        ledger.advanceBalancePaise > 0 ? "Advance Credit Balance" : "Remaining Outstanding Dues",
        ledger.nextDueDate ? `Next due: ${ledger.nextDueDate}` : `Status: ${ledger.status}`,
        formatInrPdf(
          ledger.advanceBalancePaise > 0 ? ledger.advanceBalancePaise : ledger.outstandingPaise,
        ),
      ],
    ],
  });

  if (payment.isReversed && payment.reversedReason) {
    composer.ensureSpace(34);
    composer.page.drawRectangle({
      x: composer.marginX,
      y: composer.y - 26,
      width: composer.contentWidth,
      height: 26,
      color: PDF_COLORS.roseBg,
      borderColor: PDF_COLORS.roseInk,
      borderWidth: 0.6,
    });
    composer.page.drawText(
      sanitizePdfText(`Reversal Note: ${payment.reversedReason}`).slice(0, 92),
      {
        x: composer.marginX + 10,
        y: composer.y - 16,
        size: 8.5,
        font: composer.bold,
        color: PDF_COLORS.roseInk,
      },
    );
    composer.y -= 34;
  } else if (payment.remarks) {
    composer.drawKeyValueGrid([{ label: "Remarks", value: payment.remarks }], 1);
  }

  composer.drawSignatureBlocks([
    { title: "Accounts / Cashier Signature", subtitle: `Recorded by ${payment.recordedByName}` },
    { title: "Authorized Signatory", subtitle: `${school.name} Accounts Office` },
  ]);

  const finalized = await composer.finalize(
    `${school.name}  |  Receipt ${payment.receiptNumber} (${payment.admissionNumber})`,
    payment.academicYear,
  );

  return {
    ...finalized,
    filename: safePdfFilename(`fee-receipt-${payment.receiptNumber}`),
    documentType: "FEE_RECEIPT",
    auditEntityType: "FeePayment",
    auditEntityId: payment.id,
    auditDetails: { receiptNumber: payment.receiptNumber, amountPaise: payment.amountPaise },
  };
}

export async function buildFeeStatementPdf(params: {
  schoolId: string;
  schoolName: string;
  schoolSlug?: string;
  schoolBrand?: PdfSchoolBrand;
  ledger: StudentFeeLedgerSummary;
  assignments: StudentFeeAssignmentRecord[];
  concessions: FeeConcessionRecord[];
  payments: FeeReceiptPaymentRecord[];
}): Promise<PdfGenerationResult> {
  const { ledger, assignments, concessions, payments } = params;
  const school =
    params.schoolBrand ??
    (await resolveSchoolBrand({
      schoolId: params.schoolId,
      fallbackName: params.schoolName,
      fallbackSlug: params.schoolSlug ?? "school",
    }));

  const composer = await UnifiedPdfComposer.create({
    school,
    documentTitle: "Student Fee Statement & Challan Ledger",
    documentSubtitle: `${ledger.studentName} (${ledger.admissionNumber})  |  AY ${ledger.academicYear}`,
    documentBadge: ledger.status,
    rightMetaLines: [
      `Class: ${ledger.className} - ${ledger.sectionName}`,
      ledger.nextDueDate ? `Next Due: ${ledger.nextDueDate}` : "No Pending Due Date",
    ],
    paperSize: "A4",
    orientation: "PORTRAIT",
  });

  composer.drawKpiStrip([
    { label: "Gross Fees", value: formatInrPdf(ledger.grossFeePaise) },
    { label: "Concessions", value: formatInrPdf(ledger.concessionPaise) },
    { label: "Total Paid", value: formatInrPdf(ledger.paidPaise), tone: "emerald" },
    {
      label: "Outstanding Due",
      value: formatInrPdf(ledger.outstandingPaise),
      tone: ledger.outstandingPaise > 0 ? "amber" : "emerald",
    },
  ]);

  composer.drawSectionTitle("Student & Account Overview");
  composer.drawKeyValueGrid(
    [
      { label: "Student Name", value: ledger.studentName },
      { label: "Admission No.", value: ledger.admissionNumber },
      { label: "Class & Section", value: `${ledger.className} - ${ledger.sectionName}` },
      { label: "Academic Year", value: ledger.academicYear },
      { label: "Net Payable", value: formatInrPdf(ledger.netPayablePaise) },
      { label: "Overdue Balance", value: formatInrPdf(ledger.overduePaise) },
    ],
    2,
  );

  const cw = composer.contentWidth;
  composer.drawSectionTitle("Assigned Fee Heads & Installments");
  composer.drawDataTable({
    headers: ["Fee Head", "Category", "Due Date", "Amount (INR)"],
    colWidths: [cw * 0.4, cw * 0.22, cw * 0.18, cw * 0.2],
    emptyText: "No fee heads assigned for this academic year.",
    rows: assignments.map((a) => [
      a.feeHeadName,
      a.category,
      a.dueDate,
      formatInrPdf(a.amountPaise),
    ]),
  });

  if (concessions.length > 0) {
    composer.drawSectionTitle("Approved Concessions & Waivers");
    composer.drawDataTable({
      headers: ["Reason", "Type", "Applied On", "Waiver Amount"],
      colWidths: [cw * 0.42, cw * 0.2, cw * 0.18, cw * 0.2],
      rows: concessions.map((c) => [
        c.reason,
        c.concessionType === "PERCENTAGE" ? `${c.inputValue}%` : "Flat Waiver",
        c.appliedAt.slice(0, 10),
        formatInrPdf(c.amountPaise),
      ]),
    });
  }

  composer.drawSectionTitle("Payment Receipts History");
  composer.drawDataTable({
    headers: ["Receipt No.", "Date", "Mode", "Particulars", "Status", "Amount (INR)"],
    colWidths: [cw * 0.18, cw * 0.13, cw * 0.14, cw * 0.25, cw * 0.12, cw * 0.18],
    emptyText: "No fee payments recorded yet.",
    rows: payments.map((p) => [
      p.receiptNumber,
      p.paymentDate,
      p.paymentMode,
      p.feeHeadLabel,
      p.isReversed ? "REVERSED" : "POSTED",
      formatInrPdf(p.amountPaise),
    ]),
  });

  composer.drawSignatureBlocks([
    { title: "Parent / Fee Payer Acknowledgment", subtitle: ledger.studentName },
    { title: "Accounts Office Signatory", subtitle: school.name },
  ]);

  const finalized = await composer.finalize(
    `${school.name}  |  Fee Statement: ${ledger.admissionNumber}`,
    ledger.academicYear,
  );

  return {
    ...finalized,
    filename: safePdfFilename(`fee-statement-${ledger.admissionNumber}-${ledger.academicYear}`),
    documentType: "FEE_STATEMENT",
    auditEntityType: "FeeLedger",
    auditEntityId: ledger.studentId,
    auditDetails: { outstandingPaise: ledger.outstandingPaise, paymentsCount: payments.length },
  };
}
