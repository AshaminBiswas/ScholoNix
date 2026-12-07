// @vitest-environment jsdom
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import {
  computeClassFeeReport,
  computeDailyCollectionSummary,
  computeStudentFeeLedgerSummary,
} from "@/modules/fees/calculator";
import { FeeCollectionPanel } from "@/modules/fees/components/fee-collection-panel";
import type { FeesWorkspaceSnapshot } from "@/modules/fees/types";

function buildSnapshot(): FeesWorkspaceSnapshot {
  const students = [
    {
      id: "stu-1",
      studentName: "Aarav Sharma",
      admissionNumber: "SNX250184",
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
      amountPaise: 200_000,
      dueDate: "2026-12-10",
      assignedByName: "Admin",
      assignedAt: "2026-12-01T10:00:00.000Z",
    },
  ];
  const payments = [
    {
      id: "pay-1",
      schoolId: "sch-1",
      studentId: "stu-1",
      studentName: "Aarav Sharma",
      admissionNumber: "SNX250184",
      className: "Class V",
      sectionName: "A",
      academicYear: "2025 – 2026",
      receiptNumber: "SNX/RC/2025/01084",
      idempotencyKey: "k-1",
      feeHeadLabel: "Tuition Fee",
      paymentType: "PARTIAL" as const,
      amountPaise: 100_000,
      paymentDate: "2026-12-05",
      paymentMode: "UPI" as const,
      referenceNo: "UTR001",
      remarks: null,
      isReversed: false,
      reversedReason: null,
      reversedAt: null,
      recordedByName: "Admin",
      createdAt: "2026-12-05T10:00:00.000Z",
    },
  ];
  const ledgers = students.map((student) =>
    computeStudentFeeLedgerSummary({
      student,
      assignments,
      concessions: [],
      payments,
      todayIso: "2026-12-07",
    }),
  );

  return {
    schoolId: "sch-1",
    schoolName: "ScholoNix Public School",
    schoolSlug: "scholonix-public",
    currency: "INR",
    currentAcademicYear: "2025 – 2026",
    reportDate: "2026-12-07",
    nextReceiptPreview: "SNX/RC/2025/01085",
    classes: ["Class V"],
    students,
    feeHeads: [],
    feeStructures: [],
    assignments,
    concessions: [],
    payments,
    studentLedgers: ledgers,
    totals: {
      grossBilledPaise: 200_000,
      concessionPaise: 0,
      netPayablePaise: 200_000,
      collectedPaise: 100_000,
      outstandingPaise: 100_000,
      overduePaise: 0,
      advanceBalancePaise: 0,
      collectionRatePct: 50,
    },
    dailySummary: computeDailyCollectionSummary({ payments, reportDate: "2026-12-07" }),
    classReport: computeClassFeeReport(ledgers),
  };
}

describe("FeeCollectionPanel", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("renders 5 KPIs, fee checklist, collection submission, history, and dark mode tokens", () => {
    const onPostAction = vi.fn().mockResolvedValue({});
    const { container } = render(
      <FeeCollectionPanel
        workspace={buildSnapshot()}
        canWrite
        busy={false}
        onPostAction={onPostAction}
      />,
    );

    expect(screen.getByText("Total Students")).toBeTruthy();
    expect(screen.getByText("Fees Collected")).toBeTruthy();
    expect(screen.getByText("Amount Collected")).toBeTruthy();
    expect(screen.getByText("Outstanding Dues")).toBeTruthy();
    expect(screen.getByText("Advance Payments")).toBeTruthy();
    expect(screen.getByText("Fee Collection History")).toBeTruthy();
    expect(screen.getByText("SNX/RC/2025/01084")).toBeTruthy();
    expect(container.innerHTML).toContain("dark:bg-[#0F172A]");

    fireEvent.click(screen.getByRole("button", { name: /Collect Payment & Generate Receipt/i }));
    expect(onPostAction).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "RECORD_COUNTER_PAYMENT",
        studentId: "stu-1",
        paymentType: "FULL",
        amountPaise: 100_000,
        paymentMode: "UPI",
      }),
      expect.any(String),
    );

    fireEvent.click(screen.getByRole("button", { name: "Reverse SNX/RC/2025/01084" }));
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("enforces read-only UI when canWrite is false while keeping receipt PDF accessible", () => {
    const onPostAction = vi.fn().mockResolvedValue({});
    render(
      <FeeCollectionPanel
        workspace={buildSnapshot()}
        canWrite={false}
        busy={false}
        onPostAction={onPostAction}
      />,
    );

    expect(screen.getByText("Read-Only Role")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Collect Payment & Generate Receipt/i })).toBeNull();
    expect(screen.queryByRole("button", { name: "Reverse SNX/RC/2025/01084" })).toBeNull();
    expect(screen.getByRole("link", { name: "Download PDF SNX/RC/2025/01084" })).toBeTruthy();
  });
});
