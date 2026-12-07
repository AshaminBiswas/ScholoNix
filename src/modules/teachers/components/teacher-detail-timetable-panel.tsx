"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Edit3,
  Layers,
  Printer,
  Share2,
  ShieldAlert,
  X,
} from "lucide-react";
import { buildSchoolRoute } from "@/modules/school/utils/shell-props";
import type { TeacherRecord, TeacherTimetableSlotSummary } from "../types";

export interface TeacherDetailTimetablePanelProps {
  schoolSlug: string;
  teacher: TeacherRecord;
  availableClasses: string[];
  availableSections: string[];
  availableSubjects: string[];
  canEdit: boolean;
  onSlotsUpdated: (slots: TeacherTimetableSlotSummary[]) => void;
  onNotify: (tone: "success" | "error", text: string) => void;
}

const DAYS: ReadonlyArray<{ key: "MON" | "TUE" | "WED" | "THU" | "FRI" | "SAT"; label: string }> = [
  { key: "MON", label: "Monday" },
  { key: "TUE", label: "Tuesday" },
  { key: "WED", label: "Wednesday" },
  { key: "THU", label: "Thursday" },
  { key: "FRI", label: "Friday" },
  { key: "SAT", label: "Saturday" },
];

const PERIOD_ROWS: ReadonlyArray<{
  p: string;
  periodNumber: number;
  time: string;
  startTime: string;
  endTime: string;
  isBreak?: boolean;
}> = [
  { p: "P1", periodNumber: 1, time: "08:00 - 08:45", startTime: "08:00", endTime: "08:45" },
  { p: "P2", periodNumber: 2, time: "08:45 - 09:30", startTime: "08:45", endTime: "09:30" },
  { p: "P3", periodNumber: 3, time: "09:30 - 10:15", startTime: "09:30", endTime: "10:15" },
  { p: "BR", periodNumber: 0, time: "10:15 - 10:30", startTime: "10:15", endTime: "10:30", isBreak: true },
  { p: "P4", periodNumber: 4, time: "10:30 - 11:15", startTime: "10:30", endTime: "11:15" },
  { p: "P5", periodNumber: 5, time: "11:15 - 12:00", startTime: "11:15", endTime: "12:00" },
  { p: "P6", periodNumber: 6, time: "12:00 - 12:45", startTime: "12:00", endTime: "12:45" },
];

const ACADEMIC_YEARS = ["2025 - 2026", "2026 - 2027", "2024 - 2025"];
const DEFAULT_CLASSES = ["Class VI", "Class VII", "Class VIII", "Class IX", "Class X"];
const DEFAULT_SECTIONS = ["A", "B", "C"];
const DEFAULT_SUBJECTS = ["Mathematics", "Science", "English", "Social Science", "Computer"];

function slotColorCls(subject: string): string {
  const s = subject.toLowerCase();
  if (s.includes("adv")) {
    return "bg-sky-50 border-sky-200 text-sky-900 dark:bg-sky-950/45 dark:border-sky-800/60 dark:text-sky-200";
  }
  if (s.includes("math")) {
    return "bg-[#F3EEFF] border-[#DCD0FF] text-[#4C1D95] dark:bg-[#231942] dark:border-[#4C3D8F] dark:text-[#DDD6FE]";
  }
  if (s.includes("science")) {
    return "bg-emerald-50 border-emerald-200 text-emerald-900 dark:bg-emerald-950/45 dark:border-emerald-800/60 dark:text-emerald-200";
  }
  return "bg-amber-50 border-amber-200 text-amber-900 dark:bg-amber-950/45 dark:border-amber-800/60 dark:text-amber-200";
}

export function TeacherDetailTimetablePanel({
  schoolSlug,
  teacher,
  availableClasses,
  availableSections,
  availableSubjects,
  canEdit,
  onSlotsUpdated,
  onNotify,
}: TeacherDetailTimetablePanelProps) {
  const classOptions = availableClasses.length > 0 ? availableClasses : DEFAULT_CLASSES;
  const sectionOptions = availableSections.length > 0 ? availableSections : DEFAULT_SECTIONS;
  const subjectOptions = availableSubjects.length > 0 ? availableSubjects : DEFAULT_SUBJECTS;

  const [academicYear, setAcademicYear] = useState(ACADEMIC_YEARS[0]!);
  const [viewLabel, setViewLabel] = useState<"Teacher Timetable" | "Compact View">(
    "Teacher Timetable",
  );
  const [editMode, setEditMode] = useState(false);

  const slots = useMemo(() => teacher.timetableSlots ?? [], [teacher.timetableSlots]);

  const slotMap = useMemo(() => {
    const map = new Map<string, TeacherTimetableSlotSummary>();
    for (const s of slots) {
      map.set(`${s.dayOfWeek}__${s.periodNumber}`, s);
    }
    return map;
  }, [slots]);

  const subjectBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    if (slots.length > 0) {
      for (const s of slots) {
        map.set(s.subjectName, (map.get(s.subjectName) ?? 0) + 1);
      }
    } else {
      for (const a of teacher.allocations ?? []) {
        const subj = a.subjectName || "General";
        map.set(subj, (map.get(subj) ?? 0) + (a.weeklyPeriods || 0));
      }
    }
    return Array.from(map.entries()).map(([subject, periods]) => ({ subject, periods }));
  }, [slots, teacher.allocations]);

  const totalPeriods =
    slots.length > 0
      ? slots.length
      : subjectBreakdown.reduce((sum, x) => sum + x.periods, 0) || teacher.weeklyLoadPeriods;

  const uniqueClassesCount = useMemo(() => {
    if (slots.length > 0) {
      return new Set(slots.map((s) => `${s.className}-${s.sectionName}`)).size;
    }
    return new Set((teacher.allocations ?? []).map((a) => `${a.className}-${a.sectionName}`)).size;
  }, [slots, teacher.allocations]);

  // Slot editor modal
  const [editingCell, setEditingCell] = useState<{
    dayOfWeek: "MON" | "TUE" | "WED" | "THU" | "FRI" | "SAT";
    periodNumber: number;
    startTime: string;
    endTime: string;
    existing?: TeacherTimetableSlotSummary;
  } | null>(null);
  const [cellClass, setCellClass] = useState(classOptions[0] ?? "Class VI");
  const [cellSection, setCellSection] = useState(sectionOptions[0] ?? "A");
  const [cellSubject, setCellSubject] = useState(
    teacher.subjects[0] ?? subjectOptions[0] ?? "Mathematics",
  );
  const [cellRoom, setCellRoom] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSaveSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCell || !canEdit) return;
    setSaving(true);
    try {
      const res = await fetch("/api/school/academics", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "UPSERT_TIMETABLE_SLOT",
          id: editingCell.existing?.id,
          academicYear,
          className: cellClass,
          sectionName: cellSection,
          dayOfWeek: editingCell.dayOfWeek,
          periodNumber: editingCell.periodNumber,
          startTime: editingCell.startTime,
          endTime: editingCell.endTime,
          subjectName: cellSubject,
          subjectCode: cellSubject.slice(0, 4).toUpperCase(),
          teacherName: teacher.fullName,
          roomNumber: cellRoom || null,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        onNotify("error", json?.error?.message || "Failed to save slot.");
        return;
      }
      const allSlots = (json?.snapshot?.timetableSlots ?? []) as Array<
        TeacherTimetableSlotSummary & { teacherName?: string | null }
      >;
      const teacherNameLower = teacher.fullName.trim().toLowerCase();
      const filtered = allSlots.filter(
        (s) => (s.teacherName ?? "").trim().toLowerCase() === teacherNameLower,
      );
      onSlotsUpdated(filtered);
      setEditingCell(null);
      onNotify("success", "Timetable slot updated.");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSlot = async (slotId: string) => {
    if (!canEdit) return;
    setSaving(true);
    try {
      const res = await fetch("/api/school/academics", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "DELETE_TIMETABLE_SLOT", slotId }),
      });
      if (res.ok) {
        onSlotsUpdated(slots.filter((s) => s.id !== slotId));
        setEditingCell(null);
        onNotify("success", "Timetable slot removed.");
      }
    } finally {
      setSaving(false);
    }
  };

  const handleExportCsv = () => {
    const header = ["Day", "Period", "Time", "Class", "Section", "Subject", "Room"];
    const lines = [
      header.join(","),
      ...slots.map((s) =>
        [
          `"${s.dayOfWeek}"`,
          s.periodNumber,
          `"${s.startTime}-${s.endTime}"`,
          `"${s.className}"`,
          `"${s.sectionName}"`,
          `"${s.subjectName}"`,
          `"${s.roomNumber || ""}"`,
        ].join(","),
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${teacher.employeeCode}-timetable.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
            <Calendar className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
              Timetable
            </h2>
            <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
              Teacher&apos;s weekly timetable, period-wise class, subject and room details.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!canEdit && (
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
            {ACADEMIC_YEARS.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
          <select
            aria-label="Timetable View"
            value={viewLabel}
            onChange={(e) =>
              setViewLabel(e.target.value as "Teacher Timetable" | "Compact View")
            }
            className="rounded-xl border border-[#DCE1F2] bg-white px-3 py-1.5 text-xs font-bold dark:border-[#334155] dark:bg-[#0F172A]"
          >
            <option value="Teacher Timetable">Teacher Timetable</option>
            <option value="Compact View">Compact View</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Left 3 Columns: Timetable Summary + Subjects & Periods */}
        <div className="xl:col-span-3 space-y-4">
          <div className="rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A] space-y-3">
            <div className="flex items-center gap-2 pb-2.5 border-b border-[#F1F5F9] dark:border-[#1E293B]">
              <Clock className="h-4 w-4 text-[#7A38E5]" aria-hidden="true" />
              <h3 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                Timetable Summary
              </h3>
            </div>
            <dl className="space-y-2.5 text-xs">
              <div className="flex justify-between">
                <dt className="text-[#64748B] dark:text-[#94A3B8]">Assigned Classes</dt>
                <dd className="font-black text-[#0F172A] dark:text-[#F8FAFC]">
                  {uniqueClassesCount}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#64748B] dark:text-[#94A3B8]">Assigned Subjects</dt>
                <dd className="font-black text-[#0F172A] dark:text-[#F8FAFC]">
                  {subjectBreakdown.length}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#64748B] dark:text-[#94A3B8]">Total Periods / Week</dt>
                <dd className="font-black text-[#0F172A] dark:text-[#F8FAFC]">
                  {totalPeriods}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#64748B] dark:text-[#94A3B8]">Teaching Hours / Week</dt>
                <dd className="font-black text-[#0F172A] dark:text-[#F8FAFC]">
                  {(totalPeriods * 0.75).toFixed(1)} Hrs
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#64748B] dark:text-[#94A3B8]">Working Days</dt>
                <dd className="font-black text-[#0F172A] dark:text-[#F8FAFC]">
                  6 (Mon - Sat)
                </dd>
              </div>
            </dl>
          </div>

          <div className="rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
            <div className="flex items-center gap-2 pb-2.5 border-b border-[#F1F5F9] dark:border-[#1E293B]">
              <BookOpen className="h-4 w-4 text-[#7A38E5]" aria-hidden="true" />
              <h3 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                Subjects &amp; Periods
              </h3>
            </div>
            <table className="w-full text-left text-[11px] mt-2">
              <thead>
                <tr className="border-b border-[#F1F5F9] text-[#64748B] dark:border-[#1E293B]">
                  <th className="py-1.5">Subject</th>
                  <th className="py-1.5 text-right">Periods / Week</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                {subjectBreakdown.map((item) => (
                  <tr key={item.subject}>
                    <td className="py-2 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      {item.subject}
                    </td>
                    <td className="py-2 text-right font-bold">{item.periods}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-[#E2E8F0] font-black dark:border-[#334155]">
                  <td className="py-2">Total</td>
                  <td className="py-2 text-right">{totalPeriods}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>

        {/* Right 9 Columns: Weekly Timetable */}
        <div className="xl:col-span-9 rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#F1F5F9] dark:border-[#1E293B]">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-[#7A38E5]" aria-hidden="true" />
              <h3 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                Weekly Timetable
              </h3>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <span className="inline-flex items-center gap-1 rounded-xl border border-[#DCE1F2] px-2.5 py-1 font-bold dark:border-[#334155]">
                <ChevronLeft className="h-3 w-3" />
                This Week
                <ChevronRight className="h-3 w-3" />
              </span>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1 rounded-xl border border-[#DCE1F2] px-2.5 py-1 font-bold dark:border-[#334155] cursor-pointer"
              >
                <Printer className="h-3 w-3 text-[#4666E5]" />
                Print
              </button>
            </div>
          </div>

          <div className="overflow-x-auto mt-3">
            <table className="w-full border-collapse text-center text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-[11px] font-bold text-[#475569] dark:border-[#1E293B] dark:text-[#94A3B8]">
                  <th className="py-2 px-2 text-left">Period</th>
                  <th className="py-2 px-2 text-left">Time</th>
                  {DAYS.map((d) => (
                    <th key={d.key} className="py-2 px-1.5 min-w-[105px]">
                      {d.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                {PERIOD_ROWS.map((row) =>
                  row.isBreak ? (
                    <tr key="short-break">
                      <td className="py-2 px-2 text-left font-bold text-[11px]">Break</td>
                      <td className="py-2 px-2 text-left text-[11px] text-[#64748B]">
                        {row.time}
                      </td>
                      <td colSpan={6} className="py-1.5 px-1">
                        <div className="rounded-xl bg-[#EFE6FF] py-2 text-xs font-extrabold text-[#572EE6] dark:bg-[#231942] dark:text-[#C4B5FD]">
                          Short Break ({row.time})
                        </div>
                      </td>
                    </tr>
                  ) : (
                    <tr key={row.p}>
                      <td className="py-2 px-2 text-left font-bold text-[11px]">{row.p}</td>
                      <td className="py-2 px-2 text-left text-[11px] text-[#64748B]">
                        {row.time}
                      </td>
                      {DAYS.map((d) => {
                        const slot = slotMap.get(`${d.key}__${row.periodNumber}`);
                        return (
                          <td key={`${d.key}-${row.p}`} className="p-1">
                            <button
                              type="button"
                              disabled={!canEdit && !slot}
                              onClick={() => {
                                if (!canEdit) return;
                                setCellClass(slot?.className ?? classOptions[0] ?? "Class VI");
                                setCellSection(slot?.sectionName ?? sectionOptions[0] ?? "A");
                                setCellSubject(
                                  slot?.subjectName ??
                                    teacher.subjects[0] ??
                                    subjectOptions[0] ??
                                    "Mathematics",
                                );
                                setCellRoom(slot?.roomNumber ?? "");
                                setEditingCell({
                                  dayOfWeek: d.key,
                                  periodNumber: row.periodNumber,
                                  startTime: row.startTime,
                                  endTime: row.endTime,
                                  existing: slot,
                                });
                              }}
                              className={`w-full rounded-xl border p-2 text-center transition ${
                                slot
                                  ? `${slotColorCls(slot.subjectName)} ${canEdit ? "hover:ring-2 hover:ring-[#7A38E5] cursor-pointer" : ""}`
                                  : `border-dashed border-[#E2E8F0] bg-[#FAF9FE]/60 text-[#94A3B8] dark:border-[#334155] dark:bg-[#0B1221] ${
                                      canEdit ? "hover:border-[#7A38E5] cursor-pointer" : ""
                                    }`
                              }`}
                            >
                              {slot ? (
                                <div>
                                  <p className="text-[11px] font-extrabold">
                                    {slot.className} – {slot.sectionName}
                                  </p>
                                  <p className="text-[10px] opacity-85 truncate">
                                    ({slot.subjectName})
                                  </p>
                                </div>
                              ) : (
                                <span className="text-[10px] py-1 block">
                                  {editMode ? "+ Assign" : "—"}
                                </span>
                              )}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ),
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Bottom Strip: Timetable Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
            <Layers className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h3 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
              Timetable Actions
            </h3>
            <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
              Manage, update or share timetable.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          {canEdit && (
            <button
              type="button"
              onClick={() => setEditMode((p) => !p)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] px-3 py-1.5 font-bold text-[#35395E] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#F8FAFC] cursor-pointer"
            >
              <Edit3 className="h-3.5 w-3.5 text-[#7A38E5]" />
              {editMode ? "Done Editing" : "Edit Timetable"}
            </button>
          )}
          <Link
            href={buildSchoolRoute(schoolSlug, "staff?tab=timetable")}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE1F2] bg-white px-3 py-1.5 font-bold text-[#35395E] dark:border-[#334155] dark:bg-[#070C18] dark:text-[#E2E8F0]"
          >
            Open Timetable Manager
          </Link>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE1F2] bg-white px-3 py-1.5 font-bold text-[#35395E] dark:border-[#334155] dark:bg-[#070C18] dark:text-[#E2E8F0] cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 text-[#4666E5]" />
            Export (PDF)
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE1F2] bg-white px-3 py-1.5 font-bold text-[#35395E] dark:border-[#334155] dark:bg-[#070C18] dark:text-[#E2E8F0] cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 text-emerald-600" />
            Export (Excel)
          </button>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(window.location.href);
              onNotify("success", "Timetable link copied to clipboard.");
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE1F2] bg-white px-3 py-1.5 font-bold text-[#35395E] dark:border-[#334155] dark:bg-[#070C18] dark:text-[#E2E8F0] cursor-pointer"
          >
            <Share2 className="h-3.5 w-3.5 text-[#1FA2FF]" />
            Share Timetable
          </button>
        </div>
      </div>

      {/* Slot Editor Modal */}
      {editingCell && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-2xl dark:border-[#334155] dark:bg-[#0F172A]">
            <div className="flex items-center justify-between border-b border-[#F1F5F9] pb-3 dark:border-[#1E293B]">
              <h3 className="text-sm font-black">
                Edit Period {editingCell.periodNumber} ({editingCell.dayOfWeek})
              </h3>
              <button
                type="button"
                onClick={() => setEditingCell(null)}
                className="text-[#64748B] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveSlot} className="mt-3 space-y-2.5 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold mb-1">Class</label>
                  <select
                    value={cellClass}
                    onChange={(e) => setCellClass(e.target.value)}
                    className="w-full rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] px-3 py-2 dark:border-[#334155] dark:bg-[#070C18]"
                  >
                    {classOptions.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold mb-1">Section</label>
                  <select
                    value={cellSection}
                    onChange={(e) => setCellSection(e.target.value)}
                    className="w-full rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] px-3 py-2 dark:border-[#334155] dark:bg-[#070C18]"
                  >
                    {sectionOptions.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-bold mb-1">Subject</label>
                <select
                  value={cellSubject}
                  onChange={(e) => setCellSubject(e.target.value)}
                  className="w-full rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] px-3 py-2 dark:border-[#334155] dark:bg-[#070C18]"
                >
                  {subjectOptions.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold mb-1">Room (optional)</label>
                <input
                  type="text"
                  value={cellRoom}
                  onChange={(e) => setCellRoom(e.target.value)}
                  placeholder="e.g. Room 101"
                  className="w-full rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] px-3 py-2 dark:border-[#334155] dark:bg-[#070C18]"
                />
              </div>
              <div className="flex items-center justify-between pt-2">
                {editingCell.existing ? (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleDeleteSlot(editingCell.existing!.id)}
                    className="rounded-xl border border-rose-200 px-3 py-2 font-bold text-rose-600 cursor-pointer"
                  >
                    Clear Slot
                  </button>
                ) : (
                  <span />
                )}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingCell(null)}
                    className="rounded-xl border border-[#DCE1F2] px-4 py-2 font-bold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-4 py-2 font-bold text-white cursor-pointer"
                  >
                    {saving ? "Saving..." : "Save Slot"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
