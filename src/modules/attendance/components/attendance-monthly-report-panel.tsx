"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  CalendarCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  FileSpreadsheet,
  FileText,
  Layers,
  LayoutGrid,
  Loader2,
  Printer,
  PieChart,
  TrendingUp,
  Trophy,
  Users,
  XCircle,
} from "lucide-react";
import { STUDENT_CARD_SURFACE } from "@/modules/students/components/student-charts-and-cards";
import type {
  AttendanceWorkspaceSnapshot,
  MonthlyAttendanceReportData,
} from "@/modules/attendance/types";

type ReportSubTab =
  | "overview"
  | "classwise"
  | "studentwise"
  | "monthly"
  | "defaulters"
  | "export";

function pctTone(pct: number): string {
  if (pct >= 90) return "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300";
  if (pct >= 80) return "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300";
  return "bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300";
}

export function AttendanceMonthlyReportPanel({
  availableClasses,
  canExport = true,
  snapshot,
}: {
  availableClasses: Array<{ name: string; sections: string[] }>;
  canExport?: boolean;
  snapshot?: AttendanceWorkspaceSnapshot;
}) {
  const [activeSubTab, setActiveSubTab] = useState<ReportSubTab>("overview");
  const [month, setMonth] = useState(
    () => snapshot?.selectedDate.slice(0, 7) || new Date().toISOString().slice(0, 7),
  );
  const [className, setClassName] = useState("ALL");
  const [sectionName, setSectionName] = useState("ALL");
  const [reportPeriod, setReportPeriod] = useState("MONTHLY");
  const [customReportType, setCustomReportType] = useState<"classwise" | "studentwise" | "defaulters">(
    "classwise",
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<MonthlyAttendanceReportData | null>(null);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [page, setPage] = useState(1);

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

  const kpis = useMemo(() => {
    const rows = report?.rows ?? [];
    const totalStudents =
      rows.length || snapshot?.students.length || 0;
    const present = rows.reduce((s, r) => s + r.presentCount, 0);
    const absent = rows.reduce((s, r) => s + r.absentCount, 0);
    const late = rows.reduce((s, r) => s + r.lateCount, 0);
    const leave = rows.reduce((s, r) => s + r.leaveCount, 0);
    const totalMarks = present + absent + late + leave;
    const pct = (n: number) => (totalMarks > 0 ? Math.round((n / totalMarks) * 1000) / 10 : 0);
    const overallPct = report?.overallPresentPct ?? pct(present + late);
    const defaulterCount = rows.filter((r) => r.totalMarkedDays > 0 && r.attendancePct < 75).length;

    return {
      totalStudents,
      present,
      absent,
      late,
      leave,
      totalMarks,
      presentPct: pct(present),
      absentPct: pct(absent),
      latePct: pct(late),
      leavePct: pct(leave),
      overallPct,
      defaulterCount,
    };
  }, [report, snapshot?.students.length]);

  const classWiseRows = useMemo(() => {
    const map = new Map<
      string,
      {
        className: string;
        sectionName: string;
        totalStudents: number;
        present: number;
        absent: number;
        late: number;
        leave: number;
      }
    >();

    for (const s of snapshot?.recentSessions ?? []) {
      if (!s.attendanceDate.startsWith(month)) continue;
      if (className !== "ALL" && s.className !== className) continue;
      if (sectionName !== "ALL" && s.sectionName !== sectionName) continue;
      const key = `${s.className}__${s.sectionName}`;
      const prev = map.get(key) ?? {
        className: s.className,
        sectionName: s.sectionName,
        totalStudents: s.totalStudents,
        present: 0,
        absent: 0,
        late: 0,
        leave: 0,
      };
      prev.totalStudents = Math.max(prev.totalStudents, s.totalStudents);
      prev.present += s.presentCount;
      prev.absent += s.absentCount;
      prev.late += s.lateCount;
      prev.leave += s.leaveCount;
      map.set(key, prev);
    }

    return Array.from(map.values()).map((r) => {
      const denom = r.present + r.absent + r.late + r.leave;
      const pct = denom > 0 ? Math.round(((r.present + r.late) / denom) * 1000) / 10 : 0;
      return { ...r, pct };
    });
  }, [className, month, sectionName, snapshot?.recentSessions]);

  const trendPoints = useMemo(() => {
    const byDate = new Map<string, { present: number; total: number }>();
    for (const s of snapshot?.recentSessions ?? []) {
      if (!s.attendanceDate.startsWith(month)) continue;
      const prev = byDate.get(s.attendanceDate) ?? { present: 0, total: 0 };
      prev.present += s.presentCount + s.lateCount;
      prev.total += s.totalStudents;
      byDate.set(s.attendanceDate, prev);
    }
    return Array.from(byDate.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-8)
      .map(([date, vals]) => ({
        date,
        label: date.slice(5),
        pct: vals.total > 0 ? Math.round((vals.present / vals.total) * 1000) / 10 : 0,
      }));
  }, [month, snapshot?.recentSessions]);

  const insights = useMemo(() => {
    const sorted = [...classWiseRows].sort((a, b) => b.pct - a.pct);
    const highest = sorted[0];
    const lowest = sorted[sorted.length - 1];
    return { highest, lowest };
  }, [classWiseRows]);

  const studentRows = useMemo(() => report?.rows ?? [], [report?.rows]);
  const defaulterRows = useMemo(
    () => studentRows.filter((r) => r.totalMarkedDays > 0 && r.attendancePct < 75),
    [studentRows],
  );

  const showStudentTable =
    activeSubTab === "studentwise" ||
    activeSubTab === "monthly" ||
    activeSubTab === "defaulters" ||
    classWiseRows.length === 0;
  const activeStudentRows = activeSubTab === "defaulters" ? defaulterRows : studentRows;

  const totalItems = showStudentTable ? activeStudentRows.length : classWiseRows.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / rowsPerPage));
  const safePage = Math.min(page, totalPages);

  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const donutSegments = [
    { label: "Present", value: kpis.present, pct: kpis.presentPct, color: "#16A34A" },
    { label: "Absent", value: kpis.absent, pct: kpis.absentPct, color: "#E11D48" },
    { label: "Late", value: kpis.late, pct: kpis.latePct, color: "#F59E0B" },
    { label: "Leave", value: kpis.leave, pct: kpis.leavePct, color: "#2563EB" },
  ];
  const totalSeg = kpis.totalMarks || 1;
  let cumulativeOffset = 0;

  const subTabs: Array<{ id: ReportSubTab; label: string; icon: React.ReactNode }> = [
    { id: "overview", label: "Reports Overview", icon: <LayoutGrid className="h-3.5 w-3.5" /> },
    { id: "classwise", label: "Class-wise Report", icon: <Layers className="h-3.5 w-3.5" /> },
    { id: "studentwise", label: "Student-wise Report", icon: <Users className="h-3.5 w-3.5" /> },
    { id: "monthly", label: "Monthly Report", icon: <CalendarCheck className="h-3.5 w-3.5" /> },
    { id: "defaulters", label: "Defaulter Report", icon: <AlertTriangle className="h-3.5 w-3.5" /> },
    { id: "export", label: "Export & Print", icon: <Download className="h-3.5 w-3.5" /> },
  ];

  return (
    <div className="space-y-5">
      {/* Sub-tab Strip */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-200 bg-slate-50/80 p-1.5 dark:border-[#1E293B] dark:bg-[#070C18]">
        {subTabs.map((t) => {
          const active = activeSubTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setActiveSubTab(t.id);
                setPage(1);
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                active
                  ? "bg-white text-indigo-700 shadow-xs dark:bg-[#0F172A] dark:text-indigo-300"
                  : "text-slate-600 hover:bg-white/60 dark:text-[#94A3B8] dark:hover:bg-[#0F172A]/60"
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Filter Toolbar */}
      <div className={`${STUDENT_CARD_SURFACE} flex flex-wrap items-end justify-between gap-3 p-4`}>
        <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-[#94A3B8]">
              Academic Year
            </label>
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]">
              {snapshot?.academicYear || "2026-2027"}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-[#94A3B8]">
              Class
            </label>
            <select
              aria-label="Report class filter"
              value={className}
              onChange={(e) => {
                setClassName(e.target.value);
                setSectionName("ALL");
                setPage(1);
              }}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
            >
              <option value="ALL">All Classes</option>
              {availableClasses.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-[#94A3B8]">
              Section
            </label>
            <select
              aria-label="Report section filter"
              value={sectionName}
              onChange={(e) => {
                setSectionName(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
            >
              <option value="ALL">All Sections</option>
              {sectionOptions.map((sec) => (
                <option key={sec} value={sec}>
                  Section {sec}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-[#94A3B8]">
              Report Period
            </label>
            <select
              aria-label="Report period"
              value={reportPeriod}
              onChange={(e) => setReportPeriod(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
            >
              <option value="MONTHLY">Monthly</option>
              <option value="QUARTERLY">Quarterly</option>
              <option value="TERM">Term</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-[#94A3B8]">
              Month
            </label>
            <input
              type="month"
              aria-label="Report month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
            />
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadReport()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-4 py-2 text-xs font-bold text-white shadow-xs hover:opacity-95 disabled:opacity-60"
        >
          {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          Generate Report
        </button>
      </div>

      {/* 5-Card KPI Strip */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
        <div className={`${STUDENT_CARD_SURFACE} flex items-center gap-3 p-4`}>
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-400">
            <Users className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xl font-extrabold text-slate-900 dark:text-[#F8FAFC]">
              {kpis.totalStudents.toLocaleString()}
            </p>
            <p className="text-[11px] font-medium text-slate-500 dark:text-[#94A3B8]">
              Total Students
            </p>
          </div>
        </div>

        <div className={`${STUDENT_CARD_SURFACE} flex items-center justify-between gap-2 p-4`}>
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xl font-extrabold text-slate-900 dark:text-[#F8FAFC]">
                {kpis.present.toLocaleString()}
              </p>
              <p className="text-[11px] font-medium text-slate-500 dark:text-[#94A3B8]">Present</p>
            </div>
          </div>
          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
            {kpis.presentPct}%
          </span>
        </div>

        <div className={`${STUDENT_CARD_SURFACE} flex items-center justify-between gap-2 p-4`}>
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400">
              <XCircle className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xl font-extrabold text-slate-900 dark:text-[#F8FAFC]">
                {kpis.absent.toLocaleString()}
              </p>
              <p className="text-[11px] font-medium text-slate-500 dark:text-[#94A3B8]">Absent</p>
            </div>
          </div>
          <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
            {kpis.absentPct}%
          </span>
        </div>

        <div className={`${STUDENT_CARD_SURFACE} flex items-center justify-between gap-2 p-4`}>
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400">
              <Clock className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xl font-extrabold text-slate-900 dark:text-[#F8FAFC]">
                {kpis.late.toLocaleString()}
              </p>
              <p className="text-[11px] font-medium text-slate-500 dark:text-[#94A3B8]">Late</p>
            </div>
          </div>
          <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
            {kpis.latePct}%
          </span>
        </div>

        <div className={`${STUDENT_CARD_SURFACE} flex items-center justify-between gap-2 p-4`}>
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-400">
              <CalendarCheck className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xl font-extrabold text-slate-900 dark:text-[#F8FAFC]">
                {kpis.leave.toLocaleString()}
              </p>
              <p className="text-[11px] font-medium text-slate-500 dark:text-[#94A3B8]">
                On Leave
              </p>
            </div>
          </div>
          <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-sky-700 dark:bg-sky-500/15 dark:text-sky-300">
            {kpis.leavePct}%
          </span>
        </div>
      </div>

      {/* 3-Column Analytics Row */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Trend */}
        <section className={`${STUDENT_CARD_SURFACE} p-5 xl:col-span-5`}>
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-[#F8FAFC]">
              <TrendingUp className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              Attendance Trend (This Month)
            </h2>
            <span className="rounded-full bg-violet-50 px-2.5 py-0.5 text-[11px] font-bold text-violet-700 dark:bg-violet-500/15 dark:text-violet-300">
              {kpis.overallPct}%
            </span>
          </div>

          {trendPoints.length === 0 ? (
            <p className="mt-6 text-xs text-slate-500 dark:text-[#94A3B8]">
              Daily session trends will appear here as attendance is recorded in {month}.
            </p>
          ) : (
            <svg viewBox="0 0 300 105" className="mt-3 h-28 w-full">
              <line x1="14" y1="20" x2="286" y2="20" stroke="currentColor" strokeDasharray="3 3" className="text-slate-200 dark:text-[#1E293B]" />
              <line x1="14" y1="52" x2="286" y2="52" stroke="currentColor" strokeDasharray="3 3" className="text-slate-200 dark:text-[#1E293B]" />
              <line x1="14" y1="84" x2="286" y2="84" stroke="currentColor" strokeDasharray="3 3" className="text-slate-200 dark:text-[#1E293B]" />
              {trendPoints.length > 1 && (
                <polyline
                  fill="none"
                  stroke="#6366F1"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={trendPoints
                    .map((pt, i) => {
                      const x = 20 + (i / (trendPoints.length - 1)) * 260;
                      const y = 84 - (Math.min(Math.max(pt.pct, 0), 100) / 100) * 64;
                      return `${x},${y}`;
                    })
                    .join(" ")}
                />
              )}
              {trendPoints.map((pt, i) => {
                const x =
                  trendPoints.length === 1
                    ? 150
                    : 20 + (i / (trendPoints.length - 1)) * 260;
                const y = 84 - (Math.min(Math.max(pt.pct, 0), 100) / 100) * 64;
                return (
                  <g key={pt.date}>
                    <circle cx={x} cy={y} r="3.5" fill="#7C3AED" stroke="#FFFFFF" strokeWidth="1.5" />
                    <text x={x} y="99" textAnchor="middle" fontSize="8" className="fill-slate-500 dark:fill-[#94A3B8]">
                      {pt.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          )}
        </section>

        {/* Attendance Distribution Donut */}
        <section className={`${STUDENT_CARD_SURFACE} p-5 xl:col-span-4`}>
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-[#F8FAFC]">
            <PieChart className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            Attendance Distribution
          </h2>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
            <div className="relative flex h-28 w-28 items-center justify-center">
              <svg viewBox="0 0 110 110" className="h-28 w-28 -rotate-90">
                <circle
                  cx="55"
                  cy="55"
                  r={radius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="12"
                  className="text-slate-100 dark:text-[#1E293B]"
                />
                {kpis.totalMarks > 0 &&
                  donutSegments.map((seg) => {
                    const dash = (seg.value / totalSeg) * circumference;
                    const offset = cumulativeOffset;
                    cumulativeOffset += dash;
                    if (dash <= 0) return null;
                    return (
                      <circle
                        key={seg.label}
                        cx="55"
                        cy="55"
                        r={radius}
                        fill="none"
                        stroke={seg.color}
                        strokeWidth="12"
                        strokeDasharray={`${dash} ${circumference}`}
                        strokeDashoffset={-offset}
                      />
                    );
                  })}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-base font-extrabold text-slate-900 dark:text-[#F8FAFC]">
                  {kpis.overallPct}%
                </span>
                <span className="text-[10px] font-semibold text-slate-500 dark:text-[#94A3B8]">
                  Overall
                </span>
              </div>
            </div>

            <div className="flex-1 space-y-2 text-xs">
              {donutSegments.map((seg) => (
                <div key={seg.label} className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 font-semibold text-slate-700 dark:text-[#E2E8F0]">
                    <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: seg.color }} />
                    {seg.label}
                  </span>
                  <span className="font-bold text-slate-900 dark:text-[#F8FAFC]">
                    {seg.value} ({seg.pct}%)
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Key Insights */}
        <section className={`${STUDENT_CARD_SURFACE} p-5 xl:col-span-3`}>
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-[#F8FAFC]">
            <Trophy className="h-4 w-4 text-violet-600 dark:text-violet-400" />
            Key Insights
          </h2>
          <ul className="mt-3 space-y-2.5 text-xs text-slate-700 dark:text-[#CBD5E1]">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-600" />
              <span>
                Overall attendance: <strong>{kpis.overallPct}%</strong>
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
              <span>
                Highest:{" "}
                <strong>
                  {insights.highest
                    ? `${insights.highest.className} - ${insights.highest.sectionName} (${insights.highest.pct}%)`
                    : "N/A"}
                </strong>
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
              <span>
                Lowest:{" "}
                <strong>
                  {insights.lowest
                    ? `${insights.lowest.className} - ${insights.lowest.sectionName} (${insights.lowest.pct}%)`
                    : "N/A"}
                </strong>
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" />
              <span>
                Students below 75%: <strong>{kpis.defaulterCount}</strong>
              </span>
            </li>
          </ul>
        </section>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* Bottom 2-Column Report Table + Custom Report Builder */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <section className={`${STUDENT_CARD_SURFACE} p-5 xl:col-span-8`}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5 dark:border-[#1E293B]">
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-[#F8FAFC]">
              <BarChart3 className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              {activeSubTab === "defaulters"
                ? "Defaulter Report (< 75%)"
                : showStudentTable
                  ? "Student-wise Attendance Report"
                  : "Class-wise Attendance Report"}
            </h2>

            <div className="flex flex-wrap items-center gap-2">
              {canExport && (
                <a
                  href={exportUrl}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:border-emerald-400 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
                  Export Excel
                </a>
              )}
              <button
                type="button"
                onClick={() => typeof window !== "undefined" && window.print()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:border-rose-400 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
              >
                <FileText className="h-3.5 w-3.5 text-rose-600" />
                Export PDF
              </button>
              <button
                type="button"
                onClick={() => typeof window !== "undefined" && window.print()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:border-indigo-400 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
              >
                <Printer className="h-3.5 w-3.5 text-indigo-600" />
                Print
              </button>
            </div>
          </div>

          {totalItems === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-slate-200 p-10 text-center text-xs text-slate-500 dark:border-[#1E293B] dark:text-[#94A3B8]">
              {loading ? "Loading attendance report..." : "No attendance data recorded for the selected filters."}
            </div>
          ) : showStudentTable ? (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-[11px] font-bold text-slate-500 dark:border-[#1E293B] dark:text-[#94A3B8]">
                    <th className="py-2 pr-3">Adm No</th>
                    <th className="py-2 pr-3">Student Name</th>
                    <th className="px-2 py-2 text-center">Present</th>
                    <th className="px-2 py-2 text-center">Absent</th>
                    <th className="px-2 py-2 text-center">Late</th>
                    <th className="px-2 py-2 text-center">Leave</th>
                    <th className="pl-2 py-2 text-right">Attendance %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#1E293B]">
                  {activeStudentRows
                    .slice((safePage - 1) * rowsPerPage, safePage * rowsPerPage)
                    .map((row) => (
                      <tr key={row.studentId}>
                        <td className="py-2.5 pr-3 font-mono text-[11px] text-slate-600 dark:text-[#CBD5E1]">
                          {row.admissionNumber}
                        </td>
                        <td className="py-2.5 pr-3 font-bold text-slate-900 dark:text-[#F8FAFC]">
                          {row.studentName}
                        </td>
                        <td className="px-2 py-2.5 text-center font-bold text-emerald-700 dark:text-emerald-300">
                          {row.presentCount}
                        </td>
                        <td className="px-2 py-2.5 text-center font-bold text-rose-700 dark:text-rose-300">
                          {row.absentCount}
                        </td>
                        <td className="px-2 py-2.5 text-center font-bold text-amber-700 dark:text-amber-300">
                          {row.lateCount}
                        </td>
                        <td className="px-2 py-2.5 text-center font-bold text-blue-700 dark:text-blue-300">
                          {row.leaveCount}
                        </td>
                        <td className="pl-2 py-2.5 text-right">
                          <span className={`inline-flex rounded-md px-2 py-0.5 text-[11px] font-bold ${pctTone(row.attendancePct)}`}>
                            {row.attendancePct}%
                          </span>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-[11px] font-bold text-slate-500 dark:border-[#1E293B] dark:text-[#94A3B8]">
                    <th className="py-2 pr-3">#</th>
                    <th className="py-2 pr-3">Class &amp; Section</th>
                    <th className="px-2 py-2 text-center">Total Students</th>
                    <th className="px-2 py-2 text-center">Present</th>
                    <th className="px-2 py-2 text-center">Absent</th>
                    <th className="px-2 py-2 text-center">Late</th>
                    <th className="px-2 py-2 text-center">Leave</th>
                    <th className="pl-2 py-2 text-right">Attendance %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#1E293B]">
                  {classWiseRows
                    .slice((safePage - 1) * rowsPerPage, safePage * rowsPerPage)
                    .map((row, idx) => (
                      <tr key={`${row.className}-${row.sectionName}`}>
                        <td className="py-2.5 pr-3 text-slate-500">
                          {(safePage - 1) * rowsPerPage + idx + 1}
                        </td>
                        <td className="py-2.5 pr-3 font-bold text-slate-900 dark:text-[#F8FAFC]">
                          {row.className} &ndash; {row.sectionName}
                        </td>
                        <td className="px-2 py-2.5 text-center font-semibold text-slate-700 dark:text-[#E2E8F0]">
                          {row.totalStudents}
                        </td>
                        <td className="px-2 py-2.5 text-center font-bold text-emerald-700 dark:text-emerald-300">
                          {row.present}
                        </td>
                        <td className="px-2 py-2.5 text-center font-bold text-rose-700 dark:text-rose-300">
                          {row.absent}
                        </td>
                        <td className="px-2 py-2.5 text-center font-bold text-amber-700 dark:text-amber-300">
                          {row.late}
                        </td>
                        <td className="px-2 py-2.5 text-center font-bold text-blue-700 dark:text-blue-300">
                          {row.leave}
                        </td>
                        <td className="pl-2 py-2.5 text-right">
                          <span className={`inline-flex rounded-md px-2 py-0.5 text-[11px] font-bold ${pctTone(row.pct)}`}>
                            {row.pct.toFixed(1)}%
                          </span>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          )}

          {totalItems > 0 && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-xs text-slate-600 dark:border-[#1E293B] dark:text-[#94A3B8]">
              <span>
                Showing {(safePage - 1) * rowsPerPage + 1} &ndash;{" "}
                {Math.min(safePage * rowsPerPage, totalItems)} of {totalItems}
              </span>
              <div className="flex items-center gap-2">
                <span>Rows per page:</span>
                <select
                  value={rowsPerPage}
                  onChange={(e) => {
                    setRowsPerPage(Number(e.target.value));
                    setPage(1);
                  }}
                  className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-800 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                >
                  <option value={10}>10</option>
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                </select>
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white disabled:opacity-40 dark:border-[#1E293B] dark:bg-[#0B1222]"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-lg bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-2 text-xs font-bold text-white">
                  {safePage}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white disabled:opacity-40 dark:border-[#1E293B] dark:bg-[#0B1222]"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Right: Generate Custom Report */}
        <aside className={`${STUDENT_CARD_SURFACE} space-y-4 p-5 xl:col-span-4`}>
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-[#F8FAFC]">
            <FileText className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            Generate Custom Report
          </h2>

          <div>
            <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-[#94A3B8]">
              Report Type
            </label>
            <select
              aria-label="Custom report type"
              value={customReportType}
              onChange={(e) =>
                setCustomReportType(e.target.value as "classwise" | "studentwise" | "defaulters")
              }
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
            >
              <option value="classwise">Class-wise Attendance</option>
              <option value="studentwise">Student-wise Attendance</option>
              <option value="defaulters">Defaulter Report (&lt; 75%)</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-[#94A3B8]">
              Target Month
            </label>
            <input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
            />
          </div>

          <button
            type="button"
            onClick={() => {
              setActiveSubTab(customReportType);
              void loadReport();
            }}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-4 py-2.5 text-xs font-bold text-white shadow-xs hover:opacity-95"
          >
            <BarChart3 className="h-3.5 w-3.5" />
            Generate Report
          </button>
        </aside>
      </div>
    </div>
  );
}
