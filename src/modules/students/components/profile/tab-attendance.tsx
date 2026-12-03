"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowUpRight,
  BookOpen,
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Plus,
  UserCheck,
} from "lucide-react";
import { buildSchoolRoute } from "@/modules/school/utils/shell-props";
import type {
  StudentDossier360Data,
  UnifiedAttendanceStatus,
} from "@/modules/students/dossier-types";
import {
  STUDENT_CARD_SURFACE,
  StudentDonutChart,
  StudentEnrolmentTrendChart,
} from "@/modules/students/components/student-charts-and-cards";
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

const STATUS_BADGE_CLASS: Record<UnifiedAttendanceStatus, string> = {
  PRESENT:
    "bg-emerald-100 text-emerald-800 border border-emerald-200/80 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800/60",
  ABSENT:
    "bg-rose-100 text-rose-800 border border-rose-200/80 dark:bg-rose-950/70 dark:text-rose-300 dark:border-rose-800/60",
  LATE:
    "bg-amber-100 text-amber-800 border border-amber-200/80 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-800/60",
  HALF_DAY:
    "bg-sky-100 text-sky-800 border border-sky-200/80 dark:bg-sky-950/70 dark:text-sky-300 dark:border-sky-800/60",
  EXCUSED:
    "bg-teal-100 text-teal-800 border border-teal-200/80 dark:bg-teal-950/70 dark:text-teal-300 dark:border-teal-800/60",
  LEAVE:
    "bg-violet-100 text-violet-800 border border-violet-200/80 dark:bg-violet-950/70 dark:text-violet-300 dark:border-violet-800/60",
  HOLIDAY:
    "bg-slate-100 text-slate-700 border border-slate-200/80 dark:bg-[#1E2346] dark:text-[#C8CFF2] dark:border-[#334155]",
};

const CALENDAR_DAY_CLASS: Record<UnifiedAttendanceStatus, string> = {
  PRESENT:
    "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300",
  ABSENT: "bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300",
  LATE: "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300",
  HALF_DAY: "bg-sky-100 text-sky-800 dark:bg-sky-950/70 dark:text-sky-300",
  EXCUSED: "bg-teal-100 text-teal-800 dark:bg-teal-950/70 dark:text-teal-300",
  LEAVE: "bg-violet-100 text-violet-800 dark:bg-violet-950/70 dark:text-violet-300",
  HOLIDAY: "bg-slate-100 text-slate-700 dark:bg-[#1E2346] dark:text-[#C8CFF2]",
};

function formatStatusLabel(status: UnifiedAttendanceStatus | string): string {
  return STATUS_OPTIONS.find((item) => item.value === status)?.label ?? status;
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
  const assignedClassTeacher =
    dossier.classTeacherName || dossier.extendedProfile.classTeacher || null;
  const classRegisterHref = schoolSlug
    ? buildSchoolRoute(
        schoolSlug,
        `attendance?className=${encodeURIComponent(s.currentGrade)}&sectionName=${encodeURIComponent(s.currentSection)}`,
      )
    : null;

  const [monthCursor, setMonthCursor] = useState(() => {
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
  const [search, setSearch] = useState("");

  const present = dossier.attendanceRecords.filter((r) => r.status === "PRESENT").length;
  const late = dossier.attendanceRecords.filter((r) => r.status === "LATE").length;
  const halfDay = dossier.attendanceRecords.filter((r) => r.status === "HALF_DAY").length;
  const absent = dossier.attendanceRecords.filter((r) => r.status === "ABSENT").length;
  const leave = dossier.attendanceRecords.filter((r) => r.status === "LEAVE").length;
  const excused = dossier.attendanceRecords.filter((r) => r.status === "EXCUSED").length;
  const workingDays = dossier.attendanceRecords.filter((r) => r.status !== "HOLIDAY").length;
  const attendedUnits = present + late + halfDay * 0.5;
  const pct =
    workingDays > 0 ? Math.round((attendedUnits / workingDays) * 1000) / 10 : 0;

  const [yearNum, monthNum] = monthCursor.split("-").map(Number);
  const daysInMonth = new Date(yearNum!, monthNum!, 0).getDate();
  const firstWeekday = new Date(yearNum!, monthNum! - 1, 1).getDay();

  const statusByDate = useMemo(() => {
    const map = new Map<string, UnifiedAttendanceStatus>();
    for (const r of dossier.attendanceRecords) {
      map.set(r.attendanceDate, r.status);
    }
    return map;
  }, [dossier.attendanceRecords]);

  const isEditingExistingDay = statusByDate.has(attDate);

  const monthlyRollup = useMemo(() => {
    const map = new Map<
      string,
      { working: number; attended: number; absent: number; leave: number }
    >();
    for (const r of dossier.attendanceRecords) {
      const m = r.attendanceDate.slice(0, 7);
      const cur = map.get(m) || { working: 0, attended: 0, absent: 0, leave: 0 };
      if (r.status !== "HOLIDAY") cur.working += 1;
      if (r.status === "PRESENT" || r.status === "LATE") cur.attended += 1;
      if (r.status === "HALF_DAY") cur.attended += 0.5;
      if (r.status === "ABSENT") cur.absent += 1;
      if (r.status === "LEAVE" || r.status === "EXCUSED") cur.leave += 1;
      map.set(m, cur);
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [dossier.attendanceRecords]);

  const filteredLogs = dossier.attendanceRecords.filter(
    (r) =>
      !search.trim() ||
      r.attendanceDate.includes(search.trim()) ||
      r.status.toLowerCase().includes(search.trim().toLowerCase()) ||
      (r.remarks ?? "").toLowerCase().includes(search.trim().toLowerCase()) ||
      r.markedByName.toLowerCase().includes(search.trim().toLowerCase()),
  );

  const sessionEntries = dossier.sessionAttendanceEntries ?? [];

  const shiftMonth = (delta: number) => {
    const d = new Date(yearNum!, monthNum! - 1 + delta, 1);
    setMonthCursor(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  };

  const handleOpenEditDate = (
    date: string,
    status: UnifiedAttendanceStatus,
    remarks: string | null,
  ) => {
    setAttDate(date);
    setAttStatus(status);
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
      setFormError(
        err instanceof Error ? err.message : "Failed to save attendance record.",
      );
    } finally {
      setSaving(false);
    }
  };

  const donutTotal = present + late + halfDay + absent + leave + excused;
  const reasonError = Boolean(
    formError && formError.toLowerCase().includes("reason"),
  );

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className={`${STUDENT_CARD_SURFACE} p-4 sm:p-5 space-y-3`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
              <CalendarCheck className="h-4 w-4 text-[#7A38E5] dark:text-[#C4B5FD]" />
              <span>Attendance Overview</span>
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              {classRegisterHref && (
                <Link
                  href={classRegisterHref}
                  className="inline-flex items-center gap-1 rounded-xl border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-bold text-[#0F172A] transition hover:border-[#7A38E5] hover:text-[#7A38E5] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC] dark:hover:border-[#1FA2FF] dark:hover:text-[#C4B5FD]"
                >
                  <span>Open Class Register</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              )}
              {canMark && (
                <button
                  type="button"
                  aria-expanded={marking}
                  aria-controls="student-att-mark-form"
                  onClick={() => {
                    setFormError(null);
                    setMarking((v) => !v);
                  }}
                  className="inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-3 py-1.5 text-xs font-bold text-white shadow-xs transition hover:opacity-95 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Mark Attendance</span>
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#D8DEFA]/80 bg-[#F6F2FF]/90 px-3 py-2 text-xs dark:border-[#334155] dark:bg-[#0B1222]/90">
            <div className="flex items-center gap-2 text-[#0F172A] dark:text-[#F8FAFC]">
              <UserCheck
                className="h-4 w-4 shrink-0 text-[#7A38E5] dark:text-[#C4B5FD]"
                aria-hidden="true"
              />
              <span>
                <span className="font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  Class Teacher:{" "}
                </span>
                <strong className="font-black">
                  {assignedClassTeacher || "Unassigned"}
                </strong>
              </span>
            </div>
            <span className="rounded-lg bg-[#F6F2FF] px-2 py-0.5 text-[11px] font-bold text-[#4666E5] dark:bg-[#221A44] dark:text-[#D8C8FE]">
              {s.currentGrade} • Section {s.currentSection}
            </span>
          </div>

          {marking && (
            <form
              id="student-att-mark-form"
              aria-labelledby="student-att-form-title"
              onSubmit={handleMarkSubmit}
              className="space-y-3 rounded-2xl border border-[#E2E8F0] bg-[#F6F2FF] p-3.5 dark:border-[#334155] dark:bg-[#0B1222]"
            >
              <div className="flex items-center justify-between gap-2">
                <h4
                  id="student-att-form-title"
                  className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]"
                >
                  {isEditingExistingDay
                    ? "Update Marked Attendance (Synced to Class Register)"
                    : "Mark Daily Attendance (Synced to Class Register)"}
                </h4>
                <button
                  type="button"
                  onClick={() => {
                    setMarking(false);
                    setFormError(null);
                  }}
                  className="text-[11px] font-bold text-[#64748B] hover:text-[#0F172A] cursor-pointer dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]"
                >
                  Cancel
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="space-y-1">
                  <label
                    htmlFor="student-att-date"
                    className="block text-[11px] font-bold text-[#475569] dark:text-[#C8CFF2]"
                  >
                    Date <span aria-hidden="true">*</span>
                  </label>
                  <input
                    id="student-att-date"
                    name="attendanceDate"
                    type="date"
                    value={attDate}
                    onChange={(e) => {
                      setAttDate(e.target.value);
                      setFormError(null);
                    }}
                    required
                    className="w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#0F172A] focus-visible:outline-2 focus-visible:outline-[#7A38E5] dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#F8FAFC]"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="student-att-status"
                    className="block text-[11px] font-bold text-[#475569] dark:text-[#C8CFF2]"
                  >
                    Status <span aria-hidden="true">*</span>
                  </label>
                  <select
                    id="student-att-status"
                    name="status"
                    value={attStatus}
                    onChange={(e) => {
                      setAttStatus(e.target.value as UnifiedAttendanceStatus);
                      setFormError(null);
                    }}
                    className="w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#0F172A] focus-visible:outline-2 focus-visible:outline-[#7A38E5] dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#F8FAFC]"
                  >
                    {STATUS_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="student-att-remarks"
                    className="block text-[11px] font-bold text-[#475569] dark:text-[#C8CFF2]"
                  >
                    Remarks
                  </label>
                  <input
                    id="student-att-remarks"
                    name="remarks"
                    type="text"
                    value={attRemarks}
                    onChange={(e) => setAttRemarks(e.target.value)}
                    placeholder="Optional note..."
                    className="w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#0F172A] placeholder:text-[#64748B] focus-visible:outline-2 focus-visible:outline-[#7A38E5] dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#F8FAFC] dark:placeholder:text-[#94A3B8]"
                  />
                </div>
              </div>

              {isEditingExistingDay && (
                <div className="space-y-1">
                  <label
                    htmlFor="student-att-correction-reason"
                    className="block text-[11px] font-bold text-[#475569] dark:text-[#C8CFF2]"
                  >
                    Correction Reason
                  </label>
                  <input
                    id="student-att-correction-reason"
                    name="correctionReason"
                    type="text"
                    value={correctionReason}
                    onChange={(e) => {
                      setCorrectionReason(e.target.value);
                      if (formError) setFormError(null);
                    }}
                    aria-invalid={reasonError ? "true" : undefined}
                    aria-describedby="student-att-correction-hint"
                    placeholder="Reason for updating existing attendance status..."
                    className="w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#0F172A] placeholder:text-[#64748B] focus-visible:outline-2 focus-visible:outline-[#7A38E5] dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#F8FAFC] dark:placeholder:text-[#94A3B8]"
                  />
                  <p
                    id="student-att-correction-hint"
                    className="text-[10px] text-[#64748B] dark:text-[#94A3B8]"
                  >
                    Logged in the school audit trail when revising an already-recorded day.
                  </p>
                </div>
              )}

              {formError && (
                <div
                  role="alert"
                  aria-live="polite"
                  className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-300"
                >
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-3.5 py-1.5 text-xs font-bold text-white shadow-xs transition hover:opacity-95 disabled:opacity-60 cursor-pointer"
                >
                  {saving ? "Saving..." : isEditingExistingDay ? "Update Attendance" : "Save"}
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
            {[
              [
                "Attendance",
                `${pct}%`,
                "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300",
              ],
              [
                "Present",
                String(present),
                "bg-[#F6F2FF] text-[#4666E5] dark:bg-[#221A44] dark:text-[#D8C8FE]",
              ],
              [
                "Absent",
                String(absent),
                "bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300",
              ],
              [
                "Leave",
                String(leave + excused),
                "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300",
              ],
            ].map(([label, val, cls]) => (
              <div key={String(label)} className={`rounded-2xl p-3 ${cls}`}>
                <p className="text-xl font-black">{val}</p>
                <p className="text-[11px] font-bold">{label}</p>
              </div>
            ))}
          </div>

          {(late > 0 || halfDay > 0 || excused > 0) && (
            <div className="flex flex-wrap gap-2 text-[11px] font-bold">
              {late > 0 && (
                <span className={`rounded-full px-2.5 py-0.5 ${STATUS_BADGE_CLASS.LATE}`}>
                  Late: {late}
                </span>
              )}
              {halfDay > 0 && (
                <span className={`rounded-full px-2.5 py-0.5 ${STATUS_BADGE_CLASS.HALF_DAY}`}>
                  Half Day: {halfDay}
                </span>
              )}
              {excused > 0 && (
                <span className={`rounded-full px-2.5 py-0.5 ${STATUS_BADGE_CLASS.EXCUSED}`}>
                  Excused: {excused}
                </span>
              )}
            </div>
          )}
        </div>

        <StudentEnrolmentTrendChart
          points={monthlyRollup.map(([m, v]) => ({
            label: m,
            count: v.working > 0 ? Math.round((v.attended / v.working) * 100) : 0,
          }))}
          granularityLabel="Attendance % by Month"
        />
      </div>

      {/* Calendar + Donut */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className={`${STUDENT_CARD_SURFACE} p-4 sm:p-5 space-y-3`}>
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
              Attendance Calendar
            </h3>
            <div className="flex items-center gap-1.5 text-xs font-bold">
              <button
                type="button"
                aria-label="Previous month"
                onClick={() => shiftMonth(-1)}
                className="rounded border border-[#CBD5E1] p-1 text-[#0F172A] cursor-pointer dark:border-[#334155] dark:text-[#F8FAFC]"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <span className="min-w-20 text-center text-[#0F172A] dark:text-[#F8FAFC]">
                {monthCursor}
              </span>
              <button
                type="button"
                aria-label="Next month"
                onClick={() => shiftMonth(1)}
                className="rounded border border-[#CBD5E1] p-1 text-[#0F172A] cursor-pointer dark:border-[#334155] dark:text-[#F8FAFC]"
              >
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[11px]">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
              <div key={d} className="font-bold text-[#64748B] dark:text-[#94A3B8] py-1">
                {d}
              </div>
            ))}
            {Array.from({ length: firstWeekday }).map((_, i) => (
              <div key={`pad-${i}`} />
            ))}
            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const day = idx + 1;
              const iso = `${monthCursor}-${String(day).padStart(2, "0")}`;
              const st = statusByDate.get(iso);
              const badgeCls = st
                ? CALENDAR_DAY_CLASS[st]
                : "bg-[#F6F2FF] text-[#0F172A] dark:bg-[#0B1222] dark:text-[#E2E8F0]";
              return (
                <div
                  key={iso}
                  title={`${iso}: ${st ? formatStatusLabel(st) : "Not recorded"}`}
                  className={`rounded-lg py-1.5 font-bold ${badgeCls}`}
                >
                  {day}
                </div>
              );
            })}
          </div>
        </div>

        <StudentDonutChart
          title="Attendance Summary"
          centerTotal={pct}
          centerLabel="% Att."
          slices={[
            {
              label: "Present",
              count: present,
              percentage: donutTotal ? Math.round((present / donutTotal) * 100) : 0,
              color: "#22C55E",
            },
            {
              label: "Late / Half Day",
              count: late + halfDay,
              percentage: donutTotal
                ? Math.round(((late + halfDay) / donutTotal) * 100)
                : 0,
              color: "#F59E0B",
            },
            {
              label: "Absent",
              count: absent,
              percentage: donutTotal ? Math.round((absent / donutTotal) * 100) : 0,
              color: "#EF4444",
            },
            {
              label: "Leave / Excused",
              count: leave + excused,
              percentage: donutTotal
                ? Math.round(((leave + excused) / donutTotal) * 100)
                : 0,
              color: "#1FA2FF",
            },
          ]}
        />
      </div>

      {/* Attendance Details Log */}
      <div className={`${STUDENT_CARD_SURFACE} p-4 sm:p-5 space-y-3`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3
            id="student-att-details-heading"
            className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]"
          >
            Attendance Details
          </h3>
          <div role="search">
            <label htmlFor="student-att-search" className="sr-only">
              Search attendance logs by date, status, or remarks
            </label>
            <input
              id="student-att-search"
              name="attendanceSearch"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by date or status..."
              className="rounded-xl border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs text-[#0F172A] placeholder:text-[#64748B] focus-visible:outline-2 focus-visible:outline-[#7A38E5] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC] dark:placeholder:text-[#94A3B8]"
            />
          </div>
        </div>

        <div
          tabIndex={0}
          role="region"
          aria-labelledby="student-att-details-heading"
          className="overflow-x-auto max-h-96 rounded-xl"
        >
          <table className="min-w-full border-separate border-spacing-0 text-left text-xs">
            <thead className="sticky top-0 z-10 bg-white/95 backdrop-blur-sm dark:bg-[#0F172A]/95">
              <tr className="border-b border-[#F7F9FC] text-[10px] font-extrabold uppercase text-[#64748B] dark:border-[#1E293B] dark:text-[#94A3B8]">
                <th scope="col" className="py-2 pr-3">Date</th>
                <th scope="col" className="py-2 pr-3">Status</th>
                <th scope="col" className="py-2 pr-3">Source</th>
                <th scope="col" className="py-2 pr-3">Remarks</th>
                <th scope="col" className="py-2 pr-3">Marked By</th>
                {canMark && <th scope="col" className="py-2 text-right">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F3FB] dark:divide-[#1E293B]">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td
                    colSpan={canMark ? 6 : 5}
                    className="py-6 text-center text-[#64748B] dark:text-[#94A3B8]"
                  >
                    No attendance logs recorded yet.
                  </td>
                </tr>
              ) : (
                filteredLogs.slice(0, 30).map((r) => (
                  <tr key={r.id}>
                    <th
                      scope="row"
                      className="py-2 pr-3 font-mono font-bold text-[#0F172A] dark:text-[#F8FAFC]"
                    >
                      {r.attendanceDate}
                    </th>
                    <td className="py-2 pr-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold ${STATUS_BADGE_CLASS[r.status] ?? STATUS_BADGE_CLASS.PRESENT}`}
                      >
                        {formatStatusLabel(r.status)}
                      </span>
                    </td>
                    <td className="py-2 pr-3 text-[#475569] dark:text-[#C8CFF2]">
                      {r.sourceMode === "EVERY_CLASS"
                        ? "Period Session"
                        : r.sessionId || r.sourceMode === "DAILY_START"
                          ? "Class Register"
                          : "Student Profile"}
                    </td>
                    <td className="py-2 pr-3 text-[#0F172A] dark:text-[#E2E8F0]">
                      {r.remarks || "—"}
                    </td>
                    <td className="py-2 pr-3 text-[#64748B] dark:text-[#94A3B8]">
                      {r.markedByName}
                    </td>
                    {canMark && (
                      <td className="py-2 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            handleOpenEditDate(r.attendanceDate, r.status, r.remarks)
                          }
                          aria-label={`Edit attendance for ${r.attendanceDate}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#CBD5E1] px-2 py-1 text-[11px] font-bold text-[#0F172A] hover:border-[#7A38E5] hover:text-[#7A38E5] cursor-pointer dark:border-[#334155] dark:text-[#F8FAFC] dark:hover:border-[#1FA2FF] dark:hover:text-[#C4B5FD]"
                        >
                          <Edit3 className="h-3 w-3" aria-hidden="true" />
                          <span>Edit</span>
                        </button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Linked Class & Period Attendance Sessions */}
      <div className={`${STUDENT_CARD_SURFACE} p-4 sm:p-5 space-y-3`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3
            id="student-period-att-heading"
            className="flex items-center gap-2 text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]"
          >
            <BookOpen className="h-4 w-4 text-[#7A38E5] dark:text-[#C4B5FD]" aria-hidden="true" />
            <span>Class &amp; Period Attendance Sessions</span>
          </h3>
          <span className="rounded-full bg-[#F6F2FF] px-2.5 py-0.5 text-[11px] font-bold text-[#4666E5] dark:bg-[#221A44] dark:text-[#D8C8FE]">
            {sessionEntries.length} session{sessionEntries.length === 1 ? "" : "s"}
          </span>
        </div>

        <div
          tabIndex={0}
          role="region"
          aria-labelledby="student-period-att-heading"
          className="overflow-x-auto max-h-80 rounded-xl"
        >
          <table className="min-w-full border-separate border-spacing-0 text-left text-xs">
            <thead className="sticky top-0 z-10 bg-white/95 backdrop-blur-sm dark:bg-[#0F172A]/95">
              <tr className="border-b border-[#F7F9FC] text-[10px] font-extrabold uppercase text-[#64748B] dark:border-[#1E293B] dark:text-[#94A3B8]">
                <th scope="col" className="py-2 pr-3">Date</th>
                <th scope="col" className="py-2 pr-3">Mode</th>
                <th scope="col" className="py-2 pr-3">Period / Subject</th>
                <th scope="col" className="py-2 pr-3">Class &amp; Teacher</th>
                <th scope="col" className="py-2 pr-3">Status</th>
                <th scope="col" className="py-2">Remarks</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F3FB] dark:divide-[#1E293B]">
              {sessionEntries.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="py-6 text-center text-[#64748B] dark:text-[#94A3B8]"
                  >
                    No class-register or period sessions synced yet. Attendance marked in Class Attendance or Student Profile links here automatically.
                  </td>
                </tr>
              ) : (
                sessionEntries.slice(0, 30).map((entry) => (
                  <tr key={entry.id}>
                    <th
                      scope="row"
                      className="py-2 pr-3 font-mono font-bold text-[#0F172A] dark:text-[#F8FAFC]"
                    >
                      {entry.attendanceDate}
                    </th>
                    <td className="py-2 pr-3 text-[#475569] dark:text-[#C8CFF2]">
                      {entry.mode === "EVERY_CLASS" ? "Every Class" : "Daily"}
                    </td>
                    <td className="py-2 pr-3 font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                      {entry.periodLabel
                        ? `${entry.periodLabel}${entry.subjectName ? ` • ${entry.subjectName}` : ""}`
                        : entry.subjectName || "Homeroom"}
                    </td>
                    <td className="py-2 pr-3 text-[#475569] dark:text-[#C8CFF2]">
                      {entry.className} - {entry.sectionName}
                      {entry.teacherName || entry.markedByName
                        ? ` (${entry.teacherName || entry.markedByName})`
                        : ""}
                    </td>
                    <td className="py-2 pr-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold ${STATUS_BADGE_CLASS[entry.status] ?? STATUS_BADGE_CLASS.PRESENT}`}
                      >
                        {formatStatusLabel(entry.status)}
                      </span>
                    </td>
                    <td className="py-2 text-[#64748B] dark:text-[#94A3B8]">
                      {entry.remarks || "—"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <SharedProfileRemarksCard
        title="Attendance Remarks"
        tabScope="ATTENDANCE"
        remarks={dossier.notesRemarks}
        canEdit={canMark}
        onMutate={onMutate}
      />
    </div>
  );
}
