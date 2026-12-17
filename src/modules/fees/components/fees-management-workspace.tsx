"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Download,
  Home,
  Printer,
} from "lucide-react";
import { buildSchoolRoute } from "@/modules/school/utils/shell-props";
import { formatInrFromPaise } from "@/modules/fees/calculator";
import type { FeesWorkspaceSnapshot } from "@/modules/fees/types";
import type { FeesWorkspaceTab } from "./fees-plan-micro-strip";
import { FeesWorkflowHeader } from "./fees-workflow-header";
import { FeesDashboardPanel } from "./fees-dashboard-panel";
import { FeeHeadsPanel } from "./fee-heads-panel";
import { FeeCategoriesPanel } from "./fee-categories-panel";
import { FeeStructuresPanel } from "./fee-structures-panel";
import { FeeAssignmentsPanel } from "./fee-assignments-panel";
import { FeeCollectionPanel } from "./fee-collection-panel";
import { FeeReceiptsPanel } from "./fee-receipts-panel";
import { FeeDuesPanel } from "./fee-dues-panel";
import { FeeConcessionsPanel } from "./fee-concessions-panel";
import { StudentFeeLedgerPanel } from "./student-fee-ledger-panel";
import { ActivityFeePanel } from "./activity-fee-panel";
import { FeeSettingsPanel } from "./fee-settings-panel";

interface FeesManagementWorkspaceProps {
  initialWorkspace: FeesWorkspaceSnapshot;
  canWrite: boolean;
  planTier: string;
  initialTab?: FeesWorkspaceTab;
}

const SURFACE_CARD =
  "rounded-[20px] border border-[#DCE0F4] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]";
const SUBTLE_BOX =
  "rounded-xl border border-[#F7F9FC] bg-[#F9FAFE] p-4 dark:border-[#1E293B] dark:bg-[#0B1222]";

export function FeesManagementWorkspace({
  initialWorkspace,
  canWrite,
  initialTab,
}: FeesManagementWorkspaceProps) {
  const [workspace, setWorkspace] = useState<FeesWorkspaceSnapshot>(initialWorkspace);
  const [activeTab, setActiveTab] = useState<FeesWorkspaceTab>(
    initialTab ?? (canWrite ? "collect" : "ledgers"),
  );

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  useEffect(() => {
    const onWorkspaceTab = (ev: Event) => {
      const detail = (ev as CustomEvent<{ nav?: string; value?: string }>).detail;
      if (detail?.nav === "fees" && detail.value) {
        setActiveTab(detail.value as FeesWorkspaceTab);
      }
    };
    window.addEventListener("scholonix:workspace-tab", onWorkspaceTab);
    return () => window.removeEventListener("scholonix:workspace-tab", onWorkspaceTab);
  }, []);

  function selectTab(nextTab: FeesWorkspaceTab) {
    setActiveTab(nextTab);
    if (typeof window !== "undefined") {
      const subPath = nextTab === "dashboard" ? "fees" : `fees?tab=${nextTab}`;
      const route = buildSchoolRoute(workspace.schoolSlug, subPath);
      window.history.replaceState(null, "", route);
      window.dispatchEvent(
        new CustomEvent("scholonix:nav-sync", {
          detail: { tab: nextTab },
        }),
      );
    }
  }

  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [reportDate, setReportDate] = useState(initialWorkspace.reportDate);
  const [preselectedStudentId, setPreselectedStudentId] = useState<string | null>(null);
  const [reportClassFilter, setReportClassFilter] = useState("ALL");

  const filteredClassReport = useMemo(() => {
    if (reportClassFilter === "ALL") return workspace.classReport;
    return workspace.classReport.filter((row) => row.className === reportClassFilter);
  }, [workspace.classReport, reportClassFilter]);

  const feeHeadDemandRows = useMemo(() => {
    const byHead = new Map<
      string,
      { feeHeadName: string; category: string; studentsSet: Set<string>; totalDemandPaise: number }
    >();
    const studentClassById = new Map(workspace.students.map((s) => [s.id, s.className]));
    for (const a of workspace.assignments) {
      if (reportClassFilter !== "ALL" && studentClassById.get(a.studentId) !== reportClassFilter) {
        continue;
      }
      const existing = byHead.get(a.feeHeadId) ?? {
        feeHeadName: a.feeHeadName,
        category: a.category,
        studentsSet: new Set<string>(),
        totalDemandPaise: 0,
      };
      existing.studentsSet.add(a.studentId);
      existing.totalDemandPaise += a.amountPaise;
      byHead.set(a.feeHeadId, existing);
    }
    return Array.from(byHead.values()).sort((a, b) => b.totalDemandPaise - a.totalDemandPaise);
  }, [workspace.assignments, workspace.students, reportClassFilter]);

  function handleCollectStudent(studentId: string) {
    setPreselectedStudentId(studentId);
    selectTab("collect");
  }

  function handleOpenLedger(studentId: string) {
    setPreselectedStudentId(studentId);
    selectTab("ledgers");
  }

  async function handleQuickBootstrap() {
    await postAction(
      { action: "QUICK_BOOTSTRAP_FEES", createStructures: true },
      "Starter fee categories, fee heads, and class fee structures are ready!",
    );
  }

  async function refreshWorkspace(nextReportDate?: string) {
    const dt = nextReportDate ?? reportDate;
    const res = await fetch(`/api/school/fees?reportDate=${encodeURIComponent(dt)}`, {
      cache: "no-store",
    });
    const json = await res.json();
    if (!res.ok || !json.workspace) {
      throw new Error(json?.error?.message || "Failed to refresh fee workspace.");
    }
    const snap = json.workspace as FeesWorkspaceSnapshot;
    setWorkspace(snap);
  }

  async function postAction(payload: Record<string, unknown>, successText: string) {
    setBusy(true);
    setBanner(null);
    try {
      const res = await fetch("/api/school/fees", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error?.message || "Action failed.");
      }
      await refreshWorkspace();
      setBanner({ kind: "success", text: successText });
      return json;
    } catch (err) {
      setBanner({
        kind: "error",
        text: err instanceof Error ? err.message : "Operation failed.",
      });
      return null;
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Breadcrumb & Page Header matching Fees & Payments UI */}
      <div className="space-y-3">
        <nav
          aria-label="Breadcrumb"
          className="flex items-center gap-1.5 text-xs font-semibold text-[#64748B] dark:text-[#94A3B8]"
        >
          <Home className="h-3.5 w-3.5 text-[#7A38E5]" aria-hidden="true" />
          <span>Home</span>
          <span>&rsaquo;</span>
          <span className="text-[#7A38E5] dark:text-[#C4B5FD]">Fees &amp; Payments</span>
          <span>&rsaquo;</span>
          <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
            {activeTab === "dashboard"
              ? "Fees Dashboard"
              : activeTab === "heads"
                ? "Fee Heads"
                : activeTab === "categories"
                  ? "Fee Categories"
                  : activeTab === "structures"
                    ? "Fee Structure"
                    : activeTab === "assignment" || activeTab === "assign"
                      ? "Fee Assignment"
                      : activeTab === "collect"
                        ? "Fee Collection"
                        : activeTab === "receipts"
                          ? "Fee Receipts"
                          : activeTab === "dues"
                            ? "Due & Outstanding"
                            : activeTab === "concessions"
                              ? "Fee Concessions"
                              : activeTab === "ledgers"
                                ? "Student Fee Ledger"
                                : activeTab === "activity"
                                  ? "Activity Fee"
                                  : activeTab === "reports"
                                    ? "Fee Reports"
                                    : "Settings"}
          </span>
        </nav>
      </div>

      <FeesWorkflowHeader
        workspace={workspace}
        activeTab={activeTab}
        canWrite={canWrite}
        busy={busy}
        onSelectTab={selectTab}
        onCollectStudent={handleCollectStudent}
        onOpenLedger={handleOpenLedger}
        onQuickBootstrap={handleQuickBootstrap}
      />

      {banner && (
        <div
          role={banner.kind === "error" ? "alert" : "status"}
          className={`rounded-2xl border px-4 py-3 text-xs font-bold ${
            banner.kind === "error"
              ? "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-200"
              : "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-200"
          }`}
        >
          {banner.text}
        </div>
      )}

      {activeTab === "dashboard" && (
        <FeesDashboardPanel
          workspace={workspace}
          canWrite={canWrite}
          onSelectTab={selectTab}
          onCollectStudent={handleCollectStudent}
          onOpenLedger={handleOpenLedger}
        />
      )}

      {activeTab === "collect" && (
        <FeeCollectionPanel
          workspace={workspace}
          canWrite={canWrite}
          busy={busy}
          onPostAction={postAction}
          initialStudentId={preselectedStudentId}
        />
      )}

      {activeTab === "receipts" && (
        <FeeReceiptsPanel
          workspace={workspace}
          canWrite={canWrite}
          busy={busy}
          onPostAction={postAction}
          onSelectTab={selectTab}
        />
      )}

      {activeTab === "ledgers" && (
        <StudentFeeLedgerPanel
          workspace={workspace}
          canWrite={canWrite}
          busy={busy}
          onPostAction={postAction}
          onSelectTab={selectTab}
          initialStudentId={preselectedStudentId}
        />
      )}

      {activeTab === "activity" && (
        <ActivityFeePanel
          workspace={workspace}
          canWrite={canWrite}
          busy={busy}
          onPostAction={postAction}
        />
      )}

      {/* TAB 2: DUE & OUTSTANDING REGISTER */}
      {activeTab === "dues" && (
        <FeeDuesPanel
          workspace={workspace}
          canWrite={canWrite}
          busy={busy}
          onPostAction={postAction}
          onCollectStudent={handleCollectStudent}
          onOpenLedger={handleOpenLedger}
        />
      )}

      {(activeTab === "assign" || activeTab === "assignment") && (
        <FeeAssignmentsPanel
          workspace={workspace}
          canWrite={canWrite}
          busy={busy}
          onPostAction={postAction}
        />
      )}

      {activeTab === "concessions" && (
        <FeeConcessionsPanel
          workspace={workspace}
          canWrite={canWrite}
          busy={busy}
          onPostAction={postAction}
        />
      )}

      {/* TAB 4: FEE HEADS & STRUCTURES */}
      {activeTab === "heads" && canWrite && (
        <FeeHeadsPanel
          workspace={workspace}
          canWrite={canWrite}
          busy={busy}
          onPostAction={postAction}
        />
      )}

      {activeTab === "structures" && (
        <FeeStructuresPanel
          workspace={workspace}
          canWrite={canWrite}
          busy={busy}
          onPostAction={postAction}
          onSelectTab={selectTab}
        />
      )}

      {/* TAB 5: DAILY SUMMARY & BASIC FEE REPORTS */}
      {activeTab === "reports" && canWrite && (
        <div className="space-y-4">
          <section className={SURFACE_CARD}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  Daily Collection Summary &amp; Dues Report
                </h2>
                <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
                  Date-wise counter collection totals grouped by payment mode plus class-wise recovery report.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filter Report by Class"
                  value={reportClassFilter}
                  onChange={(e) => setReportClassFilter(e.target.value)}
                  className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
                >
                  <option value="ALL">All Classes</option>
                  {workspace.classes.map((cls) => (
                    <option key={cls} value={cls}>
                      {cls}
                    </option>
                  ))}
                </select>
                <input
                  type="date"
                  aria-label="Collection Report Date"
                  value={reportDate}
                  onChange={(e) => {
                    setReportDate(e.target.value);
                    void refreshWorkspace(e.target.value);
                  }}
                  className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
                />
                <a
                  href={`/api/school/fees/reports/csv?reportDate=${encodeURIComponent(reportDate)}`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#7A38E5] px-3.5 py-2 text-xs font-extrabold text-white hover:bg-[#4666E5]"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Export Dues CSV</span>
                </a>
                <button
                  type="button"
                  onClick={() => {
                    if (typeof window !== "undefined" && typeof window.print === "function") {
                      window.print();
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-bold text-[#0F172A] hover:bg-[#F8FAFC] dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
                >
                  <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Print</span>
                </button>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className={SUBTLE_BOX}>
                <p className="text-[11px] font-bold uppercase text-[#475569] dark:text-[#94A3B8]">
                  Collected on {workspace.dailySummary.reportDate}
                </p>
                <p className="mt-1 text-lg font-black text-emerald-600 dark:text-emerald-400">
                  {formatInrFromPaise(workspace.dailySummary.totalCollectedPaise)}
                </p>
              </div>
              <div className={SUBTLE_BOX}>
                <p className="text-[11px] font-bold uppercase text-[#475569] dark:text-[#94A3B8]">
                  Receipts Issued
                </p>
                <p className="mt-1 text-lg font-black text-[#0F172A] dark:text-[#F8FAFC]">
                  {workspace.dailySummary.receiptsCount}
                </p>
              </div>
              <div className={SUBTLE_BOX}>
                <p className="text-[11px] font-bold uppercase text-[#475569] dark:text-[#94A3B8]">
                  Advance Deposits
                </p>
                <p className="mt-1 text-lg font-black text-[#4666E5] dark:text-[#C4B5FD]">
                  {formatInrFromPaise(workspace.dailySummary.advanceCollectedPaise)}
                </p>
              </div>
            </div>

            {workspace.dailySummary.byPaymentMode.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-2">
                {workspace.dailySummary.byPaymentMode.map((m) => (
                  <div
                    key={m.paymentMode}
                    className="rounded-xl border border-[#F7F9FC] bg-[#F9FAFE] px-3 py-2 text-xs font-bold text-[#0F172A] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                  >
                    {m.paymentMode}: {formatInrFromPaise(m.collectedPaise)} ({m.receiptsCount})
                  </div>
                ))}
              </div>
            )}

            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#F7F9FC] text-[11px] font-extrabold uppercase text-[#475569] dark:border-[#1E293B] dark:text-[#94A3B8]">
                    <th className="py-2 pr-3">Class</th>
                    <th className="py-2 pr-3">Students</th>
                    <th className="py-2 pr-3">Gross Billed</th>
                    <th className="py-2 pr-3">Concessions</th>
                    <th className="py-2 pr-3">Collected</th>
                    <th className="py-2 pr-3">Outstanding</th>
                    <th className="py-2">Collection %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F7F9FC] dark:divide-[#202447]">
                  {filteredClassReport.map((row) => (
                    <tr key={row.className}>
                      <td className="py-2.5 pr-3 font-bold text-[#0F172A] dark:text-[#F8FAFC]">{row.className}</td>
                      <td className="py-2.5 pr-3 text-[#475569] dark:text-[#94A3B8]">{row.studentsCount}</td>
                      <td className="py-2.5 pr-3 text-[#0F172A] dark:text-[#F8FAFC]">{formatInrFromPaise(row.grossBilledPaise)}</td>
                      <td className="py-2.5 pr-3 text-[#475569] dark:text-[#94A3B8]">{formatInrFromPaise(row.concessionPaise)}</td>
                      <td className="py-2.5 pr-3 font-bold text-emerald-600 dark:text-emerald-400">{formatInrFromPaise(row.collectedPaise)}</td>
                      <td className="py-2.5 pr-3 font-bold text-amber-600 dark:text-amber-400">{formatInrFromPaise(row.outstandingPaise)}</td>
                      <td className="py-2.5 font-extrabold text-[#4666E5] dark:text-[#C4B5FD]">{row.collectionRatePct}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className={SURFACE_CARD}>
            <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Fee Head-wise Demand Breakdown {reportClassFilter !== "ALL" ? `· ${reportClassFilter}` : ""}
            </h3>
            {feeHeadDemandRows.length === 0 ? (
              <div className={`mt-3 ${SUBTLE_BOX}`}>
                <p className="text-xs font-semibold text-[#475569] dark:text-[#94A3B8]">
                  No fee assignments recorded for the selected scope.
                </p>
              </div>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#F7F9FC] text-[11px] font-extrabold uppercase text-[#475569] dark:border-[#1E293B] dark:text-[#94A3B8]">
                      <th className="py-2 pr-3">Fee Head</th>
                      <th className="py-2 pr-3">Category</th>
                      <th className="py-2 pr-3">Students Billed</th>
                      <th className="py-2 text-right">Total Billed Demand</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F7F9FC] dark:divide-[#202447]">
                    {feeHeadDemandRows.map((row) => (
                      <tr key={row.feeHeadName}>
                        <td className="py-2.5 pr-3 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          {row.feeHeadName}
                        </td>
                        <td className="py-2.5 pr-3 text-[#475569] dark:text-[#94A3B8]">
                          {row.category}
                        </td>
                        <td className="py-2.5 pr-3 text-[#475569] dark:text-[#94A3B8]">
                          {row.studentsSet.size}
                        </td>
                        <td className="py-2.5 text-right font-extrabold text-[#4666E5] dark:text-[#C4B5FD]">
                          {formatInrFromPaise(row.totalDemandPaise)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
      {activeTab === "categories" && (
        <FeeCategoriesPanel
          workspace={workspace}
          canWrite={canWrite}
          busy={busy}
          onPostAction={postAction}
        />
      )}

      {activeTab === "settings" && (
        <FeeSettingsPanel
          workspace={workspace}
          canWrite={canWrite}
          busy={busy}
          onPostAction={postAction}
        />
      )}
    </div>
  );
}
