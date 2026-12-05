"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  Calendar,
  CalendarCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileText,
  RotateCcw,
  ShieldCheck,
  UserCheck,
  Users,
  XCircle,
  Zap,
} from "lucide-react";
import { buildSchoolRoute } from "@/modules/school/utils/shell-props";
import { STUDENT_CARD_SURFACE } from "@/modules/students/components/student-charts-and-cards";
import type {
  AttendanceAnalytics,
  AttendanceSessionMode,
  AttendanceSessionRecord,
  AttendanceStudentItem,
  AttendanceWorkspaceSnapshot,
  StudentMarkStatus,
} from "../types";

const PRIMARY_MARK_PILLS: Array<{
  value: StudentMarkStatus;
  label: string;
  activeClass: string;
}> = [
  {
    value: "PRESENT",
    label: "Present",
    activeClass:
      "border-emerald-500 bg-emerald-50 text-emerald-700 dark:border-emerald-500/70 dark:bg-emerald-500/20 dark:text-emerald-300",
  },
  {
    value: "ABSENT",
    label: "Absent",
    activeClass:
      "border-rose-500 bg-rose-50 text-rose-700 dark:border-rose-500/70 dark:bg-rose-500/20 dark:text-rose-300",
  },
  {
    value: "LATE",
    label: "Late",
    activeClass:
      "border-amber-500 bg-amber-50 text-amber-700 dark:border-amber-500/70 dark:bg-amber-500/20 dark:text-amber-300",
  },
  {
    value: "LEAVE",
    label: "Leave",
    activeClass:
      "border-blue-500 bg-blue-50 text-blue-700 dark:border-blue-500/70 dark:bg-blue-500/20 dark:text-blue-300",
  },
];

const AVATAR_TONES = [
  "bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300",
  "bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300",
  "bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300",
  "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300",
  "bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300",
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase() || "ST";
}

function shiftIsoDate(dateStr: string, deltaDays: number): string {
  const parsed = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  parsed.setUTCDate(parsed.getUTCDate() + deltaDays);
  return parsed.toISOString().slice(0, 10);
}

interface DailyAttendancePanelProps {
  snapshot: AttendanceWorkspaceSnapshot;
  analytics: AttendanceAnalytics;
  selectedDate: string;
  onChangeDate: (nextDate: string) => void;
  sessionMode: AttendanceSessionMode;
  onChangeSessionMode: (mode: AttendanceSessionMode) => void;
  selectedClass: string;
  onChangeClass: (nextClass: string) => void;
  selectedSection: string;
  onChangeSection: (nextSection: string) => void;
  selectedSubject: string;
  onChangeSubject: (nextSubject: string) => void;
  periodLabel: string;
  onChangePeriodLabel: (nextPeriod: string) => void;
  activeClassTeacher: string | null;
  isCurrentUserClassTeacher: boolean;
  classStudents: AttendanceStudentItem[];
  marksDraft: Record<string, { status: StudentMarkStatus; remarks: string }>;
  onChangeMarksDraft: React.Dispatch<
    React.SetStateAction<Record<string, { status: StudentMarkStatus; remarks: string }>>
  >;
  existingSession: AttendanceSessionRecord | null;
  correctionReason: string;
  onChangeCorrectionReason: (val: string) => void;
  sessionNotes?: string;
  onChangeSessionNotes?: (val: string) => void;
  overrideHoliday: boolean;
  onChangeOverrideHoliday: (val: boolean) => void;
  saveError: string | null;
  savingMarks: boolean;
  canWrite: boolean;
  onSubmit: (e: React.FormEvent) => void;
}

export function DailyAttendancePanel({
  snapshot,
  analytics,
  selectedDate,
  onChangeDate,
  sessionMode,
  onChangeSessionMode,
  selectedClass,
  onChangeClass,
  selectedSection,
  onChangeSection,
  selectedSubject,
  onChangeSubject,
  periodLabel,
  onChangePeriodLabel,
  activeClassTeacher,
  isCurrentUserClassTeacher,
  classStudents,
  marksDraft,
  onChangeMarksDraft,
  existingSession,
  correctionReason,
  onChangeCorrectionReason,
  sessionNotes,
  onChangeSessionNotes,
  overrideHoliday,
  onChangeOverrideHoliday,
  saveError,
  savingMarks,
  canWrite,
  onSubmit,
}: DailyAttendancePanelProps) {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [bulkStatus, setBulkStatus] = useState<StudentMarkStatus>("PRESENT");
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [page, setPage] = useState(1);

  const activeClassObj = useMemo(
    () => snapshot.availableClasses.find((c) => c.name === selectedClass) ?? snapshot.availableClasses[0],
    [snapshot.availableClasses, selectedClass],
  );

  const totalPages = Math.max(1, Math.ceil(classStudents.length / rowsPerPage));
  const safePage = Math.min(page, totalPages);
  const pagedStudents = useMemo(() => {
    const start = (safePage - 1) * rowsPerPage;
    return classStudents.slice(start, start + rowsPerPage);
  }, [classStudents, rowsPerPage, safePage]);

  const applyStatusToIds = (status: StudentMarkStatus, targetIds?: Set<string>) => {
    const idsToUpdate =
      targetIds && targetIds.size > 0
        ? targetIds
        : new Set(classStudents.map((s) => s.id));
    onChangeMarksDraft((prev) => {
      const next = { ...prev };
      for (const st of classStudents) {
        if (idsToUpdate.has(st.id)) {
          next[st.id] = {
            status,
            remarks: prev[st.id]?.remarks ?? "",
          };
        }
      }
      return next;
    });
  };

  const handleResetDraft = () => {
    const next: Record<string, { status: StudentMarkStatus; remarks: string }> = {};
    for (const st of classStudents) {
      const entry = existingSession?.entries?.find((e) => e.studentId === st.id);
      next[st.id] = {
        status: entry?.status ?? "PRESENT",
        remarks: entry?.remarks ?? "",
      };
    }
    onChangeMarksDraft(next);
    setSelectedIds(new Set());
    onChangeCorrectionReason("");
  };

  const liveSummary = useMemo(() => {
    let present = 0;
    let absent = 0;
    let late = 0;
    let leave = 0;
    for (const st of classStudents) {
      const s = marksDraft[st.id]?.status ?? "PRESENT";
      if (s === "PRESENT" || s === "HALF_DAY" || s === "EXCUSED") present += 1;
      else if (s === "ABSENT") absent += 1;
      else if (s === "LATE") late += 1;
      else if (s === "LEAVE") leave += 1;
    }
    const total = classStudents.length || 1;
    const pct = (n: number) => Math.round((n / total) * 1000) / 10;
    return {
      total: classStudents.length,
      present,
      absent,
      late,
      leave,
      presentPct: pct(present),
      absentPct: pct(absent),
      latePct: pct(late),
      leavePct: pct(leave),
    };
  }, [classStudents, marksDraft]);

  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const donutSegments = [
    { label: "Present", value: liveSummary.present, pct: liveSummary.presentPct, color: "#16A34A" },
    { label: "Absent", value: liveSummary.absent, pct: liveSummary.absentPct, color: "#E11D48" },
    { label: "Late", value: liveSummary.late, pct: liveSummary.latePct, color: "#F59E0B" },
    { label: "Leave", value: liveSummary.leave, pct: liveSummary.leavePct, color: "#2563EB" },
  ];
  const totalSeg = liveSummary.total || 1;
  let cumulativeOffset = 0;

  const allPageSelected =
    pagedStudents.length > 0 && pagedStudents.every((s) => selectedIds.has(s.id));

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      {/* Top Filter Toolbar */}
      <div className={`${STUDENT_CARD_SURFACE} space-y-4 p-4`}>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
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
                aria-label="Select class"
                value={activeClassObj?.name ?? selectedClass}
                onChange={(e) => {
                  const nextCls = snapshot.availableClasses.find(
                    (c) => c.name === e.target.value,
                  );
                  onChangeClass(e.target.value);
                  if (nextCls?.sections[0]) onChangeSection(nextCls.sections[0]);
                  if (nextCls?.subjects[0]) onChangeSubject(nextCls.subjects[0]);
                  setPage(1);
                  setSelectedIds(new Set());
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
                aria-label="Select section"
                value={selectedSection}
                onChange={(e) => {
                  onChangeSection(e.target.value);
                  setPage(1);
                  setSelectedIds(new Set());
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
                Date <span className="text-rose-500">*</span>
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  type="date"
                  aria-label="Daily attendance date"
                  value={selectedDate}
                  onChange={(e) => onChangeDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-900 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                />
                <button
                  type="button"
                  aria-label="Previous day"
                  onClick={() => onChangeDate(shiftIsoDate(selectedDate, -1))}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#CBD5E1]"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="Next day"
                  onClick={() => onChangeDate(shiftIsoDate(selectedDate, 1))}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#CBD5E1]"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          <Link
            href={buildSchoolRoute(snapshot.schoolSlug, "academics?tab=timetable")}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 transition hover:border-indigo-400 hover:text-indigo-700 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
          >
            <Calendar className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
            View Timetable
          </Link>
        </div>

        {/* Policy mode + Subject/Period + Class Teacher */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 dark:border-[#1E293B]">
          {snapshot.setting.attendanceMode === "BOTH" ? (
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-[#1E293B] dark:bg-[#070C18]">
              <button
                type="button"
                onClick={() => onChangeSessionMode("DAILY_START")}
                className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
                  sessionMode === "DAILY_START"
                    ? "bg-gradient-to-r from-[#7A38E5] to-[#4666E5] text-white shadow-xs"
                    : "text-slate-600 dark:text-[#94A3B8]"
                }`}
              >
                Day-Start Roll Call
              </button>
              <button
                type="button"
                onClick={() => onChangeSessionMode("EVERY_CLASS")}
                className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${
                  sessionMode === "EVERY_CLASS"
                    ? "bg-gradient-to-r from-[#7A38E5] to-[#4666E5] text-white shadow-xs"
                    : "text-slate-600 dark:text-[#94A3B8]"
                }`}
              >
                Every Class &amp; Subject
              </button>
            </div>
          ) : (
            <div className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              {snapshot.setting.attendanceMode === "DAILY_START"
                ? "Day-Start Roll Call"
                : "Every Class & Subject Period"}
            </div>
          )}

          {sessionMode === "EVERY_CLASS" && (
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Select subject"
                value={selectedSubject}
                onChange={(e) => onChangeSubject(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
              >
                {(activeClassObj?.subjects.length ? activeClassObj.subjects : ["General"]).map(
                  (sub) => (
                    <option key={sub} value={sub}>
                      {sub}
                    </option>
                  ),
                )}
              </select>
              <select
                aria-label="Select period"
                value={periodLabel}
                onChange={(e) => onChangePeriodLabel(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
              >
                {["P1", "P2", "P3", "P4", "P5", "P6", "P7", "P8"].map((p) => (
                  <option key={p} value={p}>
                    Period {p.slice(1)}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-[#94A3B8]">
            <UserCheck className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400" />
            <span>Class Teacher:</span>
            <strong className="text-slate-900 dark:text-[#F8FAFC]">
              {activeClassTeacher || "Unassigned"}
            </strong>
            {isCurrentUserClassTeacher && (
              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
                Your Class
              </span>
            )}
          </div>
        </div>
      </div>

      {analytics.isSelectedDateHoliday && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
          <span className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            {selectedDate} is marked as a Holiday ({analytics.selectedDateHolidayTitle}).
          </span>
          <label className="inline-flex cursor-pointer items-center gap-1.5 font-bold">
            <input
              type="checkbox"
              checked={overrideHoliday}
              onChange={(e) => onChangeOverrideHoliday(e.target.checked)}
            />
            Override Holiday &amp; Mark Anyway
          </label>
        </div>
      )}

      {saveError && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
          {saveError}
        </div>
      )}

      {/* Main 2-Column Marking Grid */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Left: Students Roster Table */}
        <section className={`${STUDENT_CARD_SURFACE} p-5 xl:col-span-8`}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5 dark:border-[#1E293B]">
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-[#F8FAFC]">
              <Users className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              Students ({classStudents.length})
            </h2>

            {canWrite && classStudents.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-[#94A3B8]">
                  Bulk Action:
                </span>
                <select
                  aria-label="Bulk attendance action"
                  value={bulkStatus}
                  onChange={(e) => setBulkStatus(e.target.value as StudentMarkStatus)}
                  className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                >
                  <option value="PRESENT">Mark as Present</option>
                  <option value="ABSENT">Mark as Absent</option>
                  <option value="LATE">Mark as Late</option>
                  <option value="LEAVE">Mark as Leave</option>
                </select>
                <button
                  type="button"
                  onClick={() => applyStatusToIds(bulkStatus, selectedIds)}
                  className="rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-3.5 py-1.5 text-xs font-bold text-white shadow-xs hover:opacity-95"
                >
                  Apply
                </button>
              </div>
            )}
          </div>

          {classStudents.length === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-slate-200 p-10 text-center text-xs text-slate-500 dark:border-[#1E293B] dark:text-[#94A3B8]">
              No active students found in {activeClassObj?.name ?? selectedClass} Section{" "}
              {selectedSection}.
            </div>
          ) : (
            <>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[660px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 text-[11px] font-bold text-slate-500 dark:border-[#1E293B] dark:text-[#94A3B8]">
                      <th className="w-8 py-2.5 pr-2">
                        <input
                          type="checkbox"
                          aria-label="Select all students on page"
                          checked={allPageSelected}
                          onChange={(e) => {
                            const next = new Set(selectedIds);
                            for (const st of pagedStudents) {
                              if (e.target.checked) next.add(st.id);
                              else next.delete(st.id);
                            }
                            setSelectedIds(next);
                          }}
                        />
                      </th>
                      <th className="w-8 py-2.5 pr-2">#</th>
                      <th className="py-2.5 pr-3">Admission No.</th>
                      <th className="py-2.5 pr-3">Student Name</th>
                      <th className="py-2.5">Attendance Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-[#1E293B]">
                    {pagedStudents.map((st, idx) => {
                      const rowNum = (safePage - 1) * rowsPerPage + idx + 1;
                      const current = marksDraft[st.id] ?? { status: "PRESENT", remarks: "" };
                      const tone = AVATAR_TONES[rowNum % AVATAR_TONES.length]!;
                      return (
                        <tr
                          key={st.id}
                          className="transition hover:bg-slate-50/70 dark:hover:bg-[#0B1222]/60"
                        >
                          <td className="py-2.5 pr-2">
                            <input
                              type="checkbox"
                              aria-label={`Select ${st.studentName}`}
                              checked={selectedIds.has(st.id)}
                              onChange={(e) => {
                                const next = new Set(selectedIds);
                                if (e.target.checked) next.add(st.id);
                                else next.delete(st.id);
                                setSelectedIds(next);
                              }}
                            />
                          </td>
                          <td className="py-2.5 pr-2 font-semibold text-slate-500 dark:text-[#94A3B8]">
                            {rowNum}
                          </td>
                          <td className="py-2.5 pr-3 font-mono text-[11px] font-semibold text-slate-700 dark:text-[#CBD5E1]">
                            {st.admissionNumber}
                          </td>
                          <td className="py-2.5 pr-3">
                            <div className="flex items-center gap-2.5">
                              <span
                                className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-extrabold ${tone}`}
                              >
                                {getInitials(st.studentName)}
                              </span>
                              <Link
                                href={buildSchoolRoute(
                                  snapshot.schoolSlug,
                                  `students/profile/${encodeURIComponent(st.id)}?tab=attendance`,
                                )}
                                className="inline-flex items-center gap-1 font-bold text-slate-900 underline-offset-4 hover:text-indigo-600 hover:underline dark:text-[#F8FAFC] dark:hover:text-indigo-300"
                              >
                                <span>{st.studentName}</span>
                                <ArrowUpRight className="h-3 w-3 opacity-60" />
                              </Link>
                            </div>
                          </td>
                          <td className="py-2.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {PRIMARY_MARK_PILLS.map((pill) => {
                                const selected = current.status === pill.value;
                                return (
                                  <button
                                    key={pill.value}
                                    type="button"
                                    disabled={!canWrite}
                                    onClick={() =>
                                      onChangeMarksDraft((prev) => ({
                                        ...prev,
                                        [st.id]: { ...current, status: pill.value },
                                      }))
                                    }
                                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold transition ${
                                      selected
                                        ? pill.activeClass
                                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#94A3B8]"
                                    }`}
                                  >
                                    <span
                                      className={`h-2 w-2 rounded-full border ${
                                        selected
                                          ? "border-current bg-current"
                                          : "border-slate-300 dark:border-slate-600"
                                      }`}
                                    />
                                    {pill.label}
                                  </button>
                                );
                              })}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Pagination Footer */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-xs text-slate-600 dark:border-[#1E293B] dark:text-[#94A3B8]">
                <span>
                  Showing {(safePage - 1) * rowsPerPage + 1} &ndash;{" "}
                  {Math.min(safePage * rowsPerPage, classStudents.length)} of {classStudents.length}{" "}
                  students
                </span>
                <div className="flex items-center gap-3">
                  <label className="inline-flex items-center gap-1.5">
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
                  </label>
                  <div className="flex items-center gap-1">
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
                    <span className="px-1 text-[11px]">/ {totalPages}</span>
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
              </div>
            </>
          )}
        </section>

        {/* Right: Summary Donut + Quick Actions + Notes + Save/Reset */}
        <div className="space-y-4 xl:col-span-4">
          {/* Live Attendance Summary */}
          <section className={`${STUDENT_CARD_SURFACE} p-5`}>
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-[#F8FAFC]">
              <BarChart3 className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              Attendance Summary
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
                  {liveSummary.total > 0 &&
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
                    {liveSummary.presentPct}%
                  </span>
                  <span className="text-[10px] font-semibold text-slate-500 dark:text-[#94A3B8]">
                    Present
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

          {/* 2x2 Quick Actions */}
          {canWrite && classStudents.length > 0 && (
            <section className={`${STUDENT_CARD_SURFACE} p-4`}>
              <h3 className="flex items-center gap-2 text-xs font-extrabold text-slate-900 dark:text-[#F8FAFC]">
                <Zap className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                Quick Actions
              </h3>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => applyStatusToIds("PRESENT")}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-[11px] font-bold text-slate-700 hover:border-emerald-400 hover:bg-emerald-50/60 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
                >
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  Mark All Present
                </button>
                <button
                  type="button"
                  onClick={() => applyStatusToIds("ABSENT")}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-[11px] font-bold text-slate-700 hover:border-rose-400 hover:bg-rose-50/60 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
                >
                  <XCircle className="h-3.5 w-3.5 text-rose-600" />
                  Mark All Absent
                </button>
                <button
                  type="button"
                  onClick={() => applyStatusToIds("LATE")}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-[11px] font-bold text-slate-700 hover:border-amber-400 hover:bg-amber-50/60 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
                >
                  <Clock className="h-3.5 w-3.5 text-amber-500" />
                  Mark All Late
                </button>
                <button
                  type="button"
                  onClick={() => applyStatusToIds("LEAVE")}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-[11px] font-bold text-slate-700 hover:border-blue-400 hover:bg-blue-50/60 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
                >
                  <CalendarCheck className="h-3.5 w-3.5 text-blue-600" />
                  Mark All Leave
                </button>
              </div>
            </section>
          )}

          {/* Notes (Optional) */}
          <section className={`${STUDENT_CARD_SURFACE} p-4`}>
            <h3 className="flex items-center gap-2 text-xs font-extrabold text-slate-900 dark:text-[#F8FAFC]">
              <FileText className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
              Notes (Optional)
            </h3>
            {onChangeSessionNotes ? (
              <>
                <textarea
                  rows={3}
                  maxLength={250}
                  disabled={!canWrite}
                  value={sessionNotes ?? ""}
                  onChange={(e) => onChangeSessionNotes(e.target.value)}
                  placeholder="Add notes for this attendance (e.g., excursion, special event, etc.)"
                  className="mt-2.5 w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs text-slate-900 placeholder:text-slate-400 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                />
                <p className="mt-1 text-right text-[10px] font-semibold text-slate-400">
                  {(sessionNotes ?? "").length} / 250
                </p>
                {existingSession && (
                  <div className="mt-3 border-t border-slate-100 pt-3 dark:border-[#1E293B]">
                    <label
                      htmlFor="attendance-correction-reason"
                      className="block text-[11px] font-bold text-slate-700 dark:text-[#E2E8F0]"
                    >
                      Correction Reason {snapshot.setting.requireReasonOnEdit ? "(Required if editing)" : "(Optional)"}
                    </label>
                    <input
                      id="attendance-correction-reason"
                      type="text"
                      maxLength={400}
                      disabled={!canWrite}
                      value={correctionReason}
                      onChange={(e) => onChangeCorrectionReason(e.target.value)}
                      placeholder="Reason for updating already submitted attendance..."
                      className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 placeholder:text-slate-400 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                    />
                  </div>
                )}
              </>
            ) : (
              <>
                <textarea
                  rows={3}
                  maxLength={250}
                  disabled={!canWrite}
                  value={correctionReason}
                  onChange={(e) => onChangeCorrectionReason(e.target.value)}
                  placeholder={
                    existingSession && snapshot.setting.requireReasonOnEdit
                      ? "Correction reason required if changing any student status..."
                      : "Add notes for this attendance (e.g., excursion, special event, etc.)"
                  }
                  className="mt-2.5 w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs text-slate-900 placeholder:text-slate-400 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                />
                <p className="mt-1 text-right text-[10px] font-semibold text-slate-400">
                  {correctionReason.length} / 250
                </p>
              </>
            )}
          </section>

          {/* Reset & Save Attendance */}
          {canWrite && classStudents.length > 0 && (
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={handleResetDraft}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50 dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#E2E8F0]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>
              <button
                type="submit"
                disabled={savingMarks}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:opacity-95 disabled:opacity-60"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {savingMarks
                  ? "Saving..."
                  : existingSession
                    ? "Update Attendance"
                    : "Save Attendance"}
              </button>
            </div>
          )}
        </div>
      </div>
    </form>
  );
}
