"use client";

import React, { useMemo, useState } from "react";
import {
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardEdit,
  Clock,
  Eye,
  FileText,
  Layers,
  Megaphone,
  Pencil,
  PlayCircle,
  Plus,
  Search,
  Trash2,
  Zap,
} from "lucide-react";
import type { ExamRecord, ExamType, ExamsWorkspaceSnapshot } from "@/modules/exams/types";
import type { ExamsWorkspaceTab } from "./exams-dashboard-panel";

interface ManageExamsPanelProps {
  workspace: ExamsWorkspaceSnapshot;
  canManageStructure: boolean;
  canWriteMarks: boolean;
  busy: boolean;
  initialShowCreate?: boolean;
  onCreateExam: (input: {
    title: string;
    examType: ExamType;
    academicYear: string;
    term: string;
    classScope: string;
    startDate: string;
    endDate: string;
    description: string | null;
  }) => Promise<boolean>;
  onUpdateExam: (input: {
    examId: string;
    title: string;
    examType: ExamType;
    academicYear: string;
    term: string;
    classScope: string;
    startDate: string;
    endDate: string;
    description: string | null;
  }) => Promise<boolean>;
  onDeleteExams: (examIds: string[]) => Promise<void>;
  onNavigateTab: (tab: ExamsWorkspaceTab, examId: string) => void;
}

const CARD_SURFACE =
  "rounded-[20px] border border-[#DCE0F4] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]";
const INPUT_CLASS =
  "w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] placeholder:text-[#64748B] focus:border-[#7A38E5] focus:outline-none focus:ring-2 focus:ring-[#7A38E5]/20 dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC] dark:placeholder:text-[#7E87B5]";
const LABEL_CLASS =
  "mb-1 block text-[11px] font-bold uppercase tracking-wide text-[#475569] dark:text-[#94A3B8]";

type DerivedLifecycleStatus = "Upcoming" | "Ongoing" | "Completed";

function getDerivedStatus(exam: ExamRecord, todayIso: string): DerivedLifecycleStatus {
  if (exam.status === "PUBLISHED" || exam.endDate < todayIso) return "Completed";
  if (exam.startDate <= todayIso && exam.endDate >= todayIso) return "Ongoing";
  return "Upcoming";
}

function getDerivedStatusBadge(status: DerivedLifecycleStatus): string {
  if (status === "Completed") {
    return "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300";
  }
  if (status === "Ongoing") {
    return "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300";
  }
  return "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300";
}

function getExamTypeBadge(type?: ExamType): { label: string; cls: string } {
  switch (type) {
    case "UNIT_TEST":
      return {
        label: "Unit Test",
        cls: "bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300",
      };
    case "FINAL_EXAM":
      return {
        label: "Annual",
        cls: "bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300",
      };
    case "PRACTICAL":
      return {
        label: "Practical",
        cls: "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300",
      };
    default:
      return {
        label: "Term",
        cls: "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300",
      };
  }
}

function formatPeriod(start: string, end: string): string {
  const fmt = (iso: string) => {
    const d = new Date(`${iso}T00:00:00Z`);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
  };
  return start === end ? fmt(start) : `${fmt(start)} – ${fmt(end)}`;
}

export function ManageExamsPanel({
  workspace,
  canManageStructure,
  canWriteMarks,
  busy,
  initialShowCreate = false,
  onCreateExam,
  onUpdateExam,
  onDeleteExams,
  onNavigateTab,
}: ManageExamsPanelProps) {
  const todayIso = new Date().toISOString().slice(0, 10);

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [yearFilter, setYearFilter] = useState("ALL");
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [classFilter, setClassFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");

  // Selection & Pagination
  const [selectedDetailId, setSelectedDetailId] = useState<string>(
    workspace.exams[0]?.id ?? "",
  );
  const [checkedIds, setCheckedIds] = useState<Set<string>>(new Set());
  const [bulkAction, setBulkAction] = useState("DELETE");
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [page, setPage] = useState(1);

  // Create / Edit Form State
  const [formMode, setFormMode] = useState<"closed" | "create" | "edit">(
    initialShowCreate ? "create" : "closed",
  );
  const [editingExamId, setEditingExamId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [examType, setExamType] = useState<ExamType>("TERM_EXAM");
  const [academicYear, setAcademicYear] = useState(
    workspace.currentAcademicYear || "2025 – 2026",
  );
  const [term, setTerm] = useState(workspace.terms[0] ?? "Term 1");
  const [classScope, setClassScope] = useState("ALL");
  const [startDate, setStartDate] = useState("2026-03-10");
  const [endDate, setEndDate] = useState("2026-03-25");
  const [description, setDescription] = useState("");

  const kpis = useMemo(() => {
    let ongoing = 0;
    let upcoming = 0;
    let completed = 0;
    const types = new Set<string>();
    for (const ex of workspace.exams) {
      types.add(ex.examType ?? "TERM_EXAM");
      const st = getDerivedStatus(ex, todayIso);
      if (st === "Completed") completed += 1;
      else if (st === "Ongoing") ongoing += 1;
      else upcoming += 1;
    }
    return {
      total: workspace.exams.length,
      ongoing,
      upcoming,
      completed,
      examTypes: types.size,
    };
  }, [workspace.exams, todayIso]);

  const subjectCountByExam = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const p of workspace.papers) {
      const set = map.get(p.examId) ?? new Set<string>();
      set.add(p.subjectName);
      map.set(p.examId, set);
    }
    const counts: Record<string, number> = {};
    for (const [examId, set] of map.entries()) {
      counts[examId] = set.size;
    }
    return counts;
  }, [workspace.papers]);

  const academicYears = useMemo(() => {
    const set = new Set<string>();
    if (workspace.currentAcademicYear) set.add(workspace.currentAcademicYear);
    for (const ex of workspace.exams) set.add(ex.academicYear);
    return Array.from(set);
  }, [workspace.exams, workspace.currentAcademicYear]);

  const filteredExams = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return workspace.exams.filter((ex) => {
      const typeLabel = getExamTypeBadge(ex.examType).label.toLowerCase();
      if (
        q &&
        !ex.title.toLowerCase().includes(q) &&
        !(ex.description ?? "").toLowerCase().includes(q) &&
        !typeLabel.includes(q)
      ) {
        return false;
      }
      if (yearFilter !== "ALL" && ex.academicYear !== yearFilter) return false;
      if (typeFilter !== "ALL" && (ex.examType ?? "TERM_EXAM") !== typeFilter) return false;
      if (
        classFilter !== "ALL" &&
        ex.classScope !== "ALL" &&
        ex.classScope !== classFilter
      ) {
        return false;
      }
      if (statusFilter !== "ALL") {
        const st = getDerivedStatus(ex, todayIso);
        if (st.toUpperCase() !== statusFilter) return false;
      }
      return true;
    });
  }, [workspace.exams, searchQuery, yearFilter, typeFilter, classFilter, statusFilter, todayIso]);

  const totalPages = Math.max(1, Math.ceil(filteredExams.length / rowsPerPage));
  const safePage = Math.min(page, totalPages);
  const paginatedExams = filteredExams.slice(
    (safePage - 1) * rowsPerPage,
    safePage * rowsPerPage,
  );

  const selectedDetailExam = useMemo(
    () =>
      workspace.exams.find((e) => e.id === selectedDetailId) ??
      filteredExams[0] ??
      workspace.exams[0] ??
      null,
    [workspace.exams, filteredExams, selectedDetailId],
  );

  const openCreateForm = () => {
    setFormMode("create");
    setEditingExamId(null);
    setTitle("");
    setExamType("TERM_EXAM");
    setAcademicYear(workspace.currentAcademicYear || "2025 – 2026");
    setTerm(workspace.terms[0] ?? "Term 1");
    setClassScope("ALL");
    setStartDate("2026-03-10");
    setEndDate("2026-03-25");
    setDescription("");
  };

  const openEditForm = (ex: ExamRecord) => {
    setFormMode("edit");
    setEditingExamId(ex.id);
    setTitle(ex.title);
    setExamType(ex.examType ?? "TERM_EXAM");
    setAcademicYear(ex.academicYear);
    setTerm(ex.term);
    setClassScope(ex.classScope);
    setStartDate(ex.startDate);
    setEndDate(ex.endDate);
    setDescription(ex.description ?? "");
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (formMode === "edit" && editingExamId) {
      const ok = await onUpdateExam({
        examId: editingExamId,
        title,
        examType,
        academicYear,
        term,
        classScope,
        startDate,
        endDate,
        description: description.trim() || null,
      });
      if (ok) setFormMode("closed");
      return;
    }
    const ok = await onCreateExam({
      title,
      examType,
      academicYear,
      term,
      classScope,
      startDate,
      endDate,
      description: description.trim() || null,
    });
    if (ok) setFormMode("closed");
  };

  const allOnPageChecked =
    paginatedExams.length > 0 && paginatedExams.every((ex) => checkedIds.has(ex.id));

  const toggleSelectAll = () => {
    if (allOnPageChecked) {
      const next = new Set(checkedIds);
      for (const ex of paginatedExams) next.delete(ex.id);
      setCheckedIds(next);
    } else {
      const next = new Set(checkedIds);
      for (const ex of paginatedExams) next.add(ex.id);
      setCheckedIds(next);
    }
  };

  const handleBulkApply = async () => {
    if (bulkAction === "DELETE" && checkedIds.size > 0) {
      await onDeleteExams(Array.from(checkedIds));
      setCheckedIds(new Set());
    }
  };

  return (
    <div className="space-y-4">
      {/* 5 KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        <div className={CARD_SURFACE}>
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50 text-violet-600 dark:bg-violet-950/60 dark:text-violet-300">
              <CalendarDays className="h-5 w-5" />
            </span>
            <div>
              <p className="text-2xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{kpis.total}</p>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">Total Exams</p>
            </div>
          </div>
        </div>

        <div className={CARD_SURFACE}>
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300">
              <PlayCircle className="h-5 w-5" />
            </span>
            <div>
              <p className="text-2xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{kpis.ongoing}</p>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">Ongoing</p>
            </div>
          </div>
        </div>

        <div className={CARD_SURFACE}>
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-50 text-orange-600 dark:bg-orange-950/60 dark:text-orange-300">
              <Clock className="h-5 w-5" />
            </span>
            <div>
              <p className="text-2xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{kpis.upcoming}</p>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">Upcoming</p>
            </div>
          </div>
        </div>

        <div className={CARD_SURFACE}>
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300">
              <CheckCircle2 className="h-5 w-5" />
            </span>
            <div>
              <p className="text-2xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{kpis.completed}</p>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">Completed</p>
            </div>
          </div>
        </div>

        <div className={CARD_SURFACE}>
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300">
              <Layers className="h-5 w-5" />
            </span>
            <div>
              <p className="text-2xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{kpis.examTypes}</p>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">Exam Types</p>
            </div>
          </div>
        </div>
      </div>

      {/* Filter & Create Exam Bar */}
      <div className={`${CARD_SURFACE} flex flex-wrap items-end gap-3`}>
        <div className="min-w-[210px] flex-1">
          <label htmlFor="manage-search" className={LABEL_CLASS}>Search</label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#64748B] dark:text-[#94A3B8]" />
            <input
              id="manage-search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search exam by name or type..."
              className={`${INPUT_CLASS} pl-10`}
            />
          </div>
        </div>

        <div className="w-36">
          <label htmlFor="manage-filter-year" className={LABEL_CLASS}>Academic Year</label>
          <select
            id="manage-filter-year"
            value={yearFilter}
            onChange={(e) => {
              setYearFilter(e.target.value);
              setPage(1);
            }}
            className={INPUT_CLASS}
          >
            <option value="ALL">All Years</option>
            {academicYears.map((yr) => (
              <option key={yr} value={yr}>{yr}</option>
            ))}
          </select>
        </div>

        <div className="w-36">
          <label htmlFor="manage-filter-type" className={LABEL_CLASS}>Exam Type</label>
          <select
            id="manage-filter-type"
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value);
              setPage(1);
            }}
            className={INPUT_CLASS}
          >
            <option value="ALL">All Types</option>
            <option value="UNIT_TEST">Unit Test</option>
            <option value="TERM_EXAM">Term</option>
            <option value="FINAL_EXAM">Annual</option>
            <option value="PRACTICAL">Practical</option>
          </select>
        </div>

        <div className="w-36">
          <label htmlFor="manage-filter-class" className={LABEL_CLASS}>Class</label>
          <select
            id="manage-filter-class"
            value={classFilter}
            onChange={(e) => {
              setClassFilter(e.target.value);
              setPage(1);
            }}
            className={INPUT_CLASS}
          >
            <option value="ALL">All Classes</option>
            {workspace.classes.map((c) => (
              <option key={c.className} value={c.className}>{c.className}</option>
            ))}
          </select>
        </div>

        <div className="w-36">
          <label htmlFor="manage-filter-status" className={LABEL_CLASS}>Status</label>
          <select
            id="manage-filter-status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className={INPUT_CLASS}
          >
            <option value="ALL">All Status</option>
            <option value="UPCOMING">Upcoming</option>
            <option value="ONGOING">Ongoing</option>
            <option value="COMPLETED">Completed</option>
          </select>
        </div>

        {canManageStructure && (
          <button
            type="button"
            onClick={() => (formMode === "create" ? setFormMode("closed") : openCreateForm())}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-4 py-2.5 text-xs font-extrabold text-white shadow-xs hover:opacity-95"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Create Exam</span>
          </button>
        )}
      </div>

      {/* Create / Edit Exam Form */}
      {formMode !== "closed" && canManageStructure && (
        <form onSubmit={handleFormSubmit} className={CARD_SURFACE}>
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {formMode === "edit" ? "Edit Examination" : "Create New Examination"}
              </h2>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                Saved directly to the normalized <code>exams</code> table.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setFormMode("closed")}
              className="rounded-lg border border-slate-200 px-3 py-1 text-xs font-bold text-[#475569] dark:border-[#1E293B] dark:text-[#94A3B8]"
            >
              Cancel
            </button>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label htmlFor="exam-form-title" className={LABEL_CLASS}>Exam Title</label>
              <input
                id="exam-form-title"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Annual Examination"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="exam-form-type" className={LABEL_CLASS}>Exam Type</label>
              <select
                id="exam-form-type"
                value={examType}
                onChange={(e) => setExamType(e.target.value as ExamType)}
                className={INPUT_CLASS}
              >
                <option value="UNIT_TEST">Unit Test</option>
                <option value="TERM_EXAM">Term Exam</option>
                <option value="FINAL_EXAM">Annual / Final Exam</option>
                <option value="PRACTICAL">Practical</option>
              </select>
            </div>
            <div>
              <label htmlFor="exam-form-year" className={LABEL_CLASS}>Academic Year</label>
              <input
                id="exam-form-year"
                required
                value={academicYear}
                onChange={(e) => setAcademicYear(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="exam-form-term" className={LABEL_CLASS}>Term / Assessment</label>
              <input
                id="exam-form-term"
                required
                value={term}
                onChange={(e) => setTerm(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="exam-form-scope" className={LABEL_CLASS}>Applicable Classes</label>
              <select
                id="exam-form-scope"
                value={classScope}
                onChange={(e) => setClassScope(e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="ALL">All Classes</option>
                {workspace.classes.map((c) => (
                  <option key={c.className} value={c.className}>{c.className}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="exam-form-start" className={LABEL_CLASS}>Start Date</label>
              <input
                id="exam-form-start"
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="exam-form-end" className={LABEL_CLASS}>End Date</label>
              <input
                id="exam-form-end"
                type="date"
                required
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="exam-form-desc" className={LABEL_CLASS}>Description</label>
              <input
                id="exam-form-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Optional summary..."
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div className="mt-4 flex justify-end">
            <button
              type="submit"
              disabled={busy}
              className="rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-4 py-2 text-xs font-extrabold text-white shadow-xs hover:opacity-95 disabled:opacity-60"
            >
              {busy ? "Saving..." : formMode === "edit" ? "Update Exam" : "Save Exam"}
            </button>
          </div>
        </form>
      )}

      {/* 2-Column Content: Exams Table + Exam Details & Quick Actions */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Left: Exams Table */}
        <section className={`${CARD_SURFACE} xl:col-span-8`}>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] font-bold text-[#64748B] dark:border-[#1E293B] dark:text-[#94A3B8]">
                  <th className="py-2.5 pr-2">
                    <input
                      type="checkbox"
                      aria-label="Select all exams on page"
                      checked={allOnPageChecked}
                      onChange={toggleSelectAll}
                    />
                  </th>
                  <th className="py-2.5 pr-2">#</th>
                  <th className="py-2.5 pr-3">Exam Name</th>
                  <th className="py-2.5 pr-3">Exam Type</th>
                  <th className="py-2.5 pr-3">Classes</th>
                  <th className="py-2.5 pr-3">Exam Period</th>
                  <th className="py-2.5 pr-3 text-center">Subjects</th>
                  <th className="py-2.5 pr-3">Status</th>
                  <th className="py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#1E293B]">
                {paginatedExams.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-4 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
                      No examinations match the current filters.
                    </td>
                  </tr>
                ) : (
                  paginatedExams.map((ex, idx) => {
                    const rowNum = (safePage - 1) * rowsPerPage + idx + 1;
                    const typeBadge = getExamTypeBadge(ex.examType);
                    const derivedStatus = getDerivedStatus(ex, todayIso);
                    const isSelected = selectedDetailExam?.id === ex.id;
                    return (
                      <tr
                        key={ex.id}
                        onClick={() => setSelectedDetailId(ex.id)}
                        className={`cursor-pointer transition ${
                          isSelected
                            ? "bg-violet-50/50 dark:bg-violet-950/20"
                            : "hover:bg-slate-50/70 dark:hover:bg-[#0B1222]/70"
                        }`}
                      >
                        <td className="py-3 pr-2" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            aria-label={`Select ${ex.title}`}
                            checked={checkedIds.has(ex.id)}
                            onChange={(e) => {
                              const next = new Set(checkedIds);
                              if (e.target.checked) next.add(ex.id);
                              else next.delete(ex.id);
                              setCheckedIds(next);
                            }}
                          />
                        </td>
                        <td className="py-3 pr-2 font-semibold text-[#64748B] dark:text-[#94A3B8]">
                          {rowNum}
                        </td>
                        <td className="py-3 pr-3">
                          <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">{ex.title}</p>
                          <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                            {ex.description || `${ex.term} · ${ex.academicYear}`}
                          </p>
                        </td>
                        <td className="py-3 pr-3">
                          <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold ${typeBadge.cls}`}>
                            {typeBadge.label}
                          </span>
                        </td>
                        <td className="py-3 pr-3 font-semibold text-[#475569] dark:text-[#CBD5E1]">
                          {ex.classScope === "ALL" ? "All Classes" : ex.classScope}
                        </td>
                        <td className="py-3 pr-3 font-semibold text-[#475569] dark:text-[#CBD5E1]">
                          {formatPeriod(ex.startDate, ex.endDate)}
                        </td>
                        <td className="py-3 pr-3 text-center font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          {subjectCountByExam[ex.id] ?? 0}
                        </td>
                        <td className="py-3 pr-3">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold ${getDerivedStatusBadge(derivedStatus)}`}
                          >
                            {derivedStatus}
                          </span>
                        </td>
                        <td className="py-3 text-right" onClick={(e) => e.stopPropagation()}>
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              title="View Details"
                              onClick={() => setSelectedDetailId(ex.id)}
                              className="rounded-lg p-1.5 text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-950/60"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </button>
                            {canManageStructure && (
                              <button
                                type="button"
                                title="Edit Exam"
                                onClick={() => openEditForm(ex)}
                                className="rounded-lg p-1.5 text-sky-600 hover:bg-sky-50 dark:text-sky-400 dark:hover:bg-sky-950/60"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              title="Exam Timetable"
                              onClick={() => onNavigateTab("timetable", ex.id)}
                              className="rounded-lg p-1.5 text-violet-600 hover:bg-violet-50 dark:text-violet-400 dark:hover:bg-violet-950/60"
                            >
                              <FileText className="h-3.5 w-3.5" />
                            </button>
                            {canManageStructure && ex.status !== "PUBLISHED" && (
                              <button
                                type="button"
                                title="Delete Exam"
                                disabled={busy}
                                onClick={() => void onDeleteExams([ex.id])}
                                className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 disabled:opacity-50 dark:text-rose-400 dark:hover:bg-rose-950/60"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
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

          {/* Footer: Bulk Actions + Pagination */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-xs dark:border-[#1E293B]">
            <div className="flex items-center gap-2.5">
              <label className="inline-flex items-center gap-1.5 font-semibold text-[#475569] dark:text-[#CBD5E1]">
                <input
                  type="checkbox"
                  checked={allOnPageChecked}
                  onChange={toggleSelectAll}
                />
                <span>Select All</span>
              </label>
              <select
                aria-label="Bulk Actions"
                value={bulkAction}
                onChange={(e) => setBulkAction(e.target.value)}
                className="rounded-xl border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0F172A] dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
              >
                <option value="DELETE">Delete Selected</option>
              </select>
              {canManageStructure && checkedIds.size > 0 && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleBulkApply()}
                  className="rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-60"
                >
                  Apply ({checkedIds.size})
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                Rows per page:
              </span>
              <select
                aria-label="Rows per page"
                value={rowsPerPage}
                onChange={(e) => {
                  setRowsPerPage(Number(e.target.value));
                  setPage(1);
                }}
                className="rounded-xl border border-[#E2E8F0] bg-white px-2 py-1 text-xs font-semibold text-[#0F172A] dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
              >
                <option value={10}>10</option>
                <option value={25}>25</option>
              </select>
              <button
                type="button"
                aria-label="Previous page"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-lg border border-slate-200 p-1.5 text-[#475569] disabled:opacity-40 dark:border-[#1E293B] dark:text-[#94A3B8]"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#7A38E5] text-xs font-bold text-white">
                {safePage}
              </span>
              <button
                type="button"
                aria-label="Next page"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="rounded-lg border border-slate-200 p-1.5 text-[#475569] disabled:opacity-40 dark:border-[#1E293B] dark:text-[#94A3B8]"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </section>

        {/* Right: Exam Details + Quick Actions */}
        <div className="space-y-4 xl:col-span-4">
          <section className={CARD_SURFACE}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CalendarDays className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
                <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  Exam Details
                </h2>
              </div>
              {selectedDetailExam && (
                <span
                  className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold ${getDerivedStatusBadge(
                    getDerivedStatus(selectedDetailExam, todayIso),
                  )}`}
                >
                  {getDerivedStatus(selectedDetailExam, todayIso)}
                </span>
              )}
            </div>

            {!selectedDetailExam ? (
              <p className="mt-4 text-xs text-[#64748B] dark:text-[#94A3B8]">
                Select an exam from the table to inspect its details.
              </p>
            ) : (
              <div className="mt-3.5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      {selectedDetailExam.title}
                    </h3>
                    <p className="mt-0.5 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                      {selectedDetailExam.description || `${selectedDetailExam.term} examination`}
                    </p>
                  </div>
                  {canManageStructure && (
                    <button
                      type="button"
                      title="Edit Selected Exam"
                      onClick={() => openEditForm(selectedDetailExam)}
                      className="rounded-lg p-1.5 text-[#7A38E5] hover:bg-violet-50 dark:text-[#29D8F5] dark:hover:bg-violet-950/50"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <div className="space-y-2 border-t border-slate-100 pt-3 text-xs dark:border-[#1E293B]">
                  <div className="flex items-center justify-between">
                    <span className="text-[#64748B] dark:text-[#94A3B8]">Academic Year</span>
                    <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      {selectedDetailExam.academicYear}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#64748B] dark:text-[#94A3B8]">Exam Type</span>
                    <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      {getExamTypeBadge(selectedDetailExam.examType).label}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#64748B] dark:text-[#94A3B8]">Applicable Classes</span>
                    <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      {selectedDetailExam.classScope === "ALL"
                        ? "All Classes"
                        : selectedDetailExam.classScope}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#64748B] dark:text-[#94A3B8]">Total Subjects</span>
                    <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      {subjectCountByExam[selectedDetailExam.id] ?? 0}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#64748B] dark:text-[#94A3B8]">Exam Period</span>
                    <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      {formatPeriod(selectedDetailExam.startDate, selectedDetailExam.endDate)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#64748B] dark:text-[#94A3B8]">Result Status</span>
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                        selectedDetailExam.status === "PUBLISHED"
                          ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                          : "bg-slate-100 text-[#475569] dark:bg-[#1E293B] dark:text-[#CBD5E1]"
                      }`}
                    >
                      {selectedDetailExam.status === "PUBLISHED" ? "Published" : "Not Published"}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </section>

          <section className={CARD_SURFACE}>
            <div className="flex items-center gap-2">
              <Zap className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
              <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Quick Actions
              </h2>
            </div>

            <div className="mt-3.5 grid grid-cols-3 gap-2.5">
              <button
                type="button"
                disabled={!selectedDetailExam}
                onClick={() => selectedDetailExam && onNavigateTab("timetable", selectedDetailExam.id)}
                className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-center text-[11px] font-bold text-[#0F172A] transition hover:border-[#7A38E5] disabled:opacity-50 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
              >
                <CalendarClock className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
                <span>Set Timetable</span>
              </button>

              <button
                type="button"
                disabled={!selectedDetailExam || !canWriteMarks}
                onClick={() => selectedDetailExam && onNavigateTab("marks", selectedDetailExam.id)}
                className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-center text-[11px] font-bold text-[#0F172A] transition hover:border-[#7A38E5] disabled:opacity-50 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
              >
                <ClipboardEdit className="h-5 w-5 text-sky-600 dark:text-sky-400" />
                <span>Enter Marks</span>
              </button>

              <button
                type="button"
                disabled={!selectedDetailExam}
                onClick={() => selectedDetailExam && onNavigateTab("results", selectedDetailExam.id)}
                className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-center text-[11px] font-bold text-[#0F172A] transition hover:border-[#7A38E5] disabled:opacity-50 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
              >
                <Megaphone className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                <span>Publish Result</span>
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
