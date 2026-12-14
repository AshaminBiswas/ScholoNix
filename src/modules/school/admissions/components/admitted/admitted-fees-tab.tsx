"use client";

import React, { useMemo, useState } from "react";
import type {
  AdmissionApplicationRecord,
  AdmissionFeeLedgerRecord,
  AdmissionFeePaymentRecord,
  AdmittedFeeHeadValue,
  AdmittedPaymentModeValue,
} from "@/modules/school/admissions/types";
import {
  EnquiriesDonutChart,
  EnquiryTrendChart,
  PortalActionMenu,
  formatShortDate,
  type DonutSlice,
} from "../enquiries/enquiry-shared";
import {
  FEE_PAYMENT_STATUS_META,
  buildLedgerLookup,
  formatInrFromPaise,
} from "./admitted-shared";

interface AdmittedFeesTabProps {
  students: AdmissionApplicationRecord[];
  ledgers: AdmissionFeeLedgerRecord[];
  payments: AdmissionFeePaymentRecord[];
  canWrite: boolean;
  canExport: boolean;
  onRecordPayment: (payload: {
    applicationId: string;
    idempotencyKey: string;
    feeHead: AdmittedFeeHeadValue;
    amountRupees: number;
    paymentDate: string;
    paymentMode: AdmittedPaymentModeValue;
    referenceNo: string;
  }) => Promise<void>;
  onOpenSetLedgerModal: (stu: AdmissionApplicationRecord | null) => void;
  onOpenReceiptModal: (payment: AdmissionFeePaymentRecord) => void;
  onSendReminder: (stu: AdmissionApplicationRecord) => void;
  onExportFeesCsv: () => void;
}

export function AdmittedFeesTab({
  students,
  ledgers,
  payments,
  canWrite,
  onOpenSetLedgerModal,
  onOpenReceiptModal,
  onSendReminder,
}: AdmittedFeesTabProps) {
  const [search, setSearch] = useState("");
  const [trendMode, setTrendMode] = useState<"month" | "week">("month");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const ledgerByApp = useMemo(() => buildLedgerLookup(ledgers), [ledgers]);

  const summary = useMemo(() => {
    let totalFeePaise = 0;
    let totalCollectedPaise = 0;
    let totalOutstandingPaise = 0;
    let paidCount = 0;
    let partialCount = 0;
    let pendingCount = 0;

    for (const s of students) {
      const l = ledgerByApp.get(s.id);
      if (l) {
        totalFeePaise += Math.max(0, l.totalFeePaise - l.concessionPaise);
        totalCollectedPaise += l.paidPaise;
        totalOutstandingPaise += l.outstandingPaise;
        if (l.paymentStatus === "PAID") paidCount += 1;
        else if (l.paymentStatus === "PARTIAL") partialCount += 1;
        else pendingCount += 1;
      } else {
        pendingCount += 1;
      }
    }
    const collectionRate =
      totalFeePaise > 0 ? (totalCollectedPaise / totalFeePaise) * 100 : 0;

    return {
      totalStudents: students.length,
      totalFeePaise,
      totalCollectedPaise,
      totalOutstandingPaise,
      collectionRate,
      paidCount,
      partialCount,
      pendingCount,
    };
  }, [students, ledgerByApp]);

  const statusSlices = useMemo<DonutSlice[]>(() => {
    const t = students.length;
    if (t === 0) return [];
    return [
      {
        label: "Fully Paid",
        count: summary.paidCount,
        percentage: (summary.paidCount / t) * 100,
        color: FEE_PAYMENT_STATUS_META.PAID.color,
      },
      {
        label: "Partially Paid",
        count: summary.partialCount,
        percentage: (summary.partialCount / t) * 100,
        color: FEE_PAYMENT_STATUS_META.PARTIAL.color,
      },
      {
        label: "Pending",
        count: summary.pendingCount,
        percentage: (summary.pendingCount / t) * 100,
        color: FEE_PAYMENT_STATUS_META.PENDING.color,
      },
    ];
  }, [students.length, summary]);

  const feeTrendPoints = useMemo(() => {
    const now = new Date();
    const months: Array<{ key: string; label: string; count: number }> = [];
    for (let i = 5; i >= 0; i -= 1) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
      months.push({
        key: `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`,
        label: new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" }).format(d),
        count: 0,
      });
    }
    const byKey = new Map(months.map((m) => [m.key, m]));
    for (const p of payments) {
      const d = new Date(p.paymentDate);
      if (Number.isNaN(d.getTime())) continue;
      const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
      const bucket = byKey.get(key);
      if (bucket) bucket.count += Math.round(p.amountPaise / 100);
    }
    return months;
  }, [payments]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return students;
    return students.filter((s) =>
      [s.admissionNumber, s.studentName, s.gradeApplied]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(q),
    );
  }, [students, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <div className="space-y-4">
      {/* 5 Financial KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="rounded-[16px] border border-[#E2E8F0] bg-white p-3.5 dark:border-[#1E293B] dark:bg-[#0F172A]">
          <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC] tabular-nums">
            {summary.totalStudents}
          </p>
          <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">Total Students</p>
        </div>
        <div className="rounded-[16px] border border-sky-200/80 bg-sky-50/50 p-3.5 dark:border-sky-900/50 dark:bg-[#112238]">
          <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC] tabular-nums">
            {formatInrFromPaise(summary.totalFeePaise)}
          </p>
          <p className="text-[11px] font-semibold text-sky-700 dark:text-sky-300">
            Total Net Fee
          </p>
        </div>
        <div className="rounded-[16px] border border-emerald-200/80 bg-emerald-50/50 p-3.5 dark:border-emerald-900/50 dark:bg-[#0E2920]">
          <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC] tabular-nums">
            {formatInrFromPaise(summary.totalCollectedPaise)}
          </p>
          <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
            Total Collected
          </p>
        </div>
        <div className="rounded-[16px] border border-amber-200/80 bg-amber-50/50 p-3.5 dark:border-amber-900/50 dark:bg-[#2B210E]">
          <p className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC] tabular-nums">
            {formatInrFromPaise(summary.totalOutstandingPaise)}
          </p>
          <p className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">
            Outstanding
          </p>
        </div>
        <div className="rounded-[16px] border border-[#DFD8FA] bg-[#F7F3FF] p-3.5 dark:border-[#2F295C] dark:bg-[#1B173D]">
          <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC] tabular-nums">
            {summary.collectionRate.toFixed(1)}%
          </p>
          <p className="text-[11px] font-semibold text-[#5B4B9A] dark:text-violet-300">
            Collection Rate
          </p>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <section className="lg:col-span-7 rounded-[20px] border border-[#E2E8F0]/90 bg-gradient-to-br from-white/95 via-[#F7F9FC]/95 to-[#EFFAFF]/75 backdrop-blur-md p-4 shadow-[0_8px_24px_rgba(15,23,42,0.06)] dark:border-[#334155]/90 dark:from-[#0F172A]/95 dark:via-[#0F172A]/90 dark:to-[#0F172A]/85">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Fee Collection Trend (&#8377;)
            </h3>
            <select
              value={trendMode}
              onChange={(e) => setTrendMode(e.target.value as "month" | "week")}
              className="rounded-lg border border-[#CBD5E1] bg-[#F7F9FC] px-2.5 py-1 text-xs font-semibold dark:border-[#334155] dark:bg-[#162036]"
            >
              <option value="month">By Month</option>
              <option value="week">Last 6 Periods</option>
            </select>
          </div>
          <EnquiryTrendChart points={feeTrendPoints} />
        </section>

        <section className="lg:col-span-5 rounded-[20px] border border-[#E2E8F0]/90 bg-gradient-to-br from-white/95 via-[#F7F9FC]/95 to-[#EFFAFF]/75 backdrop-blur-md p-4 shadow-[0_8px_24px_rgba(15,23,42,0.06)] dark:border-[#334155]/90 dark:from-[#0F172A]/95 dark:via-[#0F172A]/90 dark:to-[#0F172A]/85">
          <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC] mb-4">
            Fee Status by Student
          </h3>
          <EnquiriesDonutChart
            centerValue={students.length}
            centerLabel="Students"
            slices={statusSlices}
          />
        </section>
      </div>

      {/* Student Fee Status Table */}
      <section className="rounded-[20px] border border-[#E2E8F0]/90 bg-gradient-to-br from-white/95 via-[#F7F9FC]/95 to-[#EFFAFF]/75 backdrop-blur-md p-4 shadow-[0_8px_24px_rgba(15,23,42,0.06)] space-y-4 dark:border-[#334155]/90 dark:from-[#0F172A]/95 dark:via-[#0F172A]/90 dark:to-[#0F172A]/85">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            Student Fee Status ({filtered.length})
          </h3>
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by admission no., student name, etc."
            className="w-64 rounded-xl border border-[#CBD5E1] bg-[#F7F9FC] px-3 py-1.5 text-xs dark:border-[#334155] dark:bg-[#162036]"
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-[11px] uppercase tracking-wider text-[#475569] dark:border-[#1E293B] dark:text-[#94A3B8]">
                <th className="py-2.5 pr-3">#</th>
                <th className="py-2.5 px-3">Admission No.</th>
                <th className="py-2.5 px-3">Student Name</th>
                <th className="py-2.5 px-3">Grade</th>
                <th className="py-2.5 px-3 text-right">Total Fee (&#8377;)</th>
                <th className="py-2.5 px-3 text-right">Paid (&#8377;)</th>
                <th className="py-2.5 px-3 text-right">Due (&#8377;)</th>
                <th className="py-2.5 px-3">Payment Status</th>
                <th className="py-2.5 px-3">Last Payment</th>
                <th className="py-2.5 pl-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
              {paged.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-4 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
                    No student fee records yet.
                  </td>
                </tr>
              ) : (
                paged.map((stu, idx) => {
                  const ledger = ledgerByApp.get(stu.id);
                  const netPaise = ledger
                    ? Math.max(0, ledger.totalFeePaise - ledger.concessionPaise)
                    : 0;
                  const paidPaise = ledger?.paidPaise ?? 0;
                  const duePaise = ledger?.outstandingPaise ?? 0;
                  const feeMeta = FEE_PAYMENT_STATUS_META[ledger?.paymentStatus || "PENDING"];
                  const stuLatestPayment = payments.find((p) => p.applicationId === stu.id);
                  return (
                    <tr key={stu.id}>
                      <td className="py-3 pr-3 font-bold">
                        {(safePage - 1) * pageSize + idx + 1}
                      </td>
                      <td className="py-3 px-3 font-extrabold text-[#6528C8] dark:text-violet-300">
                        {stu.admissionNumber || stu.applicationCode}
                      </td>
                      <td className="py-3 px-3 font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                        {stu.studentName}
                      </td>
                      <td className="py-3 px-3">{stu.gradeApplied}</td>
                      <td className="py-3 px-3 text-right tabular-nums">
                        {formatInrFromPaise(netPaise)}
                      </td>
                      <td className="py-3 px-3 text-right font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                        {formatInrFromPaise(paidPaise)}
                      </td>
                      <td className="py-3 px-3 text-right font-bold text-amber-700 dark:text-amber-300 tabular-nums">
                        {formatInrFromPaise(duePaise)}
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${feeMeta.badgeClass}`}
                        >
                          {feeMeta.label}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-[#475569] dark:text-[#94A3B8]">
                        {ledger?.lastPaymentDate ? formatShortDate(ledger.lastPaymentDate) : "-"}
                      </td>
                      <td className="py-3 pl-3 text-right">
                        <PortalActionMenu
                          ariaLabel={`Fee menu ${stu.studentName}`}
                          items={[
                            ...(canWrite
                              ? [
                                  {
                                    label: "Set Fee / Concession",
                                    onClick: () => onOpenSetLedgerModal(stu),
                                  },
                                ]
                              : []),
                            ...(stuLatestPayment
                              ? [
                                  {
                                    label: "View Latest Receipt",
                                    onClick: () => onOpenReceiptModal(stuLatestPayment),
                                  },
                                ]
                              : []),
                            {
                              label: "Send Fee Reminder",
                              onClick: () => onSendReminder(stu),
                            },
                          ]}
                        />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {filtered.length > pageSize && (
          <div className="flex items-center justify-between pt-2 border-t border-[#F1F5F9] dark:border-[#1E293B] text-xs">
            <span>
              Page {safePage} of {totalPages}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="rounded-lg border px-2.5 py-1 font-semibold disabled:opacity-40"
              >
                Prev
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="rounded-lg border px-2.5 py-1 font-semibold disabled:opacity-40"
              >
                Next
              </button>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                className="rounded-lg border px-2 py-1 text-xs"
              >
                <option value={10}>10</option>
                <option value={25}>25</option>
              </select>
            </div>
          </div>
        )}
      </section>

    </div>
  );
}
