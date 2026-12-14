"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Clock,
  Coins,
  CreditCard,
  Download,
  FileText,
  IndianRupee,
  Plus,
  Receipt,
  Tag,
  Zap,
} from "lucide-react";
import type { StudentDossier360Data } from "@/modules/students/dossier-types";
import { STUDENT_CARD_SURFACE } from "@/modules/students/components/student-charts-and-cards";
import { SharedProfileRemarksCard } from "./shared-remarks-card";

function inr(paise: number): string {
  return `₹${Math.round(paise / 100).toLocaleString("en-IN")}`;
}

function statusLabel(status: StudentDossier360Data["feeSummary"]["status"]): string {
  if (status === "PAID") return "Paid";
  if (status === "PARTIALLY_PAID") return "Partially Paid";
  return "Pending";
}

export function TabFees({
  dossier,
  canEdit,
  schoolSlug,
  onMutate,
}: {
  dossier: StudentDossier360Data;
  canEdit: boolean;
  schoolSlug?: string;
  onMutate: (payload: Record<string, unknown>) => Promise<void>;
}) {
  const s = dossier.student;
  const f = dossier.feeSummary;
  const pctPaid =
    f.totalFeePaise > 0 ? Math.round((f.paidPaise / f.totalFeePaise) * 100) : 0;
  const pctDue = Math.max(0, 100 - pctPaid);

  const [feeFilter, setFeeFilter] = useState<"ALL" | "PAID" | "PENDING">("ALL");
  const [paying, setPaying] = useState(false);
  const [amountRupees, setAmountRupees] = useState("5000");
  const [paymentMode, setPaymentMode] = useState<
    "UPI" | "CARD" | "NETBANKING" | "CASH" | "CHEQUE" | "BANK_TRANSFER"
  >("UPI");
  const [feeHeadsLabel, setFeeHeadsLabel] = useState("Tuition & Academic Fee");
  const [payErr, setPayErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const filteredInstallments = useMemo(() => {
    if (feeFilter === "PAID") return f.installments.filter((i) => i.status === "PAID");
    if (feeFilter === "PENDING") return f.installments.filter((i) => i.status !== "PAID");
    return f.installments;
  }, [f.installments, feeFilter]);

  const upcomingInstallments = useMemo(
    () => f.installments.filter((i) => i.status !== "PAID"),
    [f.installments],
  );

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setPayErr(null);
    const amountPaise = Math.round(Number(amountRupees) * 100);
    if (!Number.isFinite(amountPaise) || amountPaise < 100) {
      setPayErr("Enter an amount of at least ₹1.");
      return;
    }
    setSaving(true);
    try {
      await onMutate({
        action: "RECORD_FEE_PAYMENT",
        idempotencyKey: `stu-${s.id}-${Date.now()}`,
        amountPaise,
        paymentMode,
        feeHeadsLabel,
      });
      setPaying(false);
    } catch (err) {
      setPayErr(err instanceof Error ? err.message : "Failed to record fee payment.");
    } finally {
      setSaving(false);
    }
  };

  // SVG Donut math
  const radius = 28;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (pctPaid / 100) * circumference;

  const controlCls =
    "rounded-xl border border-[#CAD0EB] bg-white px-3 py-1.5 text-xs font-semibold text-[#1B1D45] focus:border-[#7A38E5] focus:outline-none dark:border-[#313761] dark:bg-[#10122A] dark:text-[#DCE1F9]";

  return (
    <div className="space-y-4">
      {/* Top Toolbar */}
      <div className={`${STUDENT_CARD_SURFACE} p-4 flex flex-wrap items-center justify-between gap-3`}>
        <div className="flex items-center gap-2">
          <CreditCard className="h-4 w-4 text-[#7A38E5] dark:text-[#A78BFA]" />
          <h3 className="text-sm font-black text-[#08093B] dark:text-[#F3F5FF]">
            Fees &amp; Payments
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className={controlCls}>Academic Year: {s.currentAcademicYear}</span>
          <select
            aria-label="Fee Type Filter"
            value={feeFilter}
            onChange={(e) => setFeeFilter(e.target.value as "ALL" | "PAID" | "PENDING")}
            className={controlCls}
          >
            <option value="ALL">Fee Type: All</option>
            <option value="PAID">Paid Only</option>
            <option value="PENDING">Pending / Due</option>
          </select>
          {canEdit && f.outstandingPaise > 0 && (
            <button
              type="button"
              onClick={() => setPaying((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-3 py-1.5 text-xs font-bold text-white shadow-xs cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Collect Payment</span>
            </button>
          )}
        </div>
      </div>

      {/* Inline Payment Collection Form */}
      {paying && canEdit && (
        <form
          onSubmit={handleRecordPayment}
          className={`${STUDENT_CARD_SURFACE} p-4 space-y-3 border-[#7A38E5]/40`}
        >
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-black text-[#08093B] dark:text-[#F3F5FF]">
              Collect Fee Payment (Idempotent Ledger Entry)
            </h4>
            <button
              type="button"
              onClick={() => setPaying(false)}
              className="text-xs font-bold text-[#4D5072] hover:text-[#08093B] cursor-pointer dark:text-[#9EA4C8]"
            >
              Cancel
            </button>
          </div>
          {payErr && (
            <p className="rounded-lg bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
              {payErr}
            </p>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
            <input
              type="number"
              min={1}
              required
              value={amountRupees}
              onChange={(e) => setAmountRupees(e.target.value)}
              placeholder="Amount (INR)"
              className={controlCls}
            />
            <select
              value={paymentMode}
              onChange={(e) => setPaymentMode(e.target.value as typeof paymentMode)}
              className={controlCls}
            >
              <option value="UPI">UPI</option>
              <option value="CARD">Card</option>
              <option value="NETBANKING">Net Banking</option>
              <option value="CASH">Cash</option>
              <option value="BANK_TRANSFER">Bank Transfer</option>
            </select>
            <input
              type="text"
              value={feeHeadsLabel}
              onChange={(e) => setFeeHeadsLabel(e.target.value)}
              placeholder="Fee Head(s)"
              className={controlCls}
            />
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer disabled:opacity-50"
            >
              {saving ? "Recording..." : "Confirm Payment"}
            </button>
          </div>
        </form>
      )}

      {/* Row 1: 5-Card KPI Strip + Donut */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className={`${STUDENT_CARD_SURFACE} p-4 flex items-center gap-3`}>
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F0EBFE] dark:bg-[#1D183D]">
            <Coins className="h-5 w-5 text-[#7A38E5] dark:text-[#A78BFA]" />
          </div>
          <div>
            <p className="text-[10.5px] font-bold text-[#4D5072] dark:text-[#9EA4C8]">Total Fee</p>
            <p className="text-lg font-black text-[#08093B] dark:text-[#F3F5FF]">
              {inr(f.totalFeePaise)}
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 p-4 flex items-center gap-3 dark:border-emerald-900/60 dark:bg-emerald-950/30">
          <CheckCircle2 className="h-7 w-7 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <div>
            <p className="text-[10.5px] font-bold text-emerald-800 dark:text-emerald-300">
              Paid Amount
            </p>
            <p className="text-lg font-black text-emerald-700 dark:text-emerald-300">
              {inr(f.paidPaise)}
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-rose-200 bg-rose-50/80 p-4 flex items-center gap-3 dark:border-rose-900/60 dark:bg-rose-950/30">
          <IndianRupee className="h-7 w-7 shrink-0 text-rose-600 dark:text-rose-400" />
          <div>
            <p className="text-[10.5px] font-bold text-rose-800 dark:text-rose-300">Due Amount</p>
            <p className="text-lg font-black text-rose-600 dark:text-rose-400">
              {inr(f.outstandingPaise)}
            </p>
          </div>
        </div>

        <div className={`${STUDENT_CARD_SURFACE} p-4 flex items-center gap-3`}>
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F0EBFE] dark:bg-[#1D183D]">
            <Clock className="h-5 w-5 text-[#7A38E5] dark:text-[#A78BFA]" />
          </div>
          <div>
            <p className="text-[10.5px] font-bold text-[#4D5072] dark:text-[#9EA4C8]">Fee Status</p>
            <p className="text-sm font-black text-[#08093B] dark:text-[#F3F5FF]">
              {statusLabel(f.status)}
            </p>
          </div>
        </div>

        <div className={`${STUDENT_CARD_SURFACE} p-3 flex items-center gap-3`}>
          <div className="relative h-16 w-16 shrink-0">
            <svg className="h-16 w-16 -rotate-90" viewBox="0 0 72 72" aria-hidden="true">
              <circle
                cx="36"
                cy="36"
                r={radius}
                fill="transparent"
                stroke="currentColor"
                strokeWidth="7"
                className="text-rose-200 dark:text-rose-950"
              />
              <circle
                cx="36"
                cy="36"
                r={radius}
                fill="transparent"
                stroke="currentColor"
                strokeWidth="7"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                strokeLinecap="round"
                className="text-emerald-500"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-xs font-black text-[#08093B] dark:text-[#F3F5FF]">
                {pctPaid}%
              </span>
              <span className="text-[8px] font-bold text-[#4D5072] dark:text-[#9EA4C8]">Paid</span>
            </div>
          </div>
          <div className="space-y-1 text-[10.5px]">
            <div className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              <span className="text-[#4D5072] dark:text-[#9EA4C8]">Paid ({pctPaid}%)</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-rose-500" />
              <span className="text-[#4D5072] dark:text-[#9EA4C8]">Due ({pctDue}%)</span>
            </div>
          </div>
        </div>
      </div>

      {/* Row 2: Fee Breakdown + Payment History + Upcoming / Due Payments */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Fee Breakdown */}
        <div className={`${STUDENT_CARD_SURFACE} lg:col-span-4 p-4 space-y-3`}>
          <h4 className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-[#08093B] dark:text-[#F3F5FF]">
            <FileText className="h-3.5 w-3.5 text-[#7A38E5]" />
            <span>Fee Breakdown</span>
          </h4>
          <div className="overflow-x-auto rounded-xl border border-[#DFE3F5] dark:border-[#232746]">
            <table className="w-full text-left text-[11px]">
              <thead className="bg-[#F5F7FD] text-[10px] font-extrabold text-[#4D5072] dark:bg-[#10122A] dark:text-[#9EA4C8]">
                <tr>
                  <th className="px-2.5 py-2">Fee Head</th>
                  <th className="px-2.5 py-2">Freq</th>
                  <th className="px-2.5 py-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DFE3F5] dark:divide-[#232746]">
                {f.feeHeads.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="px-3 py-4 text-center text-xs text-[#76799C] dark:text-[#9EA4C8]">
                      No fee heads assigned yet.
                    </td>
                  </tr>
                ) : (
                  f.feeHeads.map((h, i) => (
                    <tr key={`${h.head}-${i}`} className="hover:bg-[#F5F7FD] dark:hover:bg-[#10122A]">
                      <td className="px-2.5 py-2 font-bold text-[#08093B] dark:text-[#F3F5FF]">
                        {h.head}
                      </td>
                      <td className="px-2.5 py-2 text-[#4D5072] dark:text-[#9EA4C8]">
                        {h.frequency}
                      </td>
                      <td className="px-2.5 py-2 text-right font-bold text-[#08093B] dark:text-[#F3F5FF]">
                        {inr(h.amountPaise)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Payment History */}
        <div className={`${STUDENT_CARD_SURFACE} lg:col-span-5 p-4 space-y-3`}>
          <h4 className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-[#08093B] dark:text-[#F3F5FF]">
            <Receipt className="h-3.5 w-3.5 text-[#7A38E5]" />
            <span>Payment History</span>
          </h4>
          <div className="overflow-x-auto rounded-xl border border-[#DFE3F5] dark:border-[#232746]">
            <table className="w-full text-left text-[11px]">
              <thead className="bg-[#F5F7FD] text-[10px] font-extrabold text-[#4D5072] dark:bg-[#10122A] dark:text-[#9EA4C8]">
                <tr>
                  <th className="px-2 py-2">#</th>
                  <th className="px-2 py-2">Date</th>
                  <th className="px-2 py-2">Fee Head</th>
                  <th className="px-2 py-2">Amount</th>
                  <th className="px-2 py-2">Mode</th>
                  <th className="px-2 py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DFE3F5] dark:divide-[#232746]">
                {f.payments.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-3 py-4 text-center text-xs text-[#76799C] dark:text-[#9EA4C8]">
                      No payments recorded yet.
                    </td>
                  </tr>
                ) : (
                  f.payments.map((p, idx) => (
                    <tr key={p.id} className="hover:bg-[#F5F7FD] dark:hover:bg-[#10122A]">
                      <td className="px-2 py-2 font-semibold text-[#4D5072] dark:text-[#9EA4C8]">{idx + 1}</td>
                      <td className="px-2 py-2 whitespace-nowrap">
                        {p.paymentDate.slice(0, 10)}
                      </td>
                      <td className="px-2 py-2 font-bold text-[#08093B] truncate max-w-[110px] dark:text-[#F3F5FF]">
                        {p.feeHeadsLabel}
                      </td>
                      <td className="px-2 py-2 font-bold">{inr(p.amountPaise)}</td>
                      <td className="px-2 py-2">{p.paymentMode}</td>
                      <td className="px-2 py-2">
                        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[9.5px] font-extrabold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                          {p.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Upcoming / Due Payments */}
        <div className={`${STUDENT_CARD_SURFACE} lg:col-span-3 p-4 space-y-3`}>
          <h4 className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-[#08093B] dark:text-[#F3F5FF]">
            <Clock className="h-3.5 w-3.5 text-[#7A38E5]" />
            <span>Upcoming / Due Payments</span>
          </h4>
          {upcomingInstallments.length === 0 ? (
            <p className="text-xs text-[#76799C] dark:text-[#7C83AA]">
              No pending installments due.
            </p>
          ) : (
            <div className="space-y-2 text-xs">
              {upcomingInstallments.map((inst, idx) => (
                <div
                  key={`${inst.installment}-${idx}`}
                  className="flex items-center justify-between border-b border-[#DFE3F5] pb-2 dark:border-[#232746]"
                >
                  <div>
                    <p className="font-bold text-[#08093B] dark:text-[#F3F5FF]">
                      {inst.installment}
                    </p>
                    <p className="text-[10px] text-[#4D5072] dark:text-[#9EA4C8]">
                      Due: {inst.dueDate}
                    </p>
                  </div>
                  <strong className="text-[#08093B] dark:text-[#F3F5FF]">
                    {inr(inst.amountPaise)}
                  </strong>
                </div>
              ))}
            </div>
          )}
          <div className="flex items-center justify-between rounded-xl bg-rose-50 px-3 py-2 text-xs font-black text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
            <span>Total Due</span>
            <span>{inr(f.outstandingPaise)}</span>
          </div>
        </div>
      </div>

      {/* Row 3: Fee Timeline + Concessions + Quick Actions */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Fee Timeline */}
        <div className={`${STUDENT_CARD_SURFACE} p-4 space-y-3`}>
          <h4 className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-[#08093B] dark:text-[#F3F5FF]">
            <Clock className="h-3.5 w-3.5 text-[#7A38E5]" />
            <span>Fee Timeline ({s.currentAcademicYear})</span>
          </h4>
          {filteredInstallments.length === 0 ? (
            <p className="text-xs text-[#76799C] dark:text-[#7C83AA]">
              No installment schedule configured.
            </p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {filteredInstallments.slice(0, 4).map((inst, idx) => {
                const isPaid = inst.status === "PAID";
                return (
                  <div
                    key={`${inst.installment}-${idx}`}
                    className="flex flex-col items-center rounded-xl border border-[#DFE3F5] bg-[#F5F7FD] p-2.5 text-center dark:border-[#232746] dark:bg-[#10122A]"
                  >
                    <span
                      className={`mb-1 flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-black ${
                        isPaid
                          ? "bg-emerald-500 text-white"
                          : "border-2 border-[#7A38E5] text-[#7A38E5]"
                      }`}
                    >
                      {isPaid ? "✓" : idx + 1}
                    </span>
                    <p className="text-[10px] font-bold text-[#08093B] truncate max-w-full dark:text-[#F3F5FF]">
                      {inst.installment}
                    </p>
                    <p className="text-[10px] font-semibold text-[#4D5072] dark:text-[#9EA4C8]">
                      {inr(inst.amountPaise)}
                    </p>
                    <span
                      className={`mt-1 rounded-full px-2 py-0.5 text-[9px] font-extrabold ${
                        isPaid
                          ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                          : "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                      }`}
                    >
                      {inst.status}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Concessions & Adjustments */}
        <div className={`${STUDENT_CARD_SURFACE} p-4 space-y-2.5`}>
          <h4 className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-[#08093B] dark:text-[#F3F5FF]">
            <Tag className="h-3.5 w-3.5 text-[#7A38E5]" />
            <span>Concessions &amp; Adjustments</span>
          </h4>
          <p className="text-xs text-[#4D5072] dark:text-[#9EA4C8]">
            Fee Plan: <strong className="text-[#08093B] dark:text-[#F3F5FF]">{f.feePlanName}</strong>
          </p>
          {dossier.extendedProfile.rteConcession ? (
            <div className="rounded-xl border border-[#DFE3F5] bg-[#F5F7FD] p-3 text-xs dark:border-[#232746] dark:bg-[#10122A]">
              <p className="font-bold text-[#08093B] dark:text-[#F3F5FF]">
                {dossier.extendedProfile.rteConcession}
              </p>
            </div>
          ) : (
            <p className="text-xs text-[#76799C] dark:text-[#7C83AA]">
              No active scholarships or fee concessions applied.
            </p>
          )}
          {schoolSlug && canEdit && (
            <Link
              href={`/${schoolSlug}/fees?tab=concessions`}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#7A38E5] hover:underline dark:text-[#A78BFA]"
            >
              <span>Manage Fee Concessions &rarr;</span>
            </Link>
          )}
        </div>

        {/* Quick Actions */}
        <div className={`${STUDENT_CARD_SURFACE} p-4 space-y-2.5`}>
          <h4 className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-[#08093B] dark:text-[#F3F5FF]">
            <Zap className="h-3.5 w-3.5 text-[#7A38E5]" />
            <span>Quick Actions</span>
          </h4>
          <div className="grid grid-cols-2 gap-2">
            {canEdit && (
              <button
                type="button"
                onClick={() => setPaying(true)}
                className="flex items-center gap-1.5 rounded-xl border border-[#DFE3F5] bg-[#F5F7FD] px-2.5 py-2 text-[11px] font-bold text-[#1B1D45] hover:border-[#7A38E5] cursor-pointer dark:border-[#232746] dark:bg-[#10122A] dark:text-[#DCE1F9]"
              >
                <CreditCard className="h-3.5 w-3.5 text-[#7A38E5]" />
                <span>Collect Payment</span>
              </button>
            )}
            <a
              href={`/api/school/students/${encodeURIComponent(s.id)}/dossier/pdf`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 rounded-xl border border-[#DFE3F5] bg-[#F5F7FD] px-2.5 py-2 text-[11px] font-bold text-[#1B1D45] hover:border-[#7A38E5] dark:border-[#232746] dark:bg-[#10122A] dark:text-[#DCE1F9]"
            >
              <Download className="h-3.5 w-3.5 text-[#7A38E5]" />
              <span>Fee History (PDF)</span>
            </a>
            {schoolSlug && (
              <>
                <Link
                  href={`/${schoolSlug}/fees?tab=receipts`}
                  className="flex items-center gap-1.5 rounded-xl border border-[#DFE3F5] bg-[#F5F7FD] px-2.5 py-2 text-[11px] font-bold text-[#1B1D45] hover:border-[#7A38E5] dark:border-[#232746] dark:bg-[#10122A] dark:text-[#DCE1F9]"
                >
                  <Receipt className="h-3.5 w-3.5 text-[#7A38E5]" />
                  <span>Fee Receipt</span>
                </Link>
                <Link
                  href={`/${schoolSlug}/fees?tab=ledgers`}
                  className="flex items-center gap-1.5 rounded-xl border border-[#DFE3F5] bg-[#F5F7FD] px-2.5 py-2 text-[11px] font-bold text-[#1B1D45] hover:border-[#7A38E5] dark:border-[#232746] dark:bg-[#10122A] dark:text-[#DCE1F9]"
                >
                  <FileText className="h-3.5 w-3.5 text-[#7A38E5]" />
                  <span>Fee Statement</span>
                </Link>
              </>
            )}
          </div>
        </div>
      </div>

      <SharedProfileRemarksCard
        remarks={dossier.notesRemarks}
        tabScope="FEES"
        title="Fee Remarks & Notes"
        canEdit={canEdit}
        onMutate={onMutate}
      />
    </div>
  );
}
