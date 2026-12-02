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
  "rounded-2xl border border-[#E5E8F5] bg-white/95 p-5 shadow-xs dark:border-[#272B4D] dark:bg-[#141731]/95";
const INPUT =
  "rounded-xl border border-[#D4DAF0] bg-white px-3 py-1.5 text-xs font-semibold text-[#08093B] focus:border-[#663CF6] focus:outline-none focus:ring-2 focus:ring-[#663CF6]/20 dark:border-[#2F355E] dark:bg-[#0D1025] dark:text-[#F3F5FF]";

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
            <BarChart3 className="h-5 w-5 text-[#663CF6] dark:text-[#A78BFA]" aria-hidden="true" />
            <h1 className="text-lg font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
              Reports &amp; Exports – Core
            </h1>
            <span className="rounded-full bg-[#EDE7FF] px-2.5 py-0.5 text-[10px] font-extrabold text-[#5B35F5] dark:bg-[#251D4A] dark:text-[#CBB8FF]">
              {planTier}
            </span>
          </div>
          <p className="mt-1 text-xs font-medium text-[#4D5072] dark:text-[#9DA6CC]">
            Role-permitted student, attendance, examination, fee, and staff reports with PDF &amp; Excel exports.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label
            htmlFor="report-month-picker"
            className="text-xs font-bold text-[#4D5072] dark:text-[#9EA4C8]"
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
        className="flex flex-wrap gap-2 rounded-2xl border border-[#E5E8F5] bg-white/90 p-2 dark:border-[#272B4D] dark:bg-[#141731]/90"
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
                  ? "bg-[#663CF6] text-white shadow-xs"
                  : "text-[#4D5072] hover:bg-[#F3F5FC] hover:text-[#08093B] dark:text-[#B5BCEA] dark:hover:bg-[#1C2043] dark:hover:text-[#F3F5FF]"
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
                <span className="text-xs font-bold text-[#4D5072] dark:text-[#9EA4C8]">
                  {kpi.label}
                </span>
                <p className="mt-2 text-xl font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                  {kpi.value}
                </p>
              </div>
            ))}
          </div>

          {/* Table & Exports */}
          <section className={CARD} aria-label={activeSection.title}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                  {activeSection.title}
                </h2>
                <p className="text-[11px] text-[#4D5072] dark:text-[#9EA4C8]">
                  {activeSection.subtitle}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <a
                  href={`/api/school/reports/export?domain=${encodeURIComponent(activeSection.domain)}&format=pdf&month=${encodeURIComponent(month)}`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#663CF6] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#552AE2]"
                >
                  <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                  Export PDF
                </a>
                <a
                  href={`/api/school/reports/export?domain=${encodeURIComponent(activeSection.domain)}&format=excel&month=${encodeURIComponent(month)}`}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4DAF0] bg-white px-3 py-1.5 text-xs font-bold text-[#08093B] hover:bg-[#F3F5FC] dark:border-[#2F355E] dark:bg-[#10132C] dark:text-[#F3F5FF]"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
                  Export Excel
                </a>
              </div>
            </div>

            {activeSection.rows.length === 0 ? (
              <p className="mt-6 text-center text-xs text-[#4D5072] dark:text-[#9EA4C8]">
                No records found for this report category yet.
              </p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E5E8F5] text-[11px] font-bold text-[#4D5072] dark:border-[#272B4D] dark:text-[#9EA4C8]">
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
                        className="border-b border-[#F0F2FA] text-[#1B1D45] dark:border-[#1E2244] dark:text-[#DCE1F9]"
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
        <div className={`${CARD} py-10 text-center text-xs text-[#4D5072] dark:text-[#9EA4C8]`}>
          You do not have permission to view any operational report domain.
        </div>
      )}
    </div>
  );
}
