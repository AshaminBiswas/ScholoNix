"use client";

import React, { useMemo, useState } from "react";
import {
  BarChart3,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileSpreadsheet,
  FileText,
  Printer,
  Users,
  X,
  Zap,
} from "lucide-react";
import { STUDENT_CARD_SURFACE } from "@/modules/students/components/student-charts-and-cards";
import type {
  AttendanceSessionRecord,
  AttendanceWorkspaceSnapshot,
  MonthlyAttendanceReportData,
  StudentMarkStatus,
} from "../types";

interface AttendanceRegisterPanelProps {
  snapshot: AttendanceWorkspaceSnapshot;
  initialClassName: string;
  initialSectionName: string;
  canExport?: boolean;
}

function getDaysInMonth(monthStr: string): Array<{
  day: number;
  iso: string;
  weekday: string;
  isSunday: boolean;
}> {
  const [yStr, mStr] = monthStr.split("-");
  const year = Number(yStr) || 2026;
  const monthIdx = (Number(mStr) || 1) - 1;
  const daysCount = new Date(Date.UTC(year, monthIdx + 1, 0)).getUTCDate();
  const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const list: Array<{ day: number; iso: string; weekday: string; isSunday: boolean }> = [];

  for (let d = 1; d <= daysCount; d++) {
    const dt = new Date(Date.UTC(year, monthIdx, d));
    const wdIdx = dt.getUTCDay();
    const iso = `${String(year).padStart(4, "0")}-${String(monthIdx + 1).padStart(2, "0")}-${String(
      d,
    ).padStart(2, "0")}`;
    list.push({
      day: d,
      iso,
      weekday: weekdays[wdIdx] ?? "",
      isSunday: wdIdx === 0,
    });
  }
  return list;
}

function shiftMonth(monthStr: string, delta: number): string {
  const [yStr, mStr] = monthStr.split("-");
  const year = Number(yStr) || 2026;
  const monthIdx = (Number(mStr) || 1) - 1;
  const dt = new Date(Date.UTC(year, monthIdx + delta, 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}`;
}

function formatMonthLabel(monthStr: string): string {
  const [yStr, mStr] = monthStr.split("-");
  const year = Number(yStr) || 2026;
  const monthIdx = (Number(mStr) || 1) - 1;
  const dt = new Date(Date.UTC(year, monthIdx, 1));
  return dt.toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
}

function pctTone(pct: number): string {
  if (pct >= 90) return "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300";
  if (pct >= 80) return "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300";
  return "bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300";
}

export function AttendanceRegisterPanel({
  snapshot,
  initialClassName,
  initialSectionName,
  canExport = true,
}: AttendanceRegisterPanelProps) {
  const [selectedClass, setSelectedClass] = useState(
    initialClassName || snapshot.availableClasses[0]?.name || "",
  );
  const [selectedSection, setSelectedSection] = useState(
    initialSectionName || snapshot.availableClasses[0]?.sections[0] || "A",
  );
  const [month, setMonth] = useState(snapshot.selectedDate.slice(0, 7));
  const [viewMode, setViewMode] = useState<"day" | "summary">("day");
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [page, setPage] = useState(1);
  const [remoteReport, setRemoteReport] = useState<MonthlyAttendanceReportData | null>(null);
  const [loadingRemote, setLoadingRemote] = useState(false);

  const activeClassObj = useMemo(
    () => snapshot.availableClasses.find((c) => c.name === selectedClass) ?? snapshot.availableClasses[0],
    [snapshot.availableClasses, selectedClass],
  );

  const classStudents = useMemo(
    () =>
      snapshot.students.filter(
        (s) =>
          s.currentGrade.trim().toLowerCase() ===
            (activeClassObj?.name ?? selectedClass).trim().toLowerCase() &&
          s.currentSection.trim().toLowerCase() === selectedSection.trim().toLowerCase(),
      ),
    [activeClassObj?.name, selectedClass, selectedSection, snapshot.students],
  );

  const days = useMemo(() => getDaysInMonth(month), [month]);

  const holidayDates = useMemo(() => {
    const set = new Set<string>();
    for (const ev of snapshot.calendarEvents) {
      if (ev.eventType === "HOLIDAY") {
        set.add(ev.startDate);
      }
    }
    return set;
  }, [snapshot.calendarEvents]);

  const sessionsForMonth = useMemo(() => {
    const targetCls = (activeClassObj?.name ?? selectedClass).trim().toLowerCase();
    const targetSec = selectedSection.trim().toLowerCase();
    const byDate = new Map<string, AttendanceSessionRecord>();
    for (const s of [...snapshot.sessionsOnDate, ...snapshot.recentSessions]) {
      if (
        s.attendanceDate.startsWith(month) &&
        s.className.trim().toLowerCase() === targetCls &&
        s.sectionName.trim().toLowerCase() === targetSec
      ) {
        const existing = byDate.get(s.attendanceDate);
        if (!existing || s.mode === "DAILY_START") {
          byDate.set(s.attendanceDate, s);
        }
      }
    }
    return byDate;
  }, [activeClassObj?.name, month, selectedClass, selectedSection, snapshot.recentSessions, snapshot.sessionsOnDate]);

  const studentRows = useMemo(() => {
    return classStudents.map((st) => {
      let present = 0;
      let absent = 0;
      let late = 0;
      let leave = 0;
      const dayMarks: Record<string, StudentMarkStatus | "NON_WORKING" | null> = {};

      for (const d of days) {
        if (d.isSunday || holidayDates.has(d.iso)) {
          dayMarks[d.iso] = "NON_WORKING";
          continue;
        }
        const sess = sessionsForMonth.get(d.iso);
        if (!sess) {
          dayMarks[d.iso] = null;
          continue;
        }
        const entry = sess.entries?.find((e) => e.studentId === st.id);
        const status: StudentMarkStatus = entry?.status ?? "PRESENT";
        dayMarks[d.iso] = status;
        if (status === "PRESENT" || status === "HALF_DAY" || status === "EXCUSED") present += 1;
        else if (status === "ABSENT") absent += 1;
        else if (status === "LATE") late += 1;
        else if (status === "LEAVE") leave += 1;
      }

      const remoteMatch = remoteReport?.rows.find((r) => r.studentId === st.id);
      if (remoteMatch && sessionsForMonth.size === 0) {
        present = remoteMatch.presentCount;
        absent = remoteMatch.absentCount;
        late = remoteMatch.lateCount;
        leave = remoteMatch.leaveCount;
      }

      const totalMarked = present + absent + late + leave;
      const pct = totalMarked > 0 ? Math.round(((present + late) / totalMarked) * 1000) / 10 : 0;

      return {
        student: st,
        dayMarks,
        present,
        absent,
        late,
        leave,
        pct,
      };
    });
  }, [classStudents, days, holidayDates, remoteReport?.rows, sessionsForMonth]);

  const workingDaysCount = useMemo(
    () => days.filter((d) => !d.isSunday && !holidayDates.has(d.iso)).length,
    [days, holidayDates],
  );

  const classSummary = useMemo(() => {
    const present = studentRows.reduce((s, r) => s + r.present, 0);
    const absent = studentRows.reduce((s, r) => s + r.absent, 0);
    const late = studentRows.reduce((s, r) => s + r.late, 0);
    const leave = studentRows.reduce((s, r) => s + r.leave, 0);
    const total = present + absent + late + leave;
    const pct = (n: number) => (total > 0 ? Math.round((n / total) * 1000) / 10 : 0);

    const pcts = studentRows.map((r) => r.pct);
    const avgPct =
      pcts.length > 0
        ? Math.round((pcts.reduce((a, b) => a + b, 0) / pcts.length) * 10) / 10
        : 0;
    const maxPct = pcts.length > 0 ? Math.max(...pcts) : 0;
    const minPct = pcts.length > 0 ? Math.min(...pcts) : 0;

    return {
      present,
      absent,
      late,
      leave,
      total,
      presentPct: pct(present),
      absentPct: pct(absent),
      latePct: pct(late),
      leavePct: pct(leave),
      avgPct,
      maxPct,
      minPct,
    };
  }, [studentRows]);

  const handleApplyFilter = async () => {
    setPage(1);
    setLoadingRemote(true);
    try {
      const cls = activeClassObj?.name ?? selectedClass;
      const res = await fetch(
        `/api/school/attendance?view=monthly_report&month=${encodeURIComponent(
          month,
        )}&className=${encodeURIComponent(cls)}&sectionName=${encodeURIComponent(selectedSection)}`,
      );
      if (res.ok) {
        const data = (await res.json()) as { report?: MonthlyAttendanceReportData };
        if (data.report) setRemoteReport(data.report);
      }
    } catch {
      // Fallback to local session snapshot
    } finally {
      setLoadingRemote(false);
    }
  };

  const handleExportCsv = () => {
    const headers = ["#", "Admission No.", "Student Name", "Present", "Absent", "Late", "Leave", "Attendance %"];
    const lines = [
      headers.join(","),
      ...studentRows.map((r, i) =>
        [
          i + 1,
          `"${r.student.admissionNumber}"`,
          `"${r.student.studentName}"`,
          r.present,
          r.absent,
          r.late,
          r.leave,
          `${r.pct}%`,
        ].join(","),
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `attendance-register-${selectedClass}-${selectedSection}-${month}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const totalPages = Math.max(1, Math.ceil(studentRows.length / rowsPerPage));
  const safePage = Math.min(page, totalPages);
  const pagedRows = useMemo(() => {
    const start = (safePage - 1) * rowsPerPage;
    return studentRows.slice(start, start + rowsPerPage);
  }, [rowsPerPage, safePage, studentRows]);

  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const donutSegments = [
    { label: "Present", value: classSummary.present, pct: classSummary.presentPct, color: "#16A34A" },
    { label: "Absent", value: classSummary.absent, pct: classSummary.absentPct, color: "#E11D48" },
    { label: "Late", value: classSummary.late, pct: classSummary.latePct, color: "#F59E0B" },
    { label: "Leave", value: classSummary.leave, pct: classSummary.leavePct, color: "#2563EB" },
  ];
  const totalSeg = classSummary.total || 1;
  let cumulativeOffset = 0;

  return (
    <div className="space-y-5">
      {/* Top Filter Bar */}
      <div className={`${STUDENT_CARD_SURFACE} flex flex-wrap items-end justify-between gap-3 p-4`}>
        <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-[#94A3B8]">
              Academic Year
            </label>
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]">
              {snapshot.academicYear}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-[#94A3B8]">
              Class <span className="text-rose-500">*</span>
            </label>
            <select
              aria-label="Register class"
              value={activeClassObj?.name ?? selectedClass}
              onChange={(e) => {
                const nextCls = snapshot.availableClasses.find((c) => c.name === e.target.value);
                setSelectedClass(e.target.value);
                if (nextCls?.sections[0]) setSelectedSection(nextCls.sections[0]);
                setPage(1);
              }}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
            >
              {snapshot.availableClasses.map((cls) => (
                <option key={cls.name} value={cls.name}>
                  {cls.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-[#94A3B8]">
              Section <span className="text-rose-500">*</span>
            </label>
            <select
              aria-label="Register section"
              value={selectedSection}
              onChange={(e) => {
                setSelectedSection(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
            >
              {(activeClassObj?.sections ?? ["A"]).map((sec) => (
                <option key={sec} value={sec}>
                  {sec}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-[#94A3B8]">
              View Type
            </label>
            <select
              aria-label="Register view type"
              value={viewMode}
              onChange={(e) => setViewMode(e.target.value as "day" | "summary")}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
            >
              <option value="day">Monthly</option>
              <option value="summary">Summary</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-[#94A3B8]">
              Month <span className="text-rose-500">*</span>
            </label>
            <input
              type="month"
              aria-label="Register month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
            />
          </div>
        </div>

        <button
          type="button"
          onClick={handleApplyFilter}
          disabled={loadingRemote}
          className="rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-4 py-2 text-xs font-bold text-white shadow-xs hover:opacity-95 disabled:opacity-60"
        >
          {loadingRemote ? "Loading..." : "Apply"}
        </button>
      </div>

      {/* Main 2-Column Register Grid */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Left: Matrix / Summary Register */}
        <section className={`${STUDENT_CARD_SURFACE} p-5 xl:col-span-8`}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5 dark:border-[#1E293B]">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              <h2 className="text-sm font-extrabold text-slate-900 dark:text-[#F8FAFC]">
                Attendance Register &mdash; {activeClassObj?.name ?? selectedClass} - {selectedSection}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-[#94A3B8]">
                Working Days: <strong className="text-slate-900 dark:text-[#F8FAFC]">{workingDaysCount}</strong>
                {" | "}
                Students: <strong className="text-slate-900 dark:text-[#F8FAFC]">{studentRows.length}</strong>
              </span>

              <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 dark:border-[#1E293B] dark:bg-[#0B1222]">
                <button
                  type="button"
                  onClick={() => setViewMode("day")}
                  className={`rounded-lg px-3 py-1 text-[11px] font-bold transition ${
                    viewMode === "day"
                      ? "bg-gradient-to-r from-[#7A38E5] to-[#4666E5] text-white"
                      : "text-slate-600 dark:text-[#94A3B8]"
                  }`}
                >
                  Day View
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("summary")}
                  className={`rounded-lg px-3 py-1 text-[11px] font-bold transition ${
                    viewMode === "summary"
                      ? "bg-gradient-to-r from-[#7A38E5] to-[#4666E5] text-white"
                      : "text-slate-600 dark:text-[#94A3B8]"
                  }`}
                >
                  Summary View
                </button>
              </div>
            </div>
          </div>

          {viewMode === "day" && (
            <div className="mt-3 flex items-center justify-center gap-4">
              <button
                type="button"
                aria-label="Previous month"
                onClick={() => setMonth((m) => shiftMonth(m, -1))}
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#CBD5E1]"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <span className="text-xs font-extrabold text-slate-900 dark:text-[#F8FAFC]">
                {formatMonthLabel(month)}
              </span>
              <button
                type="button"
                aria-label="Next month"
                onClick={() => setMonth((m) => shiftMonth(m, 1))}
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#CBD5E1]"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {pagedRows.length === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-slate-200 p-10 text-center text-xs text-slate-500 dark:border-[#1E293B] dark:text-[#94A3B8]">
              No active students found in {activeClassObj?.name ?? selectedClass} - {selectedSection}.
            </div>
          ) : viewMode === "day" ? (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-[10px] font-bold text-slate-500 dark:border-[#1E293B] dark:text-[#94A3B8]">
                    <th className="py-2 pr-2">#</th>
                    <th className="py-2 pr-3 whitespace-nowrap">Admission No.</th>
                    <th className="py-2 pr-3 whitespace-nowrap">Student Name</th>
                    {days.slice(0, 15).map((d) => (
                      <th key={d.iso} className="px-1 py-1.5 text-center leading-tight">
                        <div>{d.day}</div>
                        <div className="font-normal text-[9px]">{d.weekday}</div>
                      </th>
                    ))}
                    <th className="px-1.5 py-2 text-center">Present</th>
                    <th className="px-1.5 py-2 text-center">Absent</th>
                    <th className="px-1.5 py-2 text-center">Late</th>
                    <th className="px-1.5 py-2 text-center">Leave</th>
                    <th className="pl-1.5 py-2 text-center">%</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#1E293B]">
                  {pagedRows.map((row, idx) => {
                    const rowNum = (safePage - 1) * rowsPerPage + idx + 1;
                    return (
                      <tr key={row.student.id} className="hover:bg-slate-50/70 dark:hover:bg-[#0B1222]/60">
                        <td className="py-2 pr-2 font-semibold text-slate-500">{rowNum}</td>
                        <td className="py-2 pr-3 font-mono text-[11px] text-slate-600 dark:text-[#CBD5E1]">
                          {row.student.admissionNumber}
                        </td>
                        <td className="py-2 pr-3 font-bold text-slate-900 whitespace-nowrap dark:text-[#F8FAFC]">
                          {row.student.studentName}
                        </td>
                        {days.slice(0, 15).map((d) => {
                          const mark = row.dayMarks[d.iso];
                          return (
                            <td key={d.iso} className="px-1 py-2 text-center">
                              {mark === "NON_WORKING" || mark === null ? (
                                <span className="text-slate-400">&mdash;</span>
                              ) : mark === "ABSENT" ? (
                                <X className="mx-auto h-3.5 w-3.5 text-rose-600 dark:text-rose-400" />
                              ) : mark === "LATE" ? (
                                <Clock className="mx-auto h-3.5 w-3.5 text-amber-500" />
                              ) : mark === "LEAVE" ? (
                                <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-blue-50 text-[9px] font-extrabold text-blue-700 dark:bg-blue-500/20 dark:text-blue-300">
                                  L
                                </span>
                              ) : (
                                <Check className="mx-auto h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                              )}
                            </td>
                          );
                        })}
                        <td className="px-1.5 py-2 text-center font-bold text-slate-800 dark:text-[#F8FAFC]">
                          {row.present}
                        </td>
                        <td className="px-1.5 py-2 text-center font-bold text-slate-800 dark:text-[#F8FAFC]">
                          {row.absent}
                        </td>
                        <td className="px-1.5 py-2 text-center font-bold text-slate-800 dark:text-[#F8FAFC]">
                          {row.late}
                        </td>
                        <td className="px-1.5 py-2 text-center font-bold text-slate-800 dark:text-[#F8FAFC]">
                          {row.leave}
                        </td>
                        <td className="pl-1.5 py-2 text-center">
                          <span className={`inline-flex rounded-md px-2 py-0.5 text-[11px] font-bold ${pctTone(row.pct)}`}>
                            {row.pct.toFixed(1)}%
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-[11px] font-bold text-slate-500 dark:border-[#1E293B] dark:text-[#94A3B8]">
                    <th className="py-2 pr-3">#</th>
                    <th className="py-2 pr-3">Admission No.</th>
                    <th className="py-2 pr-3">Student Name</th>
                    <th className="py-2 px-2 text-center">Present</th>
                    <th className="py-2 px-2 text-center">Absent</th>
                    <th className="py-2 px-2 text-center">Late</th>
                    <th className="py-2 px-2 text-center">Leave</th>
                    <th className="py-2 pl-2 text-right">Attendance %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#1E293B]">
                  {pagedRows.map((row, idx) => (
                    <tr key={row.student.id}>
                      <td className="py-2.5 pr-3 text-slate-500">{(safePage - 1) * rowsPerPage + idx + 1}</td>
                      <td className="py-2.5 pr-3 font-mono text-[11px] text-slate-600 dark:text-[#CBD5E1]">
                        {row.student.admissionNumber}
                      </td>
                      <td className="py-2.5 pr-3 font-bold text-slate-900 dark:text-[#F8FAFC]">
                        {row.student.studentName}
                      </td>
                      <td className="py-2.5 px-2 text-center font-bold text-emerald-700 dark:text-emerald-300">
                        {row.present}
                      </td>
                      <td className="py-2.5 px-2 text-center font-bold text-rose-700 dark:text-rose-300">
                        {row.absent}
                      </td>
                      <td className="py-2.5 px-2 text-center font-bold text-amber-700 dark:text-amber-300">
                        {row.late}
                      </td>
                      <td className="py-2.5 px-2 text-center font-bold text-blue-700 dark:text-blue-300">
                        {row.leave}
                      </td>
                      <td className="py-2.5 pl-2 text-right">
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

          {/* Legend & Pagination */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-[11px] text-slate-600 dark:border-[#1E293B] dark:text-[#94A3B8]">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1">
                <Check className="h-3.5 w-3.5 text-emerald-600" /> Present (P)
              </span>
              <span className="inline-flex items-center gap-1">
                <X className="h-3.5 w-3.5 text-rose-600" /> Absent (A)
              </span>
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5 text-amber-500" /> Late (L)
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-blue-50 text-[9px] font-extrabold text-blue-700 dark:bg-blue-500/20 dark:text-blue-300">
                  L
                </span>
                Leave (Lv)
              </span>
              <span>&mdash; Non-Working / Holiday</span>
            </div>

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
        </section>

        {/* Right: Class Attendance Summary + Student Summary + Quick Actions */}
        <div className="space-y-4 xl:col-span-4">
          <section className={`${STUDENT_CARD_SURFACE} p-5`}>
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-[#F8FAFC]">
              <BarChart3 className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              Class Attendance Summary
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
                  {classSummary.total > 0 &&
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
                    {classSummary.presentPct}%
                  </span>
                  <span className="text-[10px] font-semibold text-slate-500 dark:text-[#94A3B8]">
                    Average
                  </span>
                </div>
              </div>

              <div className="flex-1 space-y-2 text-xs">
                {donutSegments.map((seg) => (
                  <div key={seg.label} className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 font-semibold text-slate-700 dark:text-[#E2E8F0]">
                      <span
                        className="h-2.5 w-2.5 rounded-sm"
                        style={{ backgroundColor: seg.color }}
                      />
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

          <section className={`${STUDENT_CARD_SURFACE} p-5`}>
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-[#F8FAFC]">
              <BookOpen className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              Student Summary
            </h2>
            <div className="mt-3 divide-y divide-slate-100 text-xs dark:divide-[#1E293B]">
              <div className="flex items-center justify-between py-2">
                <span className="font-medium text-slate-600 dark:text-[#94A3B8]">Total Students</span>
                <span className="font-extrabold text-slate-900 dark:text-[#F8FAFC]">
                  {studentRows.length}
                </span>
              </div>
              <div className="flex items-center justify-between py-2">
                <span className="font-medium text-slate-600 dark:text-[#94A3B8]">Avg. Attendance</span>
                <span className="rounded-md bg-emerald-50 px-2 py-0.5 font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                  {classSummary.avgPct}%
                </span>
              </div>
              <div className="flex items-center justify-between py-2">
                <span className="font-medium text-slate-600 dark:text-[#94A3B8]">Max. Attendance</span>
                <span className="rounded-md bg-emerald-50 px-2 py-0.5 font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                  {classSummary.maxPct}%
                </span>
              </div>
              <div className="flex items-center justify-between py-2">
                <span className="font-medium text-slate-600 dark:text-[#94A3B8]">Min. Attendance</span>
                <span className="rounded-md bg-amber-50 px-2 py-0.5 font-bold text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
                  {classSummary.minPct}%
                </span>
              </div>
            </div>
          </section>

          <section className={`${STUDENT_CARD_SURFACE} p-4`}>
            <h3 className="flex items-center gap-2 text-xs font-extrabold text-slate-900 dark:text-[#F8FAFC]">
              <Zap className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
              Quick Actions
            </h3>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {canExport && (
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white p-2.5 text-center text-[10px] font-bold text-slate-700 hover:border-emerald-400 hover:bg-emerald-50/50 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
                >
                  <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
                  Export Register (Excel)
                </button>
              )}
              <button
                type="button"
                onClick={() => typeof window !== "undefined" && window.print()}
                className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white p-2.5 text-center text-[10px] font-bold text-slate-700 hover:border-rose-400 hover:bg-rose-50/50 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
              >
                <FileText className="h-4 w-4 text-rose-600" />
                Export Register (PDF)
              </button>
              <button
                type="button"
                onClick={() => typeof window !== "undefined" && window.print()}
                className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white p-2.5 text-center text-[10px] font-bold text-slate-700 hover:border-indigo-400 hover:bg-indigo-50/50 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
              >
                <Printer className="h-4 w-4 text-indigo-600" />
                Print Register
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
