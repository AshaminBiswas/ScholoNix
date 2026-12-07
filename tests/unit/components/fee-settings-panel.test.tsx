// @vitest-environment jsdom
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { computeClassFeeReport, computeDailyCollectionSummary } from "@/modules/fees/calculator";
import { FeeSettingsPanel } from "@/modules/fees/components/fee-settings-panel";
import type { FeesWorkspaceSnapshot } from "@/modules/fees/types";

function buildSnapshot(): FeesWorkspaceSnapshot {
  return {
    schoolId: "sch-1",
    schoolName: "ScholoNix Public School",
    schoolSlug: "scholonix-public",
    currency: "INR",
    currentAcademicYear: "2025 – 2026",
    reportDate: "2026-12-07",
    nextReceiptPreview: "SNX/RC/2025/01001",
    classes: ["Class V"],
    students: [],
    feeHeads: [],
    feeStructures: [],
    assignments: [],
    concessions: [],
    payments: [],
    studentLedgers: [],
    feeSettings: {
      receiptPrefix: "SNX/RC/",
      defaultDueDays: 15,
      allowPartialPayments: true,
      allowAdvancePayments: true,
      autoGenerateReceipts: true,
      lateFeeEnabled: true,
      lateFeeAmountPaise: 0,
      lateFeeType: "PERCENTAGE",
      lateFeePercent: 2,
      lateFeeGraceDays: 3,
      installmentsEnabled: true,
      defaultInstallmentPlan: "QUARTERLY",
      minInstallmentAmountPaise: 50_000,
    },
    totals: {
      grossBilledPaise: 0,
      concessionPaise: 0,
      netPayablePaise: 0,
      collectedPaise: 0,
      outstandingPaise: 0,
      overduePaise: 0,
      advanceBalancePaise: 0,
      collectionRatePct: 0,
    },
    dailySummary: computeDailyCollectionSummary({ payments: [], reportDate: "2026-12-07" }),
    classReport: computeClassFeeReport([]),
  };
}

describe("FeeSettingsPanel", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("renders all 7 sub-tabs, 6 settings cards, receipt preview, permissions tab, and dark mode tokens", () => {
    const onPostAction = vi.fn().mockResolvedValue({});
    const { container } = render(
      <FeeSettingsPanel
        workspace={buildSnapshot()}
        canWrite
        busy={false}
        onPostAction={onPostAction}
      />,
    );

    expect(screen.getByRole("tab", { name: /^General$/i })).toBeTruthy();
    expect(screen.getByRole("tab", { name: /Payment Methods/i })).toBeTruthy();
    expect(screen.getByRole("tab", { name: /Receipt & Numbering/i })).toBeTruthy();
    expect(screen.getByRole("tab", { name: /Reminders & Notifications/i })).toBeTruthy();
    expect(screen.getByRole("tab", { name: /Late Fee/i })).toBeTruthy();
    expect(screen.getByRole("tab", { name: /Installments/i })).toBeTruthy();
    expect(screen.getByRole("tab", { name: /Permissions/i })).toBeTruthy();
    expect(screen.getByRole("tab", { name: /Reports/i })).toBeTruthy();

    expect(screen.getByText("General Settings")).toBeTruthy();
    expect(screen.getByText("SNX/RC/2025/01001")).toBeTruthy();
    expect(container.innerHTML).toContain("dark:bg-[#0F172A]");

    fireEvent.click(screen.getByRole("tab", { name: /Payment Methods/i }));
    expect(screen.getByText("Active Methods")).toBeTruthy();
    expect(screen.getByText("Online Methods")).toBeTruthy();
    expect(screen.getByText("Offline Methods")).toBeTruthy();
    expect(screen.getByText("Method Configuration")).toBeTruthy();
    expect(screen.getByText("UPI Configuration")).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: /Receipt & Numbering/i }));
    expect(screen.getByText("Next Receipt Number")).toBeTruthy();
    expect(screen.getByText("Receipt Configuration")).toBeTruthy();
    expect(screen.getByText("Receipt Template")).toBeTruthy();
    expect(screen.getByText("School Details on Receipt")).toBeTruthy();
    expect(screen.getByText("Additional Options")).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: /Reminders & Notifications/i }));
    expect(screen.getByText("Reminder Types")).toBeTruthy();
    expect(screen.getByText("Reminder Configuration")).toBeTruthy();
    expect(screen.getByText("Notification Channels")).toBeTruthy();
    expect(screen.getByText("Reminder Schedule")).toBeTruthy();
    expect(screen.getByText("Message Template")).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: /Late Fee/i }));
    expect(screen.getByText("Late Fee Configuration")).toBeTruthy();
    expect(screen.getAllByText("Late Fee Rules").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Rule Application Order")).toBeTruthy();
    expect(screen.getByText("Waiver / Exemption Rules")).toBeTruthy();
    expect(screen.getByText("Additional Options")).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: /Installments/i }));
    expect(screen.getByText("Installment Configuration")).toBeTruthy();
    expect(screen.getAllByText("Installment Plans").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Installment Assignment")).toBeTruthy();
    expect(screen.getByText(/Installment Schedule/i)).toBeTruthy();
    expect(screen.getByText("Additional Options")).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: /Permissions/i }));
    expect(screen.getByText("Role & Permissions")).toBeTruthy();
    expect(screen.getByText("Manage Roles")).toBeTruthy();
    expect(screen.getByText("Custom Permission")).toBeTruthy();
    expect(screen.getAllByText("Super Admin").length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByRole("tab", { name: /Reports/i }));
    expect(screen.getByText("Total Students")).toBeTruthy();
    expect(screen.getByText("Fee Collection Trend")).toBeTruthy();
    expect(screen.getByText("Available Reports")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Generate Report/i }));
    expect(screen.getByText(/Preview: Fee Collection Summary/i)).toBeTruthy();
  });

  it("submits UPDATE_FEE_SETTINGS when canWrite is true and hides mutation controls when canWrite is false", () => {
    const onPostAction = vi.fn().mockResolvedValue({});
    const { rerender } = render(
      <FeeSettingsPanel
        workspace={buildSnapshot()}
        canWrite
        busy={false}
        onPostAction={onPostAction}
      />,
    );

    fireEvent.change(screen.getByLabelText(/Receipt Prefix/i), { target: { value: "SCH/RC/" } });
    fireEvent.click(screen.getByRole("button", { name: /Save Settings/i }));

    expect(onPostAction).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "UPDATE_FEE_SETTINGS",
        receiptPrefix: "SCH/RC/",
      }),
      "Fees & Payments settings saved.",
    );

    rerender(
      <FeeSettingsPanel
        workspace={buildSnapshot()}
        canWrite={false}
        busy={false}
        onPostAction={onPostAction}
      />,
    );

    expect(screen.queryByRole("button", { name: /Save Settings/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /Reset to Default/i })).toBeNull();
  });
});
