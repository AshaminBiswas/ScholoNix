// @vitest-environment jsdom
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import {
  computeClassFeeReport,
  computeDailyCollectionSummary,
  computeStudentFeeLedgerSummary,
} from "@/modules/fees/calculator";
import { FeesDashboardPanel } from "@/modules/fees/components/fees-dashboard-panel";
import type { FeesWorkspaceSnapshot } from "@/modules/fees/types";

function buildDashboardSnapshot(): FeesWorkspaceSnapshot {
  const students = [
    {
      id: "stu-1",
      studentName: "Aarav Sharma",
      admissionNumber: "SNX-1001",
      className: "Class V",
      sectionName: "A",
      academicYear: "2025 – 2026",
    },
    {
      id: "stu-2",
      studentName: "Isha Verma",
      admissionNumber: "SNX-1002",
      className: "Class V",
      sectionName: "A",
      academicYear: "2025 – 2026",
    },
  ];
  const assignments = [
    {
      id: "asg-1",
      schoolId: "sch-1",
      studentId: "stu-1",
      academicYear: "2025 – 2026",
      feeHeadId: "head-1",
      feeHeadName: "Tuition Fee",
      category: "TUITION" as const,
      sourceStructureId: "struct-1",
      amountPaise: 2_500_000,
      dueDate: "2026-12-10",
      assignedByName: "Admin",
      assignedAt: "2026-04-01T10:00:00.000Z",
    },
    {
      id: "asg-2",
      schoolId: "sch-1",
      studentId: "stu-2",
      academicYear: "2025 – 2026",
      feeHeadId: "head-2",
      feeHeadName: "Transport Fee",
      category: "TRANSPORT" as const,
      sourceStructureId: "struct-1",
      amountPaise: 1_500_000,
      dueDate: "2026-12-15",
      assignedByName: "Admin",
      assignedAt: "2026-04-01T10:00:00.000Z",
    },
  ];
  const payments = [
    {
      id: "pay-1",
      schoolId: "sch-1",
      studentId: "stu-1",
      studentName: "Aarav Sharma",
      admissionNumber: "SNX-1001",
      className: "Class V",
      sectionName: "A",
      academicYear: "2025 – 2026",
      receiptNumber: "FEE-000482",
      idempotencyKey: "k-1",
      feeHeadLabel: "Tuition Fee",
      paymentType: "FULL" as const,
      amountPaise: 2_500_000,
      paymentDate: "2026-12-05",
      paymentMode: "UPI" as const,
      referenceNo: "UTR001",
      remarks: null,
      isReversed: false,
      reversedReason: null,
      reversedAt: null,
      recordedByName: "Admin",
      createdAt: "2026-12-05T09:00:00.000Z",
    },
  ];

  const ledgers = students.map((student) =>
    computeStudentFeeLedgerSummary({
      student,
      assignments: assignments.filter((a) => a.studentId === student.id),
      concessions: [],
      payments: payments.filter((p) => p.studentId === student.id),
      todayIso: "2026-12-05",
    }),
  );

  return {
    schoolId: "sch-1",
    schoolName: "ScholoNix Public School",
    schoolSlug: "scholonix-public",
    currency: "INR",
    currentAcademicYear: "2025 – 2026",
    reportDate: "2026-12-05",
    nextReceiptPreview: "FEE-000483",
    classes: ["Class V"],
    students,
    feeHeads: [],
    feeStructures: [],
    assignments,
    concessions: [],
    payments,
    studentLedgers: ledgers,
    totals: {
      grossBilledPaise: 4_000_000,
      concessionPaise: 0,
      netPayablePaise: 4_000_000,
      collectedPaise: 2_500_000,
      outstandingPaise: 1_500_000,
      overduePaise: 0,
      advanceBalancePaise: 0,
      collectionRatePct: 62.5,
    },
    dailySummary: computeDailyCollectionSummary({ payments, reportDate: "2026-12-05" }),
    classReport: computeClassFeeReport(ledgers),
  };
}

describe("FeesDashboardPanel", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("renders 6 KPI cards, charts, recent collections, upcoming dues, category breakdown, quick actions & dark mode tokens", () => {
    const onSelectTab = vi.fn();
    const { container } = render(
      <FeesDashboardPanel
        workspace={buildDashboardSnapshot()}
        canWrite
        onSelectTab={onSelectTab}
      />,
    );

    expect(screen.getByText("Total Fee Demand")).toBeTruthy();
    expect(screen.getByText("Fee Collection Overview")).toBeTruthy();
    expect(screen.getByText("Monthly Collection Trend")).toBeTruthy();
    expect(screen.getByText("Today's Collection Summary")).toBeTruthy();
    expect(screen.getByText("Recent Fee Collections")).toBeTruthy();
    expect(screen.getByText("Upcoming Dues")).toBeTruthy();
    expect(screen.getByText("Fee Category-wise Collection")).toBeTruthy();
    expect(screen.getByText("Quick Reports")).toBeTruthy();
    expect(screen.getByText("FEE-000482")).toBeTruthy();
    expect(container.innerHTML).toContain("dark:bg-[#0F172A]");

    fireEvent.click(screen.getByRole("button", { name: /Collect Fee/i }));
    expect(onSelectTab).toHaveBeenCalledWith("collect");

    fireEvent.click(screen.getByRole("button", { name: /Student Ledger/i }));
    expect(onSelectTab).toHaveBeenCalledWith("ledgers");
  });
});
