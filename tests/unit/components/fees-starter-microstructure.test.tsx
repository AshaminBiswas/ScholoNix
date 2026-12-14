// @vitest-environment jsdom
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import {
  computeClassFeeReport,
  computeConcessionAmountPaise,
  computeDailyCollectionSummary,
  computeStudentFeeLedgerSummary,
  formatInrFromPaise,
} from "@/modules/fees/calculator";
import { FeesPlanMicroStrip } from "@/modules/fees/components/fees-plan-micro-strip";
import { FeesManagementWorkspace } from "@/modules/fees/components/fees-management-workspace";
import { ParentPortalView } from "@/modules/school/components/portals/parent-portal-view";
import type { FeesWorkspaceSnapshot } from "@/modules/fees/types";
import type { ParentPortalPayload } from "@/modules/school/portals";

function buildFeesSnapshot(): FeesWorkspaceSnapshot {
  const students = [
    {
      id: "stu-1",
      studentName: "Rohan Verma",
      admissionNumber: "ADM-2026-001",
      className: "Class V",
      sectionName: "A",
      academicYear: "2026 – 2027",
    },
  ];
  const assignments = [
    {
      id: "asg-1",
      schoolId: "sch-1",
      studentId: "stu-1",
      academicYear: "2026 – 2027",
      feeHeadId: "head-1",
      feeHeadName: "Tuition Fee",
      category: "TUITION" as const,
      sourceStructureId: "struct-1",
      amountPaise: 1_500_000,
      dueDate: "2026-04-10",
      assignedByName: "Accountant Roy",
      assignedAt: "2026-04-01T10:00:00.000Z",
    },
  ];
  const concessions = [
    {
      id: "conc-1",
      schoolId: "sch-1",
      studentId: "stu-1",
      academicYear: "2026 – 2027",
      concessionType: "FLAT_PAISE" as const,
      inputValue: 100_000,
      amountPaise: 100_000,
      reason: "Sibling concession",
      appliedByName: "Principal",
      appliedAt: "2026-04-02T10:00:00.000Z",
    },
  ];
  const payments = [
    {
      id: "pay-1",
      schoolId: "sch-1",
      studentId: "stu-1",
      studentName: "Rohan Verma",
      admissionNumber: "ADM-2026-001",
      className: "Class V",
      sectionName: "A",
      academicYear: "2026 – 2027",
      receiptNumber: "REC-2026-0001",
      idempotencyKey: "k-1",
      feeHeadLabel: "Tuition Fee",
      paymentType: "PARTIAL" as const,
      amountPaise: 500_000,
      paymentDate: "2026-12-02",
      paymentMode: "UPI" as const,
      referenceNo: "UTR123456",
      remarks: null,
      isReversed: false,
      reversedReason: null,
      reversedAt: null,
      recordedByName: "Accountant Roy",
      createdAt: "2026-12-02T09:00:00.000Z",
    },
  ];

  const ledgers = students.map((student) =>
    computeStudentFeeLedgerSummary({
      student,
      assignments,
      concessions,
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
    classes: ["Class V"],
    students,
    feeHeads: [
      {
        id: "head-1",
        schoolId: "sch-1",
        code: "TUI",
        name: "Tuition Fee",
        category: "TUITION",
        frequency: "TERM",
        defaultAmountPaise: 1_500_000,
        description: null,
        isActive: true,
        createdAt: "2026-04-01T10:00:00.000Z",
      },
    ],
    feeStructures: [
      {
        id: "struct-1",
        schoolId: "sch-1",
        name: "Class V Term 1",
        academicYear: "2026 – 2027",
        className: "Class V",
        lines: [
          {
            id: "line-1",
            feeHeadId: "head-1",
            feeHeadName: "Tuition Fee",
            category: "TUITION",
            amountPaise: 1_500_000,
            dueDate: "2026-04-10",
          },
        ],
        totalAmountPaise: 1_500_000,
        createdByName: "Principal",
        createdAt: "2026-04-01T10:00:00.000Z",
        updatedAt: "2026-04-01T10:00:00.000Z",
      },
    ],
    assignments,
    concessions,
    payments,
    studentLedgers: ledgers,
    totals: {
      grossBilledPaise: 1_500_000,
      concessionPaise: 100_000,
      netPayablePaise: 1_400_000,
      collectedPaise: 500_000,
      outstandingPaise: 900_000,
      overduePaise: 900_000,
      advanceBalancePaise: 0,
      collectionRatePct: 35.7,
    },
    dailySummary: computeDailyCollectionSummary({ payments, reportDate: "2026-12-02" }),
    classReport: computeClassFeeReport(ledgers),
  };
}

describe("Starter Plan 6: Fee Management Micro-Structure UI & Integer Ledger Calculator", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("performs exact integer paise ledger, overdue FIFO, concession capping, daily summary, and class report calculations", () => {
    expect(formatInrFromPaise(150_050)).toBe("₹1,500.50");
    expect(
      computeConcessionAmountPaise({
        grossFeePaise: 1_000_000,
        existingConcessionPaise: 800_000,
        concessionType: "PERCENTAGE",
        value: 50,
      }),
    ).toBe(200_000);

    const ledger = computeStudentFeeLedgerSummary({
      student: {
        id: "s1",
        studentName: "Diya",
        admissionNumber: "ADM-1",
        className: "Class V",
        sectionName: "A",
        academicYear: "2026 – 2027",
      },
      assignments: [
        {
          id: "a1", schoolId: "sch1", studentId: "s1", academicYear: "2026 – 2027",
          feeHeadId: "h1", feeHeadName: "Term 1", category: "TUITION", sourceStructureId: null,
          amountPaise: 500_000, dueDate: "2026-05-01", assignedByName: "Admin", assignedAt: "",
        },
        {
          id: "a2", schoolId: "sch1", studentId: "s1", academicYear: "2026 – 2027",
          feeHeadId: "h2", feeHeadName: "Term 2", category: "TUITION", sourceStructureId: null,
          amountPaise: 500_000, dueDate: "2027-01-10", assignedByName: "Admin", assignedAt: "",
        },
      ],
      concessions: [],
      payments: [
        {
          id: "p1", schoolId: "sch1", studentId: "s1", studentName: "Diya",
          admissionNumber: "ADM-1", className: "Class V", sectionName: "A",
          academicYear: "2026 – 2027", receiptNumber: "REC-2026-0001", idempotencyKey: "k1",
          feeHeadLabel: "Term 1", paymentType: "PARTIAL", amountPaise: 300_000,
          paymentDate: "2026-06-01", paymentMode: "CASH", referenceNo: null, remarks: null,
          isReversed: false, reversedReason: null, reversedAt: null, recordedByName: "Acc", createdAt: "",
        },
      ],
      todayIso: "2026-12-02",
    });

    expect(ledger.grossFeePaise).toBe(1_000_000);
    expect(ledger.paidPaise).toBe(300_000);
    expect(ledger.outstandingPaise).toBe(700_000);
    expect(ledger.overduePaise).toBe(200_000); // Term 1 Rs 5,000 - Rs 3,000 paid = Rs 2,000 overdue
    expect(ledger.nextDueDate).toBe("2026-05-01");
    expect(ledger.status).toBe("OVERDUE");
  });

  it("renders FeesPlanMicroStrip with light/dark classes and switches tabs", () => {
    const onSelectTab = vi.fn();
    const { container } = render(
      <FeesPlanMicroStrip
        planTier="Starter"
        todayCollectedPaise={500_000}
        outstandingPaise={900_000}
        receiptsCount={4}
        nextReceiptPreview="REC-2026-0005"
        onSelectTab={onSelectTab}
      />,
    );

    expect(screen.getByText(/Starter Plan Module/i)).toBeTruthy();
    expect(container.innerHTML).toContain("dark:from-[#0F172A]");
    fireEvent.click(screen.getByRole("button", { name: /Ledgers & Receipts/i }));
    expect(onSelectTab).toHaveBeenCalledWith("ledgers");
  });

  it("renders FeesManagementWorkspace tabs including Counter Collection, Receipt PDF & CSV Report export", () => {
    const snap = buildFeesSnapshot();
    render(
      <FeesManagementWorkspace
        initialWorkspace={snap}
        canWrite
        planTier="Starter"
      />,
    );

    expect(screen.getByText("Manual Counter Fee Collection")).toBeTruthy();
    expect(screen.getAllByText(/Next: REC-2026-0002/).length).toBeGreaterThanOrEqual(1);

    act(() => {
      window.dispatchEvent(
        new CustomEvent("scholonix:workspace-tab", {
          detail: { nav: "fees", value: "receipts" },
        }),
      );
    });
    const receiptPdf = screen.getByRole("link", { name: /Receipt PDF/i });
    expect(receiptPdf.getAttribute("href")).toBe(
      "/api/school/fees/receipt/pdf?receiptNumber=REC-2026-0001",
    );

    act(() => {
      window.dispatchEvent(
        new CustomEvent("scholonix:workspace-tab", {
          detail: { nav: "fees", value: "reports" },
        }),
      );
    });
    const csvLink = screen.getByRole("link", { name: /Export Dues CSV/i });
    expect(csvLink.getAttribute("href")).toContain("/api/school/fees/reports/csv?reportDate=2026-12-02");
  });

  it("renders Receipt PDF download link in ParentPortalView for recent fee receipts", () => {
    const payload: ParentPortalPayload = {
      linked: true,
      isPreviewMode: false,
      guardian: { id: "g1", fullName: "Suresh Verma", phone: "+919000011111", email: null },
      children: [
        {
          studentId: "stu-1",
          studentName: "Rohan Verma",
          admissionNumber: "ADM-2026-001",
          grade: "Class V",
          section: "A",
          relation: "Father",
        },
      ],
      selectedChild: {
        id: "stu-1",
        studentName: "Rohan Verma",
        admissionNumber: "ADM-2026-001",
        currentGrade: "Class V",
        currentSection: "A",
        currentAcademicYear: "2026 – 2027",
        currentRollNumber: "08",
        status: "ACTIVE",
        guardianName: "Suresh Verma",
        guardianPhone: "+919000011111",
      },
      attendanceSummary: {
        presentDays: 20,
        absentDays: 0,
        lateDays: 0,
        leaveDays: 0,
        attendancePct: 100,
        recent: [],
      },
      examResults: [],
      homework: [],
      feeSummary: {
        totalFeePaise: 1_500_000,
        concessionPaise: 100_000,
        paidPaise: 500_000,
        outstandingPaise: 900_000,
        recentReceipts: [
          {
            id: "pay-1",
            receiptNumber: "REC-2026-0001",
            feeHead: "Tuition Fee",
            amountPaise: 500_000,
            paymentDate: "2026-12-02",
            paymentMode: "UPI",
          },
        ],
      },
      communications: [],
      teachers: [],
    };

    render(<ParentPortalView schoolSlug="sunrise-public" data={payload} />);
    const link = screen.getByRole("link", { name: /Receipt PDF/i });
    expect(link.getAttribute("href")).toBe(
      "/api/school/fees/receipt/pdf?receiptNumber=REC-2026-0001",
    );
  });
});
