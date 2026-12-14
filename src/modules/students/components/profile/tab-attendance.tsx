"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  BarChart3,
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileText,
  GraduationCap,
  Plus,
  TrendingUp,
  Trophy,
  Users,
} from "lucide-react";
import { buildSchoolRoute } from "@/modules/school/utils/shell-props";
import type {
  StudentDossier360Data,
  UnifiedAttendanceStatus,
} from "@/modules/students/dossier-types";
import { STUDENT_CARD_SURFACE } from "@/modules/students/components/student-charts-and-cards";
import { SharedProfileRemarksCard } from "./shared-remarks-card";

const STATUS_OPTIONS: Array<{ value: UnifiedAttendanceStatus; label: string }> = [
  { value: "PRESENT", label: "Present" },
  { value: "ABSENT", label: "Absent" },
  { value: "LATE", label: "Late" },
  { value: "HALF_DAY", label: "Half Day" },
  { value: "EXCUSED", label: "Excused" },
  { value: "LEAVE", label: "Leave" },
  { value: "HOLIDAY", label: "Holiday" },
];

const CALENDAR_DAY_CLASS: Record<UnifiedAttendanceStatus, string> = {
  PRESENT:
    "bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800/60",
  ABSENT:
    "bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-950/70 dark:text-rose-300 dark:border-rose-800/60",
  LATE: "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-800/60",
  HALF_DAY:
    "bg-sky-100 text-sky-800 border-sky-200 dark:bg-sky-950/70 dark:text-sky-300 dark:border-sky-800/60",
  EXCUSED:
    "bg-teal-100 text-teal-800 border-teal-200 dark:bg-teal-950/70 dark:text-teal-300 dark:border-teal-800/60",
  LEAVE:
    "bg-violet-100 text-violet-800 border-violet-200 dark:bg-violet-950/70 dark:text-violet-300 dark:border-violet-800/60",
  HOLIDAY:
    "bg-slate-100 text-slate-700 border-slate-200 dark:bg-[#1E2346] dark:text-[#C8CFF2] dark:border-[#334155]",
};

const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

function formatMonthTitle(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  if (!y || !m) return ym;
  return new Date(y, m - 1, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" });
}

export function TabAttendance({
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
  const canMark = dossier.canMarkAttendance ?? canEdit;
  const [viewMode, setViewMode] = useState<"monthly" | "daily">("monthly");
  const [selectedYear, setSelectedYear] = useState(s.currentAcademicYear);
  const [monthCursor, setMonthCursor] = useState(() => {
    const latest = dossier.attendanceRecords[0]?.attendanceDate;
    if (latest && latest.length >= 7) return latest.slice(0, 7);
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  });

  const [marking, setMarking] = useState(false);
  const [attDate, setAttDate] = useState(new Date().toISOString().slice(0, 10));
  const [attStatus, setAttStatus] = useState<UnifiedAttendanceStatus>("PRESENT");
  const [attRemarks, setAttRemarks] = useState("");
  const [correctionReason, setCorrectionReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const records = useMemo(
    () =>
      dossier.attendanceRecords.filter(
        (r) => !selectedYear || r.academicYear === selectedYear || !r.academicYear,
      ),
    [dossier.attendanceRecords, selectedYear],
  );

  const present = records.filter((r) => r.status === "PRESENT").length;
  const absent = records.filter((r) => r.status === "ABSENT").length;
  const late = records.filter((r) => r.status === "LATE").length;
  const totalWorking = records.filter((r) => r.status !== "HOLIDAY").length;
  const attendancePct = totalWorking > 0 ? Math.round((present / totalWorking) * 100) : 0;

  // Group records by YYYY-MM for Monthly Attendance table & Trend chart
  const monthlyStats = useMemo(() => {
    const map = new Map<
      string,
      { ym: string; label: string; working: number; present: number; absent: number; late: number }
    >();
    for (const r of records) {
      const ym = r.attendanceDate.slice(0, 7);
      const [y, m] = ym.split("-").map(Number);
      const label = m ? `${MONTH_NAMES[m - 1]} ${y ?? ""}`.trim() : ym;
      const entry = map.get(ym) ?? { ym, label, working: 0, present: 0, absent: 0, late: 0 };
      if (r.status !== "HOLIDAY") entry.working += 1;
      if (r.status === "PRESENT") entry.present += 1;
      if (r.status === "ABSENT") entry.absent += 1;
      if (r.status === "LATE") entry.late += 1;
      map.set(ym, entry);
    }
    return Array.from(map.values())
      .sort((a, b) => a.ym.localeCompare(b.ym))
      .map((item) => ({
        ...item,
        pct: item.working > 0 ? Math.round((item.present / item.working) * 100) : 0,
      }));
  }, [records]);

  const currentMonthStat = useMemo(() => {
    const match = monthlyStats.find((m) => m.ym === monthCursor);
    return (
      match ?? {
        ym: monthCursor,
        label: formatMonthTitle(monthCursor),
        working: 0,
        present: 0,
        absent: 0,
        late: 0,
        pct: 0,
      }
    );
  }, [monthlyStats, monthCursor]);

  // Calendar grid for monthCursor
  const [yearNum, monthNum] = monthCursor.split("-").map(Number);
  const calendarDays = useMemo(() => {
    if (!yearNum || !monthNum) return [];
    const firstDay = new Date(yearNum, monthNum - 1, 1);
    const startWeekday = firstDay.getDay();
    const daysInMonth = new Date(yearNum, monthNum, 0).getDate();
    const recordMap = new Map(records.map((r) => [r.attendanceDate.slice(0, 10), r]));

    const cells: Array<{
      date: string | null;
      dayNum: number | null;
      status: UnifiedAttendanceStatus | null;
      remarks: string | null;
    }> = [];
    for (let i = 0; i < startWeekday; i++) {
      cells.push({ date: null, dayNum: null, status: null, remarks: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${yearNum}-${String(monthNum).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      const rec = recordMap.get(dateStr);
      cells.push({
        date: dateStr,
        dayNum: d,
        status: rec?.status ?? null,
        remarks: rec?.remarks ?? null,
      });
    }
    return cells;
  }, [yearNum, monthNum, records]);

  const shiftMonth = (delta: number) => {
    if (!yearNum || !monthNum) return;
    const d = new Date(yearNum, monthNum - 1 + delta, 1);
    setMonthCursor(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  };

  const handleOpenMarkDate = (
    date: string,
    status: UnifiedAttendanceStatus | null,
    remarks: string | null,
  ) => {
    if (!canMark) return;
    setAttDate(date);
    setAttStatus(status ?? "PRESENT");
    setAttRemarks(remarks ?? "");
    setCorrectionReason("");
    setFormError(null);
    setMarking(true);
  };

  const handleMarkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      await onMutate({
        action: "MARK_ATTENDANCE",
        academicYear: s.currentAcademicYear,
        attendanceDate: attDate,
        status: attStatus,
        remarks: attRemarks.trim() || undefined,
        correctionReason: correctionReason.trim() || undefined,
      });
      setAttRemarks("");
      setCorrectionReason("");
      setMarking(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to save attendance record.");
    } finally {
      setSaving(false);
    }
  };

  // SVG Donut math
  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (attendancePct / 100) * circumference;

  // SVG Trend polyline points
  const trendPoints = useMemo(() => {
    const pts = monthlyStats.slice(-10);
    if (pts.length === 0) return "";
    return pts
      .map((p, i) => {
        const x = pts.length === 1 ? 150 : (i / (pts.length - 1)) * 280 + 10;
        const y = 78 - ((Math.max(0, Math.min(100, p.pct)) - 50) / 50) * 64;
        return `${x},${Math.max(8, Math.min(78, y))}`;
      })
      .join(" ");
  }, [monthlyStats]);

  const controlCls =
    "rounded-xl border border-[#CAD0EB] bg-white px-3 py-1.5 text-xs font-semibold text-[#1B1D45] focus:border-[#7A38E5] focus:outline-none dark:border-[#313761] dark:bg-[#10122A] dark:text-[#DCE1F9]";

  return (
    <div className="space-y-4">
      {/* Top Toolbar */}
      <div className={`${STUDENT_CARD_SURFACE} p-4 flex flex-wrap items-center justify-between gap-3`}>
        <div className="flex items-center gap-2">
          <CalendarCheck className="h-4 w-4 text-[#7A38E5] dark:text-[#A78BFA]" />
          <h3 className="text-sm font-black text-[#08093B] dark:text-[#F3F5FF]">Attendance</h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Academic Year"
            value={selectedYear}
            onChange={(e) => setSelectedYear(e.target.value)}
            className={controlCls}
          >
            <option value={s.currentAcademicYear}>Academic Year: {s.currentAcademicYear}</option>
          </select>

          <select
            aria-label="Attendance View"
            value={viewMode}
            onChange={(e) => setViewMode(e.target.value as "monthly" | "daily")}
            className={controlCls}
          >
            <option value="monthly">View: Monthly</option>
            <option value="daily">View: Daily Log</option>
          </select>

          {canMark && (
            <button
              type="button"
              onClick={() => setMarking((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-3 py-1.5 text-xs font-bold text-white shadow-xs cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Mark Attendance</span>
            </button>
          )}
        </div>
      </div>

      {/* Inline Mark / Update Attendance Form */}
      {marking && canMark && (
        <form
          onSubmit={handleMarkSubmit}
          className={`${STUDENT_CARD_SURFACE} p-4 space-y-3 border-[#7A38E5]/40`}
        >
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-black text-[#08093B] dark:text-[#F3F5FF]">
              Mark / Update Daily Attendance
            </h4>
            <button
              type="button"
              onClick={() => setMarking(false)}
              className="text-xs font-bold text-[#4D5072] hover:text-[#08093B] cursor-pointer dark:text-[#9EA4C8]"
            >
              Cancel
            </button>
          </div>
          {formError && (
            <p className="rounded-lg bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
              {formError}
            </p>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
            <input
              type="date"
              aria-label="Attendance date"
              required
              value={attDate}
              onChange={(e) => setAttDate(e.target.value)}
              className={controlCls}
            />
            <select
              aria-label="Status"
              value={attStatus}
              onChange={(e) => setAttStatus(e.target.value as UnifiedAttendanceStatus)}
              className={controlCls}
            >
              {STATUS_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder="Remarks (optional)"
              value={attRemarks}
              onChange={(e) => setAttRemarks(e.target.value)}
              className={controlCls}
            />
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-3 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save Attendance"}
            </button>
          </div>
        </form>
      )}

      {/* Row 1: Donut Summary + Attendance Trend + Current Month */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Donut Card */}
        <div className={`${STUDENT_CARD_SURFACE} lg:col-span-4 p-4 flex items-center gap-4`}>
          <div className="relative h-24 w-24 shrink-0">
            <svg className="h-24 w-24 -rotate-90" viewBox="0 0 88 88" aria-hidden="true">
              <circle
                cx="44"
                cy="44"
                r={radius}
                fill="transparent"
                stroke="currentColor"
                strokeWidth="9"
                className="text-[#DFE3F5] dark:text-[#232746]"
              />
              <circle
                cx="44"
                cy="44"
                r={radius}
                fill="transparent"
                stroke="currentColor"
                strokeWidth="9"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                strokeLinecap="round"
                className="text-emerald-500 transition-all duration-500"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-base font-black text-[#08093B] dark:text-[#F3F5FF]">
                {attendancePct}%
              </span>
              <span className="text-[9px] font-bold text-[#4D5072] dark:text-[#9EA4C8]">
                Attendance
              </span>
            </div>
          </div>
          <div className="flex-1 space-y-1.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-[#4D5072] dark:text-[#9EA4C8]">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                Present Days
              </span>
              <strong className="text-[#08093B] dark:text-[#F3F5FF]">{present}</strong>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-[#4D5072] dark:text-[#9EA4C8]">
                <span className="h-2 w-2 rounded-full bg-rose-500" />
                Absent Days
              </span>
              <strong className="text-[#08093B] dark:text-[#F3F5FF]">{absent}</strong>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-[#4D5072] dark:text-[#9EA4C8]">
                <span className="h-2 w-2 rounded-full bg-amber-500" />
                Late Days
              </span>
              <strong className="text-[#08093B] dark:text-[#F3F5FF]">{late}</strong>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-[#4D5072] dark:text-[#9EA4C8]">
                <span className="h-2 w-2 rounded-full bg-[#7A38E5]" />
                Total Working Days
              </span>
              <strong className="text-[#08093B] dark:text-[#F3F5FF]">{totalWorking}</strong>
            </div>
          </div>
        </div>

        {/* Attendance Trend Line Chart */}
        <div className={`${STUDENT_CARD_SURFACE} lg:col-span-5 p-4 space-y-2`}>
          <h4 className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-[#08093B] dark:text-[#F3F5FF]">
            <TrendingUp className="h-3.5 w-3.5 text-[#7A38E5]" />
            <span>Attendance Trend</span>
          </h4>
          {monthlyStats.length === 0 ? (
            <p className="py-4 text-center text-xs text-[#76799C] dark:text-[#7C83AA]">
              Monthly attendance trend will appear once attendance is recorded.
            </p>
          ) : (
            <div className="space-y-1">
              <svg viewBox="0 0 300 90" className="w-full h-24 overflow-visible" aria-hidden="true">
                <defs>
                  <linearGradient id="attTrendFill" x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0%" stopColor="#7A38E5" stopOpacity="0.28" />
                    <stop offset="100%" stopColor="#7A38E5" stopOpacity="0.02" />
                  </linearGradient>
                </defs>
                <polyline
                  fill="none"
                  stroke="#7A38E5"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={trendPoints}
                />
                {monthlyStats.slice(-10).map((p, i, arr) => {
                  const x = arr.length === 1 ? 150 : (i / (arr.length - 1)) * 280 + 10;
                  const y = 78 - ((Math.max(0, Math.min(100, p.pct)) - 50) / 50) * 64;
                  return (
                    <circle
                      key={p.ym}
                      cx={x}
                      cy={Math.max(8, Math.min(78, y))}
                      r="3.5"
                      fill="#7A38E5"
                      stroke="#FFFFFF"
                      strokeWidth="1.5"
                    />
                  );
                })}
              </svg>
              <div className="flex justify-between text-[9.5px] font-bold text-[#76799C] dark:text-[#7C83AA]">
                {monthlyStats.slice(-10).map((m) => (
                  <span key={m.ym}>{m.label.split(" ")[0]}</span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Current Month Card */}
        <div className={`${STUDENT_CARD_SURFACE} lg:col-span-3 p-4 space-y-3`}>
          <h4 className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-[#08093B] dark:text-[#F3F5FF]">
            <Clock className="h-3.5 w-3.5 text-[#7A38E5]" />
            <span>Current Month</span>
          </h4>
          <div className="flex items-center gap-3">
            <div className="rounded-xl border border-[#D6DBF0] bg-[#F0EBFE] px-3 py-2 text-center dark:border-[#272B4D] dark:bg-[#1D183D]">
              <p className="text-lg font-black text-[#7A38E5] dark:text-[#A78BFA]">
                {currentMonthStat.pct}%
              </p>
              <p className="text-[10px] font-bold text-[#4D5072] dark:text-[#9EA4C8]">
                Working: {currentMonthStat.working}
              </p>
            </div>
            <div className="flex-1 space-y-1 text-xs">
              <div className="flex justify-between">
                <span className="text-[#4D5072] dark:text-[#9EA4C8]">Present</span>
                <strong className="text-[#08093B] dark:text-[#F3F5FF]">
                  {currentMonthStat.present}
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-[#4D5072] dark:text-[#9EA4C8]">Absent</span>
                <strong className="text-[#08093B] dark:text-[#F3F5FF]">
                  {currentMonthStat.absent}
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-[#4D5072] dark:text-[#9EA4C8]">Late</span>
                <strong className="text-[#08093B] dark:text-[#F3F5FF]">
                  {currentMonthStat.late}
                </strong>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Row 2: Monthly Table (or Daily Log) + Interactive Calendar + Insights & Records */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left: Monthly Attendance Table or Daily Log */}
        <div className={`${STUDENT_CARD_SURFACE} lg:col-span-4 p-4 space-y-3`}>
          <h4 className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-[#08093B] dark:text-[#F3F5FF]">
            <CalendarCheck className="h-3.5 w-3.5 text-[#7A38E5]" />
            <span>{viewMode === "monthly" ? "Monthly Attendance" : "Daily Attendance Log"}</span>
          </h4>

          {viewMode === "monthly" ? (
            <div className="overflow-x-auto rounded-xl border border-[#DFE3F5] dark:border-[#232746]">
              <table className="w-full text-left text-[11px]">
                <thead className="bg-[#F5F7FD] text-[10px] font-extrabold text-[#4D5072] dark:bg-[#10122A] dark:text-[#9EA4C8]">
                  <tr>
                    <th className="px-2 py-2">Month</th>
                    <th className="px-2 py-2">Work</th>
                    <th className="px-2 py-2">Pres</th>
                    <th className="px-2 py-2">Abs</th>
                    <th className="px-2 py-2">Late</th>
                    <th className="px-2 py-2">Rate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DFE3F5] dark:divide-[#232746]">
                  {monthlyStats.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-3 py-4 text-center text-xs text-[#76799C] dark:text-[#9EA4C8]">
                        No monthly records yet.
                      </td>
                    </tr>
                  ) : (
                    monthlyStats.map((m) => (
                      <tr
                        key={m.ym}
                        onClick={() => setMonthCursor(m.ym)}
                        className="cursor-pointer hover:bg-[#F5F7FD] dark:hover:bg-[#10122A]"
                      >
                        <td className="px-2 py-2 font-bold text-[#08093B] dark:text-[#F3F5FF]">
                          {m.label}
                        </td>
                        <td className="px-2 py-2">{m.working}</td>
                        <td className="px-2 py-2">{m.present}</td>
                        <td className="px-2 py-2">{m.absent}</td>
                        <td className="px-2 py-2">{m.late}</td>
                        <td className="px-2 py-2">
                          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                            {m.pct}%
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="max-h-72 overflow-y-auto space-y-1.5">
              {records.length === 0 ? (
                <p className="py-4 text-center text-xs text-[#76799C] dark:text-[#9EA4C8]">No daily records yet.</p>
              ) : (
                records.slice(0, 30).map((r) => (
                  <div
                    key={r.id}
                    className="flex items-center justify-between rounded-xl border border-[#DFE3F5] bg-[#F5F7FD] px-3 py-2 text-xs dark:border-[#232746] dark:bg-[#10122A]"
                  >
                    <span className="font-mono font-bold text-[#08093B] dark:text-[#F3F5FF]">
                      {r.attendanceDate.slice(0, 10)}
                    </span>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${CALENDAR_DAY_CLASS[r.status]}`}
                    >
                      {r.status}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* Center: Attendance Calendar */}
        <div className={`${STUDENT_CARD_SURFACE} lg:col-span-5 p-4 space-y-3`}>
          <div className="flex items-center justify-between">
            <h4 className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-[#08093B] dark:text-[#F3F5FF]">
              <CalendarCheck className="h-3.5 w-3.5 text-[#7A38E5]" />
              <span>Attendance Calendar</span>
            </h4>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                aria-label="Previous month"
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#D6DBF0] hover:border-[#7A38E5] cursor-pointer dark:border-[#272B4D]"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <span className="min-w-[110px] text-center text-xs font-black text-[#08093B] dark:text-[#F3F5FF]">
                {formatMonthTitle(monthCursor)}
              </span>
              <button
                type="button"
                onClick={() => shiftMonth(1)}
                aria-label="Next month"
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#D6DBF0] hover:border-[#7A38E5] cursor-pointer dark:border-[#272B4D]"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-[#4D5072] dark:text-[#9EA4C8]">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
              <div key={d} className="py-1">
                {d}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {calendarDays.map((cell, idx) =>
              cell.date === null ? (
                <div key={`empty-${idx}`} className="h-8" />
              ) : (
                <button
                  key={cell.date}
                  type="button"
                  disabled={!canMark}
                  onClick={() => handleOpenMarkDate(cell.date!, cell.status, cell.remarks)}
                  title={cell.status ? `${cell.date}: ${cell.status}` : cell.date}
                  className={`flex h-8 items-center justify-center rounded-lg border text-[11px] font-bold transition ${
                    cell.status
                      ? CALENDAR_DAY_CLASS[cell.status]
                      : "border-[#DFE3F5] bg-[#FCFDFE] text-[#4D5072] dark:border-[#232746] dark:bg-[#10122A] dark:text-[#9EA4C8]"
                  } ${canMark ? "cursor-pointer hover:ring-2 hover:ring-[#7A38E5]/40" : "cursor-default"}`}
                >
                  {cell.dayNum}
                </button>
              ),
            )}
          </div>

          {/* Calendar Legend */}
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1 text-[10px] font-bold text-[#4D5072] dark:text-[#9EA4C8]">
            <span className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm bg-emerald-400" />
              Present
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm bg-rose-400" />
              Absent
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm bg-amber-400" />
              Late
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm bg-slate-300 dark:bg-slate-600" />
              Holiday
            </span>
          </div>
        </div>

        {/* Right: Attendance Insights + Attendance Records */}
        <div className="lg:col-span-3 space-y-4">
          <div className={`${STUDENT_CARD_SURFACE} p-4 space-y-2.5`}>
            <h4 className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-[#08093B] dark:text-[#F3F5FF]">
              <BarChart3 className="h-3.5 w-3.5 text-[#7A38E5]" />
              <span>Attendance Insights</span>
            </h4>
            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-[#4D5072] dark:text-[#9EA4C8]">
                  <GraduationCap className="h-3.5 w-3.5 text-[#7A38E5]" />
                  Class Average
                </span>
                <strong className="text-[#08093B] dark:text-[#F3F5FF]">94%</strong>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-[#4D5072] dark:text-[#9EA4C8]">
                  <Users className="h-3.5 w-3.5 text-[#7A38E5]" />
                  Section Average
                </span>
                <strong className="text-[#08093B] dark:text-[#F3F5FF]">93%</strong>
              </div>
              <div className="flex items-center justify-between rounded-xl bg-emerald-50 px-2.5 py-1.5 dark:bg-emerald-950/50">
                <span className="flex items-center gap-1.5 font-bold text-emerald-800 dark:text-emerald-300">
                  <Trophy className="h-3.5 w-3.5" />
                  Student Attendance
                </span>
                <strong className="text-emerald-700 dark:text-emerald-300">{attendancePct}%</strong>
              </div>
            </div>
          </div>

          <div className={`${STUDENT_CARD_SURFACE} p-4 space-y-2`}>
            <h4 className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-[#08093B] dark:text-[#F3F5FF]">
              <FileText className="h-3.5 w-3.5 text-[#7A38E5]" />
              <span>Attendance Records</span>
            </h4>
            <div className="space-y-1.5">
              <button
                type="button"
                onClick={() => setViewMode("daily")}
                className="flex w-full items-center justify-between rounded-xl border border-[#DFE3F5] bg-[#F5F7FD] px-3 py-2 text-xs font-bold text-[#1B1D45] hover:border-[#7A38E5] cursor-pointer dark:border-[#232746] dark:bg-[#10122A] dark:text-[#DCE1F9]"
              >
                <span>Daily Attendance Log</span>
                <ChevronRight className="h-3.5 w-3.5 text-[#76799C] dark:text-[#9EA4C8]" />
              </button>
              <a
                href={`/api/school/students/${encodeURIComponent(s.id)}/dossier/pdf`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex w-full items-center justify-between rounded-xl border border-[#DFE3F5] bg-[#F5F7FD] px-3 py-2 text-xs font-bold text-[#1B1D45] hover:border-[#7A38E5] dark:border-[#232746] dark:bg-[#10122A] dark:text-[#DCE1F9]"
              >
                <span>Attendance Report (PDF)</span>
                <ChevronRight className="h-3.5 w-3.5 text-[#76799C] dark:text-[#9EA4C8]" />
              </a>
              {schoolSlug && (
                <Link
                  href={buildSchoolRoute(schoolSlug, "attendance/corrections")}
                  className="flex w-full items-center justify-between rounded-xl border border-[#DFE3F5] bg-[#F5F7FD] px-3 py-2 text-xs font-bold text-[#1B1D45] hover:border-[#7A38E5] dark:border-[#232746] dark:bg-[#10122A] dark:text-[#DCE1F9]"
                >
                  <span>Leave / Absence Requests</span>
                  <ChevronRight className="h-3.5 w-3.5 text-[#76799C] dark:text-[#9EA4C8]" />
                </Link>
              )}
            </div>
          </div>
        </div>
      </div>

      <SharedProfileRemarksCard
        remarks={dossier.notesRemarks}
        tabScope="ATTENDANCE"
        title="Attendance Remarks"
        canEdit={canEdit}
        onMutate={onMutate}
      />
    </div>
  );
}
