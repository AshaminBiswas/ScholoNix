// @vitest-environment jsdom
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { computeClassFeeReport, computeDailyCollectionSummary } from "@/modules/fees/calculator";
import { FeeCategoriesPanel } from "@/modules/fees/components/fee-categories-panel";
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
    feeCategories: [
      {
        id: "cat-1",
        name: "Academic",
        code: "TUITION",
        description: "Regular academic fees",
        isActive: true,
        sortOrder: 1,
        createdAt: "2026-04-01T10:00:00.000Z",
      },
      {
        id: "cat-2",
        name: "Transport",
        code: "TRANSPORT",
        description: "Transport and conveyance fees",
        isActive: false,
        sortOrder: 2,
        createdAt: "2026-04-01T10:00:00.000Z",
      },
    ],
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
    ],
    feeStructures: [],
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

describe("FeeCategoriesPanel", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("renders KPIs, category rows, search/filter, CRUD modal/actions for write roles", () => {
    const onPostAction = vi.fn().mockResolvedValue({});
    const { container } = render(
      <FeeCategoriesPanel
        workspace={buildSnapshot()}
        canWrite
        busy={false}
        onPostAction={onPostAction}
      />,
    );

    expect(screen.getByText("Total Categories")).toBeTruthy();
    expect(screen.getByText("Active Categories")).toBeTruthy();
    expect(screen.getByText("Inactive Categories")).toBeTruthy();
    expect(screen.getAllByText("Total Fee Heads").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Linked Fee Heads")).toBeTruthy();
    expect(screen.getByText("Total Fee Demand")).toBeTruthy();
    expect(screen.getByText("Academic")).toBeTruthy();
    expect(screen.getByText("Transport")).toBeTruthy();
    expect(container.innerHTML).toContain("dark:bg-[#0F172A]");

    // Search
    fireEvent.change(screen.getByLabelText("Search category by name"), {
      target: { value: "Academic" },
    });
    expect(screen.queryByText("Transport")).toBeNull();
    fireEvent.change(screen.getByLabelText("Search category by name"), {
      target: { value: "" },
    });

    // Delete
    fireEvent.click(screen.getByRole("button", { name: "Delete Transport" }));
    expect(onPostAction).toHaveBeenCalledWith(
      { action: "DELETE_FEE_CATEGORY", categoryId: "cat-2" },
      expect.any(String),
    );

    // Open Add modal & verify Category Settings, Display Order, and optional code submission
    fireEvent.click(screen.getByRole("button", { name: /Add Category/i }));
    const dialog = screen.getByRole("dialog");
    expect(dialog).toBeTruthy();
    expect(screen.getByText("Category Settings")).toBeTruthy();
    expect(screen.getByLabelText("Display Order")).toBeTruthy();
    expect(screen.getByRole("switch", { name: "Category Active Status" })).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/Category Name/i), {
      target: { value: "Examination" },
    });
    fireEvent.change(screen.getByLabelText("Display Order"), {
      target: { value: "4" },
    });
    fireEvent.click(dialog.querySelector('button[type="submit"]')!);

    expect(onPostAction).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "CREATE_FEE_CATEGORY",
        name: "Examination",
        isActive: true,
        sortOrder: 4,
      }),
      expect.any(String),
    );
  });

  it("enforces read-only UI when canWrite is false", () => {
    const onPostAction = vi.fn().mockResolvedValue({});
    render(
      <FeeCategoriesPanel
        workspace={buildSnapshot()}
        canWrite={false}
        busy={false}
        onPostAction={onPostAction}
      />,
    );

    expect(screen.getByText("Read-Only Role")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Add Category/i })).toBeNull();
    expect(screen.queryByRole("button", { name: "Edit Academic" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Delete Academic" })).toBeNull();
  });
});
