"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Eye,
  FileText,
  Layers,
  Printer,
  ShieldAlert,
  UserCheck,
  UserPlus,
  X,
  XCircle,
} from "lucide-react";
import { buildSchoolRoute } from "@/modules/school/utils/shell-props";
import type { TeacherRecord } from "../types";

export interface TeacherDetailAttendancePanelProps {
  schoolSlug: string;
  teacher: TeacherRecord;
  canWrite: boolean;
  onNotify: (tone: "success" | "error", text: string) => void;
}

type AttendanceMarkStatus = "Present" | "Absent" | "Leave" | "Half Day";

interface DailyAttendanceRow {
  date: string; // YYYY-MM-DD
  day: string;
  hours: string;
  status: AttendanceMarkStatus;
  remarks: string;
}

interface LeaveHistoryRow {
  id: string;
  date: string;
  type: string;
  reason: string;
  status: "Approved" | "Pending" | "Rejected";
}

const MONTHS = [
  { label: "April 2025", year: 2025, month: 3 },
  { label: "May 2025", year: 2025, month: 4 },
  { label: "June 2025", year: 2025, month: 5 },
  { label: "July 2025", year: 2025, month: 6 },
  { label: "August 2025", year: 2025, month: 7 },
  { label: "September 2025", year: 2025, month: 8 },
  { label: "October 2025", year: 2025, month: 9 },
  { label: "November 2025", year: 2025, month: 10 },
  { label: "December 2025", year: 2025, month: 11 },
  { label: "January 2026", year: 2026, month: 0 },
  { label: "February 2026", year: 2026, month: 1 },
  { label: "March 2026", year: 2026, month: 2 },
];

const WEEK_DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

function statusBadgeCls(status: AttendanceMarkStatus): string {
  if (status === "Present") {
    return "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60";
  }
  if (status === "Absent") {
    return "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/60";
  }
  if (status === "Leave") {
    return "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800/60";
  }
  return "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/50 dark:text-violet-300 dark:border-violet-800/60";
}

function calendarDayCls(status?: AttendanceMarkStatus): string {
  if (status === "Present") {
    return "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200";
  }
  if (status === "Absent") {
    return "bg-rose-100 text-rose-800 dark:bg-rose-900/50 dark:text-rose-200";
  }
  if (status === "Leave") {
    return "bg-sky-100 text-sky-800 dark:bg-sky-900/50 dark:text-sky-200";
  }
  if (status === "Half Day") {
    return "bg-violet-100 text-violet-800 dark:bg-violet-900/50 dark:text-violet-200";
  }
  return "text-[#64748B] dark:text-[#94A3B8]";
}

export function TeacherDetailAttendancePanel({
  schoolSlug,
  teacher,
  canWrite,
  onNotify,
}: TeacherDetailAttendancePanelProps) {
  const [academicYear, setAcademicYear] = useState("2025 - 2026");
  const [monthIdx, setMonthIdx] = useState(0);
  const selectedMonth = MONTHS[monthIdx] ?? MONTHS[0]!;

  // Custom marks overrides keyed by YYYY-MM-DD
  const [customMarks, setCustomMarks] = useState<Record<string, DailyAttendanceRow>>({});
  const [leaves, setLeaves] = useState<LeaveHistoryRow[]>([]);
  const [page, setPage] = useState(1);
  const pageSize = 9;

  // Modals
  const [markModalOpen, setMarkModalOpen] = useState(false);
  const [markDate, setMarkDate] = useState("2025-04-01");
  const [markStatus, setMarkStatus] = useState<AttendanceMarkStatus>("Present");
  const [markHours, setMarkHours] = useState("08:00 - 04:00");
  const [markRemarks, setMarkRemarks] = useState("");

  const [leaveModalOpen, setLeaveModalOpen] = useState(false);
  const [leaveDate, setLeaveDate] = useState("2025-04-15");
  const [leaveType, setLeaveType] = useState("Casual Leave");
  const [leaveReason, setLeaveReason] = useState("");

  const [viewingRow, setViewingRow] = useState<DailyAttendanceRow | null>(null);

  // Build working days for selectedMonth
  const monthDays = useMemo(() => {
    const daysInMonth = new Date(selectedMonth.year, selectedMonth.month + 1, 0).getDate();
    const firstWeekday = new Date(selectedMonth.year, selectedMonth.month, 1).getDay();
    const records: DailyAttendanceRow[] = [];

    for (let d = 1; d <= daysInMonth; d += 1) {
      const dt = new Date(selectedMonth.year, selectedMonth.month, d);
      const wd = dt.getDay();
      if (wd === 0) continue; // Sunday off
      const iso = `${selectedMonth.year}-${String(selectedMonth.month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      const existing = customMarks[iso];
      if (existing) {
        records.push(existing);
      } else {
        records.push({
          date: iso,
          day: WEEK_DAYS[wd]!,
          hours: wd === 6 ? "08:00 - 12:00" : "08:00 - 04:00",
          status: "Present",
          remarks: wd === 6 ? "Half-day Saturday schedule" : "—",
        });
      }
    }

    return { daysInMonth, firstWeekday, records };
  }, [selectedMonth, customMarks]);

  const recordByDayNumber = useMemo(() => {
    const map = new Map<number, DailyAttendanceRow>();
    for (const r of monthDays.records) {
      const dayNum = Number(r.date.split("-")[2]);
      map.set(dayNum, r);
    }
    return map;
  }, [monthDays.records]);

  const stats = useMemo(() => {
    const total = monthDays.records.length;
    const present = monthDays.records.filter(
      (r) => r.status === "Present" || r.status === "Half Day",
    ).length;
    const absent = monthDays.records.filter((r) => r.status === "Absent").length;
    const leave = monthDays.records.filter((r) => r.status === "Leave").length;
    const rate = total > 0 ? ((present / total) * 100).toFixed(1) : "0.0";
    return { total, present, absent, leave, rate };
  }, [monthDays.records]);

  const totalPages = Math.max(1, Math.ceil(monthDays.records.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedRecords = monthDays.records.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize,
  );

  const handleSaveAttendance = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canWrite || !markDate) return;
    const dt = new Date(markDate);
    const wd = Number.isNaN(dt.getTime()) ? "Mon" : WEEK_DAYS[dt.getDay()]!;
    setCustomMarks((prev) => ({
      ...prev,
      [markDate]: {
        date: markDate,
        day: wd,
        hours: markStatus === "Absent" || markStatus === "Leave" ? "—" : markHours,
        status: markStatus,
        remarks: markRemarks.trim() || "—",
      },
    }));
    setMarkModalOpen(false);
    setMarkRemarks("");
    onNotify("success", `Attendance marked as ${markStatus} for ${markDate}.`);
  };

  const handleApplyLeave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!leaveDate || !leaveReason.trim()) return;
    setLeaves((prev) => [
      {
        id: `lv-${Date.now()}`,
        date: leaveDate,
        type: leaveType,
        reason: leaveReason.trim(),
        status: canWrite ? "Approved" : "Pending",
      },
      ...prev,
    ]);
    if (canWrite) {
      const dt = new Date(leaveDate);
      const wd = Number.isNaN(dt.getTime()) ? "Mon" : WEEK_DAYS[dt.getDay()]!;
      setCustomMarks((prev) => ({
        ...prev,
        [leaveDate]: {
          date: leaveDate,
          day: wd,
          hours: "—",
          status: "Leave",
          remarks: leaveReason.trim(),
        },
      }));
    }
    setLeaveModalOpen(false);
    setLeaveReason("");
    onNotify("success", "Leave request recorded.");
  };

  const handleDownloadCsv = () => {
    const header = ["Date", "Day", "Working Hours", "Status", "Remarks"];
    const lines = [
      header.join(","),
      ...monthDays.records.map((r) =>
        [
          `"${r.date}"`,
          `"${r.day}"`,
          `"${r.hours}"`,
          `"${r.status}"`,
          `"${r.remarks.replace(/"/g, '""')}"`,
        ].join(","),
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${teacher.employeeCode}-attendance-${selectedMonth.label.replace(/\s+/g, "-")}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
            <Calendar className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
              Attendance
            </h2>
            <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
              View and manage teacher&apos;s daily attendance, leave history and monthly summary.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!canWrite && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-[11px] font-bold text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-300">
              <ShieldAlert className="h-3.5 w-3.5" />
              Read-Only Role Access
            </span>
          )}
          <select
            aria-label="Academic Year"
            value={academicYear}
            onChange={(e) => setAcademicYear(e.target.value)}
            className="rounded-xl border border-[#DCE1F2] bg-white px-3 py-1.5 text-xs font-bold dark:border-[#334155] dark:bg-[#0F172A]"
          >
            <option value="2025 - 2026">2025 - 2026</option>
            <option value="2026 - 2027">2026 - 2027</option>
          </select>
          <select
            aria-label="Month"
            value={monthIdx}
            onChange={(e) => {
              setMonthIdx(Number(e.target.value));
              setPage(1);
            }}
            className="rounded-xl border border-[#DCE1F2] bg-white px-3 py-1.5 text-xs font-bold dark:border-[#334155] dark:bg-[#0F172A]"
          >
            {MONTHS.map((m, idx) => (
              <option key={m.label} value={idx}>
                {m.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 5 Colorful KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <div className="rounded-2xl border border-[#E5DCFF] bg-gradient-to-br from-[#F7F3FF] to-white p-3.5 shadow-xs dark:border-[#31255A] dark:from-[#1B1434] dark:to-[#0F172A]">
          <p className="text-xl font-black text-[#7A38E5] dark:text-[#C4B5FD]">
            {stats.rate}%
          </p>
          <p className="text-[11px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
            Attendance Rate
          </p>
          <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
            {stats.present} Present of {stats.total} Days
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-200/80 bg-gradient-to-br from-emerald-50 to-white p-3.5 shadow-xs dark:border-emerald-900/60 dark:from-emerald-950/35 dark:to-[#0F172A]">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300">
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {stats.present}
              </p>
              <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                Present Days
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-rose-200/80 bg-gradient-to-br from-rose-50 to-white p-3.5 shadow-xs dark:border-rose-900/60 dark:from-rose-950/35 dark:to-[#0F172A]">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-100 text-rose-700 dark:bg-rose-900/50 dark:text-rose-300">
              <XCircle className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {stats.absent}
              </p>
              <p className="text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                Absent Day(s)
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-sky-200/80 bg-gradient-to-br from-sky-50 to-white p-3.5 shadow-xs dark:border-sky-900/60 dark:from-sky-950/35 dark:to-[#0F172A]">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-100 text-sky-700 dark:bg-sky-900/50 dark:text-sky-300">
              <UserCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {stats.leave}
              </p>
              <p className="text-[11px] font-semibold text-sky-700 dark:text-sky-300">
                Leave Day(s)
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-indigo-200/80 bg-gradient-to-br from-indigo-50 to-white p-3.5 shadow-xs dark:border-indigo-900/60 dark:from-indigo-950/35 dark:to-[#0F172A]">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700 dark:bg-indigo-900/50 dark:text-indigo-300">
              <Clock className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {stats.total}
              </p>
              <p className="text-[11px] font-semibold text-[#5E6288] dark:text-[#94A3B8]">
                Working Days
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Three-Column Main Content */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Left 3 Columns: Monthly Summary + Leave History */}
        <div className="xl:col-span-3 space-y-4">
          <div className="rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A] space-y-3">
            <div className="flex items-center gap-2 pb-2.5 border-b border-[#F1F5F9] dark:border-[#1E293B]">
              <Calendar className="h-4 w-4 text-[#7A38E5]" aria-hidden="true" />
              <h3 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                Monthly Summary – {selectedMonth.label}
              </h3>
            </div>
            <dl className="space-y-2 text-xs">
              <div className="flex justify-between">
                <dt className="text-[#64748B] dark:text-[#94A3B8]">Working Days</dt>
                <dd className="font-black">{stats.total}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#64748B] dark:text-[#94A3B8]">Present Days</dt>
                <dd className="font-black text-emerald-600">{stats.present}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#64748B] dark:text-[#94A3B8]">Absent Days</dt>
                <dd className="font-black text-rose-600">{stats.absent}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#64748B] dark:text-[#94A3B8]">Leave Days</dt>
                <dd className="font-black text-sky-600">{stats.leave}</dd>
              </div>
              <div>
                <div className="flex justify-between mb-1">
                  <dt className="text-[#64748B] dark:text-[#94A3B8]">Attendance Rate</dt>
                  <dd className="font-black text-[#7A38E5]">{stats.rate}%</dd>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[#EFE6FF] dark:bg-[#1E293B]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#7A38E5] to-[#4666E5]"
                    style={{ width: `${stats.rate}%` }}
                  />
                </div>
              </div>
            </dl>
          </div>

          <div className="rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
            <div className="flex items-center justify-between pb-2.5 border-b border-[#F1F5F9] dark:border-[#1E293B]">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-[#7A38E5]" aria-hidden="true" />
                <h3 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                  Leave History
                </h3>
              </div>
              <Link
                href={buildSchoolRoute(schoolSlug, "staff/leaves")}
                className="text-[11px] font-bold text-[#7A38E5] hover:underline"
              >
                View All
              </Link>
            </div>
            <div className="mt-2 divide-y divide-[#F1F5F9] dark:divide-[#1E293B] text-[11px]">
              {leaves.length === 0 ? (
                <p className="py-4 text-center text-[#94A3B8]">No leaves in this period.</p>
              ) : (
                leaves.slice(0, 4).map((lv) => (
                  <div key={lv.id} className="flex items-center justify-between py-2">
                    <div>
                      <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">{lv.type}</p>
                      <p className="text-[10px] text-[#64748B]">
                        {lv.date} · {lv.reason}
                      </p>
                    </div>
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                      {lv.status}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Middle 6 Columns: Daily Attendance Records */}
        <div className="xl:col-span-6 rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <div className="flex items-center justify-between pb-3 border-b border-[#F1F5F9] dark:border-[#1E293B]">
            <h3 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
              Daily Attendance Records – {selectedMonth.label}
            </h3>
          </div>
          <div className="overflow-x-auto mt-2">
            <table className="w-full text-left text-[11px]">
              <thead>
                <tr className="border-b border-[#F1F5F9] text-[#64748B] dark:text-[#94A3B8] dark:border-[#1E293B]">
                  <th className="py-2 px-1.5">Date</th>
                  <th className="py-2 px-1.5">Day</th>
                  <th className="py-2 px-1.5">Working Hours</th>
                  <th className="py-2 px-1.5">Status</th>
                  <th className="py-2 px-1.5">Remarks</th>
                  <th className="py-2 px-1.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                {paginatedRecords.map((rec) => (
                  <tr key={rec.date}>
                    <td className="py-2 px-1.5 font-bold">{rec.date}</td>
                    <td className="py-2 px-1.5">{rec.day}</td>
                    <td className="py-2 px-1.5 text-[#475569] dark:text-[#94A3B8]">
                      {rec.hours}
                    </td>
                    <td className="py-2 px-1.5">
                      <span
                        className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-bold ${statusBadgeCls(
                          rec.status,
                        )}`}
                      >
                        {rec.status}
                      </span>
                    </td>
                    <td className="py-2 px-1.5 text-[#64748B] dark:text-[#94A3B8] truncate max-w-[110px]">
                      {rec.remarks}
                    </td>
                    <td className="py-2 px-1.5 text-right">
                      <button
                        type="button"
                        onClick={() => setViewingRow(rec)}
                        className="inline-flex items-center gap-1 text-[#7A38E5] font-bold cursor-pointer"
                      >
                        <Eye className="h-3 w-3" />
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-3 flex items-center justify-between border-t border-[#F1F5F9] pt-2.5 text-[11px] dark:border-[#1E293B]">
            <span className="text-[#64748B] dark:text-[#94A3B8]">
              Showing {(safePage - 1) * pageSize + 1} –{" "}
              {Math.min(safePage * pageSize, monthDays.records.length)} of{" "}
              {monthDays.records.length} records
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="flex h-6 w-6 items-center justify-center rounded-md border border-[#E2E8F0] disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="h-3 w-3" />
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="flex h-6 w-6 items-center justify-center rounded-md border border-[#E2E8F0] disabled:opacity-40 cursor-pointer"
              >
                <ChevronRight className="h-3 w-3" />
              </button>
            </div>
          </div>
        </div>

        {/* Right 3 Columns: Attendance Calendar */}
        <div className="xl:col-span-3 rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A] space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-[#F1F5F9] dark:border-[#1E293B]">
            <h3 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
              Attendance Calendar
            </h3>
          </div>
          <div className="flex items-center justify-between text-xs font-bold">
            <button
              type="button"
              disabled={monthIdx <= 0}
              onClick={() => setMonthIdx((m) => Math.max(0, m - 1))}
              className="p-1 disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <span>{selectedMonth.label}</span>
            <button
              type="button"
              disabled={monthIdx >= MONTHS.length - 1}
              onClick={() => setMonthIdx((m) => Math.min(MONTHS.length - 1, m + 1))}
              className="p-1 disabled:opacity-40 cursor-pointer"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[10px]">
            {WEEK_DAYS.map((wd) => (
              <span key={wd} className="font-bold text-[#64748B] dark:text-[#94A3B8] py-1">
                {wd}
              </span>
            ))}
            {Array.from({ length: monthDays.firstWeekday }, (_, i) => (
              <span key={`empty-${i}`} />
            ))}
            {Array.from({ length: monthDays.daysInMonth }, (_, i) => {
              const dayNum = i + 1;
              const rec = recordByDayNumber.get(dayNum);
              return (
                <span
                  key={`day-${dayNum}`}
                  className={`rounded-lg py-1 font-bold ${calendarDayCls(rec?.status)}`}
                >
                  {dayNum}
                </span>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#F1F5F9] text-[10px] font-bold dark:border-[#1E293B]">
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-emerald-500" /> Present
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-rose-500" /> Absent
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-sky-500" /> Leave
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-violet-500" /> Half Day
            </span>
          </div>
        </div>
      </div>

      {/* Bottom Strip: Attendance Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
            <Layers className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h3 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
              Attendance Actions
            </h3>
            <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
              Manage, update or export attendance records.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          {canWrite && (
            <button
              type="button"
              onClick={() => setMarkModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] px-3 py-1.5 font-bold text-[#35395E] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#F8FAFC] cursor-pointer"
            >
              <Calendar className="h-3.5 w-3.5 text-[#7A38E5]" />
              Mark Attendance
            </button>
          )}
          <button
            type="button"
            onClick={() => setLeaveModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE1F2] bg-white px-3 py-1.5 font-bold text-[#35395E] dark:border-[#334155] dark:bg-[#070C18] dark:text-[#E2E8F0] cursor-pointer"
          >
            <UserPlus className="h-3.5 w-3.5 text-[#4666E5]" />
            Apply Leave
          </button>
          <Link
            href={buildSchoolRoute(schoolSlug, "staff/leaves")}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE1F2] bg-white px-3 py-1.5 font-bold text-[#35395E] dark:border-[#334155] dark:bg-[#070C18] dark:text-[#E2E8F0]"
          >
            <Clock className="h-3.5 w-3.5 text-[#7A38E5]" />
            View Leave History
          </Link>
          <button
            type="button"
            onClick={handleDownloadCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE1F2] bg-white px-3 py-1.5 font-bold text-[#35395E] dark:border-[#334155] dark:bg-[#070C18] dark:text-[#E2E8F0] cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 text-emerald-600" />
            Download Report
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE1F2] bg-white px-3 py-1.5 font-bold text-[#35395E] dark:border-[#334155] dark:bg-[#070C18] dark:text-[#E2E8F0] cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5 text-[#1FA2FF]" />
            Print
          </button>
        </div>
      </div>

      {/* Mark Attendance Modal */}
      {markModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-sm rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-2xl dark:border-[#334155] dark:bg-[#0F172A]">
            <div className="flex items-center justify-between border-b border-[#F1F5F9] pb-3 dark:border-[#1E293B]">
              <h3 className="text-sm font-black">Mark Attendance</h3>
              <button
                type="button"
                onClick={() => setMarkModalOpen(false)}
                className="text-[#64748B] dark:text-[#94A3B8] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveAttendance} className="mt-3 space-y-2.5 text-xs">
              <div>
                <label className="block font-bold mb-1">Date</label>
                <input
                  type="date"
                  required
                  value={markDate}
                  onChange={(e) => setMarkDate(e.target.value)}
                  className="w-full rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] px-3 py-2 dark:border-[#334155] dark:bg-[#070C18]"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">Status</label>
                <select
                  value={markStatus}
                  onChange={(e) => setMarkStatus(e.target.value as AttendanceMarkStatus)}
                  className="w-full rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] px-3 py-2 dark:border-[#334155] dark:bg-[#070C18]"
                >
                  <option value="Present">Present</option>
                  <option value="Half Day">Half Day</option>
                  <option value="Leave">Leave</option>
                  <option value="Absent">Absent</option>
                </select>
              </div>
              <div>
                <label className="block font-bold mb-1">Working Hours</label>
                <input
                  type="text"
                  value={markHours}
                  onChange={(e) => setMarkHours(e.target.value)}
                  className="w-full rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] px-3 py-2 dark:border-[#334155] dark:bg-[#070C18]"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">Remarks</label>
                <input
                  type="text"
                  value={markRemarks}
                  onChange={(e) => setMarkRemarks(e.target.value)}
                  placeholder="Optional remarks"
                  className="w-full rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] px-3 py-2 dark:border-[#334155] dark:bg-[#070C18]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setMarkModalOpen(false)}
                  className="rounded-xl border border-[#DCE1F2] px-4 py-2 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-4 py-2 font-bold text-white cursor-pointer"
                >
                  Save
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Apply Leave Modal */}
      {leaveModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-sm rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-2xl dark:border-[#334155] dark:bg-[#0F172A]">
            <div className="flex items-center justify-between border-b border-[#F1F5F9] pb-3 dark:border-[#1E293B]">
              <h3 className="text-sm font-black">Apply Leave</h3>
              <button
                type="button"
                onClick={() => setLeaveModalOpen(false)}
                className="text-[#64748B] dark:text-[#94A3B8] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleApplyLeave} className="mt-3 space-y-2.5 text-xs">
              <div>
                <label className="block font-bold mb-1">Leave Date</label>
                <input
                  type="date"
                  required
                  value={leaveDate}
                  onChange={(e) => setLeaveDate(e.target.value)}
                  className="w-full rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] px-3 py-2 dark:border-[#334155] dark:bg-[#070C18]"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">Leave Type</label>
                <select
                  value={leaveType}
                  onChange={(e) => setLeaveType(e.target.value)}
                  className="w-full rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] px-3 py-2 dark:border-[#334155] dark:bg-[#070C18]"
                >
                  <option value="Casual Leave">Casual Leave</option>
                  <option value="Sick Leave">Sick Leave</option>
                  <option value="Earned Leave">Earned Leave</option>
                </select>
              </div>
              <div>
                <label className="block font-bold mb-1">Reason</label>
                <input
                  type="text"
                  required
                  value={leaveReason}
                  onChange={(e) => setLeaveReason(e.target.value)}
                  placeholder="Reason for leave"
                  className="w-full rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] px-3 py-2 dark:border-[#334155] dark:bg-[#070C18]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setLeaveModalOpen(false)}
                  className="rounded-xl border border-[#DCE1F2] px-4 py-2 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-4 py-2 font-bold text-white cursor-pointer"
                >
                  Submit
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* View Record Modal */}
      {viewingRow && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-xs rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-2xl dark:border-[#334155] dark:bg-[#0F172A] space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black">{viewingRow.date}</h3>
              <button
                type="button"
                onClick={() => setViewingRow(null)}
                className="text-[#64748B] dark:text-[#94A3B8] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p>Day: {viewingRow.day}</p>
            <p>Status: {viewingRow.status}</p>
            <p>Working Hours: {viewingRow.hours}</p>
            <p>Remarks: {viewingRow.remarks}</p>
          </div>
        </div>
      )}
    </div>
  );
}
