// @vitest-environment jsdom
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { computeClassFeeReport, computeDailyCollectionSummary } from "@/modules/fees/calculator";
import { FeeConcessionsPanel } from "@/modules/fees/components/fee-concessions-panel";
import type { FeesWorkspaceSnapshot } from "@/modules/fees/types";

function buildSnapshot(): FeesWorkspaceSnapshot {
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
    feeStructures: [],
    assignments: [],
    concessionRules: [
      {
        id: "rule-1",
        name: "Merit Scholarship",
        concessionCategory: "SCHOLARSHIP",
        valueType: "PERCENTAGE",
        value: 50,
        applicableFor: "Selected Students",
        validFrom: "2025-04-01",
        validTo: "2026-03-31",
        isActive: true,
        createdAt: "2025-04-01T00:00:00.000Z",
      },
      {
        id: "rule-2",
        name: "Sports Excellence",
        concessionCategory: "SCHOLARSHIP",
        valueType: "PERCENTAGE",
        value: 30,
        applicableFor: "Sports Achievers",
        validFrom: "2025-04-01",
        validTo: "2026-03-31",
        isActive: false,
        createdAt: "2025-04-01T00:00:00.000Z",
      },
    ],
    concessions: [
      {
        id: "conc-1",
        schoolId: "sch-1",
        studentId: "stu-1",
        academicYear: "2025 – 2026",
        concessionType: "PERCENTAGE",
        inputValue: 50,
        amountPaise: 100_000,
        reason: "Merit Scholarship",
        appliedByName: "School Admin",
        appliedAt: "2025-04-04T09:00:00.000Z",
      },
    ],
    payments: [],
    studentLedgers: [
      {
        studentId: "stu-1",
        studentName: "Aarav Sharma",
        admissionNumber: "SNX250184",
        className: "Class V",
        sectionName: "A",
        academicYear: "2025 – 2026",
        grossFeePaise: 200_000,
        concessionPaise: 100_000,
        netPayablePaise: 100_000,
        paidPaise: 0,
        outstandingPaise: 100_000,
        overduePaise: 0,
        advanceBalancePaise: 0,
        nextDueDate: "2026-12-30",
        status: "PENDING",
        assignmentsCount: 1,
        lastPaymentDate: null,
      },
    ],
    totals: {
      grossBilledPaise: 200_000,
      concessionPaise: 100_000,
      netPayablePaise: 100_000,
      collectedPaise: 0,
      outstandingPaise: 100_000,
      overduePaise: 0,
      advanceBalancePaise: 0,
      collectionRatePct: 0,
    },
    dailySummary: computeDailyCollectionSummary({ payments: [], reportDate: "2026-12-07" }),
    classReport: computeClassFeeReport([]),
  };
}

describe("FeeConcessionsPanel", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("renders 5 KPIs, 5 sub-tabs, concession rules, recent applications, and dark mode tokens", () => {
    const onPostAction = vi.fn().mockResolvedValue({});
    const { container } = render(
      <FeeConcessionsPanel
        workspace={buildSnapshot()}
        canWrite
        busy={false}
        onPostAction={onPostAction}
      />,
    );

    expect(screen.getByText("Students with Concession")).toBeTruthy();
    expect(screen.getByText("Total Concession Amount")).toBeTruthy();
    expect(screen.getByText("Total Fee Demand")).toBeTruthy();
    expect(screen.getByText("Concession Rate")).toBeTruthy();
    expect(screen.getByText("Active Concession Rules")).toBeTruthy();

    expect(screen.getByRole("tab", { name: /Concession Rules/i })).toBeTruthy();
    expect(screen.getByRole("tab", { name: /Student Concessions/i })).toBeTruthy();
    expect(screen.getByRole("tab", { name: /Applications/i })).toBeTruthy();
    expect(screen.getByRole("tab", { name: /Approval Requests/i })).toBeTruthy();
    expect(screen.getByRole("tab", { name: /History/i })).toBeTruthy();

    expect(screen.getByText("Recent Concession Applications")).toBeTruthy();
    expect(screen.getByText("Aarav Sharma (SNX250184)")).toBeTruthy();
    expect(container.innerHTML).toContain("dark:bg-[#0F172A]");
  });

  it("supports creating, editing, and deleting concession rules when canWrite is true", () => {
    const onPostAction = vi.fn().mockResolvedValue({});
    render(
      <FeeConcessionsPanel
        workspace={buildSnapshot()}
        canWrite
        busy={false}
        onPostAction={onPostAction}
      />,
    );

    // Create rule
    fireEvent.click(screen.getByRole("button", { name: /Add Concession Rule/i }));
    fireEvent.change(screen.getByLabelText(/Rule Name/i), { target: { value: "Sibling Discount" } });
    fireEvent.change(screen.getByLabelText(/Value \*/i), { target: { value: "10" } });
    fireEvent.click(screen.getByRole("button", { name: /^Save Rule$/i }));

    expect(onPostAction).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "CREATE_CONCESSION_RULE",
        name: "Sibling Discount",
        value: 10,
      }),
      expect.stringContaining("Sibling Discount"),
    );

    // Edit rule
    fireEvent.click(screen.getByRole("button", { name: "Edit Merit Scholarship" }));
    fireEvent.change(screen.getByLabelText(/Rule Name/i), { target: { value: "Merit Scholarship Plus" } });
    fireEvent.click(screen.getByRole("button", { name: /^Save Changes$/i }));

    expect(onPostAction).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "UPDATE_CONCESSION_RULE",
        ruleId: "rule-1",
        name: "Merit Scholarship Plus",
      }),
      expect.stringContaining("Merit Scholarship Plus"),
    );

    // Delete rule
    fireEvent.click(screen.getByRole("button", { name: "Delete Sports Excellence" }));
    expect(onPostAction).toHaveBeenCalledWith(
      { action: "DELETE_CONCESSION_RULE", ruleId: "rule-2" },
      expect.stringContaining("Sports Excellence"),
    );
  });

  it("enforces read-only mode when canWrite is false", () => {
    const onPostAction = vi.fn().mockResolvedValue({});
    render(
      <FeeConcessionsPanel
        workspace={buildSnapshot()}
        canWrite={false}
        busy={false}
        onPostAction={onPostAction}
      />,
    );

    expect(screen.queryByRole("button", { name: /Add Concession Rule/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /Apply Student Concession/i })).toBeNull();
    expect(screen.queryByRole("button", { name: "Edit Merit Scholarship" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Delete Merit Scholarship" })).toBeNull();
    expect(screen.getByRole("button", { name: "View Merit Scholarship" })).toBeTruthy();
  });
});
