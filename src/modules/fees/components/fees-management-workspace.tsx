"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  Clock,
  Download,
  FileDown,
  FileSpreadsheet,
  FolderKanban,
  HandCoins,
  Home,
  Layers,
  LayoutDashboard,
  Percent,
  Receipt,
  RefreshCw,
  RotateCcw,
  Settings,
  Trophy,
  UserPlus,
  Wallet,
} from "lucide-react";
import { buildSchoolRoute } from "@/modules/school/utils/shell-props";
import { formatInrFromPaise } from "@/modules/fees/calculator";
import type { FeesWorkspaceSnapshot } from "@/modules/fees/types";
import type { FeesWorkspaceTab } from "./fees-plan-micro-strip";
import { FeesDashboardPanel } from "./fees-dashboard-panel";
import { FeeHeadsPanel } from "./fee-heads-panel";
import { FeeCategoriesPanel } from "./fee-categories-panel";
import { FeeStructuresPanel } from "./fee-structures-panel";
import { FeeAssignmentsPanel } from "./fee-assignments-panel";
import { FeeCollectionPanel } from "./fee-collection-panel";
import { FeeReceiptsPanel } from "./fee-receipts-panel";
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
  "rounded-[20px] border border-[#DCE0F4] bg-white p-5 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]";
const SUBTLE_BOX =
  "rounded-xl border border-[#F7F9FC] bg-[#F9FAFE] p-4 dark:border-[#1E293B] dark:bg-[#0B1222]";
const INPUT_CLASS =
  "w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] placeholder:text-[#64748B] focus:border-[#7A38E5] focus:outline-none focus:ring-2 focus:ring-[#7A38E5]/20 dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC] dark:placeholder:text-[#7E87B5]";
const LABEL_CLASS =
  "mb-1 block text-[11px] font-bold uppercase tracking-wide text-[#475569] dark:text-[#94A3B8]";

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

  // Ledger Search & Reversal
  const [ledgerSearch, setLedgerSearch] = useState("");
  const [reversingId, setReversingId] = useState<string | null>(null);
  const [reversalReason, setReversalReason] = useState("");

  const filteredLedgers = useMemo(() => {
    const q = ledgerSearch.trim().toLowerCase();
    if (!q) return workspace.studentLedgers;
    return workspace.studentLedgers.filter(
      (l) =>
        l.studentName.toLowerCase().includes(q) ||
        l.admissionNumber.toLowerCase().includes(q) ||
        l.className.toLowerCase().includes(q),
    );
  }, [workspace.studentLedgers, ledgerSearch]);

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
    <div className="space-y-5">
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

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] border border-[#DCE0F4] bg-gradient-to-r from-[#F6F2FF] via-white to-[#EFFAFF] p-5 shadow-xs dark:border-[#1E293B] dark:from-[#1A1438] dark:via-[#0F172A] dark:to-[#0A2236]">
          <div className="flex items-center gap-3.5">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] text-white shadow-sm">
              <Wallet className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h1 className="text-xl font-extrabold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
                Fees &amp; Payments
              </h1>
              <p className="text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
                Manage fee structure, collection, dues, concessions and fee reports.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={() => void refreshWorkspace()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE0F4] bg-white px-3 py-2 text-xs font-bold text-[#3D4270] hover:bg-[#F7F9FC] dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#C5CCE8]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} aria-hidden="true" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* 11-Tab Horizontal Navigation Strip */}
      <div
        role="tablist"
        aria-label="Fees & Payments Sections"
        className="flex items-center gap-1 overflow-x-auto rounded-[16px] border border-[#E2E8F0] bg-white px-2 py-1.5 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]"
      >
        {[
          { id: "dashboard" as const, label: "Fees Dashboard", icon: LayoutDashboard },
          ...(canWrite
            ? [
                { id: "heads" as const, label: "Fee Heads", icon: Layers },
                { id: "categories" as const, label: "Fee Categories", icon: FolderKanban },
                { id: "structures" as const, label: "Fee Structure", icon: FileSpreadsheet },
                { id: "assignment" as const, label: "Fee Assignment", icon: UserPlus },
                { id: "collect" as const, label: "Fee Collection", icon: HandCoins },
              ]
            : []),
          { id: "receipts" as const, label: "Fee Receipts", icon: Receipt },
          { id: "dues" as const, label: "Due & Outstanding", icon: Clock },
          { id: "ledgers" as const, label: "Student Fee Ledger", icon: FileSpreadsheet },
          { id: "activity" as const, label: "Activity Fee", icon: Trophy },
          ...(canWrite
            ? [
                { id: "concessions" as const, label: "Fee Concessions", icon: Percent },
                { id: "reports" as const, label: "Fee Reports", icon: BarChart3 },
                { id: "settings" as const, label: "Settings", icon: Settings },
              ]
            : []),
        ].map((tab) => {
          const Icon = tab.icon;
          const active =
            activeTab === tab.id ||
            (tab.id === "assignment" && activeTab === "assign");
          return (
            <button
              key={tab.id}
              role="tab"
              type="button"
              aria-selected={active}
              onClick={() => selectTab(tab.id)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-[10px] px-3 py-2 text-xs font-bold transition ${
                active
                  ? "bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] text-white shadow-sm"
                  : "text-[#475569] hover:bg-[#F7F9FC] hover:text-[#7A38E5] dark:text-[#94A3B8] dark:hover:bg-[#1E293B] dark:hover:text-[#F8FAFC]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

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
        />
      )}

      {activeTab === "collect" && (
        <FeeCollectionPanel
          workspace={workspace}
          canWrite={canWrite}
          busy={busy}
          onPostAction={postAction}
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

      {/* TAB 2: DUES & SEQUENTIAL RECEIPTS */}
      {activeTab === "dues" && (
        <div className="space-y-6">
          <section className={SURFACE_CARD}>
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  Student Fee Ledgers &amp; Outstanding Dues
                </h2>
                <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
                  Server-computed balances tracking due dates, concessions, partial payments, and advance credits.
                </p>
              </div>
              <input
                type="search"
                value={ledgerSearch}
                onChange={(e) => setLedgerSearch(e.target.value)}
                placeholder="Search student, Adm No, or class..."
                className="w-64 rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
              />
            </div>

            {filteredLedgers.length === 0 ? (
              <div className={SUBTLE_BOX}>
                <p className="text-xs font-semibold text-[#475569] dark:text-[#94A3B8]">
                  No matching student fee ledgers found.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#F7F9FC] text-[11px] font-extrabold uppercase text-[#475569] dark:border-[#1E293B] dark:text-[#94A3B8]">
                      <th className="py-2 pr-3">Student</th>
                      <th className="py-2 pr-3">Class</th>
                      <th className="py-2 pr-3">Gross / Conc.</th>
                      <th className="py-2 pr-3">Paid</th>
                      <th className="py-2 pr-3">Outstanding</th>
                      <th className="py-2 pr-3">Due Date</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 text-right">Statement</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F7F9FC] dark:divide-[#202447]">
                    {filteredLedgers.map((l) => (
                      <tr key={l.studentId}>
                        <td className="py-2.5 pr-3 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          {l.studentName}
                          <div className="text-[10px] font-medium text-[#475569] dark:text-[#94A3B8]">
                            {l.admissionNumber}
                          </div>
                        </td>
                        <td className="py-2.5 pr-3 text-[#3D4270] dark:text-[#C5CCE8]">
                          {l.className}-{l.sectionName}
                        </td>
                        <td className="py-2.5 pr-3 text-[#0F172A] dark:text-[#F8FAFC]">
                          {formatInrFromPaise(l.grossFeePaise)}
                          {l.concessionPaise > 0 && (
                            <span className="ml-1 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                              (-{formatInrFromPaise(l.concessionPaise)})
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 pr-3 font-bold text-emerald-600 dark:text-emerald-400">
                          {formatInrFromPaise(l.paidPaise)}
                        </td>
                        <td className="py-2.5 pr-3 font-bold text-amber-600 dark:text-amber-400">
                          {l.advanceBalancePaise > 0
                            ? `Adv ${formatInrFromPaise(l.advanceBalancePaise)}`
                            : formatInrFromPaise(l.outstandingPaise)}
                        </td>
                        <td className="py-2.5 pr-3 text-[#475569] dark:text-[#94A3B8]">
                          {l.nextDueDate || "—"}
                        </td>
                        <td className="py-2.5 pr-3">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                              l.status === "PAID" || l.status === "ADVANCE"
                                ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                                : l.status === "OVERDUE"
                                  ? "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                                  : "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                            }`}
                          >
                            {l.status}
                          </span>
                        </td>
                        <td className="py-2.5 text-right">
                          <a
                            href={`/api/school/fees/statement/pdf?studentId=${encodeURIComponent(l.studentId)}&academicYear=${encodeURIComponent(l.academicYear)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-[10px] font-bold text-[#7A38E5] hover:border-[#7A38E5]/50 dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#C4B5FD]"
                          >
                            <Download className="h-3 w-3" aria-hidden="true" />
                            <span>Statement PDF</span>
                          </a>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className={SURFACE_CARD}>
            <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Sequential Fee Receipts Register
            </h3>
            {workspace.payments.length === 0 ? (
              <div className={`mt-3 ${SUBTLE_BOX}`}>
                <p className="text-xs font-semibold text-[#475569] dark:text-[#94A3B8]">
                  No receipts issued yet. Collect a fee payment to generate sequential receipts.
                </p>
              </div>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#F7F9FC] text-[11px] font-extrabold uppercase text-[#475569] dark:border-[#1E293B] dark:text-[#94A3B8]">
                      <th className="py-2 pr-3">Receipt No</th>
                      <th className="py-2 pr-3">Student</th>
                      <th className="py-2 pr-3">Date &amp; Mode</th>
                      <th className="py-2 pr-3">Type</th>
                      <th className="py-2 pr-3">Amount</th>
                      <th className="py-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F7F9FC] dark:divide-[#202447]">
                    {workspace.payments.map((p) => (
                      <tr key={p.id} className={p.isReversed ? "opacity-60" : ""}>
                        <td className="py-2.5 pr-3 font-extrabold text-[#4666E5] dark:text-[#C4B5FD]">
                          {p.receiptNumber}
                          {p.isReversed && (
                            <span className="ml-1.5 rounded-full bg-rose-50 px-2 py-0.5 text-[9px] text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                              REVERSED
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 pr-3 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          {p.studentName} ({p.className}-{p.sectionName})
                        </td>
                        <td className="py-2.5 pr-3 text-[#475569] dark:text-[#94A3B8]">
                          {p.paymentDate} &middot; {p.paymentMode}
                        </td>
                        <td className="py-2.5 pr-3 font-semibold text-[#3D4270] dark:text-[#C5CCE8]">
                          {p.paymentType}
                        </td>
                        <td className="py-2.5 pr-3 font-extrabold text-emerald-600 dark:text-emerald-400">
                          {formatInrFromPaise(p.amountPaise)}
                        </td>
                        <td className="py-2.5 text-right space-x-2">
                          <a
                            href={`/api/school/fees/receipt/pdf?receiptNumber=${encodeURIComponent(p.receiptNumber)}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#DCE0F4] bg-[#F7F9FC] px-2.5 py-1 text-[11px] font-bold text-[#4666E5] hover:bg-[#F6F2FF] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#C4B5FD]"
                          >
                            <FileDown className="h-3 w-3" aria-hidden="true" />
                            <span>Receipt PDF</span>
                          </a>
                          {canWrite && !p.isReversed && (
                            <button
                              type="button"
                              onClick={() => {
                                setReversingId(p.id);
                                setReversalReason("Counter correction");
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2 py-1 text-[11px] font-bold text-rose-600 hover:bg-rose-50 dark:border-rose-800/70 dark:text-rose-400"
                            >
                              <RotateCcw className="h-3 w-3" aria-hidden="true" />
                              <span>Reverse</span>
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {reversingId && (
              <div className="mt-4 flex flex-wrap items-end gap-3 rounded-xl border border-rose-200 bg-rose-50/70 p-3 dark:border-rose-800/70 dark:bg-rose-950/40">
                <div className="flex-1 min-w-[220px]">
                  <label htmlFor="reversal-reason" className={LABEL_CLASS}>Reversal Reason</label>
                  <input
                    id="reversal-reason"
                    value={reversalReason}
                    onChange={(e) => setReversalReason(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    const ok = await postAction(
                      { action: "REVERSE_PAYMENT", paymentId: reversingId, reason: reversalReason },
                      "Receipt reversed with audit trail.",
                    );
                    if (ok) setReversingId(null);
                  }}
                  className="rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-rose-700"
                >
                  Confirm Reversal
                </button>
                <button
                  type="button"
                  onClick={() => setReversingId(null)}
                  className="rounded-xl border border-[#DCE0F4] px-3 py-2 text-xs font-bold text-[#475569] dark:border-[#334155] dark:text-[#94A3B8]"
                >
                  Cancel
                </button>
              </div>
            )}
          </section>
        </div>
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
        />
      )}

      {/* TAB 5: DAILY SUMMARY & BASIC FEE REPORTS */}
      {activeTab === "reports" && canWrite && (
        <div className="space-y-6">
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

            <div className="mt-5 overflow-x-auto">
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
                  {workspace.classReport.map((row) => (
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
