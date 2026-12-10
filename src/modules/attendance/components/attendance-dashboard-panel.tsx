"use client";

import React, { useMemo, useState } from "react";
import {
  BarChart3,
  BookOpen,
  CalendarCheck,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileEdit,
  GraduationCap,
  Info,
  Pencil,
  Search,
  TrendingUp,
  UserCheck,
  Users,
  XCircle,
} from "lucide-react";
import { STUDENT_CARD_SURFACE } from "@/modules/students/components/student-charts-and-cards";
import type {
  AttendanceAnalytics,
  AttendanceNavSection,
  AttendanceWorkspaceSnapshot,
} from "../types";

interface ClassSectionAttendanceRow {
  key: string;
  className: string;
  sectionName: string;
  totalStudents: number;
  presentCount: number;
  absentCount: number;
  lateCount: number;
  leaveCount: number;
  attendancePct: number;
  hasSession: boolean;
}

interface AttendanceDashboardPanelProps {
  snapshot: AttendanceWorkspaceSnapshot;
  analytics: AttendanceAnalytics;
  onNavigate: (section: AttendanceNavSection) => void;
  onSelectClassSection: (
    className: string,
    sectionName: string,
    targetSection: "mark" | "sessions",
  ) => void;
}

function pctToneClass(pct: number, hasSession: boolean): string {
  if (!hasSession) {
    return "bg-slate-100 text-slate-600 dark:bg-[#1E293B] dark:text-[#94A3B8]";
  }
  if (pct >= 90) {
    return "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300";
  }
  if (pct >= 80) {
    return "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300";
  }
  return "bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300";
}

export function AttendanceDashboardPanel({
  snapshot,
  onNavigate,
  onSelectClassSection,
}: AttendanceDashboardPanelProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [classFilter, setClassFilter] = useState("ALL");

  const classRows = useMemo<ClassSectionAttendanceRow[]>(() => {
    const studentCountMap = new Map<string, number>();
    for (const st of snapshot.students) {
      const k = `${st.currentGrade}__${st.currentSection}`;
      studentCountMap.set(k, (studentCountMap.get(k) ?? 0) + 1);
    }

    const sessionMap = new Map<
      string,
      { total: number; present: number; absent: number; late: number; leave: number }
    >();
    for (const s of snapshot.sessionsOnDate) {
      const k = `${s.className}__${s.sectionName}`;
      const prev = sessionMap.get(k);
      if (!prev || s.mode === "DAILY_START") {
        sessionMap.set(k, {
          total: s.totalStudents,
          present: s.presentCount,
          absent: s.absentCount,
          late: s.lateCount,
          leave: s.leaveCount,
        });
      }
    }

    const rows: ClassSectionAttendanceRow[] = [];
    for (const cls of snapshot.availableClasses) {
      for (const sec of cls.sections) {
        const key = `${cls.name}__${sec}`;
        const sess = sessionMap.get(key);
        const totalStudents = sess?.total ?? studentCountMap.get(key) ?? 0;
        const presentCount = sess?.present ?? 0;
        const absentCount = sess?.absent ?? 0;
        const lateCount = sess?.late ?? 0;
        const leaveCount = sess?.leave ?? 0;
        const denominator = totalStudents > 0 ? totalStudents : presentCount + absentCount + lateCount + leaveCount;
        const attendancePct =
          denominator > 0
            ? Math.round(((presentCount + lateCount) / denominator) * 1000) / 10
            : 0;
        rows.push({
          key,
          className: cls.name,
          sectionName: sec,
          totalStudents,
          presentCount,
          absentCount,
          lateCount,
          leaveCount,
          attendancePct,
          hasSession: Boolean(sess),
        });
      }
    }
    return rows;
  }, [snapshot.availableClasses, snapshot.sessionsOnDate, snapshot.students]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return classRows.filter((r) => {
      if (classFilter !== "ALL" && r.className !== classFilter) return false;
      if (!q) return true;
      return `${r.className} - ${r.sectionName}`.toLowerCase().includes(q);
    });
  }, [classRows, classFilter, searchQuery]);

  const summary = useMemo(() => {
    const totalStudents = snapshot.students.length || classRows.reduce((s, r) => s + r.totalStudents, 0);
    const present = classRows.reduce((s, r) => s + r.presentCount, 0);
    const absent = classRows.reduce((s, r) => s + r.absentCount, 0);
    const late = classRows.reduce((s, r) => s + r.lateCount, 0);
    const leave = classRows.reduce((s, r) => s + r.leaveCount, 0);
    const marked = present + absent + late + leave;
    const denom = marked > 0 ? marked : totalStudents;
    const pct = (n: number) => (denom > 0 ? Math.round((n / denom) * 1000) / 10 : 0);

    return {
      totalStudents,
      present,
      absent,
      late,
      leave,
      marked,
      presentPct: pct(present),
      absentPct: pct(absent),
      latePct: pct(late),
      leavePct: pct(leave),
    };
  }, [classRows, snapshot.students.length]);

  const trendPoints = useMemo(() => {
    const byDate = new Map<string, { present: number; total: number }>();
    for (const s of snapshot.recentSessions) {
      const prev = byDate.get(s.attendanceDate) ?? { present: 0, total: 0 };
      prev.present += s.presentCount + s.lateCount;
      prev.total += s.totalStudents;
      byDate.set(s.attendanceDate, prev);
    }
    const sorted = Array.from(byDate.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-8)
      .map(([date, vals]) => ({
        date,
        label: date.slice(5),
        pct: vals.total > 0 ? Math.round((vals.present / vals.total) * 1000) / 10 : 0,
      }));
    return sorted;
  }, [snapshot.recentSessions]);

  const handleExportTodayCsv = () => {
    const header = ["Class", "Section", "Total Students", "Present", "Absent", "Late", "Leave", "Attendance %"];
    const lines = [
      header.join(","),
      ...filteredRows.map((r) =>
        [
          `"${r.className}"`,
          `"${r.sectionName}"`,
          r.totalStudents,
          r.presentCount,
          r.absentCount,
          r.lateCount,
          r.leaveCount,
          `${r.attendancePct}%`,
        ].join(","),
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `attendance-${snapshot.selectedDate}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  // SVG Donut math
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const segments = [
    { label: "Present", value: summary.present, pct: summary.presentPct, color: "#16A34A" },
    { label: "Absent", value: summary.absent, pct: summary.absentPct, color: "#E11D48" },
    { label: "Late", value: summary.late, pct: summary.latePct, color: "#F59E0B" },
    { label: "Leave", value: summary.leave, pct: summary.leavePct, color: "#2563EB" },
  ];
  const totalSeg = segments.reduce((acc, item) => acc + item.value, 0) || 1;
  let cumulativeOffset = 0;

  return (
    <div className="space-y-4">
      {/* 5-Card KPI Strip */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
        <div className={`${STUDENT_CARD_SURFACE} flex items-center gap-3.5 p-4`}>
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400">
            <Users className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xl font-extrabold text-slate-900 dark:text-[#F8FAFC]">
              {summary.totalStudents.toLocaleString()}
            </p>
            <p className="text-[11px] font-medium text-slate-500 dark:text-[#94A3B8]">
              Total Students
            </p>
          </div>
        </div>

        <div className={`${STUDENT_CARD_SURFACE} flex items-center justify-between gap-2 p-4`}>
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-400">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xl font-extrabold text-slate-900 dark:text-[#F8FAFC]">
                {summary.present.toLocaleString()}
              </p>
              <p className="text-[11px] font-medium text-slate-500 dark:text-[#94A3B8]">
                Present
              </p>
            </div>
          </div>
          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
            {summary.presentPct}%
          </span>
        </div>

        <div className={`${STUDENT_CARD_SURFACE} flex items-center justify-between gap-2 p-4`}>
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400">
              <XCircle className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xl font-extrabold text-slate-900 dark:text-[#F8FAFC]">
                {summary.absent.toLocaleString()}
              </p>
              <p className="text-[11px] font-medium text-slate-500 dark:text-[#94A3B8]">
                Absent
              </p>
            </div>
          </div>
          <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
            {summary.absentPct}%
          </span>
        </div>

        <div className={`${STUDENT_CARD_SURFACE} flex items-center justify-between gap-2 p-4`}>
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400">
              <Clock className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xl font-extrabold text-slate-900 dark:text-[#F8FAFC]">
                {summary.late.toLocaleString()}
              </p>
              <p className="text-[11px] font-medium text-slate-500 dark:text-[#94A3B8]">
                Late
              </p>
            </div>
          </div>
          <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
            {summary.latePct}%
          </span>
        </div>

        <div className={`${STUDENT_CARD_SURFACE} flex items-center justify-between gap-2 p-4`}>
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-400">
              <CalendarCheck className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xl font-extrabold text-slate-900 dark:text-[#F8FAFC]">
                {summary.leave.toLocaleString()}
              </p>
              <p className="text-[11px] font-medium text-slate-500 dark:text-[#94A3B8]">
                On Leave
              </p>
            </div>
          </div>
          <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-sky-700 dark:bg-sky-500/15 dark:text-sky-300">
            {summary.leavePct}%
          </span>
        </div>
      </div>

      {/* Main 2-Column Dashboard Grid */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Left: Class-wise Attendance Table */}
        <section className={`${STUDENT_CARD_SURFACE} p-4 xl:col-span-8`}>
          <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between dark:border-[#1E293B]">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300">
                <GraduationCap className="h-4 w-4" />
              </div>
              <h2 className="text-sm font-extrabold text-slate-900 dark:text-[#F8FAFC]">
                Class-wise Attendance (Today)
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search class..."
                  aria-label="Search class"
                  className="w-44 rounded-xl border border-slate-200 bg-white py-1.5 pl-4 pr-3 text-xs text-slate-900 placeholder:text-slate-400 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                />
              </div>

              <select
                value={classFilter}
                onChange={(e) => setClassFilter(e.target.value)}
                aria-label="Filter by class"
                className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
              >
                <option value="ALL">All Classes</option>
                {snapshot.availableClasses.map((cls) => (
                  <option key={cls.name} value={cls.name}>
                    {cls.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] font-bold text-slate-500 dark:border-[#1E293B] dark:text-[#94A3B8]">
                  <th className="py-2.5 pr-3">#</th>
                  <th className="py-2.5 pr-3">Class</th>
                  <th className="py-2.5 px-2 text-center">Total Students</th>
                  <th className="py-2.5 px-2 text-center">Present</th>
                  <th className="py-2.5 px-2 text-center">Absent</th>
                  <th className="py-2.5 px-2 text-center">Late</th>
                  <th className="py-2.5 px-2 text-center">Leave</th>
                  <th className="py-2.5 px-2 text-center">Attendance %</th>
                  <th className="py-2.5 pl-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#1E293B]">
                {filteredRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={9}
                      className="py-4 text-center text-xs text-slate-500 dark:text-[#94A3B8]"
                    >
                      No classes match your filter for {snapshot.selectedDate}.
                    </td>
                  </tr>
                ) : (
                  filteredRows.map((row, idx) => (
                    <tr
                      key={row.key}
                      className="transition hover:bg-slate-50/70 dark:hover:bg-[#0B1222]/60"
                    >
                      <td className="py-2.5 pr-3 font-semibold text-slate-500 dark:text-[#94A3B8]">
                        {idx + 1}
                      </td>
                      <td className="py-2.5 pr-3 font-bold text-slate-900 dark:text-[#F8FAFC]">
                        {row.className} &ndash; {row.sectionName}
                      </td>
                      <td className="py-2.5 px-2 text-center font-semibold text-slate-700 dark:text-[#E2E8F0]">
                        {row.totalStudents}
                      </td>
                      <td className="py-2.5 px-2 text-center">
                        <span className="inline-flex min-w-8 justify-center rounded-md bg-emerald-50 px-2 py-0.5 font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                          {row.presentCount}
                        </span>
                      </td>
                      <td className="py-2.5 px-2 text-center">
                        <span className="inline-flex min-w-8 justify-center rounded-md bg-rose-50 px-2 py-0.5 font-bold text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
                          {row.absentCount}
                        </span>
                      </td>
                      <td className="py-2.5 px-2 text-center">
                        <span className="inline-flex min-w-8 justify-center rounded-md bg-amber-50 px-2 py-0.5 font-bold text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
                          {row.lateCount}
                        </span>
                      </td>
                      <td className="py-2.5 px-2 text-center">
                        <span className="inline-flex min-w-8 justify-center rounded-md bg-sky-50 px-2 py-0.5 font-bold text-sky-700 dark:bg-sky-500/15 dark:text-sky-300">
                          {row.leaveCount}
                        </span>
                      </td>
                      <td className="py-2.5 px-2 text-center">
                        <span
                          className={`inline-flex min-w-14 justify-center rounded-md px-2 py-0.5 font-bold ${pctToneClass(
                            row.attendancePct,
                            row.hasSession,
                          )}`}
                        >
                          {row.hasSession ? `${row.attendancePct.toFixed(1)}%` : "Pending"}
                        </span>
                      </td>
                      <td className="py-2.5 pl-2 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            title={`View register for ${row.className} - ${row.sectionName}`}
                            aria-label={`View register for ${row.className} ${row.sectionName}`}
                            onClick={() =>
                              onSelectClassSection(row.className, row.sectionName, "sessions")
                            }
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-indigo-600 transition hover:border-indigo-400 hover:bg-indigo-50 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-indigo-400 dark:hover:bg-indigo-500/15"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            title={`Mark attendance for ${row.className} - ${row.sectionName}`}
                            aria-label={`Mark attendance for ${row.className} ${row.sectionName}`}
                            onClick={() =>
                              onSelectClassSection(row.className, row.sectionName, "mark")
                            }
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-violet-600 transition hover:border-violet-400 hover:bg-violet-50 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-violet-400 dark:hover:bg-violet-500/15"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Right: Today's Donut + Monthly Trend + Parent Visibility */}
        <div className="space-y-4 xl:col-span-4">
          {/* Today's Attendance Donut */}
          <section className={`${STUDENT_CARD_SURFACE} p-4`}>
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-[#F8FAFC]">
              <UserCheck className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              Today&apos;s Attendance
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
                  {summary.marked > 0 &&
                    segments.map((seg) => {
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
                    {summary.presentPct}%
                  </span>
                  <span className="text-[10px] font-semibold text-slate-500 dark:text-[#94A3B8]">
                    Present
                  </span>
                </div>
              </div>

              <div className="flex-1 space-y-2 text-xs">
                {segments.map((seg) => (
                  <div key={seg.label} className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 font-semibold text-slate-700 dark:text-[#E2E8F0]">
                      <span
                        className="h-2.5 w-2.5 rounded-sm"
                        style={{ backgroundColor: seg.color }}
                      />
                      {seg.label}
                    </span>
                    <span className="font-bold text-slate-900 dark:text-[#F8FAFC]">
                      {seg.value.toLocaleString()} ({seg.pct}%)
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* Attendance Trend */}
          <section className={`${STUDENT_CARD_SURFACE} p-4`}>
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-[#F8FAFC]">
                <TrendingUp className="h-4 w-4 text-violet-600 dark:text-violet-400" />
                Attendance Trend (Recent)
              </h2>
              <span className="rounded-full bg-violet-50 px-2 py-0.5 text-[11px] font-bold text-violet-700 dark:bg-violet-500/15 dark:text-violet-300">
                {trendPoints[trendPoints.length - 1]?.pct ?? summary.presentPct}%
              </span>
            </div>

            {trendPoints.length === 0 ? (
              <p className="mt-4 text-xs text-slate-500 dark:text-[#94A3B8]">
                Mark daily attendance to populate the monthly attendance trend chart.
              </p>
            ) : (
              <div className="mt-3">
                <svg viewBox="0 0 280 96" className="h-24 w-full">
                  <line
                    x1="12"
                    y1="20"
                    x2="268"
                    y2="20"
                    stroke="currentColor"
                    strokeDasharray="3 3"
                    className="text-slate-200 dark:text-[#1E293B]"
                  />
                  <line
                    x1="12"
                    y1="50"
                    x2="268"
                    y2="50"
                    stroke="currentColor"
                    strokeDasharray="3 3"
                    className="text-slate-200 dark:text-[#1E293B]"
                  />
                  <line
                    x1="12"
                    y1="80"
                    x2="268"
                    y2="80"
                    stroke="currentColor"
                    strokeDasharray="3 3"
                    className="text-slate-200 dark:text-[#1E293B]"
                  />
                  {trendPoints.length > 1 && (
                    <polyline
                      fill="none"
                      stroke="#6366F1"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={trendPoints
                        .map((pt, i) => {
                          const x = 16 + (i / (trendPoints.length - 1)) * 248;
                          const y = 80 - (Math.min(Math.max(pt.pct, 0), 100) / 100) * 60;
                          return `${x},${y}`;
                        })
                        .join(" ")}
                    />
                  )}
                  {trendPoints.map((pt, i) => {
                    const x =
                      trendPoints.length === 1
                        ? 140
                        : 16 + (i / (trendPoints.length - 1)) * 248;
                    const y = 80 - (Math.min(Math.max(pt.pct, 0), 100) / 100) * 60;
                    return (
                      <g key={pt.date}>
                        <circle cx={x} cy={y} r="3.5" fill="#7C3AED" stroke="#FFFFFF" strokeWidth="1.5" />
                        <text
                          x={x}
                          y="93"
                          textAnchor="middle"
                          fontSize="8"
                          className="fill-slate-500 dark:fill-[#94A3B8]"
                        >
                          {pt.label}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            )}
          </section>

          {/* Parent Visibility */}
          <section className={`${STUDENT_CARD_SURFACE} flex items-center justify-between gap-3 p-4`}>
            <div className="flex items-start gap-2.5">
              <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400">
                <Info className="h-3.5 w-3.5" />
              </div>
              <div>
                <h3 className="text-xs font-extrabold text-slate-900 dark:text-[#F8FAFC]">
                  Parent Visibility
                </h3>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-[#94A3B8]">
                  Published attendance is visible to parents in their portal.
                </p>
              </div>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
              <CheckCircle2 className="h-3 w-3" />
              Enabled
            </span>
          </section>
        </div>
      </div>

      {/* Bottom 5 Quick-Action Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <button
          type="button"
          onClick={() => onNavigate("mark")}
          className={`${STUDENT_CARD_SURFACE} flex flex-col items-center justify-center gap-2 p-4 text-xs font-bold text-slate-800 transition hover:border-indigo-400 hover:bg-indigo-50/40 dark:text-[#F8FAFC] dark:hover:border-indigo-500/50 dark:hover:bg-indigo-500/10`}
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400">
            <Users className="h-4 w-4" />
          </span>
          Mark Attendance
        </button>

        <button
          type="button"
          onClick={() => onNavigate("sessions")}
          className={`${STUDENT_CARD_SURFACE} flex flex-col items-center justify-center gap-2 p-4 text-xs font-bold text-slate-800 transition hover:border-indigo-400 hover:bg-indigo-50/40 dark:text-[#F8FAFC] dark:hover:border-indigo-500/50 dark:hover:bg-indigo-500/10`}
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-400">
            <BookOpen className="h-4 w-4" />
          </span>
          View Register
        </button>

        <button
          type="button"
          onClick={() => onNavigate("corrections")}
          className={`${STUDENT_CARD_SURFACE} flex flex-col items-center justify-center gap-2 p-4 text-xs font-bold text-slate-800 transition hover:border-indigo-400 hover:bg-indigo-50/40 dark:text-[#F8FAFC] dark:hover:border-indigo-500/50 dark:hover:bg-indigo-500/10`}
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400">
            <FileEdit className="h-4 w-4" />
          </span>
          Correction Requests
        </button>

        <button
          type="button"
          onClick={() => onNavigate("reports")}
          className={`${STUDENT_CARD_SURFACE} flex flex-col items-center justify-center gap-2 p-4 text-xs font-bold text-slate-800 transition hover:border-indigo-400 hover:bg-indigo-50/40 dark:text-[#F8FAFC] dark:hover:border-indigo-500/50 dark:hover:bg-indigo-500/10`}
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-400">
            <BarChart3 className="h-4 w-4" />
          </span>
          Monthly Report
        </button>

        <button
          type="button"
          onClick={handleExportTodayCsv}
          className={`${STUDENT_CARD_SURFACE} flex flex-col items-center justify-center gap-2 p-4 text-xs font-bold text-slate-800 transition hover:border-indigo-400 hover:bg-indigo-50/40 dark:text-[#F8FAFC] dark:hover:border-indigo-500/50 dark:hover:bg-indigo-500/10`}
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400">
            <Download className="h-4 w-4" />
          </span>
          Export Attendance
        </button>
      </div>
    </div>
  );
}
