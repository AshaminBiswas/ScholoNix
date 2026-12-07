// @vitest-environment jsdom
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { computeClassFeeReport, computeDailyCollectionSummary } from "@/modules/fees/calculator";
import { FeeAssignmentsPanel } from "@/modules/fees/components/fee-assignments-panel";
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
    students: [
      {
        id: "stu-1",
        studentName: "Aarav Sharma",
        admissionNumber: "SNX-1001",
        className: "Class I",
        sectionName: "A",
        academicYear: "2025 – 2026",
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
    assignments: [
      {
        id: "asg-1",
        schoolId: "sch-1",
        studentId: "stu-1",
        academicYear: "2025 – 2026",
        feeHeadId: "head-1",
        feeHeadName: "Tuition Fee",
        category: "TUITION",
        sourceStructureId: "struct-1",
        amountPaise: 250_000,
        dueDate: "2026-12-10",
        assignedByName: "Admin",
        assignedAt: "2026-12-01T10:00:00.000Z",
      },
    ],
    concessions: [],
    payments: [],
    studentLedgers: [],
    totals: {
      grossBilledPaise: 250_000,
      concessionPaise: 0,
      netPayablePaise: 250_000,
      collectedPaise: 0,
      outstandingPaise: 250_000,
      overduePaise: 0,
      advanceBalancePaise: 0,
      collectionRatePct: 0,
    },
    dailySummary: computeDailyCollectionSummary({ payments: [], reportDate: "2026-12-07" }),
    classReport: computeClassFeeReport([]),
  };
}

describe("FeeAssignmentsPanel", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("renders 5 KPIs, assignments list, view modal, and CRUD actions for write roles", () => {
    const onPostAction = vi.fn().mockResolvedValue({});
    const { container } = render(
      <FeeAssignmentsPanel
        workspace={buildSnapshot()}
        canWrite
        busy={false}
        onPostAction={onPostAction}
      />,
    );

    expect(screen.getByText("Total Assignments")).toBeTruthy();
    expect(screen.getByText("Active Assignments")).toBeTruthy();
    expect(screen.getByText("Pending Assignments")).toBeTruthy();
    expect(screen.getByText("Expired Assignments")).toBeTruthy();
    expect(screen.getByText("Students Assigned")).toBeTruthy();
    expect(screen.getAllByText("Class I – V (Regular)").length).toBeGreaterThanOrEqual(1);
    expect(container.innerHTML).toContain("dark:bg-[#0F172A]");

    // View breakdown modal
    fireEvent.click(screen.getByRole("button", { name: "View Class I – V (Regular)" }));
    expect(screen.getByText(/Aarav Sharma/i)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Close assignment preview" }));

    // Delete
    fireEvent.click(screen.getByRole("button", { name: "Delete Class I – V (Regular)" }));
    expect(onPostAction).toHaveBeenCalledWith(
      { action: "DELETE_FEE_ASSIGNMENT", assignmentIds: ["asg-1"] },
      expect.any(String),
    );

    // Open Add Assignment 2-column modal & verify 4 sections + Assignment Summary
    fireEvent.click(screen.getByRole("button", { name: /Add Assignment/i }));
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByText("Assignment Details")).toBeTruthy();
    expect(screen.getByText("Select Structure & Classes")).toBeTruthy();
    expect(screen.getByText("Fee Schedule")).toBeTruthy();
    expect(screen.getByText("Additional Options")).toBeTruthy();
    expect(screen.getByText("Assignment Summary")).toBeTruthy();
    expect(screen.getByText("Total Fee Amount")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Assign Fees/i }));
    expect(onPostAction).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "ASSIGN_CLASS_FEE_STRUCTURE",
        structureId: "struct-1",
        classNames: ["Class I"],
        replaceExisting: true,
        generateDues: true,
      }),
      expect.any(String),
    );
  });

  it("enforces read-only UI when canWrite is false while keeping View available", () => {
    const onPostAction = vi.fn().mockResolvedValue({});
    render(
      <FeeAssignmentsPanel
        workspace={buildSnapshot()}
        canWrite={false}
        busy={false}
        onPostAction={onPostAction}
      />,
    );

    expect(screen.getByText("Read-Only Role")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Add Assignment/i })).toBeNull();
    expect(screen.queryByRole("button", { name: "Edit Class I – V (Regular)" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Delete Class I – V (Regular)" })).toBeNull();
    expect(screen.getByRole("button", { name: "View Class I – V (Regular)" })).toBeTruthy();
  });
});
