"use client";

import React, { useState } from "react";
import {
  BarChart3,
  BookOpenCheck,
  CalendarCheck2,
  CreditCard,
  FileDown,
  FileSpreadsheet,
  GraduationCap,
  Users,
} from "lucide-react";
import type { ReportDomain, ReportsWorkspaceSnapshot } from "@/modules/reports/types";

const CARD =
  "rounded-2xl border border-[#F7F9FC] bg-white/95 p-5 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]/95";
const INPUT =
  "rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] focus:border-[#7A38E5] focus:outline-none focus:ring-2 focus:ring-[#7A38E5]/20 dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]";

const DOMAIN_META: Record<ReportDomain, { label: string; icon: React.ComponentType<{ className?: string }> }> = {
  STUDENTS: { label: "Students", icon: GraduationCap },
  ATTENDANCE: { label: "Attendance", icon: CalendarCheck2 },
  EXAMINATIONS: { label: "Examinations", icon: BookOpenCheck },
  FEES: { label: "Fees & Dues", icon: CreditCard },
  STAFF: { label: "Staff & Teachers", icon: Users },
};

export function ReportsWorkspace({
  initialWorkspace,
  planTier,
}: {
  initialWorkspace: ReportsWorkspaceSnapshot;
  planTier: string;
}) {
  const [workspace, setWorkspace] = useState<ReportsWorkspaceSnapshot>(initialWorkspace);
  const [activeDomain, setActiveDomain] = useState<ReportDomain>(
    initialWorkspace.permittedDomains[0] ?? "STUDENTS",
  );
  const [month, setMonth] = useState(initialWorkspace.month);
  const [loadingMonth, setLoadingMonth] = useState(false);

  const activeSection = workspace.sections[activeDomain] ?? null;

  async function handleMonthChange(nextMonth: string) {
    setMonth(nextMonth);
    if (!/^\d{4}-\d{2}$/.test(nextMonth)) return;
    setLoadingMonth(true);
    try {
      const res = await fetch(`/api/school/reports?month=${encodeURIComponent(nextMonth)}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const json = await res.json();
        if (json?.workspace) {
          setWorkspace(json.workspace as ReportsWorkspaceSnapshot);
        }
      }
    } finally {
      setLoadingMonth(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className={`${CARD} flex flex-wrap items-center justify-between gap-4`}>
        <div>
          <div className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-[#7A38E5] dark:text-[#29D8F5]" aria-hidden="true" />
            <h1 className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Reports &amp; Exports – Core
            </h1>
            <span className="rounded-full bg-[#F6F2FF] px-2.5 py-0.5 text-[10px] font-extrabold text-[#4666E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
              {planTier}
            </span>
          </div>
          <p className="mt-1 text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
            Role-permitted student, attendance, examination, fee, and staff reports with PDF &amp; Excel exports.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label
            htmlFor="report-month-picker"
            className="text-xs font-bold text-[#475569] dark:text-[#94A3B8]"
          >
            Report Month
          </label>
          <input
            id="report-month-picker"
            type="month"
            value={month}
            disabled={loadingMonth}
            onChange={(e) => handleMonthChange(e.target.value)}
            className={INPUT}
          />
        </div>
      </div>

      {/* Domain Tabs */}
      <nav
        aria-label="Report Categories"
        role="tablist"
        className="flex flex-wrap gap-2 rounded-2xl border border-[#F7F9FC] bg-white/90 p-2 dark:border-[#1E293B] dark:bg-[#0F172A]/90"
      >
        {workspace.permittedDomains.map((domain) => {
          const meta = DOMAIN_META[domain];
          const Icon = meta.icon;
          const selected = activeDomain === domain;
          return (
            <button
              key={domain}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setActiveDomain(domain)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                selected
                  ? "bg-[#7A38E5] text-white shadow-xs"
                  : "text-[#475569] hover:bg-[#F3F5FC] hover:text-[#0F172A] dark:text-[#B5BCEA] dark:hover:bg-[#1C2043] dark:hover:text-[#F8FAFC]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{meta.label}</span>
            </button>
          );
        })}
      </nav>

      {activeSection ? (
        <>
          {/* KPI Strip */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {activeSection.kpis.map((kpi) => (
              <div key={kpi.label} className={CARD}>
                <span className="text-xs font-bold text-[#475569] dark:text-[#94A3B8]">
                  {kpi.label}
                </span>
                <p className="mt-2 text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {kpi.value}
                </p>
              </div>
            ))}
          </div>

          {/* Table & Exports */}
          <section className={CARD} aria-label={activeSection.title}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {activeSection.title}
                </h2>
                <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                  {activeSection.subtitle}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <a
                  href={`/api/school/reports/export?domain=${encodeURIComponent(activeSection.domain)}&format=pdf&month=${encodeURIComponent(month)}`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#7A38E5] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#552AE2]"
                >
                  <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                  Export PDF
                </a>
                <a
                  href={`/api/school/reports/export?domain=${encodeURIComponent(activeSection.domain)}&format=excel&month=${encodeURIComponent(month)}`}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-bold text-[#0F172A] hover:bg-[#F3F5FC] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
                  Export Excel
                </a>
              </div>
            </div>

            {activeSection.rows.length === 0 ? (
              <p className="mt-6 text-center text-xs text-[#475569] dark:text-[#94A3B8]">
                No records found for this report category yet.
              </p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#F7F9FC] text-[11px] font-bold text-[#475569] dark:border-[#1E293B] dark:text-[#94A3B8]">
                      {activeSection.columns.map((col) => (
                        <th key={col} className="px-3 py-2">
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {activeSection.rows.map((row, idx) => (
                      <tr
                        key={idx}
                        className="border-b border-[#F0F2FA] text-[#1E293B] dark:border-[#1E2244] dark:text-[#E2E8F0]"
                      >
                        {row.map((cell, cIdx) => (
                          <td key={cIdx} className="px-3 py-2 font-medium">
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      ) : (
        <div className={`${CARD} py-10 text-center text-xs text-[#475569] dark:text-[#94A3B8]`}>
          You do not have permission to view any operational report domain.
        </div>
      )}
    </div>
  );
}
