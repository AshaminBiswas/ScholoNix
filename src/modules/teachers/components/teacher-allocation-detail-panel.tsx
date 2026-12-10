"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  BarChart3,
  BookOpen,
  Calendar,
  Check,
  Download,
  Edit3,
  Layers,
  Minus,
  Plus,
  ShieldAlert,
  Trash2,
  UserPlus,
} from "lucide-react";
import { buildSchoolRoute } from "@/modules/school/utils/shell-props";
import type { TeacherClassAllocation, TeacherRecord } from "../types";

export interface TeacherAllocationDetailPanelProps {
  schoolSlug: string;
  teacher: TeacherRecord;
  availableClasses: string[];
  availableSections: string[];
  availableSubjects: string[];
  canAssign: boolean;
  onUpdated: (teacher: TeacherRecord) => void;
  onOpenBulkModal: () => void;
  onNotify: (tone: "success" | "error", text: string) => void;
}

const DEFAULT_CLASSES = [
  "Class I",
  "Class II",
  "Class III",
  "Class IV",
  "Class V",
  "Class VI",
  "Class VII",
  "Class VIII",
  "Class IX",
  "Class X",
  "Class XI",
  "Class XII",
];
const DEFAULT_SECTIONS = ["A", "B", "C", "D"];
const DEFAULT_SUBJECTS = [
  "Mathematics",
  "Science",
  "English",
  "Social Science",
  "Computer Science",
  "Hindi",
];
const ACADEMIC_YEARS = ["2025 - 2026", "2026 - 2027", "2024 - 2025"];
const TIMETABLE_DAYS = ["MON", "TUE", "WED", "THU", "FRI", "SAT"] as const;
const TIMETABLE_ROWS = [
  { p: "P1", periodNumber: 1, time: "08:00 - 08:45" },
  { p: "P2", periodNumber: 2, time: "08:45 - 09:30" },
  { p: "P3", periodNumber: 3, time: "09:30 - 10:15" },
  { p: "P4", periodNumber: 0, time: "10:15 - 10:30", isBreak: true },
  { p: "P5", periodNumber: 4, time: "10:30 - 11:15" },
];

export function TeacherAllocationDetailPanel({
  schoolSlug,
  teacher,
  availableClasses,
  availableSections,
  availableSubjects,
  canAssign,
  onUpdated,
  onOpenBulkModal,
  onNotify,
}: TeacherAllocationDetailPanelProps) {
  const classOptions = availableClasses.length > 0 ? availableClasses : DEFAULT_CLASSES;
  const sectionOptions = availableSections.length > 0 ? availableSections : DEFAULT_SECTIONS;
  const subjectOptions = availableSubjects.length > 0 ? availableSubjects : DEFAULT_SUBJECTS;

  const [academicYear, setAcademicYear] = useState(ACADEMIC_YEARS[0]!);
  const [selectedClass, setSelectedClass] = useState(classOptions[0] ?? "Class VI");
  const [selectedSection, setSelectedSection] = useState(sectionOptions[0] ?? "A");
  const [selectedSubject, setSelectedSubject] = useState(subjectOptions[0] ?? "Mathematics");
  const [periodsPerWeek, setPeriodsPerWeek] = useState(4);
  const [submitting, setSubmitting] = useState(false);
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);

  const allocations = useMemo(() => teacher.allocations ?? [], [teacher.allocations]);

  const totalWeeklyPeriods = useMemo(
    () =>
      allocations.reduce((sum, a) => sum + (a.weeklyPeriods || 0), 0) ||
      teacher.weeklyLoadPeriods,
    [allocations, teacher.weeklyLoadPeriods],
  );

  const uniqueClassesCount = useMemo(
    () => new Set(allocations.map((a) => `${a.className}-${a.sectionName}`)).size,
    [allocations],
  );

  const subjectSummary = useMemo(() => {
    const map = new Map<string, { subject: string; classes: Set<string>; periods: number }>();
    for (const a of allocations) {
      const subj = a.subjectName || "General";
      const existing = map.get(subj) ?? {
        subject: subj,
        classes: new Set<string>(),
        periods: 0,
      };
      existing.classes.add(`${a.className} - ${a.sectionName}`);
      existing.periods += a.weeklyPeriods || 0;
      map.set(subj, existing);
    }
    return Array.from(map.values());
  }, [allocations]);

  const utilizationPct = Math.min(100, Math.round((totalWeeklyPeriods / 32) * 100));

  const timetableLookup = useMemo(() => {
    const map = new Map<string, { className: string; sectionName: string; subjectName: string }>();
    for (const s of teacher.timetableSlots ?? []) {
      map.set(`${s.dayOfWeek}__${s.periodNumber}`, s);
    }
    return map;
  }, [teacher.timetableSlots]);

  const persistAllocations = async (
    nextAllocations: TeacherClassAllocation[],
    successMsg: string,
  ) => {
    if (!canAssign) return;
    setSubmitting(true);
    try {
      const mergedSubjects = Array.from(
        new Set([
          ...(teacher.subjects ?? []),
          ...nextAllocations
            .map((a) => a.subjectName)
            .filter((s): s is string => Boolean(s)),
        ]),
      );
      const res = await fetch(`/api/school/teachers/${teacher.id}/assignments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          allocations: nextAllocations,
          subjects: mergedSubjects,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.teacher) {
        onNotify("error", json?.error?.message || "Failed to update allocations.");
        return;
      }
      onUpdated(json.teacher as TeacherRecord);
      onNotify("success", successMsg);
    } catch {
      onNotify("error", "Network error while updating allocations.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canAssign) return;
    const exists = allocations.some(
      (a) =>
        a.className === selectedClass &&
        a.sectionName === selectedSection &&
        (a.subjectName ?? "") === selectedSubject,
    );
    const next = exists
      ? allocations.map((a) =>
          a.className === selectedClass &&
          a.sectionName === selectedSection &&
          (a.subjectName ?? "") === selectedSubject
            ? { ...a, weeklyPeriods: periodsPerWeek }
            : a,
        )
      : [
          ...allocations,
          {
            className: selectedClass,
            sectionName: selectedSection,
            subjectName: selectedSubject,
            isClassTeacher: false,
            weeklyPeriods: periodsPerWeek,
          },
        ];

    await persistAllocations(
      next,
      `Assigned ${selectedClass} – ${selectedSection} (${selectedSubject}) for ${periodsPerWeek} periods/week.`,
    );
  };

  const handleRemoveSingle = async (idxToRemove: number) => {
    if (!canAssign) return;
    const next = allocations.filter((_, idx) => idx !== idxToRemove);
    await persistAllocations(next, "Allocation removed.");
  };

  const handleRemoveSelected = async () => {
    if (!canAssign || selectedKeys.length === 0) return;
    const keySet = new Set(selectedKeys);
    const next = allocations.filter(
      (a, idx) => !keySet.has(`${a.className}-${a.sectionName}-${idx}`),
    );
    setSelectedKeys([]);
    await persistAllocations(next, `Removed ${selectedKeys.length} allocation(s).`);
  };

  const handleExport = () => {
    const header = ["Class", "Section", "Subject", "Periods/Week"];
    const lines = [
      header.join(","),
      ...allocations.map((a) =>
        [
          `"${a.className}"`,
          `"${a.sectionName}"`,
          `"${a.subjectName || "General"}"`,
          a.weeklyPeriods,
        ].join(","),
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${teacher.employeeCode}-allocations.csv`;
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
            <Layers className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
              Class &amp; Subject Allocation
            </h2>
            <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
              Manage classes, sections and subjects assigned to this teacher.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {!canAssign && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-[11px] font-bold text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-300">
              <ShieldAlert className="h-3.5 w-3.5" />
              Read-Only Role Access
            </span>
          )}
          <select
            aria-label="Academic Year"
            value={academicYear}
            onChange={(e) => setAcademicYear(e.target.value)}
            className="rounded-xl border border-[#DCE1F2] bg-white px-3 py-1.5 text-xs font-bold text-[#0F172A] dark:border-[#334155] dark:bg-[#0F172A] dark:text-[#F8FAFC]"
          >
            {ACADEMIC_YEARS.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Top Row: Assign Form + Assigned Classes Table */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Left 4 Columns: Assign Class & Subject */}
        <div className="xl:col-span-4 rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <div className="flex items-center gap-2 pb-3 border-b border-[#F1F5F9] dark:border-[#1E293B]">
            <UserPlus className="h-4 w-4 text-[#7A38E5]" aria-hidden="true" />
            <h3 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
              Assign Class &amp; Subject
            </h3>
          </div>

          <form onSubmit={handleAssign} className="mt-3.5 space-y-3 text-xs">
            <div>
              <label className="block text-[11px] font-bold text-[#334155] dark:text-[#CBD5E1] mb-1">
                Class <span className="text-rose-500">*</span>
              </label>
              <select
                disabled={!canAssign}
                value={selectedClass}
                onChange={(e) => setSelectedClass(e.target.value)}
                className="w-full rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] px-3 py-2 text-xs font-semibold dark:border-[#334155] dark:bg-[#070C18]"
              >
                {classOptions.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#334155] dark:text-[#CBD5E1] mb-1">
                Section <span className="text-rose-500">*</span>
              </label>
              <select
                disabled={!canAssign}
                value={selectedSection}
                onChange={(e) => setSelectedSection(e.target.value)}
                className="w-full rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] px-3 py-2 text-xs font-semibold dark:border-[#334155] dark:bg-[#070C18]"
              >
                {sectionOptions.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#334155] dark:text-[#CBD5E1] mb-1">
                Subject <span className="text-rose-500">*</span>
              </label>
              <select
                disabled={!canAssign}
                value={selectedSubject}
                onChange={(e) => setSelectedSubject(e.target.value)}
                className="w-full rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] px-3 py-2 text-xs font-semibold dark:border-[#334155] dark:bg-[#070C18]"
              >
                {subjectOptions.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#334155] dark:text-[#CBD5E1] mb-1">
                Periods / Week <span className="text-rose-500">*</span>
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!canAssign || periodsPerWeek <= 1}
                  onClick={() => setPeriodsPerWeek((p) => Math.max(1, p - 1))}
                  className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] dark:border-[#334155] dark:bg-[#070C18] cursor-pointer"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <input
                  type="number"
                  min={1}
                  max={40}
                  disabled={!canAssign}
                  value={periodsPerWeek}
                  onChange={(e) => setPeriodsPerWeek(Math.max(1, Number(e.target.value) || 1))}
                  className="w-20 text-center rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] py-1.5 text-xs font-bold dark:border-[#334155] dark:bg-[#070C18]"
                />
                <button
                  type="button"
                  disabled={!canAssign}
                  onClick={() => setPeriodsPerWeek((p) => Math.min(40, p + 1))}
                  className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] dark:border-[#334155] dark:bg-[#070C18] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {canAssign && (
              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPeriodsPerWeek(4)}
                  className="rounded-xl border border-[#DCE1F2] px-4 py-2 font-bold text-[#475569] dark:border-[#334155] dark:text-[#CBD5E1] cursor-pointer"
                >
                  Clear
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] px-4 py-2 font-extrabold text-white shadow-sm disabled:opacity-50 cursor-pointer"
                >
                  <Check className="h-3.5 w-3.5" />
                  {submitting ? "Assigning..." : "Assign Allocation"}
                </button>
              </div>
            )}
          </form>
        </div>

        {/* Right 8 Columns: Assigned Classes & Subjects */}
        <div className="xl:col-span-8 rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#F1F5F9] dark:border-[#1E293B]">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-[#7A38E5]" aria-hidden="true" />
              <h3 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                Assigned Classes &amp; Subjects
              </h3>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              {canAssign && (
                <>
                  <button
                    type="button"
                    onClick={onOpenBulkModal}
                    className="inline-flex items-center gap-1 rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] px-2.5 py-1.5 font-bold text-[#35395E] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#F8FAFC] cursor-pointer"
                  >
                    <Plus className="h-3 w-3 text-[#7A38E5]" />
                    Edit / Bulk Assign
                  </button>
                  {selectedKeys.length > 0 && (
                    <button
                      type="button"
                      onClick={() => void handleRemoveSelected()}
                      className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1.5 font-bold text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                      Remove ({selectedKeys.length})
                    </button>
                  )}
                </>
              )}
              <button
                type="button"
                onClick={handleExport}
                className="inline-flex items-center gap-1 rounded-xl border border-[#DCE1F2] bg-white px-2.5 py-1.5 font-bold text-[#35395E] dark:border-[#334155] dark:bg-[#070C18] dark:text-[#E2E8F0] cursor-pointer"
              >
                <Download className="h-3 w-3 text-[#4666E5]" />
                Export
              </button>
            </div>
          </div>

          <div className="overflow-x-auto mt-2">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#F1F5F9] text-[11px] font-bold text-[#64748B] dark:border-[#1E293B] dark:text-[#94A3B8]">
                  <th className="py-2 px-1.5 w-7"></th>
                  <th className="py-2 px-1.5 w-8">#</th>
                  <th className="py-2 px-1.5">Class</th>
                  <th className="py-2 px-1.5">Section</th>
                  <th className="py-2 px-1.5">Subject(s)</th>
                  <th className="py-2 px-1.5">Periods / Week</th>
                  <th className="py-2 px-1.5">Status</th>
                  <th className="py-2 px-1.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                {allocations.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-4 text-center text-[#94A3B8]">
                      No classes assigned yet.
                    </td>
                  </tr>
                ) : (
                  allocations.map((a, idx) => {
                    const rowKey = `${a.className}-${a.sectionName}-${idx}`;
                    const checked = selectedKeys.includes(rowKey);
                    return (
                      <tr key={rowKey}>
                        <td className="py-2.5 px-1.5">
                          {canAssign && (
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) =>
                                setSelectedKeys((prev) =>
                                  e.target.checked
                                    ? [...prev, rowKey]
                                    : prev.filter((k) => k !== rowKey),
                                )
                              }
                            />
                          )}
                        </td>
                        <td className="py-2.5 px-1.5 font-bold">{idx + 1}</td>
                        <td className="py-2.5 px-1.5 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          {a.className}
                        </td>
                        <td className="py-2.5 px-1.5">{a.sectionName}</td>
                        <td className="py-2.5 px-1.5">
                          <span className="rounded-full bg-[#EFE6FF] px-2.5 py-0.5 text-[10px] font-bold text-[#572EE6] dark:bg-[#231942] dark:text-[#C4B5FD]">
                            {a.subjectName || "General"}
                          </span>
                        </td>
                        <td className="py-2.5 px-1.5 font-bold">{a.weeklyPeriods}</td>
                        <td className="py-2.5 px-1.5">
                          <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300">
                            Active
                          </span>
                        </td>
                        <td className="py-2.5 px-1.5 text-right">
                          {canAssign && (
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={onOpenBulkModal}
                                className="text-[#7A38E5] cursor-pointer"
                                aria-label="Edit allocation"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleRemoveSingle(idx)}
                                className="text-rose-500 cursor-pointer"
                                aria-label="Remove allocation"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Bottom Row: Teacher Workload + Weekly Timetable + Subject-wise Summary */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="xl:col-span-3 rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A] space-y-3">
          <div className="flex items-center gap-2 pb-2.5 border-b border-[#F1F5F9] dark:border-[#1E293B]">
            <BarChart3 className="h-4 w-4 text-[#7A38E5]" aria-hidden="true" />
            <h3 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
              Teacher Workload
            </h3>
          </div>
          <dl className="space-y-2.5 text-xs">
            <div className="flex justify-between">
              <dt className="text-[#64748B] dark:text-[#94A3B8]">Total Assigned Classes</dt>
              <dd className="font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {uniqueClassesCount}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[#64748B] dark:text-[#94A3B8]">Total Subjects</dt>
              <dd className="font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {subjectSummary.length}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[#64748B] dark:text-[#94A3B8]">Total Weekly Periods</dt>
              <dd className="font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {totalWeeklyPeriods}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[#64748B] dark:text-[#94A3B8]">Teaching Hours / Week</dt>
              <dd className="font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {(totalWeeklyPeriods * 0.75).toFixed(1)} Hrs
              </dd>
            </div>
            <div>
              <div className="flex justify-between mb-1">
                <dt className="text-[#64748B] dark:text-[#94A3B8]">Workload Utilization</dt>
                <dd className="font-black text-[#7A38E5]">{utilizationPct}%</dd>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[#EFE6FF] dark:bg-[#1E293B]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#7A38E5] to-[#4666E5]"
                  style={{ width: `${utilizationPct}%` }}
                />
              </div>
            </div>
          </dl>
        </div>

        <div className="xl:col-span-6 rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <div className="flex items-center justify-between pb-2.5 border-b border-[#F1F5F9] dark:border-[#1E293B]">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-[#4666E5]" aria-hidden="true" />
              <h3 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                Weekly Teaching Timetable (This Week)
              </h3>
            </div>
            <Link
              href={buildSchoolRoute(schoolSlug, "staff?tab=timetable")}
              className="text-[11px] font-bold text-[#7A38E5] hover:underline"
            >
              View Full Timetable &rarr;
            </Link>
          </div>
          <div className="overflow-x-auto mt-2">
            <table className="w-full text-center text-[10px]">
              <thead>
                <tr className="text-[#64748B] dark:text-[#94A3B8]">
                  <th className="py-1.5 text-left">Period</th>
                  <th className="py-1.5 text-left">Time</th>
                  {TIMETABLE_DAYS.map((d) => (
                    <th key={d} className="py-1.5">
                      {d}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                {TIMETABLE_ROWS.map((row) =>
                  row.isBreak ? (
                    <tr key={row.p}>
                      <td className="py-1.5 text-left font-bold">{row.p}</td>
                      <td className="py-1.5 text-left text-[#64748B]">{row.time}</td>
                      <td colSpan={6} className="py-1">
                        <div className="rounded-lg bg-[#EFE6FF] py-1 font-bold text-[#572EE6] dark:bg-[#231942] dark:text-[#C4B5FD]">
                          Short Break
                        </div>
                      </td>
                    </tr>
                  ) : (
                    <tr key={row.p}>
                      <td className="py-1.5 text-left font-bold">{row.p}</td>
                      <td className="py-1.5 text-left text-[#64748B]">{row.time}</td>
                      {TIMETABLE_DAYS.map((d) => {
                        const slot = timetableLookup.get(`${d}__${row.periodNumber}`);
                        return (
                          <td key={`${d}-${row.p}`} className="p-0.5">
                            {slot ? (
                              <span className="block rounded-md bg-[#EEF2FF] px-1.5 py-1 font-bold text-[#4666E5] dark:bg-[#1E293B] dark:text-[#93C5FD]">
                                {slot.className}-{slot.sectionName}
                              </span>
                            ) : (
                              <span className="text-[#CBD5E1] dark:text-[#475569]">—</span>
                            )}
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

        <div className="xl:col-span-3 rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <div className="flex items-center gap-2 pb-2.5 border-b border-[#F1F5F9] dark:border-[#1E293B]">
            <BookOpen className="h-4 w-4 text-[#7A38E5]" aria-hidden="true" />
            <h3 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
              Subject-wise Summary
            </h3>
          </div>
          <table className="w-full text-left text-[11px] mt-2">
            <thead>
              <tr className="border-b border-[#F1F5F9] text-[#64748B] dark:border-[#1E293B]">
                <th className="py-1.5">Subject</th>
                <th className="py-1.5">Classes</th>
                <th className="py-1.5 text-right">Periods</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
              {subjectSummary.map((s) => (
                <tr key={s.subject}>
                  <td className="py-2 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    {s.subject}
                  </td>
                  <td className="py-2 text-[#475569] dark:text-[#94A3B8]">
                    {Array.from(s.classes).join(", ")}
                  </td>
                  <td className="py-2 text-right font-bold">{s.periods}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-[#E2E8F0] font-black dark:border-[#334155]">
                <td className="py-2">Total</td>
                <td className="py-2">{uniqueClassesCount} Classes</td>
                <td className="py-2 text-right">{totalWeeklyPeriods}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
}
