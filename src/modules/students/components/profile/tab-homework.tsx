"use client";

import React, { useMemo, useState } from "react";
import {
  BarChart3,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  FolderOpen,
  Plus,
  XCircle,
  Zap,
} from "lucide-react";
import type { StudentDossier360Data } from "@/modules/students/dossier-types";
import { STUDENT_CARD_SURFACE } from "@/modules/students/components/student-charts-and-cards";
import { SharedProfileRemarksCard } from "./shared-remarks-card";

const HW_CATEGORIES = [
  "All Homework",
  "Assignments",
  "Classwork",
  "Projects",
  "Worksheets",
  "Revision",
] as const;

function classifyHomework(title: string): (typeof HW_CATEGORIES)[number] {
  const t = title.toLowerCase();
  if (t.includes("project")) return "Projects";
  if (t.includes("worksheet")) return "Worksheets";
  if (t.includes("classwork")) return "Classwork";
  if (t.includes("revision")) return "Revision";
  return "Assignments";
}

function isOverdue(dueDate: string, status: "PENDING" | "SUBMITTED"): boolean {
  if (status === "SUBMITTED") return false;
  const due = new Date(dueDate);
  if (Number.isNaN(due.getTime())) return false;
  return due.getTime() < Date.now() - 24 * 60 * 60 * 1000;
}

export function TabHomework({
  dossier,
  canEdit,
  onMutate,
}: {
  dossier: StudentDossier360Data;
  canEdit: boolean;
  onMutate: (payload: Record<string, unknown>) => Promise<void>;
}) {
  const s = dossier.student;
  const [selectedCategory, setSelectedCategory] = useState<string>("All Homework");
  const [subjectFilter, setSubjectFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "COMPLETED" | "PENDING" | "OVERDUE">(
    "ALL",
  );
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [assigning, setAssigning] = useState(false);
  const [newSubject, setNewSubject] = useState("Mathematics");
  const [newTitle, setNewTitle] = useState("");
  const [newDueDate, setNewDueDate] = useState(new Date().toISOString().slice(0, 10));
  const [saving, setSaving] = useState(false);

  const subjects = useMemo(
    () => Array.from(new Set(dossier.homeworkItems.map((h) => h.subject).filter(Boolean))),
    [dossier.homeworkItems],
  );

  const total = dossier.homeworkItems.length;
  const completedCount = dossier.homeworkItems.filter((h) => h.status === "SUBMITTED").length;
  const overdueCount = dossier.homeworkItems.filter((h) =>
    isOverdue(h.dueDate, h.status),
  ).length;
  const pendingCount = Math.max(0, total - completedCount - overdueCount);
  const completionRate = total > 0 ? Math.round((completedCount / total) * 10000) / 100 : 0;

  const thisWeekCount = useMemo(() => {
    const now = Date.now();
    const weekLater = now + 7 * 24 * 60 * 60 * 1000;
    return dossier.homeworkItems.filter((h) => {
      const d = new Date(h.dueDate).getTime();
      return !Number.isNaN(d) && d >= now - 24 * 60 * 60 * 1000 && d <= weekLater;
    }).length;
  }, [dossier.homeworkItems]);

  const categoryCounts = useMemo(
    () =>
      HW_CATEGORIES.map((cat) => ({
        cat,
        count:
          cat === "All Homework"
            ? dossier.homeworkItems.length
            : dossier.homeworkItems.filter((h) => classifyHomework(h.title) === cat).length,
      })),
    [dossier.homeworkItems],
  );

  const filteredItems = useMemo(() => {
    return dossier.homeworkItems.filter((h) => {
      if (selectedCategory !== "All Homework" && classifyHomework(h.title) !== selectedCategory) {
        return false;
      }
      if (subjectFilter !== "ALL" && h.subject !== subjectFilter) return false;
      const overdue = isOverdue(h.dueDate, h.status);
      if (statusFilter === "COMPLETED" && h.status !== "SUBMITTED") return false;
      if (statusFilter === "OVERDUE" && !overdue) return false;
      if (statusFilter === "PENDING" && (h.status === "SUBMITTED" || overdue)) return false;
      return true;
    });
  }, [dossier.homeworkItems, selectedCategory, subjectFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedItems = filteredItems.slice((safePage - 1) * pageSize, safePage * pageSize);

  const upcomingItems = useMemo(
    () => dossier.homeworkItems.filter((h) => h.status !== "SUBMITTED").slice(0, 4),
    [dossier.homeworkItems],
  );

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newSubject.trim()) return;
    setSaving(true);
    try {
      await onMutate({
        action: "ADD_HOMEWORK",
        subject: newSubject.trim(),
        title: newTitle.trim(),
        dueDate: newDueDate,
      });
      setNewTitle("");
      setAssigning(false);
    } finally {
      setSaving(false);
    }
  };

  // SVG Donut math
  const radius = 30;
  const circumference = 2 * Math.PI * radius;
  const completedArc = total > 0 ? (completedCount / total) * circumference : 0;

  const controlCls =
    "rounded-xl border border-[#CAD0EB] bg-white px-3 py-1.5 text-xs font-semibold text-[#1B1D45] focus:border-[#7A38E5] focus:outline-none dark:border-[#313761] dark:bg-[#10122A] dark:text-[#DCE1F9]";

  return (
    <div className="space-y-4">
      {/* Top Toolbar */}
      <div className={`${STUDENT_CARD_SURFACE} p-4 flex flex-wrap items-center justify-between gap-3`}>
        <div className="flex items-center gap-2">
          <BookOpen className="h-4 w-4 text-[#7A38E5] dark:text-[#A78BFA]" />
          <h3 className="text-sm font-black text-[#08093B] dark:text-[#F3F5FF]">Homework</h3>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className={controlCls}>Academic Year: {s.currentAcademicYear}</span>
          <select
            aria-label="Subject Filter"
            value={subjectFilter}
            onChange={(e) => {
              setSubjectFilter(e.target.value);
              setPage(1);
            }}
            className={controlCls}
          >
            <option value="ALL">Subject: All</option>
            {subjects.map((sub) => (
              <option key={sub} value={sub}>
                {sub}
              </option>
            ))}
          </select>
          <select
            aria-label="Status Filter"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as typeof statusFilter);
              setPage(1);
            }}
            className={controlCls}
          >
            <option value="ALL">Status: All</option>
            <option value="COMPLETED">Completed</option>
            <option value="PENDING">Pending</option>
            <option value="OVERDUE">Overdue</option>
          </select>
          {canEdit && (
            <button
              type="button"
              onClick={() => setAssigning((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-3 py-1.5 text-xs font-bold text-white shadow-xs cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Assign Homework</span>
            </button>
          )}
        </div>
      </div>

      {/* Inline Assign Homework Form */}
      {assigning && canEdit && (
        <form
          onSubmit={handleAssign}
          className={`${STUDENT_CARD_SURFACE} p-4 grid grid-cols-1 sm:grid-cols-4 gap-2.5 border-[#7A38E5]/40`}
        >
          <input
            type="text"
            required
            placeholder="Subject (e.g. Mathematics)"
            value={newSubject}
            onChange={(e) => setNewSubject(e.target.value)}
            className={controlCls}
          />
          <input
            type="text"
            required
            placeholder="Homework Title"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            className={controlCls}
          />
          <input
            type="date"
            required
            value={newDueDate}
            onChange={(e) => setNewDueDate(e.target.value)}
            className={controlCls}
          />
          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-[#7A38E5] px-3 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
          >
            {saving ? "Saving..." : "Assign"}
          </button>
        </form>
      )}

      {/* Row 1: 6 KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className={`${STUDENT_CARD_SURFACE} p-3 flex items-center gap-2.5`}>
          <BookOpen className="h-5 w-5 shrink-0 text-[#7A38E5]" />
          <div>
            <p className="text-[10px] font-bold text-[#4D5072] dark:text-[#9EA4C8]">
              Total Homework
            </p>
            <p className="text-lg font-black text-[#08093B] dark:text-[#F3F5FF]">{total}</p>
          </div>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 p-3 flex items-center gap-2.5 dark:border-emerald-900/60 dark:bg-emerald-950/30">
          <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <div>
            <p className="text-[10px] font-bold text-emerald-800 dark:text-emerald-300">
              Completed
            </p>
            <p className="text-lg font-black text-emerald-700 dark:text-emerald-300">
              {completedCount}
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-3 flex items-center gap-2.5 dark:border-amber-900/60 dark:bg-amber-950/30">
          <Clock className="h-6 w-6 shrink-0 text-amber-600 dark:text-amber-400" />
          <div>
            <p className="text-[10px] font-bold text-amber-800 dark:text-amber-300">Pending</p>
            <p className="text-lg font-black text-amber-700 dark:text-amber-300">{pendingCount}</p>
          </div>
        </div>

        <div className="rounded-2xl border border-rose-200 bg-rose-50/80 p-3 flex items-center gap-2.5 dark:border-rose-900/60 dark:bg-rose-950/30">
          <XCircle className="h-6 w-6 shrink-0 text-rose-600 dark:text-rose-400" />
          <div>
            <p className="text-[10px] font-bold text-rose-800 dark:text-rose-300">Overdue</p>
            <p className="text-lg font-black text-rose-700 dark:text-rose-300">{overdueCount}</p>
          </div>
        </div>

        <div className={`${STUDENT_CARD_SURFACE} p-3 space-y-1`}>
          <div className="flex items-center justify-between text-[10px] font-bold text-[#4D5072] dark:text-[#9EA4C8]">
            <span className="flex items-center gap-1">
              <BarChart3 className="h-3.5 w-3.5 text-[#7A38E5]" />
              Completion
            </span>
          </div>
          <p className="text-base font-black text-[#08093B] dark:text-[#F3F5FF]">
            {completionRate.toFixed(1)}%
          </p>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#DFE3F5] dark:bg-[#232746]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#7A38E5] to-[#4666E5]"
              style={{ width: `${Math.max(4, completionRate)}%` }}
            />
          </div>
        </div>

        <div className={`${STUDENT_CARD_SURFACE} p-3 flex items-center gap-2.5`}>
          <Calendar className="h-5 w-5 shrink-0 text-[#7A38E5]" />
          <div>
            <p className="text-[10px] font-bold text-[#4D5072] dark:text-[#9EA4C8]">This Week</p>
            <p className="text-lg font-black text-[#08093B] dark:text-[#F3F5FF]">
              {thisWeekCount}
            </p>
          </div>
        </div>
      </div>

      {/* Row 2: Categories & Donut (Left) + Homework List (Center) + Upcoming & Quick Actions (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left */}
        <div className="lg:col-span-3 space-y-4">
          <div className={`${STUDENT_CARD_SURFACE} p-4 space-y-2`}>
            <h4 className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-[#08093B] dark:text-[#F3F5FF]">
              <FolderOpen className="h-3.5 w-3.5 text-[#7A38E5]" />
              <span>Homework Categories</span>
            </h4>
            <div className="space-y-1">
              {categoryCounts.map(({ cat, count }) => {
                const active = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      setSelectedCategory(cat);
                      setPage(1);
                    }}
                    className={`flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                      active
                        ? "bg-[#F0EBFE] text-[#7A38E5] dark:bg-[#1D183D] dark:text-[#A78BFA]"
                        : "text-[#4D5072] hover:bg-[#F5F7FD] dark:text-[#9EA4C8] dark:hover:bg-[#10122A]"
                    }`}
                  >
                    <span className="truncate">{cat}</span>
                    <span>{count}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className={`${STUDENT_CARD_SURFACE} p-4 space-y-3`}>
            <h4 className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-[#08093B] dark:text-[#F3F5FF]">
              <BarChart3 className="h-3.5 w-3.5 text-[#7A38E5]" />
              <span>Homework Summary</span>
            </h4>
            <div className="flex items-center gap-3">
              <div className="relative h-20 w-20 shrink-0">
                <svg className="h-20 w-20 -rotate-90" viewBox="0 0 80 80" aria-hidden="true">
                  <circle
                    cx="40"
                    cy="40"
                    r={radius}
                    fill="transparent"
                    stroke="currentColor"
                    strokeWidth="8"
                    className="text-[#DFE3F5] dark:text-[#232746]"
                  />
                  <circle
                    cx="40"
                    cy="40"
                    r={radius}
                    fill="transparent"
                    stroke="currentColor"
                    strokeWidth="8"
                    strokeDasharray={circumference}
                    strokeDashoffset={circumference - completedArc}
                    strokeLinecap="round"
                    className="text-emerald-500"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-sm font-black text-[#08093B] dark:text-[#F3F5FF]">
                    {total}
                  </span>
                  <span className="text-[9px] font-bold text-[#4D5072] dark:text-[#9EA4C8]">
                    Total
                  </span>
                </div>
              </div>
              <div className="flex-1 space-y-1 text-[11px]">
                <div className="flex justify-between">
                  <span className="text-emerald-600 font-bold">Completed</span>
                  <strong>{completedCount}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-amber-600 font-bold">Pending</span>
                  <strong>{pendingCount}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-rose-600 font-bold">Overdue</span>
                  <strong>{overdueCount}</strong>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Center: Homework List */}
        <div className={`${STUDENT_CARD_SURFACE} lg:col-span-6 p-4 space-y-3`}>
          <h4 className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-[#08093B] dark:text-[#F3F5FF]">
            <BookOpen className="h-3.5 w-3.5 text-[#7A38E5]" />
            <span>Homework List ({filteredItems.length})</span>
          </h4>

          <div className="overflow-x-auto rounded-xl border border-[#DFE3F5] dark:border-[#232746]">
            <table className="w-full text-left text-[11px]">
              <thead className="bg-[#F5F7FD] text-[10px] font-extrabold text-[#4D5072] dark:bg-[#10122A] dark:text-[#9EA4C8]">
                <tr>
                  <th className="px-2 py-2">#</th>
                  <th className="px-2 py-2">Title</th>
                  <th className="px-2 py-2">Subject</th>
                  <th className="px-2 py-2">Assigned</th>
                  <th className="px-2 py-2">Due Date</th>
                  <th className="px-2 py-2">Status</th>
                  {canEdit && <th className="px-2 py-2 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DFE3F5] dark:divide-[#232746]">
                {pagedItems.length === 0 ? (
                  <tr>
                    <td colSpan={canEdit ? 7 : 6} className="px-3 py-4 text-center text-xs text-[#76799C] dark:text-[#9EA4C8]">
                      No homework items match your filters.
                    </td>
                  </tr>
                ) : (
                  pagedItems.map((hw, idx) => {
                    const overdue = isOverdue(hw.dueDate, hw.status);
                    const label =
                      hw.status === "SUBMITTED"
                        ? "Completed"
                        : overdue
                          ? "Overdue"
                          : "Pending";
                    const cls =
                      hw.status === "SUBMITTED"
                        ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                        : overdue
                          ? "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                          : "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300";
                    return (
                      <tr key={hw.id} className="hover:bg-[#F5F7FD] dark:hover:bg-[#10122A]">
                        <td className="px-2 py-2 font-semibold text-[#4D5072] dark:text-[#9EA4C8]">
                          {(safePage - 1) * pageSize + idx + 1}
                        </td>
                        <td className="px-2 py-2 font-bold text-[#08093B] dark:text-[#F3F5FF]">
                          {hw.title}
                        </td>
                        <td className="px-2 py-2 text-[#4D5072] dark:text-[#9EA4C8]">
                          {hw.subject}
                        </td>
                        <td className="px-2 py-2 whitespace-nowrap">{hw.assignedOn.slice(0, 10)}</td>
                        <td className="px-2 py-2 whitespace-nowrap">{hw.dueDate.slice(0, 10)}</td>
                        <td className="px-2 py-2">
                          <span className={`inline-flex rounded-full px-2 py-0.5 text-[9.5px] font-extrabold ${cls}`}>
                            {label}
                          </span>
                        </td>
                        {canEdit && (
                          <td className="px-2 py-2 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                onMutate({
                                  action: "TOGGLE_HOMEWORK",
                                  homeworkId: hw.id,
                                  status: hw.status === "SUBMITTED" ? "PENDING" : "SUBMITTED",
                                })
                              }
                              className="rounded-lg border border-[#D6DBF0] px-2 py-0.5 text-[10px] font-bold text-[#7A38E5] hover:bg-[#F0EBFE] cursor-pointer dark:border-[#272B4D] dark:text-[#A78BFA]"
                            >
                              {hw.status === "SUBMITTED" ? "Reopen" : "Mark Done"}
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-[#4D5072] dark:text-[#9EA4C8]">
            <div className="flex items-center gap-1.5">
              <span>Rows per page:</span>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                className="rounded-lg border border-[#CAD0EB] bg-white px-2 py-0.5 text-[11px] font-bold dark:border-[#313761] dark:bg-[#10122A]"
              >
                {[10, 25, 50].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>
            <span>
              {filteredItems.length === 0
                ? "0 of 0"
                : `${(safePage - 1) * pageSize + 1} - ${Math.min(
                    safePage * pageSize,
                    filteredItems.length,
                  )} of ${filteredItems.length}`}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#D6DBF0] disabled:opacity-40 cursor-pointer dark:border-[#272B4D]"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <span className="flex h-7 min-w-[26px] items-center justify-center rounded-lg bg-[#7A38E5] px-2 text-xs font-black text-white">
                {safePage}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#D6DBF0] disabled:opacity-40 cursor-pointer dark:border-[#272B4D]"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Right: Upcoming Homework + Quick Actions */}
        <div className="lg:col-span-3 space-y-4">
          <div className={`${STUDENT_CARD_SURFACE} p-4 space-y-2.5`}>
            <h4 className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-[#08093B] dark:text-[#F3F5FF]">
              <Clock className="h-3.5 w-3.5 text-[#7A38E5]" />
              <span>Upcoming Homework</span>
            </h4>
            {upcomingItems.length === 0 ? (
              <p className="text-xs text-[#76799C] dark:text-[#7C83AA]">
                All homework is completed!
              </p>
            ) : (
              <div className="space-y-2">
                {upcomingItems.map((hw) => (
                  <div
                    key={hw.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[#DFE3F5] bg-[#F5F7FD] p-2.5 text-xs dark:border-[#232746] dark:bg-[#10122A]"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-[#08093B] truncate dark:text-[#F3F5FF]">
                        {hw.title}
                      </p>
                      <p className="text-[10px] text-[#4D5072] dark:text-[#9EA4C8]">{hw.subject}</p>
                    </div>
                    <span className="shrink-0 rounded-lg bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                      Due {hw.dueDate.slice(5, 10)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className={`${STUDENT_CARD_SURFACE} p-4 space-y-2`}>
            <h4 className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-[#08093B] dark:text-[#F3F5FF]">
              <Zap className="h-3.5 w-3.5 text-[#7A38E5]" />
              <span>Quick Actions</span>
            </h4>
            <div className="space-y-1.5">
              {canEdit && (
                <button
                  type="button"
                  onClick={() => setAssigning(true)}
                  className="flex w-full items-center gap-2 rounded-xl border border-[#DFE3F5] bg-[#F5F7FD] px-3 py-2 text-xs font-bold text-[#1B1D45] hover:border-[#7A38E5] cursor-pointer dark:border-[#232746] dark:bg-[#10122A] dark:text-[#DCE1F9]"
                >
                  <Plus className="h-3.5 w-3.5 text-[#7A38E5]" />
                  <span>Assign Homework</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setStatusFilter("PENDING");
                  setPage(1);
                }}
                className="flex w-full items-center gap-2 rounded-xl border border-[#DFE3F5] bg-[#F5F7FD] px-3 py-2 text-xs font-bold text-[#1B1D45] hover:border-[#7A38E5] cursor-pointer dark:border-[#232746] dark:bg-[#10122A] dark:text-[#DCE1F9]"
              >
                <Clock className="h-3.5 w-3.5 text-[#7A38E5]" />
                <span>View Pending ({pendingCount})</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setStatusFilter("COMPLETED");
                  setPage(1);
                }}
                className="flex w-full items-center gap-2 rounded-xl border border-[#DFE3F5] bg-[#F5F7FD] px-3 py-2 text-xs font-bold text-[#1B1D45] hover:border-[#7A38E5] cursor-pointer dark:border-[#232746] dark:bg-[#10122A] dark:text-[#DCE1F9]"
              >
                <CheckCircle2 className="h-3.5 w-3.5 text-[#7A38E5]" />
                <span>View Completed ({completedCount})</span>
              </button>
              <a
                href={`/api/school/students/${encodeURIComponent(s.id)}/dossier/pdf`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex w-full items-center gap-2 rounded-xl border border-[#DFE3F5] bg-[#F5F7FD] px-3 py-2 text-xs font-bold text-[#1B1D45] hover:border-[#7A38E5] dark:border-[#232746] dark:bg-[#10122A] dark:text-[#DCE1F9]"
              >
                <Download className="h-3.5 w-3.5 text-[#7A38E5]" />
                <span>Export (PDF)</span>
              </a>
            </div>
          </div>
        </div>
      </div>

      <SharedProfileRemarksCard
        remarks={dossier.notesRemarks}
        tabScope="ACADEMIC"
        title="Homework Notes & Remarks"
        canEdit={canEdit}
        onMutate={onMutate}
      />
    </div>
  );
}
