"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  Eye,
  FileDown,
  Filter,
  History,
  Receipt,
  RotateCcw,
  Search,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { formatInrFromPaise } from "@/modules/fees/calculator";
import type {
  FeePaymentAllocationType,
  FeePaymentMode,
  FeeReceiptPaymentRecord,
  FeesWorkspaceSnapshot,
} from "@/modules/fees/types";

interface FeeCollectionPanelProps {
  workspace: FeesWorkspaceSnapshot;
  canWrite: boolean;
  busy: boolean;
  onPostAction: (payload: Record<string, unknown>, successText: string) => Promise<unknown>;
  initialStudentId?: string | null;
}

const PAYMENT_MODE_LABELS: Record<FeePaymentMode, string> = {
  CASH: "Cash",
  UPI: "UPI",
  CARD: "Card",
  BANK_TRANSFER: "Bank Transfer",
  CHEQUE: "Cheque",
  NETBANKING: "NetBanking",
};

function formatDisplayDate(isoDate: string): string {
  const parsed = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function FeeCollectionPanel({
  workspace,
  canWrite,
  busy,
  onPostAction,
  initialStudentId,
}: FeeCollectionPanelProps) {
  const [selectedYear, setSelectedYear] = useState(workspace.currentAcademicYear);
  const [selectedClass, setSelectedClass] = useState("ALL");
  const [selectedStudentId, setSelectedStudentId] = useState(
    initialStudentId || (workspace.students[0]?.id ?? ""),
  );

  useEffect(() => {
    if (initialStudentId && workspace.students.some((s) => s.id === initialStudentId)) {
      setSelectedClass("ALL");
      setSelectedStudentId(initialStudentId);
    }
  }, [initialStudentId, workspace.students]);
  const [payType, setPayType] = useState<FeePaymentAllocationType>("FULL");
  const [payMode, setPayMode] = useState<FeePaymentMode>("UPI");
  const [payAmountRupees, setPayAmountRupees] = useState("");
  const [payRefNo, setPayRefNo] = useState("");
  const [payRemarks, setPayRemarks] = useState("");
  const [payDate, setPayDate] = useState(workspace.reportDate);

  const [historySearch, setHistorySearch] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [filterType, setFilterType] = useState<"ALL" | FeePaymentAllocationType>("ALL");
  const [filterMode, setFilterMode] = useState<"ALL" | FeePaymentMode>("ALL");
  const [filterStatus, setFilterStatus] = useState<"ALL" | "SUCCESS" | "REVERSED">("ALL");

  const [viewingReceipt, setViewingReceipt] = useState<FeeReceiptPaymentRecord | null>(null);
  const [reversingPayment, setReversingPayment] = useState<FeeReceiptPaymentRecord | null>(null);
  const [reversalReason, setReversalReason] = useState("");

  const filteredStudents = useMemo(() => {
    return workspace.students.filter((st) =>
      selectedClass === "ALL" ? true : st.className === selectedClass,
    );
  }, [workspace.students, selectedClass]);

  const activeStudent = useMemo(() => {
    return (
      filteredStudents.find((s) => s.id === selectedStudentId) ??
      filteredStudents[0] ??
      workspace.students[0] ??
      null
    );
  }, [filteredStudents, selectedStudentId, workspace.students]);

  const activeLedger = useMemo(() => {
    if (!activeStudent) return null;
    return workspace.studentLedgers.find((l) => l.studentId === activeStudent.id) ?? null;
  }, [activeStudent, workspace.studentLedgers]);

  const studentAssignments = useMemo(() => {
    if (!activeStudent) return [];
    return workspace.assignments.filter((a) => a.studentId === activeStudent.id);
  }, [activeStudent, workspace.assignments]);

  const totalDuePaise = activeLedger?.outstandingPaise ?? 0;

  const effectivePayingPaise = useMemo(() => {
    if (payType === "FULL" && !payAmountRupees) {
      return totalDuePaise;
    }
    const num = Number(payAmountRupees);
    if (!Number.isFinite(num) || num < 0) return 0;
    return Math.round(num * 100);
  }, [payType, payAmountRupees, totalDuePaise]);

  const balanceAfterPaymentPaise = Math.max(0, totalDuePaise - effectivePayingPaise);

  const kpis = useMemo(() => {
    const validPayments = workspace.payments.filter((p) => !p.isReversed);
    return {
      totalStudents: workspace.students.length,
      feesCollectedCount: validPayments.length,
      amountCollectedPaise: workspace.totals.collectedPaise,
      outstandingDuesPaise: workspace.totals.outstandingPaise,
      advancePaymentsPaise: workspace.totals.advanceBalancePaise,
    };
  }, [workspace.students.length, workspace.payments, workspace.totals]);

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return workspace.payments.filter((p) => {
      if (
        q &&
        !p.studentName.toLowerCase().includes(q) &&
        !p.receiptNumber.toLowerCase().includes(q) &&
        !(p.referenceNo ?? "").toLowerCase().includes(q)
      ) {
        return false;
      }
      if (filterType !== "ALL" && p.paymentType !== filterType) return false;
      if (filterMode !== "ALL" && p.paymentMode !== filterMode) return false;
      if (filterStatus === "SUCCESS" && p.isReversed) return false;
      if (filterStatus === "REVERSED" && !p.isReversed) return false;
      return true;
    });
  }, [workspace.payments, historySearch, filterType, filterMode, filterStatus]);

  function handleResetForm() {
    setPayType("FULL");
    setPayMode("UPI");
    setPayAmountRupees("");
    setPayRefNo("");
    setPayRemarks("");
    setPayDate(workspace.reportDate);
  }

  async function handleCollectSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canWrite || !activeStudent) return;
    if (effectivePayingPaise < 100) return;

    const res = await onPostAction(
      {
        action: "RECORD_COUNTER_PAYMENT",
        studentId: activeStudent.id,
        idempotencyKey: `cnt-${activeStudent.id}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        paymentType: payType,
        amountPaise: effectivePayingPaise,
        paymentDate: payDate,
        paymentMode: payMode,
        feeHeadLabel:
          studentAssignments[0]?.feeHeadName ?? "Tuition & Academic Fee",
        referenceNo: payRefNo.trim() || null,
        remarks: payRemarks.trim() || null,
      },
      "Payment recorded and sequential fee receipt generated.",
    );
    if (res) {
      setPayAmountRupees("");
      setPayRefNo("");
      setPayRemarks("");
    }
  }

  async function handleReverseSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canWrite || !reversingPayment) return;
    const res = await onPostAction(
      {
        action: "REVERSE_PAYMENT",
        paymentId: reversingPayment.id,
        reason: reversalReason.trim(),
      },
      `Reversed receipt ${reversingPayment.receiptNumber}.`,
    );
    if (res) {
      setReversingPayment(null);
      setReversalReason("");
    }
  }

  return (
    <div className="space-y-4">
      {/* 5 KPI Summary Cards */}
      <section aria-label="Fee Collection KPIs" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-[18px] border border-[#E2E8F0] bg-white p-3.5 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F3EEFF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
              <Users className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {kpis.totalStudents}
              </p>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                Total Students
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-[18px] border border-[#D1FAE5] bg-emerald-50/40 p-3.5 shadow-xs dark:border-emerald-900/60 dark:bg-[#0F172A]">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
              <CreditCard className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {kpis.feesCollectedCount}
              </p>
              <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                Fees Collected
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-[18px] border border-[#FEF3C7] bg-amber-50/40 p-3.5 shadow-xs dark:border-amber-900/60 dark:bg-[#0F172A]">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300">
              <Clock className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {formatInrFromPaise(kpis.amountCollectedPaise)}
              </p>
              <p className="truncate text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                Amount Collected
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-[18px] border border-[#FFE4E6] bg-rose-50/40 p-3.5 shadow-xs dark:border-rose-900/60 dark:bg-[#0F172A]">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {formatInrFromPaise(kpis.outstandingDuesPaise)}
              </p>
              <p className="truncate text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                Outstanding Dues
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-[18px] border border-[#DBEAFE] bg-sky-50/40 p-3.5 shadow-xs dark:border-sky-900/60 dark:bg-[#0F172A]">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300">
              <Receipt className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {formatInrFromPaise(kpis.advancePaymentsPaise)}
              </p>
              <p className="truncate text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                Advance Payments
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 2-Column Collection Workspace */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Left: Collect Fees Form */}
        <section className="lg:col-span-7 rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                <Wallet className="h-4 w-4 text-[#7A38E5]" aria-hidden="true" />
                Collect Fees
              </h2>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                <span>Manual Counter Fee Collection</span> &middot; Next: {workspace.nextReceiptPreview}
              </p>
            </div>
            {!canWrite && (
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                Read-Only Role
              </span>
            )}
          </div>

          <form onSubmit={(e) => void handleCollectSubmit(e)} className="mt-4 space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="collect-year" className="mb-1 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  Academic Year <span className="text-rose-500">*</span>
                </label>
                <select
                  id="collect-year"
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(e.target.value)}
                  className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs font-semibold text-[#0F172A] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                >
                  <option value={workspace.currentAcademicYear}>{workspace.currentAcademicYear}</option>
                </select>
              </div>

              <div>
                <label htmlFor="collect-class" className="mb-1 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  Class &amp; Section <span className="text-rose-500">*</span>
                </label>
                <select
                  id="collect-class"
                  value={selectedClass}
                  onChange={(e) => setSelectedClass(e.target.value)}
                  className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs font-semibold text-[#0F172A] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                >
                  <option value="ALL">All Classes</option>
                  {workspace.classes.map((cls) => (
                    <option key={cls} value={cls}>
                      {cls}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="collect-student" className="mb-1 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  Student <span className="text-rose-500">*</span>
                </label>
                <select
                  id="collect-student"
                  value={activeStudent?.id ?? ""}
                  onChange={(e) => setSelectedStudentId(e.target.value)}
                  className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs font-semibold text-[#0F172A] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                >
                  {filteredStudents.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.admissionNumber} &ndash; {st.studentName}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Payment Details Box */}
            <div className="rounded-[16px] border border-[#EDE9FE] bg-[#F5F3FF]/50 p-4 space-y-3 dark:border-[#2E1065] dark:bg-[#161B33]">
              <h3 className="text-xs font-extrabold text-[#4C1D95] dark:text-[#C4B5FD]">
                Payment Details
              </h3>

              <div>
                <p className="mb-1.5 text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                  Payment Type
                </p>
                <div className="grid gap-2 sm:grid-cols-3">
                  {[
                    { id: "FULL" as const, label: "Full Payment" },
                    { id: "PARTIAL" as const, label: "Partial Payment" },
                    { id: "ADVANCE" as const, label: "Advance Payment" },
                  ].map((opt) => (
                    <label
                      key={opt.id}
                      className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                        payType === opt.id
                          ? "border-[#7A38E5] bg-white text-[#7A38E5] shadow-2xs dark:bg-[#0F172A] dark:text-[#C4B5FD]"
                          : "border-[#E2E8F0] bg-white/60 text-[#475569] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#94A3B8]"
                      }`}
                    >
                      <input
                        type="radio"
                        name="collectPayType"
                        checked={payType === opt.id}
                        onChange={() => {
                          setPayType(opt.id);
                          if (opt.id === "FULL") setPayAmountRupees("");
                        }}
                        className="h-3.5 w-3.5 accent-[#7A38E5]"
                      />
                      <span>{opt.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="collect-method" className="mb-1 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    Payment Method <span className="text-rose-500">*</span>
                  </label>
                  <select
                    id="collect-method"
                    value={payMode}
                    onChange={(e) => setPayMode(e.target.value as FeePaymentMode)}
                    className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                  >
                    {(Object.keys(PAYMENT_MODE_LABELS) as FeePaymentMode[]).map((m) => (
                      <option key={m} value={m}>
                        {PAYMENT_MODE_LABELS[m]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="collect-ref" className="mb-1 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    Transaction Ref. (Optional)
                  </label>
                  <input
                    id="collect-ref"
                    placeholder="Enter transaction/reference ID"
                    value={payRefNo}
                    onChange={(e) => setPayRefNo(e.target.value)}
                    className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] placeholder:text-[#94A3B8] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="collect-remarks" className="mb-1 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  Remarks (Optional)
                </label>
                <input
                  id="collect-remarks"
                  placeholder="Add remarks (e.g., online payment, cash, etc.)"
                  value={payRemarks}
                  onChange={(e) => setPayRemarks(e.target.value)}
                  className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] placeholder:text-[#94A3B8] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                />
              </div>
            </div>

            {canWrite && (
              <div className="flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={handleResetForm}
                  className="rounded-xl border border-[#E2E8F0] px-4 py-2 text-xs font-bold text-[#475569] hover:bg-[#F7F9FC] dark:border-[#334155] dark:text-[#CBD5E1]"
                >
                  Reset
                </button>
                <button
                  type="submit"
                  disabled={busy || !activeStudent || effectivePayingPaise < 100}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#7A38E5] px-4 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-[#5E28C6] disabled:opacity-50"
                >
                  <CreditCard className="h-3.5 w-3.5" aria-hidden="true" />
                  Collect Payment &amp; Generate Receipt
                </button>
              </div>
            )}
          </form>
        </section>

        {/* Right: Student Profile & Fee Details */}
        <section className="lg:col-span-5 rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          {activeStudent ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-[#F1F5F9] pb-3 dark:border-[#1E293B]">
                <div className="flex items-center gap-3">
                  <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#EDE9FE] text-sm font-extrabold text-[#6D28D9] dark:bg-[#2E1065] dark:text-[#C4B5FD]">
                    {activeStudent.studentName
                      .split(" ")
                      .map((w) => w[0])
                      .slice(0, 2)
                      .join("")}
                  </span>
                  <div>
                    <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      {activeStudent.studentName}
                    </h3>
                    <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                      {activeStudent.admissionNumber} | {activeStudent.className} &ndash;{" "}
                      {activeStudent.sectionName}
                    </p>
                  </div>
                </div>
                <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
                  Active
                </span>
              </div>

              <div>
                <h4 className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  Fee Details
                </h4>
                <div className="mt-2 overflow-x-auto">
                  <table className="min-w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#E2E8F0] text-[11px] text-[#64748B] dark:border-[#1E293B] dark:text-[#94A3B8]">
                        <th className="py-1.5 pr-2">Fee Head</th>
                        <th className="py-1.5 pr-2">Amount (₹)</th>
                        <th className="py-1.5 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                      {studentAssignments.length === 0 ? (
                        <tr>
                          <td colSpan={3} className="py-4 text-center text-[#64748B] dark:text-[#94A3B8]">
                            No fee heads assigned yet.
                          </td>
                        </tr>
                      ) : (
                        studentAssignments.map((asg) => (
                          <tr key={asg.id}>
                            <td className="py-2 pr-2 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                              {asg.feeHeadName}
                            </td>
                            <td className="py-2 pr-2 font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                              {formatInrFromPaise(asg.amountPaise)}
                            </td>
                            <td className="py-2 text-right">
                              <span
                                className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                  totalDuePaise === 0
                                    ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300"
                                    : "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300"
                                }`}
                              >
                                {totalDuePaise === 0 ? "Paid" : "Due"}
                              </span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="rounded-[16px] border border-[#EDE9FE] bg-[#F5F3FF]/60 p-3.5 space-y-2.5 text-xs dark:border-[#2E1065] dark:bg-[#161B33]">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#475569] dark:text-[#94A3B8]">Total Due</span>
                  <span className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    {formatInrFromPaise(totalDuePaise)}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <label htmlFor="collect-paying-amt" className="font-bold text-[#475569] dark:text-[#94A3B8]">
                    Paying Amount (₹)
                  </label>
                  <input
                    id="collect-paying-amt"
                    type="number"
                    min={0}
                    value={
                      payType === "FULL" && !payAmountRupees
                        ? String(Math.round(totalDuePaise / 100))
                        : payAmountRupees
                    }
                    onChange={(e) => setPayAmountRupees(e.target.value)}
                    className="w-32 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-right text-xs font-extrabold text-[#0F172A] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                  />
                </div>

                <div className="flex items-center justify-between border-t border-[#DDD6FE] pt-2 dark:border-[#3B0764]">
                  <span className="font-bold text-[#475569] dark:text-[#94A3B8]">
                    Balance After Payment
                  </span>
                  <span className="font-extrabold text-emerald-600 dark:text-emerald-400">
                    {formatInrFromPaise(balanceAfterPaymentPaise)}
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <p className="py-4 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
              Select a student to view fee details.
            </p>
          )}
        </section>
      </div>

      {/* Bottom: Fee Collection History */}
      <section className="rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            <History className="h-4 w-4 text-[#7A38E5]" aria-hidden="true" />
            Fee Collection History
          </h2>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B] dark:text-[#94A3B8]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder="Search by student name, receipt no. or transaction ID..."
                aria-label="Search fee collection history"
                className="w-64 rounded-[12px] border border-[#E2E8F0] bg-[#F8FAFC] pl-10 pr-3 py-2 text-xs font-semibold text-[#0F172A] placeholder:text-[#64748B] focus:border-[#7A38E5] focus:outline-none dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC] dark:placeholder:text-[#94A3B8]"
              />
            </div>

            <button
              type="button"
              onClick={() => setShowFilters((p) => !p)}
              className="inline-flex items-center gap-1.5 rounded-[12px] border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-bold text-[#0F172A] hover:bg-[#F7F9FC] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
            >
              <Filter className="h-3.5 w-3.5 text-[#7A38E5]" aria-hidden="true" />
              Filters
            </button>

            <a
              href={`/api/school/fees/reports/csv?reportDate=${encodeURIComponent(workspace.reportDate)}`}
              className="inline-flex items-center gap-1.5 rounded-[12px] border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-bold text-[#0F172A] hover:bg-[#F7F9FC] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
            >
              <Download className="h-3.5 w-3.5 text-[#7A38E5]" aria-hidden="true" />
              Export
            </a>
          </div>
        </div>

        {showFilters && (
          <div className="mt-3 grid gap-3 rounded-[14px] border border-[#E2E8F0] bg-[#F8FAFC] p-3 sm:grid-cols-3 dark:border-[#1E293B] dark:bg-[#0B1222]">
            <select
              aria-label="Filter Payment Type"
              value={filterType}
              onChange={(e) => setFilterType(e.target.value as "ALL" | FeePaymentAllocationType)}
              className="rounded-[10px] border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0F172A] dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#F8FAFC]"
            >
              <option value="ALL">All Payment Types</option>
              <option value="FULL">Full Payment</option>
              <option value="PARTIAL">Partial Payment</option>
              <option value="ADVANCE">Advance Payment</option>
            </select>

            <select
              aria-label="Filter Payment Method"
              value={filterMode}
              onChange={(e) => setFilterMode(e.target.value as "ALL" | FeePaymentMode)}
              className="rounded-[10px] border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0F172A] dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#F8FAFC]"
            >
              <option value="ALL">All Payment Methods</option>
              {(Object.keys(PAYMENT_MODE_LABELS) as FeePaymentMode[]).map((m) => (
                <option key={m} value={m}>
                  {PAYMENT_MODE_LABELS[m]}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter Payment Status"
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as "ALL" | "SUCCESS" | "REVERSED")}
              className="rounded-[10px] border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0F172A] dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#F8FAFC]"
            >
              <option value="ALL">All Statuses</option>
              <option value="SUCCESS">Success</option>
              <option value="REVERSED">Reversed</option>
            </select>
          </div>
        )}

        <div className="mt-4 overflow-x-auto">
          <table className="min-w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-[11px] font-bold text-[#64748B] dark:border-[#1E293B] dark:text-[#94A3B8]">
                <th className="py-2.5 pr-3">#</th>
                <th className="py-2.5 pr-3">Receipt No.</th>
                <th className="py-2.5 pr-3">Date &amp; Time</th>
                <th className="py-2.5 pr-3">Student</th>
                <th className="py-2.5 pr-3">Class</th>
                <th className="py-2.5 pr-3">Payment Type</th>
                <th className="py-2.5 pr-3">Method</th>
                <th className="py-2.5 pr-3">Amount (₹)</th>
                <th className="py-2.5 pr-3">Status</th>
                <th className="py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
              {filteredHistory.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-4 text-center text-[#64748B] dark:text-[#94A3B8]">
                    No fee collections recorded yet.
                  </td>
                </tr>
              ) : (
                filteredHistory.map((p, idx) => (
                  <tr key={p.id} className="hover:bg-[#F8FAFC] dark:hover:bg-[#0B1222]/60">
                    <td className="py-3 pr-3 font-semibold text-[#64748B] dark:text-[#94A3B8]">
                      {idx + 1}
                    </td>
                    <td className="py-3 pr-3 font-bold text-[#7A38E5] dark:text-[#C4B5FD]">
                      {p.receiptNumber}
                    </td>
                    <td className="py-3 pr-3 text-[#475569] dark:text-[#94A3B8]">
                      {formatDisplayDate(p.paymentDate)}
                    </td>
                    <td className="py-3 pr-3 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      {p.studentName}
                    </td>
                    <td className="py-3 pr-3 text-[#475569] dark:text-[#CBD5E1]">
                      {p.className} &ndash; {p.sectionName}
                    </td>
                    <td className="py-3 pr-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                          p.paymentType === "FULL"
                            ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300"
                            : p.paymentType === "PARTIAL"
                              ? "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300"
                              : "bg-sky-100 text-sky-800 dark:bg-sky-950/70 dark:text-sky-300"
                        }`}
                      >
                        {p.paymentType === "FULL"
                          ? "Full Payment"
                          : p.paymentType === "PARTIAL"
                            ? "Partial Payment"
                            : "Advance Payment"}
                      </span>
                    </td>
                    <td className="py-3 pr-3 font-semibold text-[#475569] dark:text-[#CBD5E1]">
                      {PAYMENT_MODE_LABELS[p.paymentMode] ?? p.paymentMode}
                    </td>
                    <td className="py-3 pr-3 font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      {formatInrFromPaise(p.amountPaise)}
                    </td>
                    <td className="py-3 pr-3">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                          p.isReversed
                            ? "bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300"
                            : "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300"
                        }`}
                      >
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        {p.isReversed ? "Reversed" : "Success"}
                      </span>
                    </td>
                    <td className="py-3 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setViewingReceipt(p)}
                          aria-label={`View receipt ${p.receiptNumber}`}
                          title="View Receipt"
                          className="rounded-lg p-1.5 text-[#7A38E5] hover:bg-[#F3EEFF] dark:text-[#C4B5FD] dark:hover:bg-[#1D1538]"
                        >
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>

                        <a
                          href={`/api/school/fees/receipt/pdf?receiptNumber=${encodeURIComponent(p.receiptNumber)}`}
                          aria-label={`Download PDF ${p.receiptNumber}`}
                          title="Download Receipt PDF"
                          className="rounded-lg p-1.5 text-[#4666E5] hover:bg-[#EEF2FF] dark:text-[#93C5FD] dark:hover:bg-[#1E293B]"
                        >
                          <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                        </a>

                        {canWrite && !p.isReversed && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => setReversingPayment(p)}
                            aria-label={`Reverse ${p.receiptNumber}`}
                            title="Reverse Payment"
                            className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 disabled:opacity-40 dark:text-rose-400 dark:hover:bg-rose-950/60"
                          >
                            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* View Receipt Modal */}
      {viewingReceipt && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="view-receipt-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-[22px] border border-[#E2E8F0] bg-white p-4 shadow-2xl dark:border-[#1E293B] dark:bg-[#0F172A]">
            <div className="flex items-start justify-between border-b border-[#F1F5F9] pb-3 dark:border-[#1E293B]">
              <div>
                <h3 id="view-receipt-title" className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  Receipt {viewingReceipt.receiptNumber}
                </h3>
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                  {viewingReceipt.studentName} &middot; {viewingReceipt.className} - {viewingReceipt.sectionName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewingReceipt(null)}
                aria-label="Close receipt modal"
                className="rounded-lg p-1 text-[#64748B] hover:bg-[#F7F9FC] dark:text-[#94A3B8]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <dl className="mt-4 divide-y divide-[#F1F5F9] text-xs dark:divide-[#1E293B]">
              <div className="flex justify-between py-2">
                <dt className="text-[#64748B] dark:text-[#94A3B8]">Amount Paid</dt>
                <dd className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {formatInrFromPaise(viewingReceipt.amountPaise)}
                </dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-[#64748B] dark:text-[#94A3B8]">Payment Mode</dt>
                <dd className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {PAYMENT_MODE_LABELS[viewingReceipt.paymentMode]}
                </dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-[#64748B] dark:text-[#94A3B8]">Date</dt>
                <dd className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {formatDisplayDate(viewingReceipt.paymentDate)}
                </dd>
              </div>
            </dl>
            <div className="mt-4 flex justify-end gap-2">
              <a
                href={`/api/school/fees/receipt/pdf?receiptNumber=${encodeURIComponent(viewingReceipt.receiptNumber)}`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#7A38E5] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#5E28C6]"
              >
                <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                Download PDF
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Reverse Payment Modal (Write Roles Only) */}
      {reversingPayment && canWrite && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reverse-pay-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-[22px] border border-[#E2E8F0] bg-white p-4 shadow-2xl dark:border-[#1E293B] dark:bg-[#0F172A]">
            <h3 id="reverse-pay-title" className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Reverse Receipt {reversingPayment.receiptNumber}
            </h3>
            <form onSubmit={(e) => void handleReverseSubmit(e)} className="mt-4 space-y-3">
              <div>
                <label htmlFor="reverse-reason-input" className="mb-1 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  Reversal Reason <span className="text-rose-500">*</span>
                </label>
                <input
                  id="reverse-reason-input"
                  required
                  minLength={3}
                  placeholder="e.g., Cheque bounced / wrong entry"
                  value={reversalReason}
                  onChange={(e) => setReversalReason(e.target.value)}
                  className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReversingPayment(null)}
                  className="rounded-xl border border-[#E2E8F0] px-4 py-2 text-xs font-bold text-[#475569] dark:border-[#334155] dark:text-[#CBD5E1]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-rose-700 disabled:opacity-50"
                >
                  Confirm Reversal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
