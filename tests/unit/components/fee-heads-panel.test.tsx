// @vitest-environment jsdom
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { computeClassFeeReport, computeDailyCollectionSummary } from "@/modules/fees/calculator";
import { FeeHeadsPanel } from "@/modules/fees/components/fee-heads-panel";
import type { FeesWorkspaceSnapshot } from "@/modules/fees/types";

function buildSnapshot(): FeesWorkspaceSnapshot {
  return {
    schoolId: "sch-1",
    schoolName: "ScholoNix Public School",
    schoolSlug: "scholonix-public",
    currency: "INR",
    currentAcademicYear: "2025 – 2026",
    reportDate: "2026-12-07",
    nextReceiptPreview: "FEE-000001",
    classes: ["Class V"],
    students: [],
    feeHeads: [
      {
        id: "head-1",
        schoolId: "sch-1",
        code: "TUI",
        name: "Tuition Fee",
        category: "TUITION",
        frequency: "MONTHLY",
        defaultAmountPaise: 300_000,
        description: null,
        isActive: true,
        createdAt: "2026-04-01T10:00:00.000Z",
      },
      {
        id: "head-2",
        schoolId: "sch-1",
        code: "CAUT",
        name: "Caution Deposit",
        category: "MISCELLANEOUS",
        frequency: "ONE_TIME",
        defaultAmountPaise: 500_000,
        description: null,
        isActive: false,
        createdAt: "2026-04-01T10:00:00.000Z",
      },
    ],
    feeStructures: [
      {
        id: "struct-1",
        schoolId: "sch-1",
        name: "Class V Plan",
        academicYear: "2025 – 2026",
        className: "Class V",
        lines: [
          {
            id: "line-1",
            feeHeadId: "head-1",
            feeHeadName: "Tuition Fee",
            category: "TUITION",
            amountPaise: 300_000,
            dueDate: "2026-05-01",
          },
        ],
        totalAmountPaise: 300_000,
        createdByName: "Admin",
        createdAt: "2026-04-01T10:00:00.000Z",
        updatedAt: "2026-04-01T10:00:00.000Z",
      },
    ],
    assignments: [],
    concessions: [],
    payments: [],
    studentLedgers: [],
    totals: {
      grossBilledPaise: 245_000_000,
      concessionPaise: 0,
      netPayablePaise: 245_000_000,
      collectedPaise: 0,
      outstandingPaise: 245_000_000,
      overduePaise: 0,
      advanceBalancePaise: 0,
      collectionRatePct: 0,
    },
    dailySummary: computeDailyCollectionSummary({ payments: [], reportDate: "2026-12-07" }),
    classReport: computeClassFeeReport([]),
  };
}

describe("FeeHeadsPanel", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("renders KPIs, fee heads table, search/filter, status toggle, duplicate, delete, and add modal", () => {
    const onPostAction = vi.fn().mockResolvedValue({});
    const { container } = render(
      <FeeHeadsPanel
        workspace={buildSnapshot()}
        canWrite
        busy={false}
        onPostAction={onPostAction}
      />,
    );

    expect(screen.getByText("Total Fee Heads")).toBeTruthy();
    expect(screen.getByText("Active Heads")).toBeTruthy();
    expect(screen.getByText("Inactive Heads")).toBeTruthy();
    expect(screen.getByText("Linked Categories")).toBeTruthy();
    expect(screen.getByText("Recurring Heads")).toBeTruthy();
    expect(screen.getByText("Total Fee Demand")).toBeTruthy();
    expect(screen.getByText("Tuition Fee")).toBeTruthy();
    expect(screen.getByText("Caution Deposit")).toBeTruthy();
    expect(container.innerHTML).toContain("dark:bg-[#0F172A]");

    // Search filters rows
    fireEvent.change(screen.getByLabelText("Search fee head by name"), {
      target: { value: "Tuition" },
    });
    expect(screen.queryByText("Caution Deposit")).toBeNull();
    fireEvent.change(screen.getByLabelText("Search fee head by name"), {
      target: { value: "" },
    });

    // Toggle active status
    fireEvent.click(screen.getByRole("switch", { name: /Toggle active status for Tuition Fee/i }));
    expect(onPostAction).toHaveBeenCalledWith(
      { action: "UPDATE_FEE_HEAD", headId: "head-1", isActive: false },
      expect.any(String),
    );

    // Delete Caution Deposit
    fireEvent.click(screen.getByRole("button", { name: "Delete Caution Deposit" }));
    expect(onPostAction).toHaveBeenCalledWith(
      { action: "DELETE_FEE_HEAD", headId: "head-2" },
      expect.any(String),
    );

    // Open Add Fee Head modal & verify new fields and Additional Options
    fireEvent.click(screen.getByRole("button", { name: /Add Fee Head/i }));
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByText("Additional Options")).toBeTruthy();
    expect(screen.getByLabelText(/Applicable For/i)).toBeTruthy();
    expect(screen.getByLabelText(/Billing Type/i)).toBeTruthy();
    expect(screen.getByRole("switch", { name: "Include in Fee Structure" })).toBeTruthy();
    expect(screen.getByRole("switch", { name: "Allow Partial Payment" })).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/Fee Head Name/i), {
      target: { value: "Science Lab Fee" },
    });
    fireEvent.change(screen.getByLabelText(/Default Amount/i), {
      target: { value: "2000" },
    });
    fireEvent.click(screen.getByRole("switch", { name: "Allow Partial Payment" }));
    fireEvent.click(screen.getByRole("button", { name: /Save Fee Head/i }));

    expect(onPostAction).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "CREATE_FEE_HEAD",
        name: "Science Lab Fee",
        defaultAmountPaise: 200_000,
        applicableFor: "ALL_CLASSES",
        billingType: "FIXED_AMOUNT",
        includeInStructure: true,
        isActive: true,
        allowConcession: true,
        allowPartialPayment: true,
      }),
      expect.any(String),
    );
  });
});
