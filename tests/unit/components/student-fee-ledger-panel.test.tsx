// @vitest-environment jsdom
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { computeClassFeeReport, computeDailyCollectionSummary } from "@/modules/fees/calculator";
import { StudentFeeLedgerPanel } from "@/modules/fees/components/student-fee-ledger-panel";
import type { FeesWorkspaceSnapshot } from "@/modules/fees/types";

function buildSnapshot(): FeesWorkspaceSnapshot {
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
      receiptNumber: "RC/25040084",
      idempotencyKey: "k-1",
      feeHeadLabel: "Tuition Fee",
      paymentType: "FULL" as const,
      amountPaise: 150_000,
      paymentDate: "2025-04-05",
      paymentMode: "UPI" as const,
      referenceNo: "UTR888",
      remarks: null,
      isReversed: false,
      reversedReason: null,
      reversedAt: null,
      recordedByName: "Admin",
      createdAt: "2025-04-05T10:00:00.000Z",
    },
  ];

  return {
    schoolId: "sch-1",
    schoolName: "ScholoNix Public School",
    schoolSlug: "scholonix-public",
    currency: "INR",
    currentAcademicYear: "2025 – 2026",
    reportDate: "2026-12-07",
    nextReceiptPreview: "SNX/RC/2025/01085",
    classes: ["Class V"],
    students: [
      {
        id: "stu-1",
        studentName: "Aarav Sharma",
        admissionNumber: "SNX250184",
        className: "Class V",
        sectionName: "A",
        academicYear: "2025 – 2026",
      },
    ],
    feeHeads: [],
    feeStructures: [
      {
        id: "str-1",
        schoolId: "sch-1",
        name: "Regular Fees – Primary",
        className: "Class V",
        academicYear: "2025 – 2026",
        frequency: "MONTHLY",
        lines: [],
        totalAmountPaise: 200_000,
        isActive: true,
        createdByName: "Admin",
        createdAt: "2025-04-01T00:00:00.000Z",
        updatedAt: "2025-04-01T00:00:00.000Z",
      },
    ],
    assignments: [
      {
        id: "asg-1",
        schoolId: "sch-1",
        studentId: "stu-1",
        academicYear: "2025 – 2026",
        feeHeadId: "fh-1",
        feeHeadName: "Tuition Fee",
        category: "TUITION",
        sourceStructureId: "str-1",
        amountPaise: 200_000,
        dueDate: "2025-04-10",
        assignedByName: "Admin",
        assignedAt: "2025-04-01T00:00:00.000Z",
      },
    ],
    concessions: [
      {
        id: "conc-1",
        schoolId: "sch-1",
        studentId: "stu-1",
        academicYear: "2025 – 2026",
        concessionType: "FLAT_PAISE",
        inputValue: 50_000,
        amountPaise: 50_000,
        reason: "Merit Scholarship",
        appliedByName: "Admin",
        appliedAt: "2025-04-06T00:00:00.000Z",
      },
    ],
    payments,
    studentLedgers: [
      {
        studentId: "stu-1",
        studentName: "Aarav Sharma",
        admissionNumber: "SNX250184",
        className: "Class V",
        sectionName: "A",
        academicYear: "2025 – 2026",
        grossFeePaise: 200_000,
        concessionPaise: 50_000,
        netPayablePaise: 150_000,
        paidPaise: 150_000,
        outstandingPaise: 0,
        overduePaise: 0,
        advanceBalancePaise: 0,
        nextDueDate: "2025-04-10",
        status: "PAID",
        assignmentsCount: 1,
        lastPaymentDate: "2025-04-05",
      },
    ],
    totals: {
      grossBilledPaise: 200_000,
      concessionPaise: 50_000,
      netPayablePaise: 150_000,
      collectedPaise: 150_000,
      outstandingPaise: 0,
      overduePaise: 0,
      advanceBalancePaise: 0,
      collectionRatePct: 100,
    },
    dailySummary: computeDailyCollectionSummary({ payments, reportDate: "2026-12-07" }),
    classReport: computeClassFeeReport([]),
  };
}

describe("StudentFeeLedgerPanel", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("renders student profile, 5 KPIs, 6 sub-tabs, ledger history, right sidebar, and dark mode tokens", () => {
    const onPostAction = vi.fn().mockResolvedValue({});
    const onSelectTab = vi.fn();
    const { container } = render(
      <StudentFeeLedgerPanel
        workspace={buildSnapshot()}
        canWrite
        busy={false}
        onPostAction={onPostAction}
        onSelectTab={onSelectTab}
      />,
    );

    expect(screen.getByText("Aarav Sharma")).toBeTruthy();
    expect(screen.getByText("Total Fee Demand")).toBeTruthy();
    expect(screen.getByText("Total Paid")).toBeTruthy();
    expect(screen.getByText("Total Concession")).toBeTruthy();
    expect(screen.getByText("Total Refund")).toBeTruthy();
    expect(screen.getByText("Outstanding Balance")).toBeTruthy();

    expect(screen.getByRole("tab", { name: /^Ledger$/i })).toBeTruthy();
    expect(screen.getByRole("tab", { name: /Fee Demand/i })).toBeTruthy();
    expect(screen.getByRole("tab", { name: /Payments/i })).toBeTruthy();
    expect(screen.getByRole("tab", { name: /Concessions/i })).toBeTruthy();
    expect(screen.getByRole("tab", { name: /Refunds/i })).toBeTruthy();
    expect(screen.getByRole("tab", { name: /Summary/i })).toBeTruthy();

    expect(screen.getByText("Fee Ledger (Transaction History)")).toBeTruthy();
    expect(screen.getByText("Fee Structure Details")).toBeTruthy();
    expect(screen.getByText("Regular Fees – Primary")).toBeTruthy();
    expect(screen.getByText("Fee Head Summary")).toBeTruthy();
    expect(screen.getByText("RC/25040084")).toBeTruthy();
    expect(container.innerHTML).toContain("dark:bg-[#0F172A]");
  });

  it("supports quick concession and refund actions when canWrite is true", () => {
    const onPostAction = vi.fn().mockResolvedValue({});
    render(
      <StudentFeeLedgerPanel
        workspace={buildSnapshot()}
        canWrite
        busy={false}
        onPostAction={onPostAction}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /Apply Concession/i }));
    fireEvent.change(screen.getByLabelText(/Reason/i), { target: { value: "Sibling Discount" } });
    fireEvent.click(screen.getByRole("button", { name: /Confirm Concession/i }));
    expect(onPostAction).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "APPLY_CONCESSION",
        studentId: "stu-1",
        reason: "Sibling Discount",
      }),
      expect.stringContaining("Aarav Sharma"),
    );

    fireEvent.click(screen.getByRole("button", { name: /Issue Refund/i }));
    fireEvent.change(screen.getByLabelText(/Refund Reason/i), { target: { value: "Duplicate payment" } });
    fireEvent.click(screen.getByRole("button", { name: /Confirm Refund/i }));
    expect(onPostAction).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "REVERSE_PAYMENT",
        paymentId: "pay-1",
        reason: "Duplicate payment",
      }),
      expect.stringContaining("refund"),
    );
  });

  it("enforces read-only mode when canWrite is false", () => {
    const onPostAction = vi.fn().mockResolvedValue({});
    render(
      <StudentFeeLedgerPanel
        workspace={buildSnapshot()}
        canWrite={false}
        busy={false}
        onPostAction={onPostAction}
      />,
    );

    expect(screen.queryByRole("button", { name: /Collect Payment/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /Apply Concession/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /Issue Refund/i })).toBeNull();
    expect(screen.getByRole("link", { name: /Download Statement/i })).toBeTruthy();
  });
});
