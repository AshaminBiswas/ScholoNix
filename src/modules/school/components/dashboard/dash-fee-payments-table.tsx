"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Clock, Download, Receipt, Search, X } from "lucide-react";
import type { RecentFeePaymentItem } from "@/modules/school/types";
import { buildSchoolRoute } from "../school-workspace-shell";
import { downloadSafeCsv, formatINR } from "./dash-format";

interface DashFeePaymentsTableProps {
  schoolSlug: string;
  payments: RecentFeePaymentItem[];
}

export function DashFeePaymentsTable({ schoolSlug, payments }: DashFeePaymentsTableProps) {
  const [query, setQuery] = useState("");
  const [methodFilter, setMethodFilter] = useState("ALL");

  const methods = useMemo(() => {
    const set = new Set<string>();
    for (const p of payments) {
      if (p.paymentMode) set.add(p.paymentMode);
    }
    return ["ALL", ...Array.from(set)];
  }, [payments]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return payments.filter((p) => {
      const matchMethod = methodFilter === "ALL" || p.paymentMode === methodFilter;
      if (!matchMethod) return false;
      if (!q) return true;
      return `${p.receiptNumber} ${p.studentName} ${p.admissionNumber} ${p.classLabel} ${p.paymentMode}`
        .toLowerCase()
        .includes(q);
    });
  }, [payments, query, methodFilter]);

  const handleExport = () => {
    downloadSafeCsv(
      "recent-fee-payments.csv",
      ["Receipt Number", "Student Name", "Admission No", "Class", "Payment Date", "Method", "Amount (INR)", "Status"],
      filtered.map((p) => [
        p.receiptNumber,
        p.studentName,
        p.admissionNumber,
        p.classLabel,
        p.paymentDate,
        p.paymentMode,
        p.amountRupees,
        p.status,
      ]),
    );
  };

  return (
    <section
      aria-label="Recent Fee Payments"
      className="sx-dash-card-shadow rounded-[16px] border border-[#E5E7F2] bg-white p-5 sm:p-6 dark:border-[#29304D] dark:bg-[#11152D]"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[18px] leading-[24px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
            Recent Fee Payments
          </h2>
          <p className="mt-0.5 text-xs text-[#64748B] dark:text-[#929DB8]">
            Latest verified fee receipts across all classes
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B] dark:text-[#929DB8]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search receipt or student..."
              aria-label="Search recent fee payments"
              className="h-10 w-56 rounded-[10px] border border-[#8491A8] bg-[#F8F9FF] pl-9 pr-8 text-sm text-[#1E293B] placeholder:text-[#64748B] focus:border-[#7200FF] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7200FF] sm:text-xs dark:border-[#667394] dark:bg-[#0D1128] dark:text-[#CBD5E1] dark:placeholder:text-[#929DB8] dark:focus:border-[#B6A1FF]"
            />
            {query && (
              <button
                type="button"
                aria-label="Clear payment search"
                onClick={() => setQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#0B1035] dark:text-[#929DB8] dark:hover:text-[#F8FAFF]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          {methods.length > 1 && (
            <select
              aria-label="Filter by payment method"
              value={methodFilter}
              onChange={(e) => setMethodFilter(e.target.value)}
              className="h-10 rounded-[10px] border border-[#E5E7F2] bg-[#F8F9FF] px-3 text-xs font-semibold text-[#191D46] focus:border-[#7200FF] focus:outline-none dark:border-[#29304D] dark:bg-[#0D1128] dark:text-[#CBD5E1]"
            >
              {methods.map((m) => (
                <option key={m} value={m}>
                  {m === "ALL" ? "All Methods" : m}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={handleExport}
            disabled={filtered.length === 0}
            className="inline-flex h-10 items-center gap-1.5 rounded-[10px] border border-[#E5E7F2] px-3 text-xs font-semibold text-[#191D46] transition-colors hover:bg-[#F7F5FF] disabled:opacity-45 disabled:pointer-events-none dark:border-[#29304D] dark:text-[#CBD5E1] dark:hover:bg-[#181D3A]"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Export CSV</span>
          </button>

          <Link
            href={buildSchoolRoute(schoolSlug, "fees?tab=receipts")}
            className="pl-1 text-xs font-semibold text-[#7200FF] hover:underline dark:text-[#B5A3FF]"
          >
            View All
          </Link>
        </div>
      </div>

      {payments.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-[14px] border border-dashed border-[#E5E7F2] bg-[#F8F9FF] py-10 px-4 text-center dark:border-[#29304D] dark:bg-[#0B0E23]">
          <Receipt className="h-9 w-9 text-[#929DB8]" aria-hidden="true" />
          <p className="mt-2.5 text-sm font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
            No fee payments recorded yet
          </p>
          <p className="mt-1 text-xs text-[#64748B] dark:text-[#929DB8]">
            Verified receipts will appear here as soon as fees are collected.
          </p>
          <Link
            href={buildSchoolRoute(schoolSlug, "fees?tab=collect")}
            className="sx-dash-btn-gradient mt-4 inline-flex h-9 items-center rounded-[10px] px-4 text-xs font-semibold text-white"
          >
            Collect Fees
          </Link>
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-[14px] border border-dashed border-[#E5E7F2] bg-[#F8F9FF] py-8 px-4 text-center dark:border-[#29304D] dark:bg-[#0B0E23]">
          <p className="text-sm font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
            No fee payments match your filter.
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setMethodFilter("ALL");
            }}
            className="mt-3 rounded-[10px] border border-[#E5E7F2] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#7200FF] dark:border-[#29304D] dark:bg-[#151933] dark:text-[#B5A3FF]"
          >
            Clear Filters
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-[14px] border border-[#E5E7F2] dark:border-[#29304D]">
          <table className="w-full min-w-[780px] border-collapse text-left">
            <thead className="h-[44px] border-b border-[#E5E7F2] bg-[#F2F1FC] dark:border-[#29304D] dark:bg-[#1B2140]">
              <tr>
                <th scope="col" className="px-4 py-3 text-[13px] font-semibold text-[#191D46] dark:text-[#E2E8F0]">
                  Receipt No
                </th>
                <th scope="col" className="px-4 py-3 text-[13px] font-semibold text-[#191D46] dark:text-[#E2E8F0]">
                  Student Name
                </th>
                <th scope="col" className="px-4 py-3 text-[13px] font-semibold text-[#191D46] dark:text-[#E2E8F0]">
                  Admission No
                </th>
                <th scope="col" className="px-4 py-3 text-[13px] font-semibold text-[#191D46] dark:text-[#E2E8F0]">
                  Class
                </th>
                <th scope="col" className="px-4 py-3 text-[13px] font-semibold text-[#191D46] dark:text-[#E2E8F0]">
                  Payment Date
                </th>
                <th scope="col" className="px-4 py-3 text-[13px] font-semibold text-[#191D46] dark:text-[#E2E8F0]">
                  Method
                </th>
                <th scope="col" className="px-4 py-3 text-right text-[13px] font-semibold text-[#191D46] dark:text-[#E2E8F0]">
                  Amount
                </th>
                <th scope="col" className="px-4 py-3 text-[13px] font-semibold text-[#191D46] dark:text-[#E2E8F0]">
                  Status
                </th>
                <th scope="col" className="px-4 py-3 text-right text-[13px] font-semibold text-[#191D46] dark:text-[#E2E8F0]">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF0F7] bg-white dark:divide-[#29304D] dark:bg-[#11152D]">
              {filtered.map((p) => {
                const isPaid = p.status === "Paid";
                return (
                  <tr
                    key={p.id}
                    className="h-[52px] transition-colors hover:bg-[#F7F5FF] dark:hover:bg-[#181D3A]"
                  >
                    <td className="px-4 py-3 text-sm font-medium text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                      {p.receiptNumber}
                    </td>
                    <td className="px-4 py-3 text-sm font-medium text-[#0B1035] dark:text-[#F8FAFF]">
                      {p.studentName}
                    </td>
                    <td className="px-4 py-3 text-sm text-[#64748B] tabular-nums dark:text-[#A5B0C8]">
                      {p.admissionNumber}
                    </td>
                    <td className="px-4 py-3 text-sm text-[#475569] dark:text-[#CBD5E1]">
                      {p.classLabel}
                    </td>
                    <td className="px-4 py-3 text-sm text-[#475569] tabular-nums dark:text-[#CBD5E1]">
                      {p.paymentDate}
                    </td>
                    <td className="px-4 py-3 text-sm text-[#475569] dark:text-[#CBD5E1]">
                      {p.paymentMode}
                    </td>
                    <td className="px-4 py-3 text-right text-sm font-semibold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                      {formatINR(p.amountRupees)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          isPaid
                            ? "bg-[#ECFDF3] text-[#15803D] dark:bg-[#0D2B24] dark:text-[#4ADE80]"
                            : "bg-[#FFFBEB] text-[#A16207] dark:bg-[#302414] dark:text-[#FBBF24]"
                        }`}
                      >
                        {isPaid ? (
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>{p.status}</span>
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={buildSchoolRoute(
                          schoolSlug,
                          `fees?tab=receipts&search=${encodeURIComponent(p.receiptNumber)}`,
                        )}
                        aria-label={`View receipt ${p.receiptNumber}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-[#475569] hover:bg-[#F3F0FF] hover:text-[#7200FF] dark:text-[#A5B0C8] dark:hover:bg-[#151933] dark:hover:text-[#B5A3FF]"
                      >
                        <Download className="h-4 w-4" aria-hidden="true" />
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
