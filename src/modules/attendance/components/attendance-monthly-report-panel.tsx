"use client";

import React, { useCallback, useEffect, useState } from "react";
import { BarChart3, Download, Loader2 } from "lucide-react";
import { STUDENT_CARD_SURFACE } from "@/modules/students/components/student-charts-and-cards";
import type { MonthlyAttendanceReportData } from "@/modules/attendance/types";

export function AttendanceMonthlyReportPanel({
  availableClasses,
  canExport = true,
}: {
  availableClasses: Array<{ name: string; sections: string[] }>;
  canExport?: boolean;
}) {
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [className, setClassName] = useState("ALL");
  const [sectionName, setSectionName] = useState("ALL");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<MonthlyAttendanceReportData | null>(null);

  const selectedClassObj = availableClasses.find((c) => c.name === className);
  const sectionOptions = selectedClassObj?.sections ?? ["A", "B", "C"];

  const loadReport = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ month, className, sectionName });
      const res = await fetch(`/api/school/attendance/reports?${qs.toString()}`);
      const json = await res.json();
      if (!res.ok || !json.report) {
        setError(json?.error?.message || json?.error || "Unable to load monthly report.");
        return;
      }
      setReport(json.report as MonthlyAttendanceReportData);
    } catch {
      setError("Network error loading monthly attendance report.");
    } finally {
      setLoading(false);
    }
  }, [month, className, sectionName]);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  const exportUrl = `/api/school/attendance/reports?${new URLSearchParams({
    month,
    className,
    sectionName,
    format: "csv",
  }).toString()}`;

  return (
    <div className={`${STUDENT_CARD_SURFACE} p-5 space-y-4`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-sm sm:text-base font-black text-[#08093B] dark:text-[#F3F5FF]">
            <BarChart3 className="h-4 w-4 text-[#663CF6] dark:text-[#C4B5FD]" />
            <span>Monthly Attendance Percentage &amp; Register Report</span>
          </h2>
          <p className="text-xs text-[#4D5072] dark:text-[#9DA6CC]">
            Inspect student-level Present, Late, Leave, and Absent counts with automatic attendance %.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="month"
            aria-label="Report month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="rounded-xl border border-[#CAD0EB] bg-white px-3 py-1.5 text-xs font-bold text-[#08093B] dark:border-[#313761] dark:bg-[#10142C] dark:text-[#F3F5FF]"
          />
          <select
            aria-label="Report class filter"
            value={className}
            onChange={(e) => {
              setClassName(e.target.value);
              setSectionName("ALL");
            }}
            className="rounded-xl border border-[#CAD0EB] bg-white px-3 py-1.5 text-xs font-bold text-[#08093B] dark:border-[#313761] dark:bg-[#10142C] dark:text-[#F3F5FF]"
          >
            <option value="ALL">All Classes</option>
            {availableClasses.map((c) => (
              <option key={c.name} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Report section filter"
            value={sectionName}
            onChange={(e) => setSectionName(e.target.value)}
            className="rounded-xl border border-[#CAD0EB] bg-white px-3 py-1.5 text-xs font-bold text-[#08093B] dark:border-[#313761] dark:bg-[#10142C] dark:text-[#F3F5FF]"
          >
            <option value="ALL">All Sections</option>
            {sectionOptions.map((sec) => (
              <option key={sec} value={sec}>
                Section {sec}
              </option>
            ))}
          </select>

          {canExport && (
            <a
              href={exportUrl}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#663CF6] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#4F27E8]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export CSV</span>
            </a>
          )}
        </div>
      </div>

      {report && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-2xl border border-[#E5E9F8] bg-[#FAF8FE] p-3.5 dark:border-[#272B4D] dark:bg-[#10142C]">
            <p className="text-[10px] font-bold uppercase text-[#76799C] dark:text-[#9DA6CC]">
              Sessions Recorded ({report.month})
            </p>
            <p className="mt-1 text-xl font-black text-[#08093B] dark:text-[#F3F5FF]">
              {report.sessionsCount}
            </p>
          </div>
          <div className="rounded-2xl border border-[#E5E9F8] bg-[#FAF8FE] p-3.5 dark:border-[#272B4D] dark:bg-[#10142C]">
            <p className="text-[10px] font-bold uppercase text-[#76799C] dark:text-[#9DA6CC]">
              Students in Report
            </p>
            <p className="mt-1 text-xl font-black text-[#663CF6] dark:text-[#C4B5FD]">
              {report.rows.length}
            </p>
          </div>
          <div className="rounded-2xl border border-[#E5E9F8] bg-[#FAF8FE] p-3.5 dark:border-[#272B4D] dark:bg-[#10142C]">
            <p className="text-[10px] font-bold uppercase text-[#76799C] dark:text-[#9DA6CC]">
              Monthly Present Rate
            </p>
            <p className="mt-1 text-xl font-black text-emerald-700 dark:text-emerald-300">
              {report.overallPresentPct}%
            </p>
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-8 text-xs text-[#76799C] dark:text-[#9DA6CC]">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          <span>Calculating monthly attendance register...</span>
        </div>
      ) : !report || report.rows.length === 0 ? (
        <p className="py-6 text-center text-xs text-[#76799C] dark:text-[#9DA6CC]">
          No attendance entries recorded for {month} with current filters.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#E5E9F8] bg-[#FAF8FE] text-[10px] font-extrabold uppercase text-[#4D5072] dark:border-[#272B4D] dark:bg-[#10142C] dark:text-[#9DA6CC]">
                <th className="p-2.5">Student</th>
                <th className="p-2.5">Adm No.</th>
                <th className="p-2.5 text-center">Present</th>
                <th className="p-2.5 text-center">Late</th>
                <th className="p-2.5 text-center">Leave</th>
                <th className="p-2.5 text-center">Absent</th>
                <th className="p-2.5 text-center">Marked Days</th>
                <th className="p-2.5 text-right">Attendance %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF1FA] dark:divide-[#232746]">
              {report.rows.map((r) => (
                <tr key={r.studentId}>
                  <td className="p-2.5 font-bold text-[#08093B] dark:text-[#F3F5FF]">
                    {r.studentName}
                  </td>
                  <td className="p-2.5 font-mono text-[11px] text-[#663CF6] dark:text-[#C4B5FD]">
                    {r.admissionNumber}
                  </td>
                  <td className="p-2.5 text-center font-bold text-emerald-700 dark:text-emerald-300">
                    {r.presentCount}
                  </td>
                  <td className="p-2.5 text-center font-bold text-amber-600 dark:text-amber-300">
                    {r.lateCount}
                  </td>
                  <td className="p-2.5 text-center font-bold text-indigo-600 dark:text-indigo-300">
                    {r.leaveCount}
                  </td>
                  <td className="p-2.5 text-center font-bold text-rose-600 dark:text-rose-300">
                    {r.absentCount}
                  </td>
                  <td className="p-2.5 text-center font-semibold text-[#4D5072] dark:text-[#9DA6CC]">
                    {r.totalMarkedDays}
                  </td>
                  <td className="p-2.5 text-right">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${
                        r.attendancePct >= 75
                          ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                          : "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                      }`}
                    >
                      {r.attendancePct}%
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
