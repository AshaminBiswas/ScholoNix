"use client";

import React, { useMemo, useState } from "react";
import {
  BarChart3,
  Download,
  FileDown,
  FileSpreadsheet,
  HandCoins,
  Layers,
  Plus,
  Receipt,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import { formatInrFromPaise } from "@/modules/fees/calculator";
import type {
  FeeHeadCategory,
  FeeHeadFrequency,
  FeePaymentAllocationType,
  FeePaymentMode,
  FeesWorkspaceSnapshot,
} from "@/modules/fees/types";
import { FeesPlanMicroStrip, type FeesWorkspaceTab } from "./fees-plan-micro-strip";

interface FeesManagementWorkspaceProps {
  initialWorkspace: FeesWorkspaceSnapshot;
  canWrite: boolean;
  planTier: string;
}

const SURFACE_CARD =
  "rounded-[20px] border border-[#DCE0F4] bg-white p-5 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]";
const SUBTLE_BOX =
  "rounded-xl border border-[#F7F9FC] bg-[#F9FAFE] p-4 dark:border-[#1E293B] dark:bg-[#0B1222]";
const INPUT_CLASS =
  "w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] placeholder:text-[#64748B] focus:border-[#7A38E5] focus:outline-none focus:ring-2 focus:ring-[#7A38E5]/20 dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC] dark:placeholder:text-[#7E87B5]";
const LABEL_CLASS =
  "mb-1 block text-[11px] font-bold uppercase tracking-wide text-[#475569] dark:text-[#94A3B8]";

function rupeesInputToPaise(rupeesStr: string): number {
  const numeric = Number(rupeesStr);
  if (!Number.isFinite(numeric)) return -1;
  return Math.round(numeric * 100);
}

export function FeesManagementWorkspace({
  initialWorkspace,
  canWrite,
  planTier,
}: FeesManagementWorkspaceProps) {
  const [workspace, setWorkspace] = useState<FeesWorkspaceSnapshot>(initialWorkspace);
  const [activeTab, setActiveTab] = useState<FeesWorkspaceTab>(
    canWrite ? "collect" : "ledgers",
  );
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [reportDate, setReportDate] = useState(initialWorkspace.reportDate);

  // Setup: Create Fee Head
  const [headCode, setHeadCode] = useState("TUI");
  const [headName, setHeadName] = useState("Tuition Fee");
  const [headCategory, setHeadCategory] = useState<FeeHeadCategory>("TUITION");
  const [headFrequency, setHeadFrequency] = useState<FeeHeadFrequency>("TERM");
  const [headAmountRupees, setHeadAmountRupees] = useState("15000");

  // Setup: Create Fee Structure
  const [structName, setStructName] = useState("Term 1 Standard Fee Plan");
  const [structClass, setStructClass] = useState(initialWorkspace.classes[0] ?? "Class V");
  const [structYear, setStructYear] = useState(initialWorkspace.currentAcademicYear);
  const [structHeadId, setStructHeadId] = useState(initialWorkspace.feeHeads[0]?.id ?? "");
  const [structLineRupees, setStructLineRupees] = useState("15000");
  const [structDueDate, setStructDueDate] = useState(
    new Date().toISOString().slice(0, 10),
  );

  // Assign & Concessions
  const [assignStructId, setAssignStructId] = useState(initialWorkspace.feeStructures[0]?.id ?? "");
  const [assignClassOverride, setAssignClassOverride] = useState("");
  const [singleStudentId, setSingleStudentId] = useState(initialWorkspace.students[0]?.id ?? "");
  const [singleHeadId, setSingleHeadId] = useState(initialWorkspace.feeHeads[0]?.id ?? "");
  const [singleAmountRupees, setSingleAmountRupees] = useState("2500");
  const [singleDueDate, setSingleDueDate] = useState(new Date().toISOString().slice(0, 10));

  const [concessionStudentId, setConcessionStudentId] = useState(initialWorkspace.students[0]?.id ?? "");
  const [concessionType, setConcessionType] = useState<"FLAT_PAISE" | "PERCENTAGE">("FLAT_PAISE");
  const [concessionValue, setConcessionValue] = useState("1000");
  const [concessionReason, setConcessionReason] = useState("");

  // Counter Collection
  const [payStudentId, setPayStudentId] = useState(initialWorkspace.students[0]?.id ?? "");
  const [payType, setPayType] = useState<FeePaymentAllocationType>("PARTIAL");
  const [payAmountRupees, setPayAmountRupees] = useState("5000");
  const [payMode, setPayMode] = useState<FeePaymentMode>("CASH");
  const [payDate, setPayDate] = useState(new Date().toISOString().slice(0, 10));
  const [payHeadLabel, setPayHeadLabel] = useState("Tuition & Academic Fee");
  const [payRefNo, setPayRefNo] = useState("");
  const [payRemarks, setPayRemarks] = useState("");

  // Ledger Search & Reversal
  const [ledgerSearch, setLedgerSearch] = useState("");
  const [reversingId, setReversingId] = useState<string | null>(null);
  const [reversalReason, setReversalReason] = useState("");

  const selectedPayLedger = useMemo(
    () => workspace.studentLedgers.find((l) => l.studentId === payStudentId) ?? null,
    [workspace.studentLedgers, payStudentId],
  );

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
    if (!structHeadId && snap.feeHeads[0]?.id) setStructHeadId(snap.feeHeads[0].id);
    if (!singleHeadId && snap.feeHeads[0]?.id) setSingleHeadId(snap.feeHeads[0].id);
    if (!assignStructId && snap.feeStructures[0]?.id) setAssignStructId(snap.feeStructures[0].id);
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

  async function handleCreateHead(e: React.FormEvent) {
    e.preventDefault();
    const defaultAmountPaise = rupeesInputToPaise(headAmountRupees);
    if (defaultAmountPaise < 0) {
      setBanner({ kind: "error", text: "Enter a valid non-negative default fee amount." });
      return;
    }
    await postAction(
      {
        action: "CREATE_FEE_HEAD",
        code: headCode,
        name: headName,
        category: headCategory,
        frequency: headFrequency,
        defaultAmountPaise,
      },
      `Created fee head "${headName}".`,
    );
  }

  async function handleCreateStructure(e: React.FormEvent) {
    e.preventDefault();
    const targetHead = structHeadId || workspace.feeHeads[0]?.id;
    if (!targetHead) {
      setBanner({ kind: "error", text: "Create at least one Fee Head before building a structure." });
      return;
    }
    const amountPaise = rupeesInputToPaise(structLineRupees);
    if (amountPaise <= 0) {
      setBanner({ kind: "error", text: "Fee line amount must be greater than Rs 0." });
      return;
    }
    await postAction(
      {
        action: "CREATE_FEE_STRUCTURE",
        name: structName,
        academicYear: structYear,
        className: structClass,
        lines: [{ feeHeadId: targetHead, amountPaise, dueDate: structDueDate }],
      },
      `Saved fee structure "${structName}" for ${structClass}.`,
    );
  }

  async function handleAssignClassStructure(e: React.FormEvent) {
    e.preventDefault();
    const targetStruct = assignStructId || workspace.feeStructures[0]?.id;
    if (!targetStruct) {
      setBanner({ kind: "error", text: "Create a Fee Structure first." });
      return;
    }
    await postAction(
      {
        action: "ASSIGN_CLASS_FEE_STRUCTURE",
        structureId: targetStruct,
        className: assignClassOverride || undefined,
      },
      "Assigned fee structure to matching active students.",
    );
  }

  async function handleAssignStudentFee(e: React.FormEvent) {
    e.preventDefault();
    const targetHead = singleHeadId || workspace.feeHeads[0]?.id;
    if (!targetHead || !singleStudentId) return;
    const amountPaise = rupeesInputToPaise(singleAmountRupees);
    if (amountPaise <= 0) {
      setBanner({ kind: "error", text: "Amount must be greater than Rs 0." });
      return;
    }
    await postAction(
      {
        action: "ASSIGN_STUDENT_FEE",
        studentId: singleStudentId,
        academicYear: workspace.currentAcademicYear,
        feeHeadId: targetHead,
        amountPaise,
        dueDate: singleDueDate,
      },
      "Assigned fee head to selected student ledger.",
    );
  }

  async function handleApplyConcession(e: React.FormEvent) {
    e.preventDefault();
    const rawVal = Number(concessionValue);
    if (!Number.isFinite(rawVal) || rawVal <= 0) {
      setBanner({ kind: "error", text: "Concession value must be positive." });
      return;
    }
    const value =
      concessionType === "FLAT_PAISE" ? Math.round(rawVal * 100) : rawVal;
    const res = await postAction(
      {
        action: "APPLY_CONCESSION",
        studentId: concessionStudentId,
        academicYear: workspace.currentAcademicYear,
        concessionType,
        value,
        reason: concessionReason,
      },
      "Applied fee concession and updated outstanding ledger balance.",
    );
    if (res) setConcessionReason("");
  }

  async function handleCounterPayment(e: React.FormEvent) {
    e.preventDefault();
    const amountPaise =
      payType === "FULL" && selectedPayLedger
        ? selectedPayLedger.outstandingPaise
        : rupeesInputToPaise(payAmountRupees);

    if (amountPaise < 100) {
      setBanner({ kind: "error", text: "Payment amount must be at least Rs 1." });
      return;
    }

    const res = await postAction(
      {
        action: "RECORD_COUNTER_PAYMENT",
        studentId: payStudentId,
        idempotencyKey: `cnt-${payStudentId}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        paymentType: payType,
        amountPaise,
        paymentDate: payDate,
        paymentMode: payMode,
        feeHeadLabel: payHeadLabel,
        referenceNo: payRefNo || null,
        remarks: payRemarks || null,
      },
      "Payment recorded and sequential fee receipt generated.",
    );
    if (res) {
      setPayRefNo("");
      setPayRemarks("");
    }
  }

  return (
    <div className="space-y-6">
      <FeesPlanMicroStrip
        planTier={planTier}
        todayCollectedPaise={workspace.dailySummary.totalCollectedPaise}
        outstandingPaise={workspace.totals.outstandingPaise}
        receiptsCount={workspace.payments.filter((p) => !p.isReversed).length}
        nextReceiptPreview={workspace.nextReceiptPreview}
        onSelectTab={setActiveTab}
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

      {/* Top KPI & Tab Control Bar */}
      <section className={SURFACE_CARD}>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className={SUBTLE_BOX}>
            <p className="text-[10px] font-bold uppercase text-[#475569] dark:text-[#94A3B8]">
              Net Billed
            </p>
            <p className="mt-1 text-base font-black text-[#0F172A] dark:text-[#F8FAFC]">
              {formatInrFromPaise(workspace.totals.netPayablePaise)}
            </p>
          </div>
          <div className={SUBTLE_BOX}>
            <p className="text-[10px] font-bold uppercase text-[#475569] dark:text-[#94A3B8]">
              Collected ({workspace.totals.collectionRatePct}%)
            </p>
            <p className="mt-1 text-base font-black text-emerald-600 dark:text-emerald-400">
              {formatInrFromPaise(workspace.totals.collectedPaise)}
            </p>
          </div>
          <div className={SUBTLE_BOX}>
            <p className="text-[10px] font-bold uppercase text-[#475569] dark:text-[#94A3B8]">
              Outstanding Dues
            </p>
            <p className="mt-1 text-base font-black text-amber-600 dark:text-amber-400">
              {formatInrFromPaise(workspace.totals.outstandingPaise)}
            </p>
          </div>
          <div className={SUBTLE_BOX}>
            <p className="text-[10px] font-bold uppercase text-[#475569] dark:text-[#94A3B8]">
              Overdue / Advance
            </p>
            <p className="mt-1 text-base font-black text-rose-600 dark:text-rose-400">
              {formatInrFromPaise(workspace.totals.overduePaise)}
              <span className="ml-1.5 text-xs font-bold text-[#4666E5] dark:text-[#C4B5FD]">
                / {formatInrFromPaise(workspace.totals.advanceBalancePaise)}
              </span>
            </p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <div
            role="tablist"
            aria-label="Fee Management Sections"
            className="flex flex-wrap gap-1.5 rounded-xl border border-[#DCE0F4] bg-[#F7F9FC] p-1 dark:border-[#1E293B] dark:bg-[#0B1222]"
          >
            {[
              ...(canWrite
                ? [{ id: "collect" as const, label: "Counter Collection", icon: HandCoins }]
                : []),
              { id: "ledgers" as const, label: "Ledgers & Receipts", icon: Receipt },
              ...(canWrite
                ? [
                    { id: "assign" as const, label: "Assign & Concessions", icon: FileSpreadsheet },
                    { id: "structures" as const, label: "Heads & Structures", icon: Layers },
                    { id: "reports" as const, label: "Daily & Reports", icon: BarChart3 },
                  ]
                : []),
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  role="tab"
                  type="button"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition ${
                    active
                      ? "bg-white text-[#4666E5] shadow-xs dark:bg-[#162036] dark:text-[#E2D9FF]"
                      : "text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={() => void refreshWorkspace()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE0F4] bg-[#F7F9FC] px-3 py-2 text-xs font-bold text-[#3D4270] hover:bg-[#EDEFFF] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#C5CCE8]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} aria-hidden="true" />
            <span>Refresh</span>
          </button>
        </div>
      </section>

      {/* TAB 1: COUNTER COLLECTION */}
      {activeTab === "collect" && canWrite && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form onSubmit={handleCounterPayment} className={`${SURFACE_CARD} lg:col-span-7 space-y-4`}>
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  Manual Counter Fee Collection
                </h2>
                <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
                  Record Full, Partial, or Advance payments with sequential receipt numbering.
                </p>
              </div>
              <span className="rounded-full bg-[#F6F2FF] px-3 py-1 text-[11px] font-extrabold text-[#4666E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
                Next: {workspace.nextReceiptPreview}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="pay-student" className={LABEL_CLASS}>Student</label>
                <select
                  id="pay-student"
                  value={payStudentId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setPayStudentId(id);
                    const led = workspace.studentLedgers.find((l) => l.studentId === id);
                    if (payType === "FULL" && led) {
                      setPayAmountRupees(String(Math.round(led.outstandingPaise / 100)));
                    }
                  }}
                  className={INPUT_CLASS}
                >
                  {workspace.students.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.studentName} ({st.className}-{st.sectionName})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="pay-type" className={LABEL_CLASS}>Payment Type</label>
                <select
                  id="pay-type"
                  value={payType}
                  onChange={(e) => {
                    const nextType = e.target.value as FeePaymentAllocationType;
                    setPayType(nextType);
                    if (nextType === "FULL" && selectedPayLedger) {
                      setPayAmountRupees(
                        String(selectedPayLedger.outstandingPaise / 100),
                      );
                    }
                  }}
                  className={INPUT_CLASS}
                >
                  <option value="PARTIAL">Partial Payment</option>
                  <option value="FULL">Full Balance Settlement</option>
                  <option value="ADVANCE">Advance Fee Deposit</option>
                </select>
              </div>

              <div>
                <label htmlFor="pay-amount" className={LABEL_CLASS}>Amount (INR)</label>
                <input
                  id="pay-amount"
                  type="number"
                  min={1}
                  step="1"
                  required
                  readOnly={payType === "FULL"}
                  value={
                    payType === "FULL" && selectedPayLedger
                      ? String(selectedPayLedger.outstandingPaise / 100)
                      : payAmountRupees
                  }
                  onChange={(e) => setPayAmountRupees(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label htmlFor="pay-mode" className={LABEL_CLASS}>Payment Mode</label>
                <select
                  id="pay-mode"
                  value={payMode}
                  onChange={(e) => setPayMode(e.target.value as FeePaymentMode)}
                  className={INPUT_CLASS}
                >
                  <option value="CASH">Cash</option>
                  <option value="UPI">UPI</option>
                  <option value="CARD">Card</option>
                  <option value="BANK_TRANSFER">Bank Transfer</option>
                  <option value="CHEQUE">Cheque</option>
                  <option value="NETBANKING">Net Banking</option>
                </select>
              </div>

              <div>
                <label htmlFor="pay-date" className={LABEL_CLASS}>Receipt Date</label>
                <input
                  id="pay-date"
                  type="date"
                  required
                  value={payDate}
                  onChange={(e) => setPayDate(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label htmlFor="pay-head" className={LABEL_CLASS}>Fee Head / Particulars</label>
                <input
                  id="pay-head"
                  required
                  value={payHeadLabel}
                  onChange={(e) => setPayHeadLabel(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label htmlFor="pay-ref" className={LABEL_CLASS}>UTR / Cheque Ref (Optional)</label>
                <input
                  id="pay-ref"
                  value={payRefNo}
                  onChange={(e) => setPayRefNo(e.target.value)}
                  placeholder="Optional reference number"
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label htmlFor="pay-remarks" className={LABEL_CLASS}>Remarks (Optional)</label>
                <input
                  id="pay-remarks"
                  value={payRemarks}
                  onChange={(e) => setPayRemarks(e.target.value)}
                  placeholder="Counter note"
                  className={INPUT_CLASS}
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={busy || !payStudentId}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-4 py-2.5 text-xs font-extrabold text-white hover:opacity-95 disabled:opacity-50"
            >
              <HandCoins className="h-4 w-4" aria-hidden="true" />
              <span>Record Payment &amp; Issue Receipt</span>
            </button>
          </form>

          <aside className={`${SURFACE_CARD} lg:col-span-5 space-y-3`}>
            <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Selected Student Live Ledger
            </h3>
            {!selectedPayLedger ? (
              <div className={SUBTLE_BOX}>
                <p className="text-xs text-[#475569] dark:text-[#94A3B8]">Select a student to inspect dues.</p>
              </div>
            ) : (
              <div className="space-y-2 text-xs">
                {[
                  ["Student", `${selectedPayLedger.studentName} (${selectedPayLedger.admissionNumber})`],
                  ["Class", `${selectedPayLedger.className}-${selectedPayLedger.sectionName}`],
                  ["Gross Billed", formatInrFromPaise(selectedPayLedger.grossFeePaise)],
                  ["Concession", formatInrFromPaise(selectedPayLedger.concessionPaise)],
                  ["Paid So Far", formatInrFromPaise(selectedPayLedger.paidPaise)],
                  ["Outstanding Dues", formatInrFromPaise(selectedPayLedger.outstandingPaise)],
                  ["Overdue Balance", formatInrFromPaise(selectedPayLedger.overduePaise)],
                  ["Advance Credit", formatInrFromPaise(selectedPayLedger.advanceBalancePaise)],
                  ["Next Due Date", selectedPayLedger.nextDueDate || "Settled"],
                ].map(([label, value]) => (
                  <div
                    key={String(label)}
                    className="flex items-center justify-between rounded-xl border border-[#F7F9FC] bg-[#F9FAFE] px-3 py-2 dark:border-[#1E293B] dark:bg-[#0B1222]"
                  >
                    <span className="font-semibold text-[#475569] dark:text-[#94A3B8]">{label}</span>
                    <span className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{value}</span>
                  </div>
                ))}
              </div>
            )}
          </aside>
        </div>
      )}

      {/* TAB 2: LEDGERS & SEQUENTIAL RECEIPTS */}
      {activeTab === "ledgers" && (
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

      {/* TAB 3: ASSIGN & CONCESSIONS */}
      {activeTab === "assign" && canWrite && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <form onSubmit={handleAssignClassStructure} className={`${SURFACE_CARD} space-y-3`}>
            <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Class-Wise Structure Assignment
            </h2>
            <div>
              <label htmlFor="assign-struct" className={LABEL_CLASS}>Fee Structure</label>
              <select
                id="assign-struct"
                value={assignStructId}
                onChange={(e) => setAssignStructId(e.target.value)}
                className={INPUT_CLASS}
              >
                {workspace.feeStructures.length === 0 ? (
                  <option value="">No fee structures created yet</option>
                ) : (
                  workspace.feeStructures.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.className} &middot; {formatInrFromPaise(s.totalAmountPaise)})
                    </option>
                  ))
                )}
              </select>
            </div>
            <div>
              <label htmlFor="assign-class-override" className={LABEL_CLASS}>Target Class (Optional)</label>
              <select
                id="assign-class-override"
                value={assignClassOverride}
                onChange={(e) => setAssignClassOverride(e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="">Use Structure Default Class</option>
                {workspace.classes.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              disabled={busy || workspace.feeStructures.length === 0}
              className="w-full rounded-xl bg-[#7A38E5] py-2.5 text-xs font-extrabold text-white hover:bg-[#4666E5] disabled:opacity-50"
            >
              Assign to Class Students
            </button>
          </form>

          <form onSubmit={handleAssignStudentFee} className={`${SURFACE_CARD} space-y-3`}>
            <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Student-Wise Fee Assignment
            </h2>
            <div>
              <label htmlFor="single-student" className={LABEL_CLASS}>Student</label>
              <select
                id="single-student"
                value={singleStudentId}
                onChange={(e) => setSingleStudentId(e.target.value)}
                className={INPUT_CLASS}
              >
                {workspace.students.map((st) => (
                  <option key={st.id} value={st.id}>{st.studentName} ({st.className})</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="single-head" className={LABEL_CLASS}>Fee Head</label>
              <select
                id="single-head"
                value={singleHeadId}
                onChange={(e) => setSingleHeadId(e.target.value)}
                className={INPUT_CLASS}
              >
                {workspace.feeHeads.length === 0 ? (
                  <option value="">Create fee head first</option>
                ) : (
                  workspace.feeHeads.map((h) => (
                    <option key={h.id} value={h.id}>{h.name} ({h.category})</option>
                  ))
                )}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="single-amt" className={LABEL_CLASS}>Amount (INR)</label>
                <input
                  id="single-amt"
                  type="number"
                  min={1}
                  value={singleAmountRupees}
                  onChange={(e) => setSingleAmountRupees(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label htmlFor="single-due" className={LABEL_CLASS}>Due Date</label>
                <input
                  id="single-due"
                  type="date"
                  value={singleDueDate}
                  onChange={(e) => setSingleDueDate(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={busy || workspace.feeHeads.length === 0}
              className="w-full rounded-xl bg-[#7A38E5] py-2.5 text-xs font-extrabold text-white hover:bg-[#4666E5] disabled:opacity-50"
            >
              Assign Fee Item
            </button>
          </form>

          <form onSubmit={handleApplyConcession} className={`${SURFACE_CARD} space-y-3`}>
            <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Basic Fee Concession Entry
            </h2>
            <div>
              <label htmlFor="conc-student" className={LABEL_CLASS}>Student</label>
              <select
                id="conc-student"
                value={concessionStudentId}
                onChange={(e) => setConcessionStudentId(e.target.value)}
                className={INPUT_CLASS}
              >
                {workspace.students.map((st) => (
                  <option key={st.id} value={st.id}>{st.studentName} ({st.className})</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="conc-type" className={LABEL_CLASS}>Type</label>
                <select
                  id="conc-type"
                  value={concessionType}
                  onChange={(e) => setConcessionType(e.target.value as "FLAT_PAISE" | "PERCENTAGE")}
                  className={INPUT_CLASS}
                >
                  <option value="FLAT_PAISE">Flat INR</option>
                  <option value="PERCENTAGE">Percentage (%)</option>
                </select>
              </div>
              <div>
                <label htmlFor="conc-val" className={LABEL_CLASS}>Value</label>
                <input
                  id="conc-val"
                  type="number"
                  min={1}
                  value={concessionValue}
                  onChange={(e) => setConcessionValue(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
            </div>
            <div>
              <label htmlFor="conc-reason" className={LABEL_CLASS}>Reason</label>
              <input
                id="conc-reason"
                required
                value={concessionReason}
                onChange={(e) => setConcessionReason(e.target.value)}
                placeholder="e.g. Sibling concession / Merit scholarship"
                className={INPUT_CLASS}
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-emerald-600 py-2.5 text-xs font-extrabold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              Apply Fee Concession
            </button>
          </form>
        </div>
      )}

      {/* TAB 4: FEE HEADS & STRUCTURES */}
      {activeTab === "structures" && canWrite && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <form onSubmit={handleCreateHead} className={`${SURFACE_CARD} space-y-3`}>
              <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Create Fee Head &amp; Category
              </h2>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="head-code" className={LABEL_CLASS}>Code</label>
                  <input id="head-code" required value={headCode} onChange={(e) => setHeadCode(e.target.value)} className={INPUT_CLASS} />
                </div>
                <div>
                  <label htmlFor="head-name" className={LABEL_CLASS}>Fee Head Name</label>
                  <input id="head-name" required value={headName} onChange={(e) => setHeadName(e.target.value)} className={INPUT_CLASS} />
                </div>
                <div>
                  <label htmlFor="head-cat" className={LABEL_CLASS}>Category</label>
                  <select
                    id="head-cat"
                    value={headCategory}
                    onChange={(e) => setHeadCategory(e.target.value as FeeHeadCategory)}
                    className={INPUT_CLASS}
                  >
                    {["TUITION", "ADMISSION", "TRANSPORT", "EXAM", "LIBRARY", "LABORATORY", "SPORTS", "MISCELLANEOUS"].map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="head-freq" className={LABEL_CLASS}>Frequency</label>
                  <select
                    id="head-freq"
                    value={headFrequency}
                    onChange={(e) => setHeadFrequency(e.target.value as FeeHeadFrequency)}
                    className={INPUT_CLASS}
                  >
                    {["MONTHLY", "QUARTERLY", "TERM", "ANNUAL", "ONE_TIME"].map((f) => (
                      <option key={f} value={f}>{f}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="head-amt" className={LABEL_CLASS}>Default Amount (INR)</label>
                <input id="head-amt" type="number" min={0} required value={headAmountRupees} onChange={(e) => setHeadAmountRupees(e.target.value)} className={INPUT_CLASS} />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#7A38E5] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#4666E5]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add Fee Head</span>
              </button>
            </form>

            <form onSubmit={handleCreateStructure} className={`${SURFACE_CARD} space-y-3`}>
              <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Create Class Fee Structure
              </h2>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="struct-name" className={LABEL_CLASS}>Structure Name</label>
                  <input id="struct-name" required value={structName} onChange={(e) => setStructName(e.target.value)} className={INPUT_CLASS} />
                </div>
                <div>
                  <label htmlFor="struct-class" className={LABEL_CLASS}>Class</label>
                  <select id="struct-class" value={structClass} onChange={(e) => setStructClass(e.target.value)} className={INPUT_CLASS}>
                    <option value="ALL">All Classes</option>
                    {workspace.classes.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="struct-head" className={LABEL_CLASS}>Fee Head</label>
                  <select id="struct-head" value={structHeadId} onChange={(e) => setStructHeadId(e.target.value)} className={INPUT_CLASS}>
                    {workspace.feeHeads.length === 0 ? (
                      <option value="">Add a Fee Head first</option>
                    ) : (
                      workspace.feeHeads.map((h) => (
                        <option key={h.id} value={h.id}>{h.name}</option>
                      ))
                    )}
                  </select>
                </div>
                <div>
                  <label htmlFor="struct-amt" className={LABEL_CLASS}>Amount (INR)</label>
                  <input id="struct-amt" type="number" min={1} required value={structLineRupees} onChange={(e) => setStructLineRupees(e.target.value)} className={INPUT_CLASS} />
                </div>
                <div>
                  <label htmlFor="struct-due" className={LABEL_CLASS}>Due Date</label>
                  <input id="struct-due" type="date" required value={structDueDate} onChange={(e) => setStructDueDate(e.target.value)} className={INPUT_CLASS} />
                </div>
                <div>
                  <label htmlFor="struct-ay" className={LABEL_CLASS}>Academic Year</label>
                  <input id="struct-ay" required value={structYear} onChange={(e) => setStructYear(e.target.value)} className={INPUT_CLASS} />
                </div>
              </div>
              <button
                type="submit"
                disabled={busy || workspace.feeHeads.length === 0}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#7A38E5] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#4666E5] disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Save Fee Structure</span>
              </button>
            </form>
          </div>

          <section className={SURFACE_CARD}>
            <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Configured Fee Heads ({workspace.feeHeads.length}) &amp; Structures ({workspace.feeStructures.length})
            </h3>
            <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
              {workspace.feeStructures.map((st) => (
                <div key={st.id} className={SUBTLE_BOX}>
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{st.name}</p>
                    <span className="text-xs font-black text-[#4666E5] dark:text-[#C4B5FD]">
                      {formatInrFromPaise(st.totalAmountPaise)}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                    {st.className} &middot; {st.academicYear} &middot; {st.lines.length} fee line(s)
                  </p>
                </div>
              ))}
            </div>
          </section>
        </div>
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
    </div>
  );
}
