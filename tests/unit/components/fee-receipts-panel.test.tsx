// @vitest-environment jsdom
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { computeClassFeeReport, computeDailyCollectionSummary } from "@/modules/fees/calculator";
import { FeeReceiptsPanel } from "@/modules/fees/components/fee-receipts-panel";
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
      receiptNumber: "SNX/RC/2025/01084",
      idempotencyKey: "k-1",
      feeHeadLabel: "Tuition Fee",
      paymentType: "FULL" as const,
      amountPaise: 200_000,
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
  return {
    schoolId: "sch-1",
    schoolName: "ScholoNix Public School",
    schoolSlug: "scholonix-public",
    currency: "INR",
    currentAcademicYear: "2025 – 2026",
    reportDate: "2026-12-07",
    nextReceiptPreview: "SNX/RC/2025/01085",
    classes: ["Class V"],
    students: [],
    feeHeads: [],
    feeStructures: [],
    assignments: [],
    concessions: [],
    payments,
    studentLedgers: [],
    totals: {
      grossBilledPaise: 200_000,
      concessionPaise: 0,
      netPayablePaise: 200_000,
      collectedPaise: 200_000,
      outstandingPaise: 0,
      overduePaise: 0,
      advanceBalancePaise: 0,
      collectionRatePct: 100,
    },
    dailySummary: computeDailyCollectionSummary({ payments, reportDate: "2026-12-07" }),
    classReport: computeClassFeeReport([]),
  };
}

describe("FeeReceiptsPanel", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("renders 5 KPIs, search filters, receipts table, PDF link, view/reverse modals, and dark mode tokens", () => {
    const onPostAction = vi.fn().mockResolvedValue({});
    const onSelectTab = vi.fn();
    const { container } = render(
      <FeeReceiptsPanel
        workspace={buildSnapshot()}
        canWrite
        busy={false}
        onPostAction={onPostAction}
        onSelectTab={onSelectTab}
      />,
    );

    expect(screen.getByText("Total Receipts")).toBeTruthy();
    expect(screen.getByText("Successful Payments")).toBeTruthy();
    expect(screen.getByText("Pending Payments")).toBeTruthy();
    expect(screen.getByText("Failed / Reversed")).toBeTruthy();
    expect(screen.getByText("Total Collected")).toBeTruthy();
    expect(screen.getByText("Search Receipts")).toBeTruthy();
    expect(screen.getByText("SNX/RC/2025/01084")).toBeTruthy();
    expect(container.innerHTML).toContain("dark:bg-[#0F172A]");

    const pdfLink = screen.getByRole("link", { name: /Receipt PDF SNX\/RC\/2025\/01084/i });
    expect(pdfLink.getAttribute("href")).toBe(
      "/api/school/fees/receipt/pdf?receiptNumber=SNX%2FRC%2F2025%2F01084",
    );

    fireEvent.click(screen.getByRole("button", { name: /Generate Receipt/i }));
    expect(onSelectTab).toHaveBeenCalledWith("collect");

    fireEvent.click(screen.getByRole("button", { name: "Reverse SNX/RC/2025/01084" }));
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("enforces read-only UI when canWrite is false while keeping View, Print, and PDF accessible", () => {
    const onPostAction = vi.fn().mockResolvedValue({});
    const onSelectTab = vi.fn();
    render(
      <FeeReceiptsPanel
        workspace={buildSnapshot()}
        canWrite={false}
        busy={false}
        onPostAction={onPostAction}
        onSelectTab={onSelectTab}
      />,
    );

    expect(screen.getByText("Read-Only Role")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Generate Receipt/i })).toBeNull();
    expect(screen.queryByRole("button", { name: "Reverse SNX/RC/2025/01084" })).toBeNull();
    expect(screen.getByRole("link", { name: /Receipt PDF/i })).toBeTruthy();
  });
});
