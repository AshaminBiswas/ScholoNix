// @vitest-environment jsdom
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { computeClassFeeReport, computeDailyCollectionSummary } from "@/modules/fees/calculator";
import { ActivityFeePanel } from "@/modules/fees/components/activity-fee-panel";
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
    concessions: [],
    activityFees: [
      {
        id: "act-1",
        name: "Annual Sports",
        activityType: "SPORTS",
        applicableFor: "Classes I – XII",
        academicYear: "2025 – 2026",
        amountPaise: 100_000,
        dueDate: "2025-05-15",
        isActive: true,
        assignedStudentIds: ["stu-1"],
        createdAt: "2025-04-01T00:00:00.000Z",
      },
      {
        id: "act-2",
        name: "Environment Club",
        activityType: "CLUB",
        applicableFor: "Classes III – XII",
        academicYear: "2025 – 2026",
        amountPaise: 30_000,
        dueDate: "2025-06-01",
        isActive: false,
        assignedStudentIds: [],
        createdAt: "2025-04-02T00:00:00.000Z",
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
        grossFeePaise: 100_000,
        concessionPaise: 0,
        netPayablePaise: 100_000,
        paidPaise: 100_000,
        outstandingPaise: 0,
        overduePaise: 0,
        advanceBalancePaise: 0,
        nextDueDate: "2025-05-15",
        status: "PAID",
        assignmentsCount: 1,
        lastPaymentDate: "2025-04-05",
      },
    ],
    totals: {
      grossBilledPaise: 100_000,
      concessionPaise: 0,
      netPayablePaise: 100_000,
      collectedPaise: 100_000,
      outstandingPaise: 0,
      overduePaise: 0,
      advanceBalancePaise: 0,
      collectionRatePct: 100,
    },
    dailySummary: computeDailyCollectionSummary({ payments: [], reportDate: "2026-12-07" }),
    classReport: computeClassFeeReport([]),
  };
}

describe("ActivityFeePanel", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("renders 5 KPIs, sub-tabs, activity list, assigned students, activity details, and dark mode tokens", () => {
    const onPostAction = vi.fn().mockResolvedValue({});
    const { container } = render(
      <ActivityFeePanel
        workspace={buildSnapshot()}
        canWrite
        busy={false}
        onPostAction={onPostAction}
      />,
    );

    expect(screen.getByText("Total Activities")).toBeTruthy();
    expect(screen.getByText("Total Fee Demand")).toBeTruthy();
    expect(screen.getAllByText("Collected Amount").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Outstanding Amount").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Collection Rate")).toBeTruthy();

    expect(screen.getByRole("tab", { name: /Activity Fee List/i })).toBeTruthy();
    expect(screen.getByRole("tab", { name: /Assign Activity Fee/i })).toBeTruthy();
    expect(screen.getByRole("tab", { name: /Collections/i })).toBeTruthy();
    expect(screen.getByRole("tab", { name: /Participation/i })).toBeTruthy();
    expect(screen.getByRole("tab", { name: /Reports/i })).toBeTruthy();

    expect(screen.getByText("Assigned Students – Annual Sports")).toBeTruthy();
    expect(screen.getByText("Activity Details – Annual Sports")).toBeTruthy();
    expect(screen.getByText("Aarav Sharma (SNX250184)")).toBeTruthy();
    expect(container.innerHTML).toContain("dark:bg-[#0F172A]");
  });

  it("supports creating, editing, and deleting activity fees when canWrite is true", () => {
    const onPostAction = vi.fn().mockResolvedValue({});
    render(
      <ActivityFeePanel
        workspace={buildSnapshot()}
        canWrite
        busy={false}
        onPostAction={onPostAction}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /Add Activity Fee/i }));
    fireEvent.change(screen.getByLabelText(/Activity Name \*/i), { target: { value: "Science Competition" } });
    fireEvent.change(screen.getByLabelText(/Fee Amount/i), { target: { value: "200" } });
    fireEvent.click(screen.getByRole("button", { name: /^Save Activity Fee$/i }));

    expect(onPostAction).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "CREATE_ACTIVITY_FEE",
        name: "Science Competition",
        amountPaise: 20_000,
      }),
      expect.stringContaining("Science Competition"),
    );

    fireEvent.click(screen.getByRole("button", { name: "Edit Annual Sports" }));
    fireEvent.change(screen.getByLabelText(/Activity Name \*/i), { target: { value: "Annual Sports Meet" } });
    fireEvent.click(screen.getByRole("button", { name: /^Save Changes$/i }));

    expect(onPostAction).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "UPDATE_ACTIVITY_FEE",
        activityId: "act-1",
        name: "Annual Sports Meet",
      }),
      expect.stringContaining("Annual Sports Meet"),
    );

    fireEvent.click(screen.getByRole("button", { name: "Delete Environment Club" }));
    expect(onPostAction).toHaveBeenCalledWith(
      { action: "DELETE_ACTIVITY_FEE", activityId: "act-2" },
      expect.stringContaining("Environment Club"),
    );
  });

  it("enforces read-only mode when canWrite is false", () => {
    const onPostAction = vi.fn().mockResolvedValue({});
    render(
      <ActivityFeePanel
        workspace={buildSnapshot()}
        canWrite={false}
        busy={false}
        onPostAction={onPostAction}
      />,
    );

    expect(screen.queryByRole("button", { name: /Add Activity Fee/i })).toBeNull();
    expect(screen.queryByRole("tab", { name: /Assign Activity Fee/i })).toBeNull();
    expect(screen.queryByRole("button", { name: "Edit Annual Sports" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Delete Annual Sports" })).toBeNull();
    expect(screen.getByRole("button", { name: "View Annual Sports" })).toBeTruthy();
  });
});
