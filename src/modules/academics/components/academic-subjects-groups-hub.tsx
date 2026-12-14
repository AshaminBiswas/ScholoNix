"use client";

import React, { useDeferredValue, useMemo, useState } from "react";
import {
  BookOpen,
  Calculator,
  Check,
  FlaskConical,
  Globe,
  GraduationCap,
  Layers,
  Monitor,
  Palette,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
  type LucideIcon,
} from "lucide-react";
import type {
  AcademicClassNode,
  AcademicNavSection,
  AcademicSubjectRecord,
  AcademicWorkspaceSnapshot,
} from "@/modules/academics/types";
import { AddSubjectPage } from "./add-subject-page";

type SubjectCategory = "CORE" | "ELECTIVE" | "LAB" | "CO_SCHOLASTIC";

const INPUT_CLS =
  "w-full rounded-xl border border-[#CBD5E1] bg-[#FCFDFE] px-3 py-2 text-xs font-semibold text-[#1E293B] placeholder:text-[#64748B] transition-colors focus:border-[#6D28D9] focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/15 dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC] dark:placeholder:text-[#94A3B8] dark:focus:border-[#38BDF8]";

const CATEGORY_LABELS: Record<SubjectCategory, string> = {
  CORE: "Core",
  ELECTIVE: "Elective",
  LAB: "Lab",
  CO_SCHOLASTIC: "Co-Scholastic",
};

interface SubjectTheme {
  Icon: LucideIcon;
  topBar: string;
  iconBox: string;
  codePill: string;
  progressBar: string;
  cardBorderHover: string;
}

function getSubjectTheme(sub: AcademicSubjectRecord): SubjectTheme {
  const hay = `${sub.code} ${sub.name} ${sub.category}`.toLowerCase();
  if (/(math|calc|stat|account|arith|econ)/.test(hay)) {
    return {
      Icon: Calculator,
      topBar: "from-[#0284C7] via-[#38BDF8] to-[#22D3EE]",
      iconBox:
        "bg-gradient-to-br from-[#0284C7] to-[#0EA5E9] text-white shadow-[0_6px_16px_-4px_rgba(14,165,233,0.5)]",
      codePill:
        "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800/60",
      progressBar: "from-[#0284C7] to-[#22D3EE]",
      cardBorderHover: "hover:border-sky-300 dark:hover:border-sky-700",
    };
  }
  if (/(sci|phys|chem|bio|lab)/.test(hay) || sub.category === "LAB") {
    return {
      Icon: FlaskConical,
      topBar: "from-[#059669] via-[#10B981] to-[#34D399]",
      iconBox:
        "bg-gradient-to-br from-[#059669] to-[#10B981] text-white shadow-[0_6px_16px_-4px_rgba(16,185,129,0.5)]",
      codePill:
        "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/60",
      progressBar: "from-[#059669] to-[#34D399]",
      cardBorderHover: "hover:border-emerald-300 dark:hover:border-emerald-700",
    };
  }
  if (/(comp|tech|coding|info|cs|ai)/.test(hay)) {
    return {
      Icon: Monitor,
      topBar: "from-[#7C3AED] via-[#8B5CF6] to-[#A855F7]",
      iconBox:
        "bg-gradient-to-br from-[#7C3AED] to-[#A855F7] text-white shadow-[0_6px_16px_-4px_rgba(139,92,246,0.5)]",
      codePill:
        "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-800/60",
      progressBar: "from-[#7C3AED] to-[#A855F7]",
      cardBorderHover: "hover:border-violet-300 dark:hover:border-violet-700",
    };
  }
  if (/(social|hist|geo|civics|sst)/.test(hay)) {
    return {
      Icon: Globe,
      topBar: "from-[#2563EB] via-[#4F46E5] to-[#6366F1]",
      iconBox:
        "bg-gradient-to-br from-[#2563EB] to-[#4F46E5] text-white shadow-[0_6px_16px_-4px_rgba(79,70,229,0.5)]",
      codePill:
        "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800/60",
      progressBar: "from-[#2563EB] to-[#6366F1]",
      cardBorderHover: "hover:border-indigo-300 dark:hover:border-indigo-700",
    };
  }
  if (/(art|music|sport|skill|draw|craft|pe)/.test(hay) || sub.category === "CO_SCHOLASTIC") {
    return {
      Icon: Palette,
      topBar: "from-[#D97706] via-[#F59E0B] to-[#FBBF24]",
      iconBox:
        "bg-gradient-to-br from-[#D97706] to-[#F59E0B] text-white shadow-[0_6px_16px_-4px_rgba(245,158,11,0.5)]",
      codePill:
        "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/60",
      progressBar: "from-[#D97706] to-[#FBBF24]",
      cardBorderHover: "hover:border-amber-300 dark:hover:border-amber-700",
    };
  }
  if (/(lang|eng|hin|beng|san|fren|germ)/.test(hay)) {
    return {
      Icon: BookOpen,
      topBar: "from-[#E11D48] via-[#F43F5E] to-[#FB7185]",
      iconBox:
        "bg-gradient-to-br from-[#E11D48] to-[#F43F5E] text-white shadow-[0_6px_16px_-4px_rgba(244,63,94,0.5)]",
      codePill:
        "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/60",
      progressBar: "from-[#E11D48] to-[#FB7185]",
      cardBorderHover: "hover:border-rose-300 dark:hover:border-rose-700",
    };
  }
  return {
    Icon: GraduationCap,
    topBar: "from-[#EC4899] via-[#8B5CF6] to-[#3B82F6]",
    iconBox:
      "bg-gradient-to-br from-[#8B5CF6] to-[#EC4899] text-white shadow-[0_6px_16px_-4px_rgba(236,72,153,0.45)]",
    codePill:
      "bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200 dark:bg-fuchsia-950/60 dark:text-fuchsia-300 dark:border-fuchsia-800/60",
    progressBar: "from-[#EC4899] to-[#8B5CF6]",
    cardBorderHover: "hover:border-fuchsia-300 dark:hover:border-fuchsia-700",
  };
}

export function AcademicSubjectsGroupsHub({
  snapshot,
  canWrite,
  busy,
  defaultAddOpen = false,
  onMutate,
  onNavigateSection,
}: {
  snapshot: AcademicWorkspaceSnapshot;
  canWrite: boolean;
  busy: boolean;
  defaultAddOpen?: boolean;
  onMutate: (
    payload: Record<string, unknown>,
    okMsg: string,
  ) => Promise<AcademicWorkspaceSnapshot | void>;
  onNavigateSection: (sec: AcademicNavSection) => void;
}) {
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [categoryFilter, setCategoryFilter] = useState<"ALL" | SubjectCategory>("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "ARCHIVED">("ALL");
  const [addSubjectPageOpen, setAddSubjectPageOpen] = useState(defaultAddOpen);

  // Inline card edit state
  const [editingSubjectId, setEditingSubjectId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editCode, setEditCode] = useState("");
  const [editCategory, setEditCategory] = useState<SubjectCategory>("CORE");
  const [editMaxMarks, setEditMaxMarks] = useState(100);
  const [editPassMarks, setEditPassMarks] = useState(35);

  // Inline assign-classes drawer state
  const [assigningSubjectId, setAssigningSubjectId] = useState<string | null>(null);

  const orderedClasses = useMemo(
    () => [...snapshot.classes].sort((a, b) => a.displayOrder - b.displayOrder),
    [snapshot.classes],
  );

  const filteredSubjects = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return snapshot.subjects.filter((sub) => {
      if (categoryFilter !== "ALL" && sub.category !== categoryFilter) return false;
      if (statusFilter !== "ALL" && sub.status !== statusFilter) return false;
      if (!q) return true;
      return (
        sub.name.toLowerCase().includes(q) ||
        sub.code.toLowerCase().includes(q) ||
        CATEGORY_LABELS[sub.category].toLowerCase().includes(q)
      );
    });
  }, [snapshot.subjects, deferredSearch, categoryFilter, statusFilter]);

  const getAssignedClasses = (subjectId: string): AcademicClassNode[] =>
    orderedClasses.filter((cls) =>
      cls.subjects.some((m) => m.subjectId === subjectId && m.isActive !== false),
    );

  const openEditSubject = (sub: AcademicSubjectRecord) => {
    setAssigningSubjectId(null);
    setEditingSubjectId(sub.id);
    setEditName(sub.name);
    setEditCode(sub.code);
    setEditCategory(sub.category);
    setEditMaxMarks(sub.defaultMaxMarks);
    setEditPassMarks(sub.defaultPassMarks);
  };

  const handleSaveEdit = async (e: React.FormEvent, sub: AcademicSubjectRecord) => {
    e.preventDefault();
    if (!editName.trim() || !editCode.trim()) return;
    await onMutate(
      {
        action: "UPDATE_SUBJECT",
        subjectId: sub.id,
        name: editName.trim(),
        code: editCode.trim().toUpperCase(),
        category: editCategory,
        defaultMaxMarks: Math.max(1, Number(editMaxMarks) || 100),
        defaultPassMarks: Math.max(0, Number(editPassMarks) || 35),
      },
      `Updated subject "${editName.trim()}".`,
    );
    setEditingSubjectId(null);
  };

  const handleToggleClassMapping = async (
    cls: AcademicClassNode,
    sub: AcademicSubjectRecord,
    currentlyAssigned: boolean,
  ) => {
    if (currentlyAssigned) {
      await onMutate(
        {
          action: "REMOVE_CLASS_SUBJECT",
          classId: cls.id,
          subjectId: sub.id,
          academicYear: snapshot.activeAcademicYear,
        },
        `Removed ${sub.name} from ${cls.name}.`,
      );
    } else {
      await onMutate(
        {
          action: "ASSIGN_CLASS_SUBJECT",
          classId: cls.id,
          subjectId: sub.id,
          academicYear: snapshot.activeAcademicYear,
          weeklyPeriods: 5,
          maxMarks: sub.defaultMaxMarks,
          passMarks: sub.defaultPassMarks,
          isCompulsory: sub.category === "CORE",
        },
        `Assigned ${sub.name} to ${cls.name}.`,
      );
    }
  };

  if (addSubjectPageOpen && canWrite) {
    return (
      <AddSubjectPage
        snapshot={snapshot}
        embedded={true}
        onCancel={() => setAddSubjectPageOpen(false)}
        onNavigateSection={onNavigateSection}
        onMutate={onMutate}
        onCreated={() => setAddSubjectPageOpen(false)}
      />
    );
  }

  return (
    <div className="space-y-5">
      {/* 1. Calm, Eye-Friendly Colorful Command Toolbar */}
      <div className="rounded-[22px] border border-[#DCE3F5] bg-[#F8FAFF]/90 backdrop-blur-md p-4 sm:p-5 shadow-[0_6px_24px_-8px_rgba(79,70,229,0.1)] dark:border-[#1E293B] dark:bg-[#0D1326]/95">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#6D28D9] via-[#4F46E5] to-[#0284C7] text-white shadow-[0_6px_16px_-4px_rgba(79,70,229,0.45)]">
              <BookOpen className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg sm:text-xl font-black tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
                  Subjects
                </h1>
                <span className="rounded-full border border-[#DDD6FE] bg-[#EDE9FE] px-2.5 py-0.5 text-[11px] font-extrabold text-[#5B21B6] dark:border-[#4C2C96] dark:bg-[#1E1B4B] dark:text-[#DDD6FE]">
                  {filteredSubjects.length}
                </span>
              </div>
              <p className="text-xs font-semibold text-[#475569] dark:text-[#94A3B8]">
                Curriculum catalog for {snapshot.activeAcademicYear}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative w-full sm:w-56">
              <Search
                className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#64748B] dark:text-[#94A3B8]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search subject or code..."
                aria-label="Search subjects"
                className={`${INPUT_CLS} pl-9`}
              />
            </div>

            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as "ALL" | "ACTIVE" | "ARCHIVED")
              }
              className="rounded-xl border border-[#CBD5E1] bg-[#FCFDFE] px-3 py-2 text-xs font-semibold text-[#1E293B] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
            >
              <option value="ALL">All Status</option>
              <option value="ACTIVE">Active</option>
              <option value="ARCHIVED">Archived</option>
            </select>

            {canWrite && (
              <button
                type="button"
                onClick={() => setAddSubjectPageOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#6D28D9] via-[#4F46E5] to-[#0284C7] px-4 py-2 text-xs font-extrabold text-white shadow-[0_6px_16px_-4px_rgba(79,70,229,0.45)] transition-all duration-150 hover:brightness-110 active:scale-[0.98] cursor-pointer motion-reduce:transition-none"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add Subject</span>
              </button>
            )}
          </div>
        </div>

        {/* Soft Tinted Category Filter Pills */}
        <div className="mt-3.5 flex flex-wrap items-center gap-2 pt-3 border-t border-[#DCE3F5]/80 dark:border-[#334155]/60">
          {(
            [
              {
                id: "ALL",
                label: "All Categories",
                dot: "bg-indigo-500",
                activeCls:
                  "border-indigo-300 bg-indigo-50 text-indigo-800 dark:border-indigo-600 dark:bg-indigo-950/70 dark:text-indigo-200",
              },
              {
                id: "CORE",
                label: "Core",
                dot: "bg-violet-500",
                activeCls:
                  "border-violet-300 bg-violet-50 text-violet-800 dark:border-violet-600 dark:bg-violet-950/70 dark:text-violet-200",
              },
              {
                id: "ELECTIVE",
                label: "Elective",
                dot: "bg-sky-500",
                activeCls:
                  "border-sky-300 bg-sky-50 text-sky-800 dark:border-sky-600 dark:bg-sky-950/70 dark:text-sky-200",
              },
              {
                id: "LAB",
                label: "Lab",
                dot: "bg-emerald-500",
                activeCls:
                  "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-600 dark:bg-emerald-950/70 dark:text-emerald-200",
              },
              {
                id: "CO_SCHOLASTIC",
                label: "Co-Scholastic",
                dot: "bg-amber-500",
                activeCls:
                  "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-600 dark:bg-amber-950/70 dark:text-amber-200",
              },
            ] as const
          ).map((cat) => {
            const active = categoryFilter === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategoryFilter(cat.id)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-extrabold transition-all duration-150 cursor-pointer motion-reduce:transition-none ${
                  active
                    ? `${cat.activeCls} shadow-2xs`
                    : "border-[#DCE3F5] bg-[#FCFDFE]/90 text-[#475569] hover:border-[#A5B4FC] hover:text-[#3730A3] dark:border-[#334155] dark:bg-[#0F172A]/80 dark:text-[#CBD5E1] dark:hover:border-[#38BDF8]"
                }`}
              >
                <span className={`h-2 w-2 rounded-full ${cat.dot}`} />
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Colorful Subject Catalog Grid */}
      {filteredSubjects.length === 0 ? (
        <div className="rounded-[22px] border border-dashed border-[#CBD5E1] bg-[#F8FAFF]/85 backdrop-blur-md py-14 px-6 text-center dark:border-[#334155] dark:bg-[#0D1326]/85">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EDE9FE] text-[#6D28D9] dark:bg-[#1E1B4B] dark:text-[#C4B5FD]">
            <BookOpen className="h-6 w-6" />
          </div>
          <p className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            {snapshot.subjects.length === 0
              ? "No subjects added yet"
              : "No subjects match your filter"}
          </p>
          <p className="mt-1 text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
            {snapshot.subjects.length === 0
              ? "Click + Add Subject to build your school curriculum."
              : "Try clearing your search or selecting All Categories."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredSubjects.map((sub) => {
            const theme = getSubjectTheme(sub);
            const Icon = theme.Icon;
            const assignedClasses = getAssignedClasses(sub.id);
            const isEditing = editingSubjectId === sub.id;
            const isAssigning = assigningSubjectId === sub.id;
            const passPct =
              sub.defaultMaxMarks > 0
                ? Math.min(100, Math.round((sub.defaultPassMarks / sub.defaultMaxMarks) * 100))
                : 35;

            return (
              <article
                key={sub.id}
                className={`group relative overflow-hidden rounded-[20px] border border-[#DCE3F5] bg-[#FCFDFE] shadow-[0_6px_20px_-8px_rgba(79,70,229,0.08)] transition-all duration-200 hover:shadow-md dark:border-[#1E293B] dark:bg-[#0D1326] ${theme.cardBorderHover} motion-reduce:transition-none`}
              >
                {/* Colorful Top Stripe */}
                <div className={`h-1.5 w-full bg-gradient-to-r ${theme.topBar}`} />

                <div className="p-4 space-y-3.5">
                  {/* Card Header */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${theme.iconBox}`}
                      >
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <h2 className="truncate text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                          {sub.name}
                        </h2>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-black ${theme.codePill}`}
                          >
                            {sub.code}
                          </span>
                          <span className="rounded-full bg-[#F1F5F9] px-2 py-0.5 text-[10px] font-bold text-[#475569] dark:bg-[#1E293B] dark:text-[#CBD5E1]">
                            {CATEGORY_LABELS[sub.category]}
                          </span>
                        </div>
                      </div>
                    </div>

                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                        sub.status === "ACTIVE"
                          ? "bg-emerald-500/15 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"
                          : "bg-slate-200/70 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                      }`}
                    >
                      {sub.status}
                    </span>
                  </div>

                  {/* Marks Threshold Bar */}
                  <div className="rounded-xl bg-[#F8FAFC] p-2.5 dark:bg-[#0B1222]">
                    <div className="flex items-center justify-between text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                      <span>Max Marks: {sub.defaultMaxMarks}</span>
                      <span>Pass: {sub.defaultPassMarks}</span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E2E8F0] dark:bg-[#1E293B]">
                      <div
                        className={`h-full rounded-full bg-gradient-to-r ${theme.progressBar}`}
                        style={{ width: `${passPct}%` }}
                      />
                    </div>
                  </div>

                  {/* Assigned Classes Chips */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Layers className="h-3.5 w-3.5 text-[#64748B] dark:text-[#94A3B8] shrink-0" aria-hidden="true" />
                    {assignedClasses.length === 0 ? (
                      <span className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                        Not assigned to any class yet
                      </span>
                    ) : (
                      assignedClasses.slice(0, 4).map((cls) => (
                        <span
                          key={cls.id}
                          className="rounded-md bg-[#F1F5F9] px-2 py-0.5 text-[10px] font-bold text-[#334155] dark:bg-[#1E293B] dark:text-[#E2E8F0]"
                        >
                          {cls.name}
                        </span>
                      ))
                    )}
                    {assignedClasses.length > 4 && (
                      <span className="text-[10px] font-extrabold text-[#7C3AED] dark:text-[#C4B5FD]">
                        +{assignedClasses.length - 4} more
                      </span>
                    )}
                  </div>

                  {/* Inline Edit Form */}
                  {isEditing && canWrite && (
                    <form
                      onSubmit={(e) => void handleSaveEdit(e, sub)}
                      className="rounded-xl border border-[#DDD6FE] bg-[#FAF8FF] p-3 space-y-2 dark:border-[#3B2A73] dark:bg-[#151230]"
                    >
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          required
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          placeholder="Subject Name"
                          className={INPUT_CLS}
                        />
                        <input
                          type="text"
                          required
                          value={editCode}
                          onChange={(e) => setEditCode(e.target.value)}
                          placeholder="Code"
                          className={INPUT_CLS}
                        />
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        <select
                          value={editCategory}
                          onChange={(e) => setEditCategory(e.target.value as SubjectCategory)}
                          className={INPUT_CLS}
                        >
                          <option value="CORE">Core</option>
                          <option value="ELECTIVE">Elective</option>
                          <option value="LAB">Lab</option>
                          <option value="CO_SCHOLASTIC">Co-Scholastic</option>
                        </select>
                        <input
                          type="number"
                          min={1}
                          value={editMaxMarks}
                          onChange={(e) => setEditMaxMarks(Number(e.target.value) || 100)}
                          aria-label="Max marks"
                          className={INPUT_CLS}
                        />
                        <input
                          type="number"
                          min={0}
                          value={editPassMarks}
                          onChange={(e) => setEditPassMarks(Number(e.target.value) || 35)}
                          aria-label="Pass marks"
                          className={INPUT_CLS}
                        />
                      </div>
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditingSubjectId(null)}
                          className="rounded-lg px-2.5 py-1 text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8] cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={busy}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#7C3AED] px-3 py-1 text-[11px] font-extrabold text-white cursor-pointer"
                        >
                          <Check className="h-3 w-3" />
                          <span>Save</span>
                        </button>
                      </div>
                    </form>
                  )}

                  {/* Inline Class Assignment Picker */}
                  {isAssigning && canWrite && (
                    <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3 space-y-2 dark:border-sky-800/60 dark:bg-sky-950/30">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-extrabold text-sky-800 dark:text-sky-300">
                          Toggle Classes for {sub.name}
                        </span>
                        <button
                          type="button"
                          onClick={() => setAssigningSubjectId(null)}
                          className="text-[#64748B] hover:text-[#0F172A] dark:text-[#94A3B8] cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {orderedClasses.length === 0 ? (
                          <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">No classes available.</span>
                        ) : (
                          orderedClasses.map((cls) => {
                            const active = cls.subjects.some(
                              (m) => m.subjectId === sub.id && m.isActive !== false,
                            );
                            return (
                              <button
                                key={cls.id}
                                type="button"
                                disabled={busy}
                                onClick={() => void handleToggleClassMapping(cls, sub, active)}
                                className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                                  active
                                    ? "border-transparent bg-sky-600 text-white"
                                    : "border-[#CBD5E1] bg-white text-[#334155] hover:border-sky-500 dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#CBD5E1]"
                                }`}
                              >
                                {cls.name}
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>
                  )}

                  {/* Card Footer Actions */}
                  {canWrite && (
                    <div className="flex items-center justify-between gap-2 border-t border-[#F1F5F9] pt-2.5 dark:border-[#1E293B]">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingSubjectId(null);
                          setAssigningSubjectId(isAssigning ? null : sub.id);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#F8FAFC] px-2.5 py-1 text-[11px] font-bold text-[#334155] transition hover:bg-sky-50 hover:text-sky-700 dark:bg-[#162036] dark:text-[#CBD5E1] dark:hover:bg-sky-950/60 dark:hover:text-sky-300 cursor-pointer"
                      >
                        <Layers className="h-3 w-3" />
                        <span>Assign Classes</span>
                      </button>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          aria-label={`Edit ${sub.name}`}
                          onClick={() => openEditSubject(sub)}
                          className="rounded-lg p-1.5 text-[#64748B] transition hover:bg-violet-50 hover:text-violet-700 dark:text-[#94A3B8] dark:hover:bg-violet-950/60 dark:hover:text-violet-300 cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void onMutate(
                              {
                                action: "UPDATE_SUBJECT",
                                subjectId: sub.id,
                                status: sub.status === "ACTIVE" ? "ARCHIVED" : "ACTIVE",
                              },
                              `${sub.name} marked ${sub.status === "ACTIVE" ? "ARCHIVED" : "ACTIVE"}.`,
                            )
                          }
                          className="rounded-lg px-2 py-1 text-[11px] font-bold text-[#64748B] hover:bg-slate-100 dark:text-[#94A3B8] dark:hover:bg-slate-800 cursor-pointer"
                        >
                          {sub.status === "ACTIVE" ? "Archive" : "Activate"}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          aria-label={`Delete ${sub.name}`}
                          onClick={() =>
                            void onMutate(
                              { action: "DELETE_SUBJECT", subjectId: sub.id },
                              `Deleted subject "${sub.name}".`,
                            )
                          }
                          className="rounded-lg p-1.5 text-rose-500 transition hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
