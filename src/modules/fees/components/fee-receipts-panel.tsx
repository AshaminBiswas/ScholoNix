"use client";

import React, { useMemo, useState } from "react";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Eye,
  FileDown,
  IndianRupee,
  Plus,
  Printer,
  Receipt,
  RotateCcw,
  Search,
  X,
  XCircle,
} from "lucide-react";
import { formatInrFromPaise } from "@/modules/fees/calculator";
import type {
  FeePaymentAllocationType,
  FeePaymentMode,
  FeePaymentOrderRecord,
  FeeReceiptPaymentRecord,
  FeesWorkspaceSnapshot,
} from "@/modules/fees/types";
import type { FeesWorkspaceTab } from "@/modules/fees/components/fees-plan-micro-strip";

interface FeeReceiptsPanelProps {
  workspace: FeesWorkspaceSnapshot;
  canWrite: boolean;
  busy: boolean;
  onPostAction: (payload: Record<string, unknown>, successText: string) => Promise<unknown>;
  onSelectTab: (tab: FeesWorkspaceTab) => void;
}

const PAYMENT_MODE_LABELS: Record<FeePaymentMode, string> = {
  CASH: "Cash",
  UPI: "UPI",
  CARD: "Card",
  BANK_TRANSFER: "Bank Transfer",
  CHEQUE: "Cheque",
  NETBANKING: "NetBanking",
};

const PAGE_SIZE = 10;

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

export function FeeReceiptsPanel({
  workspace,
  canWrite,
  busy,
  onPostAction,
  onSelectTab,
}: FeeReceiptsPanelProps) {
  const [selectedYear, setSelectedYear] = useState(workspace.currentAcademicYear);
  const [selectedClass, setSelectedClass] = useState("ALL");
  const [selectedSection, setSelectedSection] = useState("ALL");
  const [studentQuery, setStudentQuery] = useState("");
  const [paymentType, setPaymentType] = useState<"ALL" | FeePaymentAllocationType>("ALL");
  const [paymentMethod, setPaymentMethod] = useState<"ALL" | FeePaymentMode>("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "SUCCESS" | "REVERSED">("ALL");
  const [dateRange, setDateRange] = useState<"ALL" | "TODAY" | "THIS_MONTH">("ALL");
  const [page, setPage] = useState(1);

  const [viewingReceipt, setViewingReceipt] = useState<FeeReceiptPaymentRecord | null>(null);
  const [reversingPayment, setReversingPayment] = useState<FeeReceiptPaymentRecord | null>(null);
  const [reversalReason, setReversalReason] = useState("");
  const [rejectingOrder, setRejectingOrder] = useState<FeePaymentOrderRecord | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  const actionableOrders = useMemo(
    () =>
      (workspace.paymentOrders ?? []).filter(
        (o) =>
          o.status === "AWAITING_VERIFICATION" ||
          o.status === "INITIATED" ||
          o.status === "AMOUNT_MISMATCH",
      ),
    [workspace.paymentOrders],
  );

  const availableSections = useMemo(() => {
    const set = new Set<string>();
    for (const p of workspace.payments) {
      if (selectedClass === "ALL" || p.className === selectedClass) {
        if (p.sectionName) set.add(p.sectionName);
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [workspace.payments, selectedClass]);

  const kpis = useMemo(() => {
    const total = workspace.payments.length;
    const successful = workspace.payments.filter((p) => !p.isReversed).length;
    const reversed = total - successful;
    const pendingStudents = workspace.studentLedgers.filter((l) => l.outstandingPaise > 0).length;
    return {
      total,
      successful,
      pendingStudents,
      reversed,
      totalCollectedPaise: workspace.totals.collectedPaise,
    };
  }, [workspace.payments, workspace.studentLedgers, workspace.totals.collectedPaise]);

  const filteredReceipts = useMemo(() => {
    const q = studentQuery.trim().toLowerCase();
    const monthPrefix = workspace.reportDate.slice(0, 7);
    return workspace.payments.filter((p) => {
      if (selectedYear && p.academicYear && p.academicYear !== selectedYear) return false;
      if (selectedClass !== "ALL" && p.className !== selectedClass) return false;
      if (selectedSection !== "ALL" && p.sectionName !== selectedSection) return false;
      if (
        q &&
        !p.studentName.toLowerCase().includes(q) &&
        !p.admissionNumber.toLowerCase().includes(q) &&
        !p.receiptNumber.toLowerCase().includes(q)
      ) {
        return false;
      }
      if (paymentType !== "ALL" && p.paymentType !== paymentType) return false;
      if (paymentMethod !== "ALL" && p.paymentMode !== paymentMethod) return false;
      if (statusFilter === "SUCCESS" && p.isReversed) return false;
      if (statusFilter === "REVERSED" && !p.isReversed) return false;
      if (dateRange === "TODAY" && p.paymentDate !== workspace.reportDate) return false;
      if (dateRange === "THIS_MONTH" && !p.paymentDate.startsWith(monthPrefix)) return false;
      return true;
    });
  }, [
    workspace.payments,
    workspace.reportDate,
    selectedYear,
    selectedClass,
    selectedSection,
    studentQuery,
    paymentType,
    paymentMethod,
    statusFilter,
    dateRange,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredReceipts.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedReceipts = filteredReceipts.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  );

  function handleResetFilters() {
    setSelectedYear(workspace.currentAcademicYear);
    setSelectedClass("ALL");
    setSelectedSection("ALL");
    setStudentQuery("");
    setPaymentType("ALL");
    setPaymentMethod("ALL");
    setStatusFilter("ALL");
    setDateRange("ALL");
    setPage(1);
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
      <section aria-label="Fee Receipts KPIs" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-[18px] border border-[#E2E8F0] bg-white p-3.5 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F3EEFF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
              <Receipt className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{kpis.total}</p>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">Total Receipts</p>
            </div>
          </div>
        </div>

        <div className="rounded-[18px] border border-[#D1FAE5] bg-emerald-50/40 p-3.5 shadow-xs dark:border-emerald-900/60 dark:bg-[#0F172A]">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{kpis.successful}</p>
              <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">Successful Payments</p>
            </div>
          </div>
        </div>

        <div className="rounded-[18px] border border-[#FEF3C7] bg-amber-50/40 p-3.5 shadow-xs dark:border-amber-900/60 dark:bg-[#0F172A]">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300">
              <Clock className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{kpis.pendingStudents}</p>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">Pending Payments</p>
            </div>
          </div>
        </div>

        <div className="rounded-[18px] border border-[#FFE4E6] bg-rose-50/40 p-3.5 shadow-xs dark:border-rose-900/60 dark:bg-[#0F172A]">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300">
              <XCircle className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{kpis.reversed}</p>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">Failed / Reversed</p>
            </div>
          </div>
        </div>

        <div className="rounded-[18px] border border-[#DBEAFE] bg-sky-50/40 p-3.5 shadow-xs dark:border-sky-900/60 dark:bg-[#0F172A]">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300">
              <IndianRupee className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {formatInrFromPaise(kpis.totalCollectedPaise)}
              </p>
              <p className="truncate text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                Total Collected
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Online UPI Payment Verifications Queue */}
      {actionableOrders.length > 0 && (
        <section
          aria-label="Online UPI Verifications Queue"
          className="rounded-[20px] border border-[#DDD6FE] bg-gradient-to-r from-[#F6F2FF]/70 via-white to-[#F0F7FF]/60 p-4 shadow-xs dark:border-[#312E81] dark:from-[#171332] dark:via-[#0F172A] dark:to-[#0E1A33]"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Online UPI Payment Verifications ({actionableOrders.length})
              </h2>
              <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
                Verify submitted student UTR references against the school bank/UPI statement to issue receipts.
              </p>
            </div>
          </div>

          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-[11px] font-extrabold uppercase text-[#475569] dark:border-[#1E293B] dark:text-[#94A3B8]">
                  <th className="py-2 pr-3">Order &amp; UTR</th>
                  <th className="py-2 pr-3">Student</th>
                  <th className="py-2 pr-3">Categories</th>
                  <th className="py-2 pr-3">Amount</th>
                  <th className="py-2 pr-3">Receiver UPI</th>
                  <th className="py-2 pr-3">Status</th>
                  {canWrite && <th className="py-2 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                {actionableOrders.map((ord) => (
                  <tr key={ord.id}>
                    <td className="py-2.5 pr-3">
                      <p className="font-mono font-extrabold text-[#4666E5] dark:text-[#C4B5FD]">
                        {ord.submittedUtr || "UTR Pending"}
                      </p>
                      <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                        {ord.orderId}
                      </p>
                    </td>
                    <td className="py-2.5 pr-3">
                      <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        {ord.studentName}
                      </p>
                      <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                        {ord.admissionNumber} &middot; {ord.className}-{ord.sectionName}
                      </p>
                    </td>
                    <td className="py-2.5 pr-3 text-[#334155] dark:text-[#CBD5E1]">
                      {ord.feeLabels.join(", ")}
                    </td>
                    <td className="py-2.5 pr-3 font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      {formatInrFromPaise(ord.amountPaise)}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-[11px] text-[#475569] dark:text-[#94A3B8]">
                      {ord.receiverUpiId || "—"}
                    </td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                          ord.status === "AWAITING_VERIFICATION"
                            ? "bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                            : ord.status === "AMOUNT_MISMATCH"
                              ? "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                              : "bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300"
                        }`}
                      >
                        {ord.status.replace(/_/g, " ")}
                      </span>
                    </td>
                    {canWrite && (
                      <td className="py-2.5 text-right space-x-1.5">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void onPostAction(
                              {
                                action: "APPROVE_UPI_PAYMENT_ORDER",
                                orderId: ord.orderId,
                                verifiedReferenceNo: ord.submittedUtr || ord.orderId,
                              },
                              `Verified UPI order ${ord.orderId} and issued sequential receipt.`,
                            )
                          }
                          className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[10px] font-extrabold text-white hover:bg-emerald-700 disabled:opacity-50"
                        >
                          Verify &amp; Issue Receipt
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setRejectingOrder(ord);
                            setRejectReason("UTR not found in school bank statement");
                          }}
                          className="rounded-lg border border-rose-200 px-2.5 py-1 text-[10px] font-bold text-rose-600 hover:bg-rose-50 dark:border-rose-800/70 dark:text-rose-400"
                        >
                          Reject
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Search Receipts Filter Card */}
      <section className="rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
        <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
          <Search className="h-4 w-4 text-[#7A38E5]" aria-hidden="true" />
          Search Receipts
        </h2>

        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="space-y-1">
            <span className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">Academic Year</span>
            <select
              value={selectedYear}
              onChange={(e) => {
                setSelectedYear(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs font-semibold text-[#0F172A] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
            >
              <option value={workspace.currentAcademicYear}>{workspace.currentAcademicYear}</option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">Class</span>
            <select
              value={selectedClass}
              onChange={(e) => {
                setSelectedClass(e.target.value);
                setSelectedSection("ALL");
                setPage(1);
              }}
              className="w-full rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs font-semibold text-[#0F172A] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
            >
              <option value="ALL">All Classes</option>
              {workspace.classes.map((cls) => (
                <option key={cls} value={cls}>
                  {cls}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">Section</span>
            <select
              value={selectedSection}
              onChange={(e) => {
                setSelectedSection(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs font-semibold text-[#0F172A] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
            >
              <option value="ALL">All Sections</option>
              {availableSections.map((sec) => (
                <option key={sec} value={sec}>
                  {sec}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">Student</span>
            <input
              type="search"
              value={studentQuery}
              onChange={(e) => {
                setStudentQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search by student name or ID..."
              className="w-full rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs font-semibold text-[#0F172A] placeholder:text-[#64748B] dark:placeholder:text-[#94A3B8] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
            />
          </label>

          <label className="space-y-1">
            <span className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">Payment Type</span>
            <select
              value={paymentType}
              onChange={(e) => {
                setPaymentType(e.target.value as "ALL" | FeePaymentAllocationType);
                setPage(1);
              }}
              className="w-full rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs font-semibold text-[#0F172A] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
            >
              <option value="ALL">All Types</option>
              <option value="FULL">Full Payment</option>
              <option value="PARTIAL">Partial Payment</option>
              <option value="ADVANCE">Advance Payment</option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">Payment Method</span>
            <select
              value={paymentMethod}
              onChange={(e) => {
                setPaymentMethod(e.target.value as "ALL" | FeePaymentMode);
                setPage(1);
              }}
              className="w-full rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs font-semibold text-[#0F172A] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
            >
              <option value="ALL">All Methods</option>
              {(Object.keys(PAYMENT_MODE_LABELS) as FeePaymentMode[]).map((m) => (
                <option key={m} value={m}>
                  {PAYMENT_MODE_LABELS[m]}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">Status</span>
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as "ALL" | "SUCCESS" | "REVERSED");
                setPage(1);
              }}
              className="w-full rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs font-semibold text-[#0F172A] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
            >
              <option value="ALL">All Status</option>
              <option value="SUCCESS">Success</option>
              <option value="REVERSED">Reversed</option>
            </select>
          </label>

          <div className="flex items-end gap-2">
            <label className="flex-1 space-y-1">
              <span className="block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">Date Range</span>
              <select
                value={dateRange}
                onChange={(e) => {
                  setDateRange(e.target.value as "ALL" | "TODAY" | "THIS_MONTH");
                  setPage(1);
                }}
                className="w-full rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs font-semibold text-[#0F172A] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
              >
                <option value="ALL">All Dates</option>
                <option value="THIS_MONTH">This Month</option>
                <option value="TODAY">Today</option>
              </select>
            </label>
            <button
              type="button"
              onClick={handleResetFilters}
              className="rounded-[10px] border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-bold text-[#475569] hover:bg-[#F7F9FC] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#CBD5E1]"
            >
              Reset
            </button>
          </div>
        </div>
      </section>

      {/* Receipts List Card */}
      <section className="rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              <Receipt className="h-4 w-4 text-[#7A38E5]" aria-hidden="true" />
              Receipts List ({filteredReceipts.length})
            </h2>
            {!canWrite && (
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                Read-Only Role
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <a
              href={`/api/school/fees/reports/csv?reportDate=${encodeURIComponent(workspace.reportDate)}`}
              className="inline-flex items-center gap-1.5 rounded-[12px] border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-bold text-[#0F172A] hover:bg-[#F7F9FC] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
            >
              <Download className="h-3.5 w-3.5 text-[#7A38E5]" aria-hidden="true" />
              Export
            </a>

            {canWrite && (
              <button
                type="button"
                onClick={() => onSelectTab("collect")}
                className="inline-flex items-center gap-1.5 rounded-[12px] bg-[#7A38E5] px-4 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-[#5E28C6]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Generate Receipt
              </button>
            )}
          </div>
        </div>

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
                <th className="py-2.5 pr-3">Payment Method</th>
                <th className="py-2.5 pr-3">Amount (₹)</th>
                <th className="py-2.5 pr-3">Status</th>
                <th className="py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
              {paginatedReceipts.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-4 text-center text-[#64748B] dark:text-[#94A3B8]">
                    No fee receipts found for the selected filters.
                  </td>
                </tr>
              ) : (
                paginatedReceipts.map((p, idx) => {
                  const rowNum = (safePage - 1) * PAGE_SIZE + idx + 1;
                  return (
                    <tr key={p.id} className="hover:bg-[#F8FAFC] dark:hover:bg-[#0B1222]/60">
                      <td className="py-3 pr-3 font-semibold text-[#64748B] dark:text-[#94A3B8]">
                        {rowNum}
                      </td>
                      <td className="py-3 pr-3">
                        <button
                          type="button"
                          onClick={() => setViewingReceipt(p)}
                          className="font-bold text-[#7A38E5] hover:underline dark:text-[#C4B5FD]"
                        >
                          {p.receiptNumber}
                        </button>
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
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              p.isReversed ? "bg-rose-500" : "bg-emerald-500"
                            }`}
                          />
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
                            target="_blank"
                            rel="noreferrer"
                            aria-label={`Print ${p.receiptNumber}`}
                            title="Print Receipt"
                            className="rounded-lg p-1.5 text-[#475569] hover:bg-[#F1F5F9] dark:text-[#CBD5E1] dark:hover:bg-[#1E293B]"
                          >
                            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                          </a>

                          <a
                            href={`/api/school/fees/receipt/pdf?receiptNumber=${encodeURIComponent(p.receiptNumber)}`}
                            aria-label={`Receipt PDF ${p.receiptNumber}`}
                            title="Receipt PDF"
                            className="inline-flex items-center gap-1 rounded-lg p-1.5 text-[#4666E5] hover:bg-[#EEF2FF] dark:text-[#93C5FD] dark:hover:bg-[#1E293B]"
                          >
                            <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                          </a>

                          {canWrite && !p.isReversed && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => setReversingPayment(p)}
                              aria-label={`Reverse ${p.receiptNumber}`}
                              title="Reverse Receipt"
                              className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 disabled:opacity-40 dark:text-rose-400 dark:hover:bg-rose-950/60"
                            >
                              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#F1F5F9] pt-3 text-xs dark:border-[#1E293B]">
          <p className="font-semibold text-[#64748B] dark:text-[#94A3B8]">
            Showing {filteredReceipts.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1}&ndash;
            {Math.min(safePage * PAGE_SIZE, filteredReceipts.length)} of {filteredReceipts.length} receipts
          </p>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 rounded-[10px] border border-[#E2E8F0] bg-white px-2.5 py-1.5 font-bold text-[#475569] hover:bg-[#F7F9FC] disabled:opacity-40 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#CBD5E1]"
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Previous
            </button>

            {Array.from({ length: totalPages }, (_, i) => i + 1).map((pNum) => (
              <button
                key={pNum}
                type="button"
                onClick={() => setPage(pNum)}
                className={`h-8 w-8 rounded-[10px] font-bold transition ${
                  pNum === safePage
                    ? "bg-[#7A38E5] text-white"
                    : "border border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F7F9FC] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#CBD5E1]"
                }`}
              >
                {pNum}
              </button>
            ))}

            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1 rounded-[10px] border border-[#E2E8F0] bg-white px-2.5 py-1.5 font-bold text-[#475569] hover:bg-[#F7F9FC] disabled:opacity-40 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#CBD5E1]"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>

      {/* View Receipt Modal */}
      {viewingReceipt && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="receipt-preview-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-[22px] border border-[#E2E8F0] bg-white p-4 shadow-2xl dark:border-[#1E293B] dark:bg-[#0F172A]">
            <div className="flex items-start justify-between border-b border-[#F1F5F9] pb-3 dark:border-[#1E293B]">
              <div>
                <h3 id="receipt-preview-title" className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  Receipt {viewingReceipt.receiptNumber}
                </h3>
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                  {viewingReceipt.studentName} &middot; {viewingReceipt.className} - {viewingReceipt.sectionName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewingReceipt(null)}
                aria-label="Close receipt preview"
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
                <dt className="text-[#64748B] dark:text-[#94A3B8]">Payment Date</dt>
                <dd className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {formatDisplayDate(viewingReceipt.paymentDate)}
                </dd>
              </div>
              <div className="flex justify-between py-2">
                <dt className="text-[#64748B] dark:text-[#94A3B8]">Status</dt>
                <dd className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {viewingReceipt.isReversed ? "Reversed" : "Success"}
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

      {/* Reject UPI Payment Order Modal */}
      {rejectingOrder && canWrite && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reject-upi-order-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-[22px] border border-[#E2E8F0] bg-white p-4 shadow-2xl dark:border-[#1E293B] dark:bg-[#0F172A]">
            <h3
              id="reject-upi-order-title"
              className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]"
            >
              Reject UPI Order {rejectingOrder.orderId}
            </h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const ok = await onPostAction(
                  {
                    action: "REJECT_UPI_PAYMENT_ORDER",
                    orderId: rejectingOrder.orderId,
                    reason: rejectReason.trim(),
                  },
                  `Rejected UPI payment order ${rejectingOrder.orderId} and notified parent.`,
                );
                if (ok) {
                  setRejectingOrder(null);
                  setRejectReason("");
                }
              }}
              className="mt-4 space-y-3"
            >
              <div>
                <label
                  htmlFor="reject-upi-reason"
                  className="mb-1 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]"
                >
                  Rejection Reason <span className="text-rose-500">*</span>
                </label>
                <input
                  id="reject-upi-reason"
                  required
                  minLength={3}
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRejectingOrder(null)}
                  className="rounded-xl border border-[#E2E8F0] px-4 py-2 text-xs font-bold text-[#475569] dark:border-[#334155] dark:text-[#CBD5E1]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-rose-700 disabled:opacity-50"
                >
                  Confirm Rejection
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reverse Receipt Modal (Write Roles Only) */}
      {reversingPayment && canWrite && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reverse-receipt-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-[22px] border border-[#E2E8F0] bg-white p-4 shadow-2xl dark:border-[#1E293B] dark:bg-[#0F172A]">
            <h3 id="reverse-receipt-title" className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Reverse Receipt {reversingPayment.receiptNumber}
            </h3>
            <form onSubmit={(e) => void handleReverseSubmit(e)} className="mt-4 space-y-3">
              <div>
                <label htmlFor="reverse-receipt-reason" className="mb-1 block text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  Reversal Reason <span className="text-rose-500">*</span>
                </label>
                <input
                  id="reverse-receipt-reason"
                  required
                  minLength={3}
                  placeholder="e.g., Cheque dishonored / duplicate entry"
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
