"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Copy,
  Edit3,
  Layers,
  Play,
  Printer,
  RotateCcw,
  Settings,
  Users,
  X,
} from "lucide-react";
import type { TeacherRecord } from "@/modules/teachers/types";

export interface TimetableSlotItem {
  id: string;
  academicYear: string;
  className: string;
  sectionName: string;
  dayOfWeek: "MON" | "TUE" | "WED" | "THU" | "FRI" | "SAT";
  periodNumber: number;
  startTime: string;
  endTime: string;
  subjectName: string;
  subjectCode?: string;
  teacherName?: string | null;
  roomNumber?: string | null;
}

export interface TeachersTimetablePanelProps {
  teachers: TeacherRecord[];
  availableClasses: string[];
  availableSections: string[];
  availableSubjects: string[];
  canEdit: boolean;
  onNotify: (tone: "success" | "error", text: string) => void;
}

const DAYS: ReadonlyArray<{ key: TimetableSlotItem["dayOfWeek"]; label: string }> = [
  { key: "MON", label: "Monday" },
  { key: "TUE", label: "Tuesday" },
  { key: "WED", label: "Wednesday" },
  { key: "THU", label: "Thursday" },
  { key: "FRI", label: "Friday" },
  { key: "SAT", label: "Saturday" },
];

const PERIOD_ROWS: ReadonlyArray<{
  periodNumber: number;
  label: string;
  startTime: string;
  endTime: string;
  isBreak?: boolean;
}> = [
  { periodNumber: 1, label: "08:00 - 08:45", startTime: "08:00", endTime: "08:45" },
  { periodNumber: 2, label: "08:45 - 09:30", startTime: "08:45", endTime: "09:30" },
  { periodNumber: 3, label: "09:30 - 10:15", startTime: "09:30", endTime: "10:15" },
  { periodNumber: 0, label: "10:15 - 10:30", startTime: "10:15", endTime: "10:30", isBreak: true },
  { periodNumber: 4, label: "10:30 - 11:15", startTime: "10:30", endTime: "11:15" },
  { periodNumber: 5, label: "11:15 - 12:00", startTime: "11:15", endTime: "12:00" },
  { periodNumber: 6, label: "12:00 - 12:45", startTime: "12:00", endTime: "12:45" },
  { periodNumber: 7, label: "12:45 - 01:30", startTime: "12:45", endTime: "13:30" },
];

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
  "Computer",
  "Hindi",
  "Arts",
  "Physical Education",
  "Activity",
];
const ACADEMIC_YEARS = ["2025 - 2026", "2026 - 2027", "2024 - 2025"];

function getSubjectColorClasses(subject: string): {
  card: string;
  dot: string;
} {
  const s = subject.toLowerCase();
  if (s.includes("math")) {
    return {
      card: "bg-[#F3EEFF] border-[#DCD0FF] text-[#4C1D95] dark:bg-[#231942] dark:border-[#4C3D8F] dark:text-[#DDD6FE]",
      dot: "bg-[#7A38E5]",
    };
  }
  if (s.includes("science") && !s.includes("social") && !s.includes("comp")) {
    return {
      card: "bg-emerald-50 border-emerald-200 text-emerald-900 dark:bg-emerald-950/45 dark:border-emerald-800/60 dark:text-emerald-200",
      dot: "bg-emerald-500",
    };
  }
  if (s.includes("english")) {
    return {
      card: "bg-orange-50 border-orange-200 text-orange-900 dark:bg-orange-950/45 dark:border-orange-800/60 dark:text-orange-200",
      dot: "bg-orange-500",
    };
  }
  if (s.includes("social") || s.includes("history") || s.includes("geo")) {
    return {
      card: "bg-lime-50 border-lime-200 text-lime-900 dark:bg-lime-950/45 dark:border-lime-800/60 dark:text-lime-200",
      dot: "bg-lime-500",
    };
  }
  if (s.includes("comp")) {
    return {
      card: "bg-sky-50 border-sky-200 text-sky-900 dark:bg-sky-950/45 dark:border-sky-800/60 dark:text-sky-200",
      dot: "bg-sky-500",
    };
  }
  if (s.includes("hindi")) {
    return {
      card: "bg-rose-50 border-rose-200 text-rose-900 dark:bg-rose-950/45 dark:border-rose-800/60 dark:text-rose-200",
      dot: "bg-rose-500",
    };
  }
  if (s.includes("art")) {
    return {
      card: "bg-fuchsia-50 border-fuchsia-200 text-fuchsia-900 dark:bg-fuchsia-950/45 dark:border-fuchsia-800/60 dark:text-fuchsia-200",
      dot: "bg-fuchsia-500",
    };
  }
  if (s.includes("phys") || s.includes("p.e")) {
    return {
      card: "bg-amber-50 border-amber-200 text-amber-900 dark:bg-amber-950/45 dark:border-amber-800/60 dark:text-amber-200",
      dot: "bg-amber-500",
    };
  }
  return {
    card: "bg-slate-50 border-slate-200 text-slate-800 dark:bg-slate-800/70 dark:border-slate-700 dark:text-slate-200",
    dot: "bg-slate-500",
  };
}

export function TeachersTimetablePanel({
  teachers,
  availableClasses,
  availableSections,
  availableSubjects,
  canEdit,
  onNotify,
}: TeachersTimetablePanelProps) {
  const classOptions = availableClasses.length > 0 ? availableClasses : DEFAULT_CLASSES;
  const sectionOptions = availableSections.length > 0 ? availableSections : DEFAULT_SECTIONS;
  const subjectOptions = availableSubjects.length > 0 ? availableSubjects : DEFAULT_SUBJECTS;

  const [slots, setSlots] = useState<TimetableSlotItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [academicYear, setAcademicYear] = useState<string>(ACADEMIC_YEARS[0]!);
  const [selectedClass, setSelectedClass] = useState<string>(classOptions[0] ?? "Class VI");
  const [selectedSection, setSelectedSection] = useState<string>(sectionOptions[0] ?? "A");
  const [viewMode, setViewMode] = useState<"CLASS" | "TEACHER" | "SUBJECT">("CLASS");
  const [selectedTeacherFilter, setSelectedTeacherFilter] = useState<string>(
    teachers[0]?.fullName ?? "",
  );
  const [selectedSubjectFilter, setSelectedSubjectFilter] = useState<string>(
    subjectOptions[0] ?? "Mathematics",
  );
  const [editMode, setEditMode] = useState(false);
  const [generating, setGenerating] = useState(false);

  // Slot editor modal
  const [editingCell, setEditingCell] = useState<{
    dayOfWeek: TimetableSlotItem["dayOfWeek"];
    periodNumber: number;
    startTime: string;
    endTime: string;
    existing?: TimetableSlotItem;
  } | null>(null);
  const [slotSubject, setSlotSubject] = useState<string>(subjectOptions[0] ?? "Mathematics");
  const [slotTeacher, setSlotTeacher] = useState<string>(teachers[0]?.fullName ?? "");
  const [slotRoom, setSlotRoom] = useState<string>("");
  const [slotSaving, setSlotSaving] = useState(false);

  // Copy modal
  const [copyOpen, setCopyOpen] = useState(false);
  const [copySourceClass, setCopySourceClass] = useState<string>(classOptions[0] ?? "Class I");
  const [copySourceSection, setCopySourceSection] = useState<string>(sectionOptions[0] ?? "A");

  useEffect(() => {
    let active = true;
    const loadSlots = async () => {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/school/academics?academicYear=${encodeURIComponent(academicYear)}`,
        );
        if (res.ok) {
          const json = await res.json();
          if (active && Array.isArray(json?.snapshot?.timetableSlots)) {
            setSlots(json.snapshot.timetableSlots as TimetableSlotItem[]);
          }
        }
      } catch {
        // Keep empty slots if academics API unavailable
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadSlots();
    return () => {
      active = false;
    };
  }, [academicYear]);

  // Conflict count: same teacher, same dayOfWeek + periodNumber in different classes
  const conflictsCount = useMemo(() => {
    const seen = new Map<string, string>();
    let conflicts = 0;
    for (const s of slots) {
      if (!s.teacherName) continue;
      const key = `${s.teacherName}__${s.dayOfWeek}__${s.periodNumber}`;
      const clsKey = `${s.className}-${s.sectionName}`;
      const prev = seen.get(key);
      if (prev && prev !== clsKey) {
        conflicts += 1;
      } else {
        seen.set(key, clsKey);
      }
    }
    return conflicts;
  }, [slots]);

  const kpis = useMemo(() => {
    const classSet = new Set(slots.map((s) => `${s.className}-${s.sectionName}`));
    const teacherSet = new Set(
      slots.map((s) => s.teacherName).filter((t): t is string => Boolean(t)),
    );
    const totalPossible = Math.max(1, classOptions.length * 42);
    const rate = slots.length > 0 ? Math.min(100, Math.round((slots.length / totalPossible) * 100)) : 0;

    return {
      totalClasses: Math.max(classOptions.length, classSet.size),
      totalPeriods: slots.length,
      teachersAssigned: teacherSet.size || teachers.filter((t) => t.allocations.length > 0).length,
      allocationRate: rate || (teachers.length > 0 ? 98 : 0),
      conflicts: conflictsCount,
    };
  }, [slots, classOptions.length, teachers, conflictsCount]);

  // Visible slots based on viewMode
  const visibleSlotsMap = useMemo(() => {
    const map = new Map<string, TimetableSlotItem>();
    for (const s of slots) {
      if (viewMode === "CLASS") {
        if (s.className === selectedClass && s.sectionName === selectedSection) {
          map.set(`${s.dayOfWeek}__${s.periodNumber}`, s);
        }
      } else if (viewMode === "TEACHER") {
        if (s.teacherName === selectedTeacherFilter) {
          map.set(`${s.dayOfWeek}__${s.periodNumber}`, s);
        }
      } else {
        if (s.subjectName === selectedSubjectFilter) {
          map.set(`${s.dayOfWeek}__${s.periodNumber}`, s);
        }
      }
    }
    return map;
  }, [
    slots,
    viewMode,
    selectedClass,
    selectedSection,
    selectedTeacherFilter,
    selectedSubjectFilter,
  ]);

  const handleSaveSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCell || !canEdit) return;
    setSlotSaving(true);
    try {
      const res = await fetch("/api/school/academics", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "UPSERT_TIMETABLE_SLOT",
          id: editingCell.existing?.id,
          academicYear,
          className: selectedClass,
          sectionName: selectedSection,
          dayOfWeek: editingCell.dayOfWeek,
          periodNumber: editingCell.periodNumber,
          startTime: editingCell.startTime,
          endTime: editingCell.endTime,
          subjectName: slotSubject,
          subjectCode: slotSubject.slice(0, 4).toUpperCase(),
          teacherName: slotTeacher || null,
          roomNumber: slotRoom || null,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        onNotify("error", json?.error?.message || "Failed to save timetable slot.");
        return;
      }
      if (Array.isArray(json?.snapshot?.timetableSlots)) {
        setSlots(json.snapshot.timetableSlots as TimetableSlotItem[]);
      }
      setEditingCell(null);
      onNotify("success", "Timetable slot saved.");
    } catch {
      onNotify("error", "Network error while saving timetable slot.");
    } finally {
      setSlotSaving(false);
    }
  };

  const handleDeleteSlot = async (slotId: string) => {
    if (!canEdit) return;
    setSlotSaving(true);
    try {
      const res = await fetch("/api/school/academics", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "DELETE_TIMETABLE_SLOT", slotId }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(json?.snapshot?.timetableSlots)) {
        setSlots(json.snapshot.timetableSlots as TimetableSlotItem[]);
        setEditingCell(null);
        onNotify("success", "Timetable slot removed.");
      }
    } finally {
      setSlotSaving(false);
    }
  };

  const handleGenerateTimetable = async () => {
    if (!canEdit) return;
    setGenerating(true);
    try {
      const matchingTeachers = teachers.filter((t) =>
        t.allocations.some(
          (a) => a.className === selectedClass && a.sectionName === selectedSection,
        ),
      );
      const pool: Array<{ subject: string; teacher: string }> = [];
      for (const t of matchingTeachers) {
        for (const a of t.allocations) {
          if (a.className === selectedClass && a.sectionName === selectedSection && a.subjectName) {
            pool.push({ subject: a.subjectName, teacher: t.fullName });
          }
        }
      }
      if (pool.length === 0) {
        subjectOptions.slice(0, 7).forEach((subj, i) => {
          pool.push({
            subject: subj,
            teacher: teachers[i % Math.max(1, teachers.length)]?.fullName ?? "Assigned Faculty",
          });
        });
      }

      const activePeriods = PERIOD_ROWS.filter((p) => !p.isBreak);
      let latestSlots = slots;
      let idx = 0;

      for (const day of DAYS) {
        for (const period of activePeriods) {
          const item = pool[idx % pool.length]!;
          idx += 1;
          // Avoid teacher conflict if another class already uses this teacher at same day+period
          const conflict = latestSlots.some(
            (s) =>
              s.dayOfWeek === day.key &&
              s.periodNumber === period.periodNumber &&
              s.teacherName === item.teacher &&
              !(s.className === selectedClass && s.sectionName === selectedSection),
          );
          const resolvedTeacher = conflict
            ? teachers.find(
                (t) =>
                  !latestSlots.some(
                    (s) =>
                      s.dayOfWeek === day.key &&
                      s.periodNumber === period.periodNumber &&
                      s.teacherName === t.fullName,
                  ),
              )?.fullName ?? item.teacher
            : item.teacher;

          const res = await fetch("/api/school/academics", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "UPSERT_TIMETABLE_SLOT",
              academicYear,
              className: selectedClass,
              sectionName: selectedSection,
              dayOfWeek: day.key,
              periodNumber: period.periodNumber,
              startTime: period.startTime,
              endTime: period.endTime,
              subjectName: item.subject,
              subjectCode: item.subject.slice(0, 4).toUpperCase(),
              teacherName: resolvedTeacher,
            }),
          });
          if (res.ok) {
            const json = await res.json();
            if (Array.isArray(json?.snapshot?.timetableSlots)) {
              latestSlots = json.snapshot.timetableSlots as TimetableSlotItem[];
            }
          }
        }
      }

      setSlots(latestSlots);
      onNotify(
        "success",
        `Generated weekly timetable for ${selectedClass} – ${selectedSection}.`,
      );
    } catch {
      onNotify("error", "Failed to generate timetable.");
    } finally {
      setGenerating(false);
    }
  };

  const handleResetTimetable = async () => {
    if (!canEdit) return;
    const classSlots = slots.filter(
      (s) => s.className === selectedClass && s.sectionName === selectedSection,
    );
    if (classSlots.length === 0) return;

    setGenerating(true);
    try {
      let latest = slots;
      for (const s of classSlots) {
        const res = await fetch("/api/school/academics", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "DELETE_TIMETABLE_SLOT", slotId: s.id }),
        });
        if (res.ok) {
          const json = await res.json();
          if (Array.isArray(json?.snapshot?.timetableSlots)) {
            latest = json.snapshot.timetableSlots as TimetableSlotItem[];
          }
        }
      }
      setSlots(latest);
      onNotify("success", `Reset timetable for ${selectedClass} – ${selectedSection}.`);
    } finally {
      setGenerating(false);
    }
  };

  const handleCopyFromExisting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    const sourceSlots = slots.filter(
      (s) => s.className === copySourceClass && s.sectionName === copySourceSection,
    );
    if (sourceSlots.length === 0) {
      onNotify("error", `No timetable slots found in ${copySourceClass} – ${copySourceSection}.`);
      return;
    }

    setGenerating(true);
    setCopyOpen(false);
    try {
      let latest = slots;
      for (const s of sourceSlots) {
        const res = await fetch("/api/school/academics", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "UPSERT_TIMETABLE_SLOT",
            academicYear,
            className: selectedClass,
            sectionName: selectedSection,
            dayOfWeek: s.dayOfWeek,
            periodNumber: s.periodNumber,
            startTime: s.startTime,
            endTime: s.endTime,
            subjectName: s.subjectName,
            subjectCode: s.subjectCode ?? s.subjectName.slice(0, 4).toUpperCase(),
            teacherName: s.teacherName ?? null,
            roomNumber: s.roomNumber ?? null,
          }),
        });
        if (res.ok) {
          const json = await res.json();
          if (Array.isArray(json?.snapshot?.timetableSlots)) {
            latest = json.snapshot.timetableSlots as TimetableSlotItem[];
          }
        }
      }
      setSlots(latest);
      onNotify(
        "success",
        `Copied timetable from ${copySourceClass} – ${copySourceSection} to ${selectedClass} – ${selectedSection}.`,
      );
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* 5 Colorful KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <div className="rounded-2xl border border-[#E5DCFF] bg-gradient-to-br from-[#F7F3FF] to-white p-3.5 shadow-xs dark:border-[#31255A] dark:from-[#1B1434] dark:to-[#0F172A]">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFE6FF] text-[#7A38E5] dark:bg-[#2A1D52] dark:text-[#C4B5FD]">
              <Calendar className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {kpis.totalClasses}
              </p>
              <p className="text-[11px] font-semibold text-[#5E6288] dark:text-[#94A3B8]">
                Total Classes
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-emerald-200/80 bg-gradient-to-br from-emerald-50 to-white p-3.5 shadow-xs dark:border-emerald-900/60 dark:from-emerald-950/35 dark:to-[#0F172A]">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300">
              <Layers className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {kpis.totalPeriods}
              </p>
              <p className="text-[11px] font-semibold text-[#5E6288] dark:text-[#94A3B8]">
                Total Periods
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-amber-200/80 bg-gradient-to-br from-amber-50 to-white p-3.5 shadow-xs dark:border-amber-900/60 dark:from-amber-950/35 dark:to-[#0F172A]">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300">
              <Users className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {kpis.teachersAssigned}
              </p>
              <p className="text-[11px] font-semibold text-[#5E6288] dark:text-[#94A3B8]">
                Teachers Assigned
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-sky-200/80 bg-gradient-to-br from-sky-50 to-white p-3.5 shadow-xs dark:border-sky-900/60 dark:from-sky-950/35 dark:to-[#0F172A]">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-700 dark:bg-sky-900/50 dark:text-sky-300">
              <Clock className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {kpis.allocationRate}%
              </p>
              <p className="text-[11px] font-semibold text-[#5E6288] dark:text-[#94A3B8]">
                Allocation Rate
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-teal-200/80 bg-gradient-to-br from-teal-50 to-white p-3.5 shadow-xs dark:border-teal-900/60 dark:from-teal-950/35 dark:to-[#0F172A]">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-100 text-teal-700 dark:bg-teal-900/50 dark:text-teal-300">
              {kpis.conflicts > 0 ? (
                <AlertTriangle className="h-5 w-5 text-amber-600" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
              )}
            </div>
            <div>
              <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
                {kpis.conflicts}
              </p>
              <p className="text-[11px] font-semibold text-[#5E6288] dark:text-[#94A3B8]">
                Conflicts
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Main Two-Column Timetable Workspace */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Left Card: Generate / Manage Timetable */}
        <div className="xl:col-span-3 rounded-[20px] border border-[#E2E8F0] bg-white p-4 sm:p-5 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A] space-y-3.5">
          <div className="flex items-center gap-2.5 pb-3 border-b border-[#F1F5F9] dark:border-[#1E293B]">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
              <Settings className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                Generate / Manage Timetable
              </h2>
              <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                Create or update timetable for a class, section or teacher.
              </p>
            </div>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <label
                htmlFor="tt-year"
                className="block font-bold text-[#334155] dark:text-[#CBD5E1] mb-1"
              >
                Academic Year <span className="text-rose-500">*</span>
              </label>
              <select
                id="tt-year"
                value={academicYear}
                onChange={(e) => setAcademicYear(e.target.value)}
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
                htmlFor="tt-class"
                className="block font-bold text-[#334155] dark:text-[#CBD5E1] mb-1"
              >
                Class <span className="text-rose-500">*</span>
              </label>
              <select
                id="tt-class"
                value={selectedClass}
                onChange={(e) => setSelectedClass(e.target.value)}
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
                htmlFor="tt-section"
                className="block font-bold text-[#334155] dark:text-[#CBD5E1] mb-1"
              >
                Section <span className="text-rose-500">*</span>
              </label>
              <select
                id="tt-section"
                value={selectedSection}
                onChange={(e) => setSelectedSection(e.target.value)}
                className="w-full rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] px-3 py-2 text-xs font-semibold text-[#0F172A] dark:border-[#334155] dark:bg-[#070C18] dark:text-[#F8FAFC]"
              >
                {sectionOptions.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="tt-type"
                className="block font-bold text-[#334155] dark:text-[#CBD5E1] mb-1"
              >
                Timetable Type
              </label>
              <select
                id="tt-type"
                value={viewMode}
                onChange={(e) =>
                  setViewMode(e.target.value as "CLASS" | "TEACHER" | "SUBJECT")
                }
                className="w-full rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] px-3 py-2 text-xs font-semibold text-[#0F172A] dark:border-[#334155] dark:bg-[#070C18] dark:text-[#F8FAFC]"
              >
                <option value="CLASS">Class Timetable</option>
                <option value="TEACHER">Teacher Timetable</option>
                <option value="SUBJECT">Subject Timetable</option>
              </select>
            </div>
          </div>

          {canEdit && (
            <div className="space-y-2 pt-2">
              <button
                type="button"
                disabled={generating}
                onClick={() => void handleGenerateTimetable()}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] px-4 py-2.5 text-xs font-extrabold text-white shadow-[0_6px_16px_rgba(122,56,229,0.28)] transition hover:opacity-95 disabled:opacity-50 cursor-pointer"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                {generating ? "Generating..." : "Generate Timetable"}
              </button>

              <button
                type="button"
                onClick={() => setEditMode((prev) => !prev)}
                className={`flex w-full items-center justify-center gap-2 rounded-xl border px-4 py-2 text-xs font-bold transition cursor-pointer ${
                  editMode
                    ? "border-[#7A38E5] bg-[#F6F2FF] text-[#7A38E5] dark:border-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]"
                    : "border-[#DCE1F2] bg-white text-[#35395E] hover:bg-[#FAF9FE] dark:border-[#334155] dark:bg-[#070C18] dark:text-[#E2E8F0]"
                }`}
              >
                <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                {editMode ? "Done Editing" : "Edit Timetable"}
              </button>

              <button
                type="button"
                onClick={() => setCopyOpen(true)}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#DCE1F2] bg-white px-4 py-2 text-xs font-bold text-[#35395E] hover:bg-[#FAF9FE] dark:border-[#334155] dark:bg-[#070C18] dark:text-[#E2E8F0] cursor-pointer"
              >
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                Copy from Existing
              </button>

              <button
                type="button"
                disabled={generating}
                onClick={() => void handleResetTimetable()}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-rose-200 bg-white px-4 py-2 text-xs font-bold text-rose-600 hover:bg-rose-50 dark:border-rose-900/60 dark:bg-[#070C18] dark:text-rose-400 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Reset Timetable
              </button>
            </div>
          )}
        </div>

        {/* Right Card: Weekly Timetable Grid */}
        <div className="xl:col-span-9 rounded-[20px] border border-[#E2E8F0] bg-white p-4 sm:p-5 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#F1F5F9] dark:border-[#1E293B]">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setViewMode("CLASS")}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
                  viewMode === "CLASS"
                    ? "bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] text-white shadow-sm"
                    : "border border-[#E2E8F0] bg-[#FAF9FE] text-[#475569] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#CBD5E1]"
                }`}
              >
                <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                Class Timetable
              </button>
              <button
                type="button"
                onClick={() => setViewMode("TEACHER")}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
                  viewMode === "TEACHER"
                    ? "bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] text-white shadow-sm"
                    : "border border-[#E2E8F0] bg-[#FAF9FE] text-[#475569] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#CBD5E1]"
                }`}
              >
                <Users className="h-3.5 w-3.5" aria-hidden="true" />
                Teacher Timetable
              </button>
              <button
                type="button"
                onClick={() => setViewMode("SUBJECT")}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
                  viewMode === "SUBJECT"
                    ? "bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] text-white shadow-sm"
                    : "border border-[#E2E8F0] bg-[#FAF9FE] text-[#475569] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#CBD5E1]"
                }`}
              >
                <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                Subject Timetable
              </button>
            </div>

            <div className="flex items-center gap-2">
              {viewMode === "CLASS" && (
                <span className="rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] px-3 py-1.5 text-xs font-bold text-[#0F172A] dark:border-[#334155] dark:bg-[#070C18] dark:text-[#F8FAFC]">
                  {selectedClass} – {selectedSection}
                </span>
              )}
              {viewMode === "TEACHER" && (
                <select
                  aria-label="Select teacher for timetable"
                  value={selectedTeacherFilter}
                  onChange={(e) => setSelectedTeacherFilter(e.target.value)}
                  className="rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] px-3 py-1.5 text-xs font-bold text-[#0F172A] dark:border-[#334155] dark:bg-[#070C18] dark:text-[#F8FAFC]"
                >
                  {teachers.map((t) => (
                    <option key={t.id} value={t.fullName}>
                      {t.fullName}
                    </option>
                  ))}
                </select>
              )}
              {viewMode === "SUBJECT" && (
                <select
                  aria-label="Select subject for timetable"
                  value={selectedSubjectFilter}
                  onChange={(e) => setSelectedSubjectFilter(e.target.value)}
                  className="rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] px-3 py-1.5 text-xs font-bold text-[#0F172A] dark:border-[#334155] dark:bg-[#070C18] dark:text-[#F8FAFC]"
                >
                  {subjectOptions.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          <div className="overflow-x-auto mt-3">
            {loading ? (
              <div className="py-12 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
                Loading timetable schedule...
              </div>
            ) : (
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E2E8F0] text-[11px] font-bold text-[#475569] dark:border-[#1E293B] dark:text-[#94A3B8]">
                    <th className="py-2.5 px-2 w-28">Time / Day</th>
                    {DAYS.map((d) => (
                      <th key={d.key} className="py-2.5 px-1.5 text-center min-w-[115px]">
                        {d.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
                  {PERIOD_ROWS.map((row) => {
                    if (row.isBreak) {
                      return (
                        <tr key="short-break">
                          <td className="py-2 px-2 font-semibold text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                            {row.label}
                          </td>
                          <td colSpan={6} className="py-1.5 px-1.5">
                            <div className="flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#EFE6FF] via-[#E8EDFF] to-[#EFE6FF] py-2 text-xs font-extrabold text-[#572EE6] dark:from-[#231942] dark:via-[#1E293B] dark:to-[#231942] dark:text-[#C4B5FD]">
                              Short Break
                            </div>
                          </td>
                        </tr>
                      );
                    }

                    return (
                      <tr key={`period-${row.periodNumber}`}>
                        <td className="py-2 px-2 font-semibold text-[11px] text-[#475569] dark:text-[#94A3B8]">
                          {row.label}
                        </td>
                        {DAYS.map((d) => {
                          const slot = visibleSlotsMap.get(`${d.key}__${row.periodNumber}`);
                          const colors = slot
                            ? getSubjectColorClasses(slot.subjectName)
                            : null;
                          return (
                            <td key={`${d.key}-${row.periodNumber}`} className="p-1">
                              <button
                                type="button"
                                disabled={!canEdit && !slot}
                                onClick={() => {
                                  if (!canEdit) return;
                                  setSlotSubject(
                                    slot?.subjectName ?? subjectOptions[0] ?? "Mathematics",
                                  );
                                  setSlotTeacher(
                                    slot?.teacherName ?? teachers[0]?.fullName ?? "",
                                  );
                                  setSlotRoom(slot?.roomNumber ?? "");
                                  setEditingCell({
                                    dayOfWeek: d.key,
                                    periodNumber: row.periodNumber,
                                    startTime: row.startTime,
                                    endTime: row.endTime,
                                    existing: slot,
                                  });
                                }}
                                className={`w-full rounded-xl border p-2 text-left transition ${
                                  slot && colors
                                    ? `${colors.card} ${canEdit ? "hover:ring-2 hover:ring-[#7A38E5] cursor-pointer" : ""}`
                                    : `border-dashed border-[#E2E8F0] bg-[#FAF9FE]/60 text-[#94A3B8] dark:border-[#334155] dark:bg-[#0B1221] ${
                                        canEdit
                                          ? "hover:border-[#7A38E5] hover:text-[#7A38E5] cursor-pointer"
                                          : ""
                                      }`
                                }`}
                              >
                                {slot ? (
                                  <div>
                                    <p className="text-[11px] font-extrabold truncate">
                                      {slot.subjectName}
                                    </p>
                                    <p className="text-[10px] opacity-80 truncate">
                                      {viewMode === "CLASS"
                                        ? slot.teacherName || "Unassigned"
                                        : `${slot.className} – ${slot.sectionName}`}
                                    </p>
                                  </div>
                                ) : (
                                  <span className="block text-center text-[10px] py-1.5">
                                    {editMode ? "+ Assign" : "—"}
                                  </span>
                                )}
                              </button>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          {/* Footer: Subject Color Legend & Print */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#F1F5F9] pt-3 dark:border-[#1E293B]">
            <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold text-[#475569] dark:text-[#94A3B8]">
              <span>Subject Color:</span>
              {[
                "Mathematics",
                "Science",
                "English",
                "Social Science",
                "Computer",
                "Hindi",
                "Arts",
                "P.E.",
              ].map((s) => {
                const c = getSubjectColorClasses(s);
                return (
                  <span key={s} className="inline-flex items-center gap-1">
                    <span className={`h-2.5 w-2.5 rounded-xs ${c.dot}`} aria-hidden="true" />
                    {s}
                  </span>
                );
              })}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE1F2] bg-white px-3 py-1.5 text-xs font-bold text-[#35395E] hover:bg-[#FAF9FE] dark:border-[#334155] dark:bg-[#070C18] dark:text-[#E2E8F0] cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5 text-[#4666E5]" aria-hidden="true" />
                Print Timetable
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Edit Slot Modal */}
      {editingCell && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-slot-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-2xl dark:border-[#334155] dark:bg-[#0F172A]">
            <div className="flex items-center justify-between border-b border-[#F1F5F9] pb-3 dark:border-[#1E293B]">
              <h3
                id="edit-slot-modal-title"
                className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]"
              >
                Edit Period {editingCell.periodNumber} ({editingCell.dayOfWeek})
              </h3>
              <button
                type="button"
                onClick={() => setEditingCell(null)}
                className="text-[#64748B] hover:text-[#0F172A] dark:text-[#94A3B8] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveSlot} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="block font-bold text-[#334155] dark:text-[#CBD5E1] mb-1">
                  Subject
                </label>
                <select
                  value={slotSubject}
                  onChange={(e) => setSlotSubject(e.target.value)}
                  className="w-full rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] px-3 py-2 text-xs dark:border-[#334155] dark:bg-[#070C18] dark:text-[#F8FAFC]"
                >
                  {subjectOptions.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold text-[#334155] dark:text-[#CBD5E1] mb-1">
                  Assigned Teacher
                </label>
                <select
                  value={slotTeacher}
                  onChange={(e) => setSlotTeacher(e.target.value)}
                  className="w-full rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] px-3 py-2 text-xs dark:border-[#334155] dark:bg-[#070C18] dark:text-[#F8FAFC]"
                >
                  <option value="">Unassigned</option>
                  {teachers.map((t) => (
                    <option key={t.id} value={t.fullName}>
                      {t.fullName} ({t.employeeCode})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold text-[#334155] dark:text-[#CBD5E1] mb-1">
                  Room (optional)
                </label>
                <input
                  type="text"
                  value={slotRoom}
                  onChange={(e) => setSlotRoom(e.target.value)}
                  placeholder="e.g. Room 204"
                  className="w-full rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] px-3 py-2 text-xs dark:border-[#334155] dark:bg-[#070C18] dark:text-[#F8FAFC]"
                />
              </div>

              <div className="flex items-center justify-between pt-2">
                {editingCell.existing ? (
                  <button
                    type="button"
                    disabled={slotSaving}
                    onClick={() => void handleDeleteSlot(editingCell.existing!.id)}
                    className="rounded-xl border border-rose-200 px-3 py-2 font-bold text-rose-600 hover:bg-rose-50 dark:border-rose-900/60 dark:text-rose-400 cursor-pointer"
                  >
                    Clear Slot
                  </button>
                ) : (
                  <span />
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingCell(null)}
                    className="rounded-xl border border-[#DCE1F2] px-4 py-2 font-bold text-[#475569] dark:border-[#334155] dark:text-[#94A3B8] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={slotSaving}
                    className="rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-4 py-2 font-bold text-white cursor-pointer disabled:opacity-50"
                  >
                    {slotSaving ? "Saving..." : "Save Slot"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Copy from Existing Modal */}
      {copyOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="copy-tt-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-sm rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-2xl dark:border-[#334155] dark:bg-[#0F172A]">
            <div className="flex items-center justify-between border-b border-[#F1F5F9] pb-3 dark:border-[#1E293B]">
              <h3
                id="copy-tt-modal-title"
                className="text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]"
              >
                Copy Timetable to {selectedClass} – {selectedSection}
              </h3>
              <button
                type="button"
                onClick={() => setCopyOpen(false)}
                className="text-[#64748B] hover:text-[#0F172A] dark:text-[#94A3B8] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCopyFromExisting} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="block font-bold text-[#334155] dark:text-[#CBD5E1] mb-1">
                  Source Class
                </label>
                <select
                  value={copySourceClass}
                  onChange={(e) => setCopySourceClass(e.target.value)}
                  className="w-full rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] px-3 py-2 text-xs dark:border-[#334155] dark:bg-[#070C18] dark:text-[#F8FAFC]"
                >
                  {classOptions.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold text-[#334155] dark:text-[#CBD5E1] mb-1">
                  Source Section
                </label>
                <select
                  value={copySourceSection}
                  onChange={(e) => setCopySourceSection(e.target.value)}
                  className="w-full rounded-xl border border-[#DCE1F2] bg-[#FAF9FE] px-3 py-2 text-xs dark:border-[#334155] dark:bg-[#070C18] dark:text-[#F8FAFC]"
                >
                  {sectionOptions.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCopyOpen(false)}
                  className="rounded-xl border border-[#DCE1F2] px-4 py-2 font-bold text-[#475569] dark:border-[#334155] dark:text-[#94A3B8] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-4 py-2 font-bold text-white cursor-pointer"
                >
                  Copy Timetable
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
