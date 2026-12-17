// @vitest-environment jsdom
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { computeStudentFeeLedgerSummary } from "@/modules/fees/calculator";
import { FeesManagementWorkspace } from "@/modules/fees/components/fees-management-workspace";
import { FeeDuesPanel } from "@/modules/fees/components/fee-dues-panel";
import type { FeesWorkspaceSnapshot } from "@/modules/fees/types";

function buildMultiStudentSnapshot(emptySetup = false): FeesWorkspaceSnapshot {
  const students = [
    {
      id: "stu-1",
      studentName: "Aarav Patel",
      admissionNumber: "ADM-101",
      className: "Class V",
      sectionName: "A",
      academicYear: "2026 – 2027",
    },
    {
      id: "stu-2",
      studentName: "Diya Nair",
      admissionNumber: "ADM-102",
      className: "Class VI",
      sectionName: "B",
      academicYear: "2026 – 2027",
    },
  ];

  const assignments = emptySetup
    ? []
    : [
        {
          id: "asg-1",
          schoolId: "sch-1",
          studentId: "stu-1",
          academicYear: "2026 – 2027",
          feeHeadId: "head-1",
          feeHeadName: "Tuition Fee",
          category: "TUITION" as const,
          sourceStructureId: "struct-1",
          amountPaise: 500_000,
          dueDate: "2026-04-10",
          assignedByName: "Accountant",
          assignedAt: "2026-04-01T10:00:00.000Z",
        },
        {
          id: "asg-2",
          schoolId: "sch-1",
          studentId: "stu-2",
          academicYear: "2026 – 2027",
          feeHeadId: "head-1",
          feeHeadName: "Tuition Fee",
          category: "TUITION" as const,
          sourceStructureId: "struct-1",
          amountPaise: 500_000,
          dueDate: "2026-12-30",
          assignedByName: "Accountant",
          assignedAt: "2026-04-01T10:00:00.000Z",
        },
      ];

  const payments = emptySetup
    ? []
    : [
        {
          id: "pay-2",
          schoolId: "sch-1",
          studentId: "stu-2",
          studentName: "Diya Nair",
          admissionNumber: "ADM-102",
          className: "Class VI",
          sectionName: "B",
          academicYear: "2026 – 2027",
          receiptNumber: "REC-2026-0001",
          idempotencyKey: "k-2",
          feeHeadLabel: "Tuition Fee",
          paymentType: "FULL" as const,
          amountPaise: 500_000,
          paymentDate: "2026-12-02",
          paymentMode: "UPI" as const,
          referenceNo: "UTR-99",
          remarks: null,
          isReversed: false,
          reversedReason: null,
          reversedAt: null,
          recordedByName: "Accountant",
          createdAt: "2026-12-02T09:00:00.000Z",
        },
      ];

  const ledgers = students.map((student) =>
    computeStudentFeeLedgerSummary({
      student,
      assignments,
      concessions: [],
      payments,
      todayIso: "2026-12-02",
    }),
  );

  return {
    schoolId: "sch-1",
    schoolName: "Sunrise Public School",
    schoolSlug: "sunrise-public",
    currency: "INR",
    currentAcademicYear: "2026 – 2027",
    reportDate: "2026-12-02",
    nextReceiptPreview: "REC-2026-0002",
    classes: ["Class V", "Class VI"],
    students,
    feeCategories: [
      { id: "cat-1", name: "Tuition Fee", code: "TUITION", isActive: true, sortOrder: 1, createdAt: "" },
    ],
    feeSettings: {
      receiptPrefix: "REC",
      defaultDueDays: 10,
      allowPartialPayments: true,
      allowAdvancePayments: true,
      autoGenerateReceipts: true,
      lateFeeEnabled: false,
      lateFeeAmountPaise: 0,
    },
    concessionRules: [],
    activityFees: [],
    feeHeads: emptySetup
      ? []
      : [
          {
            id: "head-1",
            schoolId: "sch-1",
            code: "TUI",
            name: "Tuition Fee",
            category: "TUITION",
            frequency: "MONTHLY",
            defaultAmountPaise: 500_000,
            description: null,
            isActive: true,
            createdAt: "",
          },
        ],
    feeStructures: emptySetup
      ? []
      : [
          {
            id: "struct-1",
            schoolId: "sch-1",
            name: "Class V Fee Plan",
            academicYear: "2026 – 2027",
            className: "Class V",
            lines: [
              {
                id: "line-1",
                feeHeadId: "head-1",
                feeHeadName: "Tuition Fee",
                category: "TUITION",
                amountPaise: 500_000,
                dueDate: "2026-04-10",
              },
            ],
            totalAmountPaise: 500_000,
            createdByName: "Admin",
            createdAt: "",
            updatedAt: "",
          },
        ],
    assignments,
    concessions: [],
    payments,
    studentLedgers: ledgers,
    totals: {
      grossBilledPaise: emptySetup ? 0 : 1_000_000,
      concessionPaise: 0,
      netPayablePaise: emptySetup ? 0 : 1_000_000,
      collectedPaise: emptySetup ? 0 : 500_000,
      outstandingPaise: emptySetup ? 0 : 500_000,
      overduePaise: emptySetup ? 0 : 500_000,
      advanceBalancePaise: 0,
      collectionRatePct: emptySetup ? 0 : 50,
    },
    dailySummary: {
      reportDate: "2026-12-02",
      totalCollectedPaise: emptySetup ? 0 : 500_000,
      receiptsCount: emptySetup ? 0 : 1,
      advanceCollectedPaise: 0,
      byPaymentMode: emptySetup ? [] : [{ paymentMode: "UPI", collectedPaise: 500_000, receiptsCount: 1 }],
    },
    classReport: [],
  };
}

describe("Simplified Fees Hub & Due Defaulters Panel", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("shows Quick Setup Guide & triggers QUICK_BOOTSTRAP_FEES when setup is empty", async () => {
    const fetchSpy = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ success: true, workspace: buildMultiStudentSnapshot(false) }),
    });
    vi.stubGlobal("fetch", fetchSpy);

    render(
      <FeesManagementWorkspace
        initialWorkspace={buildMultiStudentSnapshot(true)}
        canWrite
        planTier="Starter"
        initialTab="dashboard"
      />,
    );

    const quickSetupBtn = screen.getByRole("button", { name: /1-Click Starter Setup/i });
    fireEvent.click(quickSetupBtn);

    expect(fetchSpy).toHaveBeenCalledWith(
      "/api/school/fees",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ action: "QUICK_BOOTSTRAP_FEES", createStructures: true }),
      }),
    );
  });

  it("jumps directly to Collect Fee pre-selected on searched student from Quick Search", () => {
    render(
      <FeesManagementWorkspace
        initialWorkspace={buildMultiStudentSnapshot(false)}
        canWrite
        planTier="Starter"
        initialTab="dashboard"
      />,
    );

    const quickSearch = screen.getByLabelText("Quick student fee search");
    fireEvent.change(quickSearch, { target: { value: "Diya" } });

    const collectBtn = screen.getByRole("button", { name: "Collect fees for Diya Nair" });
    fireEvent.click(collectBtn);

    const studentSelect = screen.getByLabelText(/^Student/i) as HTMLSelectElement;
    expect(studentSelect.value).toBe("stu-2");
  });

  it("filters overdue accounts, sends bulk fee reminders, and pre-selects student on Collect Now", () => {
    const onPostAction = vi.fn().mockResolvedValue({ remindedCount: 1 });
    const onCollectStudent = vi.fn();
    const onOpenLedger = vi.fn();

    render(
      <FeeDuesPanel
        workspace={buildMultiStudentSnapshot(false)}
        canWrite
        busy={false}
        onPostAction={onPostAction}
        onCollectStudent={onCollectStudent}
        onOpenLedger={onOpenLedger}
      />,
    );

    // Filter to Overdue -> Aarav Patel remains, Diya Nair filtered out
    fireEvent.click(screen.getByRole("button", { name: /Overdue \(1\)/i }));
    expect(screen.getByText("Aarav Patel")).toBeTruthy();
    expect(screen.queryByText("Diya Nair")).toBeNull();

    // Check Aarav and trigger Send Reminder
    fireEvent.click(screen.getByLabelText("Select Aarav Patel"));
    fireEvent.click(screen.getByRole("button", { name: /Send Reminder \(1\)/i }));
    expect(onPostAction).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "SEND_FEE_REMINDER",
        studentIds: ["stu-1"],
      }),
      expect.stringContaining("Fee reminder sent"),
    );

    // Click Collect Now
    fireEvent.click(screen.getByRole("button", { name: /Collect Now/i }));
    expect(onCollectStudent).toHaveBeenCalledWith("stu-1");
  });
});
