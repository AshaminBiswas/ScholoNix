"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  BarChart3,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  Eye,
  Layers,
  Network,
  Plus,
  Search,
  Settings2,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
  CheckCircle2,
} from "lucide-react";
import { buildSchoolRoute } from "@/modules/school/utils/shell-props";
import type { TeacherClassAllocation, TeacherRecord } from "@/modules/teachers/types";

export interface ClassSubjectAllocationPanelProps {
  schoolSlug: string;
  teachers: TeacherRecord[];
  availableClasses: string[];
  availableSections: string[];
  availableSubjects: string[];
  canAssign: boolean;
  onTeacherUpdated: (teacher: TeacherRecord) => void;
  onOpenEditAllocations: (teacher: TeacherRecord) => void;
  onNotify: (tone: "success" | "error", text: string) => void;
}

interface AllocationListRow {
  uid: string;
  teacher: TeacherRecord;
  className: string;
  sectionName: string;
  subjects: string[];
  academicYear: string;
  isClassTeacher: boolean;
  weeklyPeriods: number;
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
  "Hindi",
  "Social Science",
  "Computer Science",
  "Physics",
  "Chemistry",
  "Biology",
  "History",
  "Geography",
  "EVS",
  "Grammar",
];

const ACADEMIC_YEARS = ["2025 - 2026", "2026 - 2027", "2024 - 2025"];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "TC";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
}

export function ClassSubjectAllocationPanel({
  schoolSlug,
  teachers,
  availableClasses,
  availableSections,
  availableSubjects,
  canAssign,
  onTeacherUpdated,
  onOpenEditAllocations,
  onNotify,
}: ClassSubjectAllocationPanelProps) {
  const classOptions = availableClasses.length > 0 ? availableClasses : DEFAULT_CLASSES;
  const sectionOptions = availableSections.length > 0 ? availableSections : DEFAULT_SECTIONS;
  const subjectOptions = availableSubjects.length > 0 ? availableSubjects : DEFAULT_SUBJECTS;

  const [selectedTeacherId, setSelectedTeacherId] = useState<string>(
    teachers[0]?.id ?? "",
  );
  const [academicYear, setAcademicYear] = useState<string>(ACADEMIC_YEARS[0]!);
  const [selectedClass, setSelectedClass] = useState<string>(classOptions[0] ?? "Class VI");
  const [selectedSection, setSelectedSection] = useState<string>(sectionOptions[0] ?? "A");
  const [selectedSubjects, setSelectedSubjects] = useState<string[]>([
    subjectOptions[0] ?? "Mathematics",
  ]);
  const [submitting, setSubmitting] = useState(false);

  // List filters
  const [search, setSearch] = useState("");
  const [classFilter, setClassFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const pageSize = 5;

  // Modals
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkCsvText, setBulkCsvText] = useState(
    "SNX-T001,Class VI,A,Mathematics\n",
  );
  const [bulkSubmitting, setBulkSubmitting] = useState(false);

  // Group each teacher's allocations by className + sectionName for the Allocation List table
  const allocationRows = useMemo<AllocationListRow[]>(() => {
    const rows: AllocationListRow[] = [];
    for (const t of teachers) {
      const grouped = new Map<
        string,
        {
          className: string;
          sectionName: string;
          subjects: Set<string>;
          isClassTeacher: boolean;
          weeklyPeriods: number;
        }
      >();
      for (const a of t.allocations ?? []) {
        const key = `${a.className}__${a.sectionName}`;
        const existing = grouped.get(key) ?? {
          className: a.className,
          sectionName: a.sectionName,
          subjects: new Set<string>(),
          isClassTeacher: false,
          weeklyPeriods: 0,
        };
        if (a.subjectName) existing.subjects.add(a.subjectName);
        if (a.isClassTeacher) existing.isClassTeacher = true;
        existing.weeklyPeriods += a.weeklyPeriods || 0;
        grouped.set(key, existing);
      }

      if (grouped.size === 0 && t.subjects.length > 0) {
        rows.push({
          uid: `${t.id}__unassigned`,
          teacher: t,
          className: "General",
          sectionName: "All",
          subjects: t.subjects,
          academicYear: ACADEMIC_YEARS[0]!,
          isClassTeacher: false,
          weeklyPeriods: t.weeklyLoadPeriods ?? 0,
        });
      } else {
        for (const [key, g] of grouped.entries()) {
          rows.push({
            uid: `${t.id}__${key}`,
            teacher: t,
            className: g.className,
            sectionName: g.sectionName,
            subjects: Array.from(g.subjects),
            academicYear: ACADEMIC_YEARS[0]!,
            isClassTeacher: g.isClassTeacher,
            weeklyPeriods: g.weeklyPeriods,
          });
        }
      }
    }
    return rows;
  }, [teachers]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allocationRows.filter((r) => {
      if (classFilter !== "ALL" && r.className !== classFilter) return false;
      if (!q) return true;
      return (
        r.teacher.fullName.toLowerCase().includes(q) ||
        r.teacher.employeeCode.toLowerCase().includes(q) ||
        `${r.className} - ${r.sectionName}`.toLowerCase().includes(q) ||
        r.subjects.some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [allocationRows, search, classFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedRows = filteredRows.slice((safePage - 1) * pageSize, safePage * pageSize);

  // KPI computations
  const kpis = useMemo(() => {
    const teacherCount = teachers.length;
    const allocatedTeachers = teachers.filter((t) => (t.allocations?.length ?? 0) > 0).length;
    const allSubjSet = new Set(subjectOptions);
    const allClassSet = new Set(classOptions);
    let totalAllocations = 0;
    for (const t of teachers) {
      for (const a of t.allocations ?? []) {
        totalAllocations += 1;
        if (a.subjectName) allSubjSet.add(a.subjectName);
        if (a.className) allClassSet.add(a.className);
      }
    }
    const coverage =
      teacherCount > 0 ? Math.round((allocatedTeachers / teacherCount) * 100) : 0;

    return {
      teachers: teacherCount,
      subjects: allSubjSet.size,
      classes: allClassSet.size,
      totalAllocations,
      coverage,
    };
  }, [teachers, subjectOptions, classOptions]);

  const handleAssignAllocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canAssign) return;
    const teacher = teachers.find((t) => t.id === selectedTeacherId);
    if (!teacher) {
      onNotify("error", "Please select a teacher.");
      return;
    }

    const cleanSubjects = Array.from(
      new Set(selectedSubjects.map((s) => s.trim()).filter(Boolean)),
    );
    if (cleanSubjects.length === 0) {
      onNotify("error", "Please select at least one subject.");
      return;
    }

    setSubmitting(true);
    try {
      const existing = teacher.allocations ?? [];
      const nextAllocations: TeacherClassAllocation[] = [...existing];
      for (const subj of cleanSubjects) {
        const alreadyExists = nextAllocations.some(
          (a) =>
            a.className === selectedClass &&
            a.sectionName === selectedSection &&
            (a.subjectName ?? "") === subj,
        );
        if (!alreadyExists) {
          nextAllocations.push({
            className: selectedClass,
            sectionName: selectedSection,
            subjectName: subj,
            isClassTeacher: false,
            weeklyPeriods: 5,
          });
        }
      }

      const mergedSubjects = Array.from(
        new Set([...(teacher.subjects ?? []), ...cleanSubjects]),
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
        onNotify("error", json?.error?.message || "Failed to save allocation.");
        return;
      }

      onTeacherUpdated(json.teacher as TeacherRecord);
      onNotify(
        "success",
        `Assigned ${selectedClass} – ${selectedSection} (${cleanSubjects.join(", ")}) to ${teacher.fullName}.`,
      );
    } catch {
      onNotify("error", "Network error while saving allocation.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRemoveAllocation = async (row: AllocationListRow) => {
    if (!canAssign) return;
    const remaining = (row.teacher.allocations ?? []).filter(
      (a) => !(a.className === row.className && a.sectionName === row.sectionName),
    );
    try {
      const res = await fetch(`/api/school/teachers/${row.teacher.id}/assignments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          allocations: remaining,
          subjects: row.teacher.subjects,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.teacher) {
        onNotify("error", json?.error?.message || "Failed to remove allocation.");
        return;
      }
      onTeacherUpdated(json.teacher as TeacherRecord);
      onNotify(
        "success",
        `Removed ${row.className} – ${row.sectionName} allocation from ${row.teacher.fullName}.`,
      );
    } catch {
      onNotify("error", "Network error while removing allocation.");
    }
  };

  const handleDownloadReport = () => {
    const header = ["Employee ID", "Teacher Name", "Class & Section", "Subjects", "Academic Year", "Status"];
    const lines = [
      header.join(","),
      ...filteredRows.map((r) =>
        [
          `"${r.teacher.employeeCode}"`,
          `"${r.teacher.fullName.replace(/"/g, '""')}"`,
          `"${r.className} - ${r.sectionName}"`,
          `"${r.subjects.join("; ").replace(/"/g, '""')}"`,
          `"${r.academicYear}"`,
          `"${r.teacher.status}"`,
        ].join(","),
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "class-subject-allocations.csv";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleBulkAllocate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canAssign) return;
    const lines = bulkCsvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return;

    setBulkSubmitting(true);
    let updatedCount = 0;
    try {
      const groupedByTeacher = new Map<string, TeacherClassAllocation[]>();
      for (const line of lines) {
        const [empCode, cls, sec, subj] = line.split(",").map((c) => c.trim());
        if (!empCode || !cls || !sec || !subj) continue;
        const teacher = teachers.find(
          (t) => t.employeeCode.toLowerCase() === empCode.toLowerCase(),
        );
        if (!teacher) continue;
        const current = groupedByTeacher.get(teacher.id) ?? [...(teacher.allocations ?? [])];
        current.push({
          className: cls,
          sectionName: sec,
          subjectName: subj,
          isClassTeacher: false,
          weeklyPeriods: 5,
        });
        groupedByTeacher.set(teacher.id, current);
      }

      for (const [teacherId, allocations] of groupedByTeacher.entries()) {
        const teacher = teachers.find((t) => t.id === teacherId);
        if (!teacher) continue;
        const mergedSubjects = Array.from(
          new Set([
            ...(teacher.subjects ?? []),
            ...allocations.map((a) => a.subjectName).filter((s): s is string => Boolean(s)),
          ]),
        );
        const res = await fetch(`/api/school/teachers/${teacherId}/assignments`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ allocations, subjects: mergedSubjects }),
        });
        if (res.ok) {
          const json = await res.json();
          if (json?.teacher) {
            onTeacherUpdated(json.teacher as TeacherRecord);
            updatedCount += 1;
          }
        }
      }

      setBulkOpen(false);
      onNotify(
        updatedCount > 0 ? "success" : "error",
        updatedCount > 0
          ? `Bulk allocations applied to ${updatedCount} teacher(s).`
          : "No matching Employee IDs or valid CSV rows found.",
      );
    } finally {
      setBulkSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* 5 Colorful KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <div className="rounded-2xl border border-[#E5DCFF] bg-gradient-to-br from-[#F7F3FF] to-white p-3.5 shadow-xs dark:border-[#31255A] dark:from-[#1B1434] dark:to-[#0F172A]">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFE6FF] text-[#7A38E5] dark:bg-[#2A1D52] dark:text-[#C4B5FD]">
              <Users className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {kpis.teachers}
              </p>
              <p className="text-[11px] font-semibold text-[#5E6288] dark:text-[#94A3B8]">
                Teachers
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-emerald-200/80 bg-gradient-to-br from-emerald-50 to-white p-3.5 shadow-xs dark:border-emerald-900/60 dark:from-emerald-950/35 dark:to-[#0F172A]">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300">
              <BookOpen className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {kpis.subjects}
              </p>
              <p className="text-[11px] font-semibold text-[#5E6288] dark:text-[#94A3B8]">
                Subjects
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-amber-200/80 bg-gradient-to-br from-amber-50 to-white p-3.5 shadow-xs dark:border-amber-900/60 dark:from-amber-950/35 dark:to-[#0F172A]">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300">
              <Layers className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {kpis.classes}
              </p>
              <p className="text-[11px] font-semibold text-[#5E6288] dark:text-[#94A3B8]">
                Classes
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-sky-200/80 bg-gradient-to-br from-sky-50 to-white p-3.5 shadow-xs dark:border-sky-900/60 dark:from-sky-950/35 dark:to-[#0F172A]">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-700 dark:bg-sky-900/50 dark:text-sky-300">
              <Network className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {kpis.totalAllocations}
              </p>
              <p className="text-[11px] font-semibold text-[#5E6288] dark:text-[#94A3B8]">
                Total Allocations
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-teal-200/80 bg-gradient-to-br from-teal-50 to-white p-3.5 shadow-xs dark:border-teal-900/60 dark:from-teal-950/35 dark:to-[#0F172A]">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-100 text-teal-700 dark:bg-teal-900/50 dark:text-teal-300">
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {kpis.coverage}%
              </p>
              <p className="text-[11px] font-semibold text-[#5E6288] dark:text-[#94A3B8]">
                Allocation Coverage
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Main Two-Column Allocation Workspace */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Left Card: Allocate Class & Subject Form */}
        <div className="xl:col-span-4 rounded-[20px] border border-[#E2E8F0] bg-white p-4 sm:p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <div className="flex items-center gap-2.5 pb-3 border-b border-[#F1F5F9] dark:border-[#1E293B]">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
              <UserPlus className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                Allocate Class &amp; Subject
              </h2>
              <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                Assign a teacher to a class, section and subject.
              </p>
            </div>
          </div>

          <form onSubmit={handleAssignAllocation} className="mt-4 space-y-3 text-xs">
            <div>
              <label
                htmlFor="alloc-teacher"
                className="block font-bold text-[#334155] dark:text-[#CBD5E1] mb-1"
              >
                Teacher <span className="text-rose-500">*</span>
              </label>
              <select
                id="alloc-teacher"
                value={selectedTeacherId}
                onChange={(e) => setSelectedTeacherId(e.target.value)}
                disabled={!canAssign || teachers.length === 0}
                className="w-full rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] px-3 py-2 text-xs font-semibold text-[#0F172A] dark:border-[#334155] dark:bg-[#070C18] dark:text-[#F8FAFC]"
              >
                {teachers.length === 0 ? (
                  <option value="">No teachers available</option>
                ) : (
                  teachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.fullName} ({t.employeeCode})
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label
                htmlFor="alloc-year"
                className="block font-bold text-[#334155] dark:text-[#CBD5E1] mb-1"
              >
                Academic Year <span className="text-rose-500">*</span>
              </label>
              <select
                id="alloc-year"
                value={academicYear}
                onChange={(e) => setAcademicYear(e.target.value)}
                disabled={!canAssign}
                className="w-full rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] px-3 py-2 text-xs font-semibold text-[#0F172A] dark:border-[#334155] dark:bg-[#070C18] dark:text-[#F8FAFC]"
              >
                {ACADEMIC_YEARS.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="alloc-class"
                className="block font-bold text-[#334155] dark:text-[#CBD5E1] mb-1"
              >
                Class <span className="text-rose-500">*</span>
              </label>
              <select
                id="alloc-class"
                value={selectedClass}
                onChange={(e) => setSelectedClass(e.target.value)}
                disabled={!canAssign}
                className="w-full rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] px-3 py-2 text-xs font-semibold text-[#0F172A] dark:border-[#334155] dark:bg-[#070C18] dark:text-[#F8FAFC]"
              >
                {classOptions.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="alloc-section"
                className="block font-bold text-[#334155] dark:text-[#CBD5E1] mb-1"
              >
                Section <span className="text-rose-500">*</span>
              </label>
              <select
                id="alloc-section"
                value={selectedSection}
                onChange={(e) => setSelectedSection(e.target.value)}
                disabled={!canAssign}
                className="w-full rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] px-3 py-2 text-xs font-semibold text-[#0F172A] dark:border-[#334155] dark:bg-[#070C18] dark:text-[#F8FAFC]"
              >
                {sectionOptions.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <label className="block font-bold text-[#334155] dark:text-[#CBD5E1]">
                Subject <span className="text-rose-500">*</span>
              </label>
              {selectedSubjects.map((subj, idx) => (
                <div key={`subj-row-${idx}`} className="flex items-center gap-2">
                  <select
                    aria-label={`Subject ${idx + 1}`}
                    value={subj}
                    onChange={(e) =>
                      setSelectedSubjects((prev) =>
                        prev.map((item, i) => (i === idx ? e.target.value : item)),
                      )
                    }
                    disabled={!canAssign}
                    className="flex-1 rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] px-3 py-2 text-xs font-semibold text-[#0F172A] dark:border-[#334155] dark:bg-[#070C18] dark:text-[#F8FAFC]"
                  >
                    {subjectOptions.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                  {selectedSubjects.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedSubjects((prev) => prev.filter((_, i) => i !== idx))
                      }
                      aria-label="Remove subject row"
                      className="flex h-8 w-8 items-center justify-center rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 dark:border-rose-800/60 dark:text-rose-400 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
              {canAssign && (
                <button
                  type="button"
                  onClick={() =>
                    setSelectedSubjects((prev) => [
                      ...prev,
                      subjectOptions[prev.length % subjectOptions.length] ?? "Mathematics",
                    ])
                  }
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#C7B8FF] bg-[#FAF8FF] py-2 text-[11px] font-bold text-[#7A38E5] transition hover:bg-[#F3EEFF] dark:border-[#4C3D8F] dark:bg-[#16122E] dark:text-[#C4B5FD] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Add Another Subject
                </button>
              )}
            </div>

            {!canAssign ? (
              <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-300">
                Read-only view: you need <code>teachers:assign</code> permission to modify allocations.
              </p>
            ) : (
              <div className="flex items-center gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedClass(classOptions[0] ?? "Class VI");
                    setSelectedSection(sectionOptions[0] ?? "A");
                    setSelectedSubjects([subjectOptions[0] ?? "Mathematics"]);
                  }}
                  className="rounded-xl border border-[#DCE1F2] bg-white px-4 py-2 text-xs font-bold text-[#475569] hover:bg-slate-50 dark:border-[#334155] dark:bg-[#070C18] dark:text-[#CBD5E1] cursor-pointer"
                >
                  Clear
                </button>
                <button
                  type="submit"
                  disabled={submitting || teachers.length === 0}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] px-4 py-2 text-xs font-extrabold text-white shadow-[0_6px_16px_rgba(122,56,229,0.28)] transition hover:opacity-95 disabled:opacity-50 cursor-pointer"
                >
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  {submitting ? "Assigning..." : "Assign Allocation"}
                </button>
              </div>
            )}
          </form>
        </div>

        {/* Right Card: Allocation List */}
        <div className="xl:col-span-8 rounded-[20px] border border-[#E2E8F0] bg-white p-4 sm:p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between pb-4 border-b border-[#F1F5F9] dark:border-[#1E293B]">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
                <Layers className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                  Allocation List
                </h2>
                <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                  View and manage all class and subject allocations.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#94A3B8]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search by teacher, class or subject..."
                  aria-label="Search allocations"
                  className="w-56 rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] py-1.5 pl-10 pr-3 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#7A38E5] focus:outline-none dark:border-[#334155] dark:bg-[#070C18] dark:text-[#F8FAFC]"
                />
              </div>

              <select
                aria-label="Filter by class"
                value={classFilter}
                onChange={(e) => {
                  setClassFilter(e.target.value);
                  setPage(1);
                }}
                className="rounded-xl border border-[#DCE1F2] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#35395E] dark:border-[#334155] dark:bg-[#070C18] dark:text-[#E2E8F0]"
              >
                <option value="ALL">All Classes</option>
                {classOptions.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="overflow-x-auto mt-3">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-[11px] font-bold text-[#475569] dark:border-[#1E293B] dark:text-[#94A3B8]">
                  <th className="py-2.5 px-2 w-8">#</th>
                  <th className="py-2.5 px-2">Teacher Name</th>
                  <th className="py-2.5 px-2">Class &amp; Section</th>
                  <th className="py-2.5 px-2">Subject(s)</th>
                  <th className="py-2.5 px-2">Academic Year</th>
                  <th className="py-2.5 px-2">Status</th>
                  <th className="py-2.5 px-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                {paginatedRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="py-4 text-center text-xs text-[#64748B] dark:text-[#94A3B8]"
                    >
                      No allocations found. Use the form on the left to assign a teacher.
                    </td>
                  </tr>
                ) : (
                  paginatedRows.map((row, idx) => {
                    const rowNum = (safePage - 1) * pageSize + idx + 1;
                    const profileHref = buildSchoolRoute(
                      schoolSlug,
                      `teachers/${row.teacher.id}`,
                    );
                    return (
                      <tr
                        key={row.uid}
                        className="transition hover:bg-[#FAF8FF] dark:hover:bg-[#1E293B]/45"
                      >
                        <td className="py-3 px-2 font-semibold text-[#64748B] dark:text-[#94A3B8]">
                          {rowNum}
                        </td>
                        <td className="py-3 px-2">
                          <div className="flex items-center gap-2.5">
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#7A38E5] to-[#4666E5] text-[11px] font-extrabold text-white">
                              {getInitials(row.teacher.fullName)}
                            </span>
                            <div>
                              <Link
                                href={profileHref}
                                className="font-bold text-[#0F172A] hover:text-[#7A38E5] dark:text-[#F8FAFC] dark:hover:text-[#C4B5FD]"
                              >
                                {row.teacher.fullName}
                              </Link>
                              <p className="font-mono text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                                {row.teacher.employeeCode}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-2 font-bold text-[#334155] dark:text-[#CBD5E1]">
                          {row.className} – {row.sectionName}
                        </td>
                        <td className="py-3 px-2">
                          <div className="flex flex-wrap gap-1">
                            {row.subjects.length === 0 ? (
                              <span className="text-[11px] text-[#94A3B8]">—</span>
                            ) : (
                              row.subjects.map((s) => (
                                <span
                                  key={`${row.uid}-${s}`}
                                  className="rounded-full bg-[#F1EDFF] px-2.5 py-0.5 text-[10px] font-bold text-[#572EE6] dark:bg-[#231B45] dark:text-[#C4B5FD]"
                                >
                                  {s}
                                </span>
                              ))
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-2 text-[#475569] dark:text-[#94A3B8]">
                          {row.academicYear}
                        </td>
                        <td className="py-3 px-2">
                          <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300">
                            Active
                          </span>
                        </td>
                        <td className="py-3 px-2">
                          <div className="flex items-center justify-end gap-1">
                            <Link
                              href={profileHref}
                              title="View Teacher Profile"
                              aria-label={`View ${row.teacher.fullName}`}
                              className="flex h-7 w-7 items-center justify-center rounded-lg text-[#4666E5] hover:bg-[#EFF1FF] dark:text-[#60A5FA] dark:hover:bg-[#1E293B]"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </Link>
                            {canAssign && (
                              <>
                                <button
                                  type="button"
                                  title="Edit Allocations"
                                  aria-label={`Edit allocations for ${row.teacher.fullName}`}
                                  onClick={() => onOpenEditAllocations(row.teacher)}
                                  className="flex h-7 w-7 items-center justify-center rounded-lg text-[#7A38E5] hover:bg-[#F6F2FF] dark:text-[#C4B5FD] dark:hover:bg-[#1E293B] cursor-pointer"
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  title="Remove Allocation"
                                  aria-label={`Remove ${row.className} ${row.sectionName} from ${row.teacher.fullName}`}
                                  onClick={() => void handleRemoveAllocation(row)}
                                  className="flex h-7 w-7 items-center justify-center rounded-lg text-rose-500 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40 cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-t border-[#F1F5F9] pt-3 dark:border-[#1E293B]">
            <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
              Showing {filteredRows.length === 0 ? 0 : (safePage - 1) * pageSize + 1} –{" "}
              {Math.min(safePage * pageSize, filteredRows.length)} of {filteredRows.length} allocations
            </p>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                aria-label="Previous page"
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#E2E8F0] text-[#475569] disabled:opacity-40 dark:border-[#334155] dark:text-[#94A3B8] cursor-pointer"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              {Array.from({ length: totalPages }, (_, i) => i + 1)
                .slice(0, 5)
                .map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPage(p)}
                    className={`h-7 min-w-[28px] rounded-lg px-2 text-xs font-bold transition cursor-pointer ${
                      p === safePage
                        ? "bg-gradient-to-r from-[#7A38E5] to-[#4666E5] text-white"
                        : "border border-[#E2E8F0] text-[#475569] hover:bg-[#F6F2FF] dark:border-[#334155] dark:text-[#94A3B8] dark:hover:bg-[#1E293B]"
                    }`}
                  >
                    {p}
                  </button>
                ))}
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                aria-label="Next page"
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#E2E8F0] text-[#475569] disabled:opacity-40 dark:border-[#334155] dark:text-[#94A3B8] cursor-pointer"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Tool Bar: Bulk Allocation & Allocation Tools */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 rounded-[20px] border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
        <div className="flex flex-wrap items-center justify-between gap-3 lg:border-r lg:border-[#F1F5F9] lg:pr-4 dark:lg:border-[#1E293B]">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
              <Upload className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                Bulk Allocation
              </h3>
              <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                Assign multiple subjects or classes to teachers using a file.
              </p>
            </div>
          </div>
          {canAssign && (
            <button
              type="button"
              onClick={() => setBulkOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] px-3.5 py-2 text-xs font-bold text-[#35395E] hover:bg-[#F1EDFF] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#F8FAFC] cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5 text-[#7A38E5]" aria-hidden="true" />
              Upload &amp; Allocate
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFFAFF] text-[#4666E5] dark:bg-[#12203E] dark:text-[#60A5FA]">
              <Settings2 className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
                Allocation Tools
              </h3>
              <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                Manage and update allocations efficiently.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSummaryOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] px-3 py-2 text-xs font-bold text-[#35395E] hover:bg-[#F1EDFF] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#F8FAFC] cursor-pointer"
            >
              <BarChart3 className="h-3.5 w-3.5 text-[#7A38E5]" aria-hidden="true" />
              View Allocation Summary
            </button>
            <button
              type="button"
              onClick={handleDownloadReport}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] px-3 py-2 text-xs font-bold text-[#35395E] hover:bg-[#EFFAFF] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#F8FAFC] cursor-pointer"
            >
              <Download className="h-3.5 w-3.5 text-[#1FA2FF]" aria-hidden="true" />
              Download Report
            </button>
          </div>
        </div>
      </div>

      {/* Allocation Summary Modal */}
      {summaryOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="alloc-summary-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-lg rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-2xl dark:border-[#334155] dark:bg-[#0F172A]">
            <div className="flex items-center justify-between border-b border-[#F1F5F9] pb-3 dark:border-[#1E293B]">
              <h3
                id="alloc-summary-title"
                className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]"
              >
                Teacher Allocation &amp; Load Summary
              </h3>
              <button
                type="button"
                onClick={() => setSummaryOpen(false)}
                className="text-[#64748B] hover:text-[#0F172A] dark:text-[#94A3B8] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-3 max-h-80 overflow-y-auto divide-y divide-[#F1F5F9] dark:divide-[#1E293B] text-xs">
              {teachers.map((t) => (
                <div key={t.id} className="flex items-center justify-between py-2.5">
                  <div>
                    <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">{t.fullName}</p>
                    <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                      {t.allocations.length} allocation(s) · {t.subjects.join(", ") || "No subjects"}
                    </p>
                  </div>
                  <span className="rounded-full bg-[#F6F2FF] px-2.5 py-0.5 text-[11px] font-bold text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
                    {t.weeklyLoadPeriods} periods/wk
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Bulk Allocation Modal */}
      {bulkOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="bulk-alloc-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-2xl dark:border-[#334155] dark:bg-[#0F172A]">
            <div className="flex items-center justify-between border-b border-[#F1F5F9] pb-3 dark:border-[#1E293B]">
              <h3
                id="bulk-alloc-title"
                className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]"
              >
                Bulk Class &amp; Subject Allocation
              </h3>
              <button
                type="button"
                onClick={() => setBulkOpen(false)}
                className="text-[#64748B] hover:text-[#0F172A] dark:text-[#94A3B8] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleBulkAllocate} className="mt-3 space-y-3 text-xs">
              <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                Paste CSV lines in format: <code>EmployeeCode,Class,Section,Subject</code>
              </p>
              <textarea
                rows={5}
                value={bulkCsvText}
                onChange={(e) => setBulkCsvText(e.target.value)}
                className="w-full rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] p-3 font-mono text-[11px] text-[#0F172A] dark:border-[#334155] dark:bg-[#070C18] dark:text-[#F8FAFC]"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setBulkOpen(false)}
                  className="rounded-xl border border-[#DCE1F2] px-4 py-2 font-bold text-[#475569] dark:border-[#334155] dark:text-[#94A3B8] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={bulkSubmitting}
                  className="rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-4 py-2 font-bold text-white cursor-pointer disabled:opacity-50"
                >
                  {bulkSubmitting ? "Applying..." : "Apply Bulk Allocations"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
