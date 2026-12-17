// @vitest-environment jsdom
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { computeClassFeeReport, computeDailyCollectionSummary } from "@/modules/fees/calculator";
import { FeeStructuresPanel } from "@/modules/fees/components/fee-structures-panel";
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
    classes: ["Class I", "Class V"],
    students: [],
    feeHeads: [
      {
        id: "head-1",
        schoolId: "sch-1",
        code: "TUI",
        name: "Tuition Fee",
        category: "TUITION",
        frequency: "MONTHLY",
        defaultAmountPaise: 250_000,
        description: null,
        isActive: true,
        createdAt: "2026-04-01T10:00:00.000Z",
      },
    ],
    feeStructures: [
      {
        id: "struct-1",
        schoolId: "sch-1",
        name: "Class I – V (Regular)",
        academicYear: "2025 – 2026",
        className: "Class I",
        frequency: "MONTHLY",
        isActive: true,
        lines: [
          {
            id: "line-1",
            feeHeadId: "head-1",
            feeHeadName: "Tuition Fee",
            category: "TUITION",
            amountPaise: 250_000,
            dueDate: "2026-12-10",
          },
        ],
        totalAmountPaise: 250_000,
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

describe("FeeStructuresPanel", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("renders KPIs, structure rows, view modal, and CRUD actions for write roles", () => {
    const onPostAction = vi.fn().mockResolvedValue({});
    const { container } = render(
      <FeeStructuresPanel
        workspace={buildSnapshot()}
        canWrite
        busy={false}
        onPostAction={onPostAction}
      />,
    );

    expect(screen.getByText("Total Structures")).toBeTruthy();
    expect(screen.getByText("Active Structures")).toBeTruthy();
    expect(screen.getByText("Inactive Structures")).toBeTruthy();
    expect(screen.getByText("Classes Mapped")).toBeTruthy();
    expect(screen.getByText("Fee Frequencies")).toBeTruthy();
    expect(screen.getByText("Total Fee Demand")).toBeTruthy();
    expect(screen.getByText("Class I – V (Regular)")).toBeTruthy();
    expect(container.innerHTML).toContain("dark:bg-[#0F172A]");

    // View breakdown modal
    fireEvent.click(screen.getByRole("button", { name: "View Class I – V (Regular)" }));
    expect(screen.getByText("Total Structure Amount")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Close structure preview" }));

    // Delete
    fireEvent.click(screen.getByRole("button", { name: "Delete Class I – V (Regular)" }));
    expect(onPostAction).toHaveBeenCalledWith(
      { action: "DELETE_FEE_STRUCTURE", structureId: "struct-1" },
      expect.any(String),
    );

    // Open Add Fee Structure modal & verify 4 sections + Additional Options
    fireEvent.click(screen.getByRole("button", { name: /Add Fee Structure/i }));
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByText("Basic Details")).toBeTruthy();
    expect(screen.getByText("Class & Frequency")).toBeTruthy();
    expect(screen.getByText("Fee Heads & Amounts")).toBeTruthy();
    expect(screen.getByText("Additional Options")).toBeTruthy();
    expect(screen.getByText("Total Fee Amount")).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/Structure Name/i), {
      target: { value: "Class VI – VIII (Regular)" },
    });
    fireEvent.click(screen.getByRole("switch", { name: "Enable Installments" }));
    fireEvent.click(screen.getByRole("button", { name: /Save Fee Structure/i }));

    expect(onPostAction).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "CREATE_FEE_STRUCTURE",
        name: "Class VI – VIII (Regular)",
        allowPartialPayment: true,
        allowConcession: true,
        enableInstallments: true,
      }),
      expect.any(String),
    );
  });

  it("enforces read-only UI when canWrite is false while keeping View available", () => {
    const onPostAction = vi.fn().mockResolvedValue({});
    render(
      <FeeStructuresPanel
        workspace={buildSnapshot()}
        canWrite={false}
        busy={false}
        onPostAction={onPostAction}
      />,
    );

    expect(screen.getByText("Read-Only Role")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Add Fee Structure/i })).toBeNull();
    expect(screen.queryByRole("button", { name: "Edit Class I – V (Regular)" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Delete Class I – V (Regular)" })).toBeNull();
    expect(screen.getByRole("button", { name: "View Class I – V (Regular)" })).toBeTruthy();
  });

  it("supports Save & Assign Fees in modal and quick Assign from structure list row", async () => {
    const onPostAction = vi.fn().mockResolvedValue({ structureId: "struct-new-1" });
    render(
      <FeeStructuresPanel
        workspace={buildSnapshot()}
        canWrite
        busy={false}
        onPostAction={onPostAction}
      />,
    );

    // 1. Create modal has both Save Fee Structure & Save & Assign Fees
    fireEvent.click(screen.getByRole("button", { name: /Add Fee Structure/i }));
    fireEvent.change(screen.getByLabelText(/Structure Name/i), {
      target: { value: "Class I Tuition Plan" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Save & Assign Fees/i }));

    await vi.waitFor(() => {
      expect(onPostAction).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({
          action: "CREATE_FEE_STRUCTURE",
          name: "Class I Tuition Plan",
          className: "Class I",
        }),
        expect.any(String),
      );
      expect(onPostAction).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({
          action: "ASSIGN_CLASS_FEE_STRUCTURE",
          structureId: "struct-new-1",
          className: "Class I",
        }),
        expect.any(String),
      );
    });

    // 2. Quick Assign button in row opens Assign modal and assigns structure
    onPostAction.mockClear();
    fireEvent.click(screen.getByRole("button", { name: "Assign Class I – V (Regular)" }));
    expect(screen.getByText("Assign Class Fee Structure")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Assign Fees/i }));

    expect(onPostAction).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "ASSIGN_CLASS_FEE_STRUCTURE",
        structureId: "struct-1",
        className: "Class I",
      }),
      expect.any(String),
    );
  });
});
