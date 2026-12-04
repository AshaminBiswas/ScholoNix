import "server-only";
import type { PayrollRunRecord, StaffMemberRecord, StaffPayslipRecord } from "@/modules/staff/types";
import {
  UnifiedPdfComposer,
  formatInrPdf,
  resolveSchoolBrand,
  safePdfFilename,
} from "../core";
import type { PdfGenerationResult, PdfSchoolBrand } from "../types";

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

export async function buildStaffPayslipPdf(params: {
  schoolId: string;
  schoolName: string;
  schoolSlug?: string;
  schoolBrand?: PdfSchoolBrand;
  payrollRun: PayrollRunRecord;
  payslip: StaffPayslipRecord;
  staffMember?: StaffMemberRecord | null;
}): Promise<PdfGenerationResult> {
  const { payrollRun, payslip, staffMember } = params;
  const school =
    params.schoolBrand ??
    (await resolveSchoolBrand({
      schoolId: params.schoolId,
      fallbackName: params.schoolName,
      fallbackSlug: params.schoolSlug ?? "school",
    }));

  const monthName = MONTH_NAMES[(payrollRun.month - 1 + 12) % 12] ?? String(payrollRun.month);
  const periodLabel = `${monthName} ${payrollRun.year}`;

  const composer = await UnifiedPdfComposer.create({
    school,
    documentTitle: `Monthly Salary Payslip - ${periodLabel}`,
    documentSubtitle: `Confidential Employee Remuneration Statement  |  ${payslip.employeeCode}`,
    documentBadge: payslip.status,
    rightMetaLines: [
      `Period: ${periodLabel}`,
      payslip.paymentRef ? `Ref: ${payslip.paymentRef}` : `Run: ${payrollRun.status}`,
    ],
    paperSize: "A4",
    orientation: "PORTRAIT",
    watermarkText: payslip.status === "DRAFT" ? "DRAFT PAYSLIP" : null,
  });

  composer.drawKpiStrip([
    { label: "Gross Earnings", value: formatInrPdf(payslip.grossPaise) },
    { label: "Total Deductions", value: formatInrPdf(payslip.deductionPaise), tone: payslip.deductionPaise > 0 ? "amber" : "default" },
    { label: "Net Pay (Disbursed)", value: formatInrPdf(payslip.netPaise), tone: "emerald" },
    {
      label: "Payable / LOP Days",
      value: `${payslip.presentHalfDays / 2}d / ${payslip.lopHalfDays / 2}d`,
    },
  ]);

  composer.drawSectionTitle("Employee & Payroll Particulars");
  composer.drawKeyValueGrid(
    [
      { label: "Employee Name", value: payslip.staffName },
      { label: "Employee Code", value: payslip.employeeCode },
      { label: "Department", value: payslip.department },
      { label: "Designation", value: payslip.designation },
      { label: "Working Days", value: `${payslip.workingDays} days` },
      { label: "Payable Days", value: `${payslip.presentHalfDays / 2} days (LOP: ${payslip.lopHalfDays / 2}d)` },
      { label: "Bank / Account", value: staffMember?.bankAccountMasked ? `${staffMember.bankName || "Bank"} (${staffMember.bankAccountMasked})` : "On File" },
      { label: "Payment Ref", value: payslip.paymentRef || (payslip.status === "PAID" ? "Settled" : "Pending Settlement") },
    ],
    2,
  );

  const bd = payslip.breakdownJson ?? {
    basicPaise: payslip.grossPaise,
    hraPaise: 0,
    allowancesPaise: 0,
    fixedDeductionsPaise: payslip.deductionPaise,
    lopDeductionPaise: 0,
  };

  const cw = composer.contentWidth;
  composer.drawSectionTitle("Earnings Breakdown");
  composer.drawDataTable({
    headers: ["Earning Component", "Remarks", "Amount (INR)"],
    colWidths: [cw * 0.45, cw * 0.35, cw * 0.2],
    rows: [
      ["Basic Pay", "Base contractual monthly salary", formatInrPdf(bd.basicPaise)],
      ["House Rent Allowance (HRA)", "Monthly residential allowance", formatInrPdf(bd.hraPaise)],
      ["Other Allowances", "Special & academic allowances", formatInrPdf(bd.allowancesPaise)],
      ["GROSS EARNINGS TOTAL", `Period: ${periodLabel}`, formatInrPdf(payslip.grossPaise)],
    ],
  });

  composer.drawSectionTitle("Deductions & Net Salary Summary");
  composer.drawDataTable({
    headers: ["Deduction / Settlement Component", "Calculation Basis", "Amount (INR)"],
    colWidths: [cw * 0.45, cw * 0.35, cw * 0.2],
    rows: [
      ["Standard / Statutory Deductions", "Fixed payroll template deductions", formatInrPdf(bd.fixedDeductionsPaise)],
      ["Loss of Pay (LOP) Deduction", `${payslip.lopHalfDays / 2} unpaid day(s)`, formatInrPdf(bd.lopDeductionPaise)],
      ["TOTAL DEDUCTIONS", "Sum of deductions", formatInrPdf(payslip.deductionPaise)],
      ["NET PAYABLE SALARY", payslip.paidAt ? `Paid on ${payslip.paidAt.slice(0, 10)}` : `Status: ${payslip.status}`, formatInrPdf(payslip.netPaise)],
    ],
  });

  composer.drawSignatureBlocks([
    { title: "Payroll / HR Officer", subtitle: school.name },
    { title: "Authorized Signatory", subtitle: "Principal / Finance Controller" },
  ]);

  const finalized = await composer.finalize(
    `${school.name}  |  Payslip ${payslip.employeeCode} (${periodLabel})`,
    periodLabel,
  );

  return {
    ...finalized,
    filename: safePdfFilename(`payslip-${payslip.employeeCode}-${payrollRun.year}-${String(payrollRun.month).padStart(2, "0")}`),
    documentType: "STAFF_PAYSLIP",
    auditEntityType: "StaffPayslip",
    auditEntityId: payslip.id,
    auditDetails: { employeeCode: payslip.employeeCode, year: payrollRun.year, month: payrollRun.month, netPaise: payslip.netPaise },
  };
}
