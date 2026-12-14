"use client";

import React, { useEffect, useMemo, useState, useTransition } from "react";
import {
  BookOpen,
  Calendar,
  CalendarRange,
  Check,
  CheckCircle2,
  GraduationCap,
  Layers,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Users,
  X,
} from "lucide-react";
import type {
  AcademicSessionRecord,
  AcademicTermRecord,
  AcademicWorkspaceSnapshot,
} from "@/modules/academics/types";

const INPUT_CLS =
  "w-full rounded-xl border border-[#CBD5E1] bg-white/95 px-3 py-2 text-xs font-semibold text-[#0F172A] placeholder:text-[#64748B] transition-colors focus:border-[#7A38E5] focus:outline-none focus:ring-2 focus:ring-[#7A38E5]/20 dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC] dark:placeholder:text-[#94A3B8] dark:focus:border-[#1FA2FF] dark:focus:ring-[#1FA2FF]/20";

const TERM_PALETTE = [
  {
    bar: "from-[#7A38E5] to-[#4666E5]",
    badge:
      "bg-[#EFEAFF] text-[#5B21B6] border-[#DDD6FE] dark:bg-[#23194B] dark:text-[#DDD6FE] dark:border-[#4C2C96]",
    dot: "bg-[#7A38E5] dark:bg-[#A78BFA]",
  },
  {
    bar: "from-[#2563EB] to-[#0EA5E9]",
    badge:
      "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800/60",
    dot: "bg-[#0EA5E9] dark:bg-[#38BDF8]",
  },
  {
    bar: "from-[#059669] to-[#10B981]",
    badge:
      "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/60",
    dot: "bg-emerald-500 dark:bg-emerald-400",
  },
  {
    bar: "from-[#D97706] to-[#F59E0B]",
    badge:
      "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/60",
    dot: "bg-amber-500 dark:bg-amber-400",
  },
] as const;

function formatShortDate(value: string | null | undefined): string {
  if (!value) return "Not set";
  const dt = new Date(value);
  if (Number.isNaN(dt.getTime())) return value;
  return dt.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function getSessionBadge(session: AcademicSessionRecord) {
  if (session.isCurrent) {
    return {
      label: "Current",
      dot: "bg-emerald-500 dark:bg-emerald-400",
      pill: "bg-emerald-500/15 text-emerald-700 border-emerald-500/30 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-400/30",
    };
  }
  if (session.status === "UPCOMING") {
    return {
      label: "Upcoming",
      dot: "bg-sky-500 dark:bg-sky-400",
      pill: "bg-sky-500/15 text-sky-700 border-sky-500/30 dark:bg-sky-500/20 dark:text-sky-300 dark:border-sky-400/30",
    };
  }
  if (session.status === "ARCHIVED") {
    return {
      label: "Completed",
      dot: "bg-slate-400 dark:bg-slate-500",
      pill: "bg-slate-500/15 text-slate-700 border-slate-400/30 dark:bg-slate-500/20 dark:text-slate-300 dark:border-slate-500/30",
    };
  }
  return {
    label: "Active",
    dot: "bg-violet-500 dark:bg-violet-400",
    pill: "bg-violet-500/15 text-violet-700 border-violet-500/30 dark:bg-violet-500/20 dark:text-violet-300 dark:border-violet-400/30",
  };
}

export function AcademicYearsUnifiedPanel({
  snapshot,
  canManageSettings,
  busy,
  defaultAddYearOpen = false,
  onSelectAcademicYear,
  onMutate,
}: {
  snapshot: AcademicWorkspaceSnapshot;
  canManageSettings: boolean;
  busy: boolean;
  defaultAddYearOpen?: boolean;
  onSelectAcademicYear: (yearName: string) => Promise<void>;
  onMutate: (payload: Record<string, unknown>, message: string) => Promise<void>;
}) {
  const [isPending, startTransition] = useTransition();
  const [selectedSessionId, setSelectedSessionId] = useState<string>(
    () =>
      snapshot.sessions.find((s) => s.name === snapshot.activeAcademicYear)?.id ??
      snapshot.sessions.find((s) => s.isCurrent)?.id ??
      snapshot.sessions[0]?.id ??
      "",
  );
  const [yearSearch, setYearSearch] = useState("");

  // Inline Year Form ("create" | "edit" | null)
  const [yearFormMode, setYearFormMode] = useState<"create" | "edit" | null>(
    defaultAddYearOpen ? "create" : null,
  );
  const [yearName, setYearName] = useState("");
  const [yearStartDate, setYearStartDate] = useState("");
  const [yearEndDate, setYearEndDate] = useState("");
  const [yearStatus, setYearStatus] = useState<"UPCOMING" | "ACTIVE" | "ARCHIVED">("UPCOMING");
  const [yearIsCurrent, setYearIsCurrent] = useState(false);

  // Inline Term Form (null = closed, "create" = new, or term.id = editing)
  const [termFormMode, setTermFormMode] = useState<string | null>(null);
  const [termName, setTermName] = useState("");
  const [termCode, setTermCode] = useState("");
  const [termStartDate, setTermStartDate] = useState("2026-04-01");
  const [termEndDate, setTermEndDate] = useState("2026-09-30");
  const [termStatus, setTermStatus] = useState<"UPCOMING" | "ACTIVE" | "COMPLETED">("ACTIVE");
  const [termIsCurrent, setTermIsCurrent] = useState(false);

  useEffect(() => {
    if (defaultAddYearOpen) {
      setYearFormMode("create");
      setYearName("");
      setYearStartDate("");
      setYearEndDate("");
      setYearStatus("UPCOMING");
      setYearIsCurrent(false);
    }
  }, [defaultAddYearOpen]);

  const activeSession = useMemo(
    () =>
      snapshot.sessions.find((s) => s.id === selectedSessionId) ??
      snapshot.sessions.find((s) => s.name === snapshot.activeAcademicYear) ??
      snapshot.sessions.find((s) => s.isCurrent) ??
      snapshot.sessions[0] ??
      null,
    [snapshot.sessions, snapshot.activeAcademicYear, selectedSessionId],
  );

  const activeYearName = activeSession?.name ?? snapshot.activeAcademicYear;

  const filteredSessions = useMemo(() => {
    const q = yearSearch.trim().toLowerCase();
    if (!q) return snapshot.sessions;
    return snapshot.sessions.filter(
      (s) => s.name.toLowerCase().includes(q) || s.status.toLowerCase().includes(q),
    );
  }, [snapshot.sessions, yearSearch]);

  const scopedTerms = useMemo(
    () =>
      (snapshot.terms ?? [])
        .filter((t) => t.academicYear === activeYearName)
        .sort((a, b) => a.startDate.localeCompare(b.startDate)),
    [snapshot.terms, activeYearName],
  );

  const handleSelectSession = (session: AcademicSessionRecord) => {
    startTransition(() => {
      setSelectedSessionId(session.id);
      if (yearFormMode === "edit") {
        setYearFormMode(null);
      }
      setTermFormMode(null);
    });
    if (session.name !== snapshot.activeAcademicYear) {
      void onSelectAcademicYear(session.name);
    }
  };

  const openCreateYear = () => {
    if (yearFormMode === "create") {
      setYearFormMode(null);
      return;
    }
    setYearName("");
    setYearStartDate("");
    setYearEndDate("");
    setYearStatus("UPCOMING");
    setYearIsCurrent(false);
    setYearFormMode("create");
  };

  const openEditYear = () => {
    if (!activeSession) return;
    if (yearFormMode === "edit") {
      setYearFormMode(null);
      return;
    }
    setYearName(activeSession.name);
    setYearStartDate(activeSession.startDate ? activeSession.startDate.slice(0, 10) : "");
    setYearEndDate(activeSession.endDate ? activeSession.endDate.slice(0, 10) : "");
    setYearStatus(activeSession.status);
    setYearIsCurrent(activeSession.isCurrent);
    setYearFormMode("edit");
  };

  const handleSaveYear = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = yearName.trim();
    if (!cleanName) return;

    if (yearFormMode === "edit" && activeSession) {
      await onMutate(
        {
          action: "UPDATE_SESSION",
          sessionId: activeSession.id,
          previousName: activeSession.name,
          name: cleanName,
          startDate: yearStartDate || null,
          endDate: yearEndDate || null,
          isCurrent: yearIsCurrent,
          status: yearStatus,
        },
        `Academic year "${cleanName}" updated.`,
      );
    } else {
      await onMutate(
        {
          action: "CREATE_SESSION",
          name: cleanName,
          startDate: yearStartDate || null,
          endDate: yearEndDate || null,
          isCurrent: yearIsCurrent,
          status: yearStatus,
        },
        `Academic year "${cleanName}" created.`,
      );
    }
    setYearFormMode(null);
  };

  const openCreateTerm = () => {
    if (termFormMode === "create") {
      setTermFormMode(null);
      return;
    }
    const baseYr = Number(activeYearName.slice(0, 4)) || new Date().getFullYear();
    setTermName("");
    setTermCode(`T${scopedTerms.length + 1}`);
    setTermStartDate(activeSession?.startDate?.slice(0, 10) || `${baseYr}-04-01`);
    setTermEndDate(activeSession?.endDate?.slice(0, 10) || `${baseYr}-09-30`);
    setTermStatus("ACTIVE");
    setTermIsCurrent(scopedTerms.length === 0);
    setTermFormMode("create");
  };

  const openEditTerm = (term: AcademicTermRecord) => {
    setTermName(term.name);
    setTermCode(term.code);
    setTermStartDate(term.startDate.slice(0, 10));
    setTermEndDate(term.endDate.slice(0, 10));
    setTermStatus(term.status);
    setTermIsCurrent(term.isCurrent);
    setTermFormMode(term.id);
  };

  const handleSaveTerm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!termName.trim() || !termCode.trim()) return;
    await onMutate(
      {
        action: "UPSERT_TERM",
        ...(termFormMode && termFormMode !== "create" ? { id: termFormMode } : {}),
        academicYear: activeYearName,
        name: termName.trim(),
        code: termCode.trim(),
        startDate: termStartDate,
        endDate: termEndDate,
        status: termStatus,
        isCurrent: termIsCurrent,
      },
      `Term "${termName.trim()}" saved for ${activeYearName}.`,
    );
    setTermFormMode(null);
  };

  const statusMeta = activeSession ? getSessionBadge(activeSession) : null;

  return (
    <section
      aria-label="Academic Year and Terms"
      className="relative overflow-hidden rounded-[24px] border border-[#E2E8F0] bg-white shadow-[0_12px_36px_-14px_rgba(70,102,229,0.14)] transition-all duration-200 dark:border-[#1E293B] dark:bg-[#0D1326] dark:shadow-[0_14px_40px_-14px_rgba(0,0,0,0.65)] motion-reduce:transition-none"
    >
      {/* Top Vibrant Accent Bar */}
      <div className="h-1.5 w-full bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#0EA5E9]" />

      {/* 1. Unified Hero Header */}
      <div className="bg-gradient-to-br from-[#F6F2FF] via-[#EFF4FF] to-[#ECFEFF] px-5 py-5 sm:px-6 dark:from-[#1A1336] dark:via-[#121D3E] dark:to-[#0C2638]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#7A38E5] to-[#4666E5] text-white shadow-[0_8px_20px_-6px_rgba(122,56,229,0.55)]">
              <Calendar className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg sm:text-xl font-black tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
                  {activeYearName}
                </h2>
                {statusMeta && (
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold ${statusMeta.pill}`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dot}`} />
                    {statusMeta.label}
                  </span>
                )}
                {isPending && (
                  <span className="text-[11px] font-semibold text-[#7A38E5] dark:text-[#C4B5FD]">
                    Syncing…
                  </span>
                )}
              </div>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-[#475569] dark:text-[#94A3B8]">
                <span className="inline-flex items-center gap-1.5">
                  <CalendarRange className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#A78BFA]" />
                  {formatShortDate(activeSession?.startDate)} — {formatShortDate(activeSession?.endDate)}
                </span>
              </p>
            </div>
          </div>

          {/* Inline Actions */}
          <div className="flex flex-wrap items-center gap-2">
            {canManageSettings && activeSession && (
              <button
                type="button"
                role="switch"
                aria-checked={activeSession.isCurrent}
                aria-label="Set as Current Academic Year"
                disabled={busy || activeSession.isCurrent}
                onClick={() => {
                  if (!activeSession.isCurrent) {
                    void onMutate(
                      { action: "SET_CURRENT_SESSION", sessionId: activeSession.id },
                      `${activeSession.name} set as current academic year.`,
                    );
                  }
                }}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition-all duration-150 active:scale-[0.98] motion-reduce:transition-none ${
                  activeSession.isCurrent
                    ? "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-700/60 dark:bg-emerald-950/60 dark:text-emerald-300 cursor-default"
                    : "border-[#CBD5E1] bg-white/90 text-[#1E293B] hover:border-[#7A38E5] hover:text-[#7A38E5] dark:border-[#334155] dark:bg-[#162036] dark:text-[#E2E8F0] dark:hover:border-[#1FA2FF] cursor-pointer"
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>{activeSession.isCurrent ? "Current Year" : "Set Current"}</span>
              </button>
            )}

            {canManageSettings && activeSession && (
              <button
                type="button"
                onClick={openEditYear}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white/90 px-3 py-2 text-xs font-bold text-[#1E293B] transition-all duration-150 hover:border-[#7A38E5] hover:text-[#7A38E5] active:scale-[0.98] dark:border-[#334155] dark:bg-[#162036] dark:text-[#E2E8F0] dark:hover:border-[#1FA2FF] cursor-pointer motion-reduce:transition-none"
              >
                {yearFormMode === "edit" ? (
                  <>
                    <X className="h-3.5 w-3.5" />
                    <span>Close</span>
                  </>
                ) : (
                  <>
                    <Pencil className="h-3.5 w-3.5" />
                    <span>Edit Year</span>
                  </>
                )}
              </button>
            )}

            {canManageSettings && (
              <button
                type="button"
                onClick={openCreateYear}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#0EA5E9] px-3.5 py-2 text-xs font-extrabold text-white shadow-[0_6px_18px_-4px_rgba(70,102,229,0.5)] transition-all duration-150 hover:brightness-110 active:scale-[0.98] cursor-pointer motion-reduce:transition-none"
              >
                {yearFormMode === "create" ? (
                  <>
                    <X className="h-3.5 w-3.5" />
                    <span>Cancel</span>
                  </>
                ) : (
                  <>
                    <Plus className="h-3.5 w-3.5" />
                    <span>New Year</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Inline Colorful Metric Pills (No separate summary card!) */}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#DDD6FE] bg-white/85 px-3 py-1 text-xs font-bold text-[#4C1D95] dark:border-[#3B2A73] dark:bg-[#191338]/90 dark:text-[#DDD6FE]">
            <GraduationCap className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#A78BFA]" />
            <span className="font-black">{snapshot.kpis.totalClasses}</span> Classes
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-white/85 px-3 py-1 text-xs font-bold text-amber-800 dark:border-amber-800/50 dark:bg-[#221A10]/90 dark:text-amber-300">
            <Layers className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
            <span className="font-black">{snapshot.kpis.totalSections}</span> Sections
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-white/85 px-3 py-1 text-xs font-bold text-sky-800 dark:border-sky-800/50 dark:bg-[#0D2136]/90 dark:text-sky-300">
            <BookOpen className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
            <span className="font-black">{snapshot.kpis.totalSubjects}</span> Subjects
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-white/85 px-3 py-1 text-xs font-bold text-emerald-800 dark:border-emerald-800/50 dark:bg-[#0D2621]/90 dark:text-emerald-300">
            <Users className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            <span className="font-black">{snapshot.kpis.totalStudents}</span> Students
          </span>
        </div>

        {/* 2. Fast Horizontal Academic Year Switcher Strip */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5 border-t border-[#E2E8F0]/70 pt-3.5 dark:border-[#334155]/60">
          <div className="flex flex-1 items-center gap-2 overflow-x-auto pb-0.5">
            {filteredSessions.length === 0 ? (
              <span className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
                No academic years match &ldquo;{yearSearch}&rdquo;.
              </span>
            ) : (
              filteredSessions.map((session) => {
                const isSelected = activeSession?.id === session.id;
                const badge = getSessionBadge(session);
                return (
                  <button
                    key={session.id}
                    type="button"
                    onClick={() => handleSelectSession(session)}
                    className={`inline-flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-extrabold transition-all duration-150 active:scale-[0.97] cursor-pointer motion-reduce:transition-none ${
                      isSelected
                        ? "border-transparent bg-gradient-to-r from-[#7A38E5] to-[#4666E5] text-white shadow-[0_4px_14px_-2px_rgba(122,56,229,0.5)]"
                        : "border-[#CBD5E1]/80 bg-white/85 text-[#1E293B] hover:-translate-y-0.5 hover:border-[#7A38E5] hover:text-[#7A38E5] dark:border-[#334155] dark:bg-[#131C35]/90 dark:text-[#E2E8F0] dark:hover:border-[#1FA2FF] dark:hover:text-[#BAE6FD]"
                    }`}
                  >
                    <span
                      className={`h-2 w-2 rounded-full ${
                        isSelected ? "bg-white" : badge.dot
                      }`}
                    />
                    <span>{session.name}</span>
                    {session.isCurrent && (
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wide ${
                          isSelected
                            ? "bg-white/20 text-white"
                            : "bg-emerald-500/15 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"
                        }`}
                      >
                        Current
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>

          <div className="relative w-full sm:w-48 shrink-0">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#64748B] dark:text-[#94A3B8]" />
            <input
              type="search"
              value={yearSearch}
              onChange={(e) => setYearSearch(e.target.value)}
              placeholder="Search academic year..."
              aria-label="Search academic year"
              className="w-full rounded-full border border-[#CBD5E1]/90 bg-white/90 py-1.5 pl-8 pr-3 text-xs font-semibold text-[#0F172A] placeholder:text-[#64748B] transition-colors focus:border-[#7A38E5] focus:outline-none dark:border-[#334155] dark:bg-[#0B1222]/90 dark:text-[#F8FAFC] dark:placeholder:text-[#94A3B8] dark:focus:border-[#1FA2FF]"
            />
          </div>
        </div>
      </div>

      {/* Inline Year Create / Edit Drawer (Smoothly revealed inside the same surface) */}
      {yearFormMode && canManageSettings && (
        <form
          onSubmit={handleSaveYear}
          className="border-t border-[#E2E8F0] bg-[#F8FAFF] px-5 py-4 sm:px-6 transition-all duration-200 dark:border-[#1E293B] dark:bg-[#111936] motion-reduce:transition-none"
        >
          <div className="flex items-center justify-between gap-2 mb-3">
            <p className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#4666E5] dark:text-[#C4B5FD]">
              <Sparkles className="h-3.5 w-3.5" />
              {yearFormMode === "edit"
                ? `Edit Academic Year (${activeSession?.name ?? ""})`
                : "Create New Academic Year"}
            </p>
            <button
              type="button"
              onClick={() => setYearFormMode(null)}
              aria-label="Close academic year form"
              className="rounded-lg p-1 text-[#64748B] hover:bg-slate-200/60 dark:text-[#94A3B8] dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
            <div className="sm:col-span-3">
              <label className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Year Name
              </label>
              <input
                type="text"
                required
                value={yearName}
                onChange={(e) => setYearName(e.target.value)}
                placeholder="2027-2028"
                className={INPUT_CLS}
              />
            </div>
            <div className="sm:col-span-3">
              <label className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Start Date
              </label>
              <input
                type="date"
                value={yearStartDate}
                onChange={(e) => setYearStartDate(e.target.value)}
                className={INPUT_CLS}
              />
            </div>
            <div className="sm:col-span-3">
              <label className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                End Date
              </label>
              <input
                type="date"
                value={yearEndDate}
                onChange={(e) => setYearEndDate(e.target.value)}
                className={INPUT_CLS}
              />
            </div>
            <div className="sm:col-span-3">
              <label className="mb-1 block text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                Status
              </label>
              <select
                value={yearStatus}
                onChange={(e) =>
                  setYearStatus(e.target.value as "UPCOMING" | "ACTIVE" | "ARCHIVED")
                }
                className={INPUT_CLS}
              >
                <option value="UPCOMING">Upcoming</option>
                <option value="ACTIVE">Active</option>
                <option value="ARCHIVED">Completed</option>
              </select>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#334155] dark:text-[#CBD5E1] cursor-pointer">
              <input
                type="checkbox"
                checked={yearIsCurrent}
                onChange={(e) => setYearIsCurrent(e.target.checked)}
                className="h-4 w-4 rounded border-[#CBD5E1] accent-[#7A38E5]"
              />
              <span>Set as current active academic year</span>
            </label>
            <button
              type="submit"
              disabled={busy || !yearName.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-4 py-2 text-xs font-extrabold text-white shadow-sm transition hover:brightness-110 disabled:opacity-50 cursor-pointer"
            >
              <Check className="h-3.5 w-3.5" />
              <span>{yearFormMode === "edit" ? "Save Changes" : "Create Year"}</span>
            </button>
          </div>
        </form>
      )}

      {/* 3. Unified Terms & Semesters Section (Same Single Surface, Hairline Divider) */}
      <div className="border-t border-[#E2E8F0] px-5 py-5 sm:px-6 space-y-4 dark:border-[#1E293B]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <h3 className="text-sm sm:text-base font-black text-[#0F172A] dark:text-[#F8FAFC]">
              Terms &amp; Semesters
            </h3>
            <span className="rounded-full bg-[#F1F5F9] px-2.5 py-0.5 text-[11px] font-extrabold text-[#475569] dark:bg-[#1E293B] dark:text-[#CBD5E1]">
              {scopedTerms.length}
            </span>
          </div>

          {canManageSettings && (
            <button
              type="button"
              onClick={openCreateTerm}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DDD6FE] bg-[#F6F2FF] px-3 py-1.5 text-xs font-extrabold text-[#5B21B6] transition-all duration-150 hover:border-[#7A38E5] hover:bg-[#EDE9FE] active:scale-[0.98] dark:border-[#4C2C96] dark:bg-[#1D1538] dark:text-[#DDD6FE] dark:hover:border-[#1FA2FF] dark:hover:bg-[#251C47] cursor-pointer motion-reduce:transition-none"
            >
              {termFormMode === "create" ? (
                <>
                  <X className="h-3.5 w-3.5" />
                  <span>Close</span>
                </>
              ) : (
                <>
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Term</span>
                </>
              )}
            </button>
          )}
        </div>

        {/* Colorful Visual Term Timeline Bar */}
        {scopedTerms.length > 0 && (
          <div
            aria-label="Academic year term timeline"
            className="flex h-2.5 w-full overflow-hidden rounded-full bg-[#F1F5F9] p-0.5 gap-1 dark:bg-[#1E293B]"
          >
            {scopedTerms.map((term, idx) => {
              const palette = TERM_PALETTE[idx % TERM_PALETTE.length]!;
              return (
                <div
                  key={term.id}
                  title={`${term.name}: ${formatShortDate(term.startDate)} – ${formatShortDate(term.endDate)}`}
                  className={`h-full flex-1 rounded-full bg-gradient-to-r ${palette.bar} transition-all duration-300 motion-reduce:transition-none`}
                />
              );
            })}
          </div>
        )}

        {/* Inline Add / Edit Term Form */}
        {termFormMode && canManageSettings && (
          <form
            onSubmit={handleSaveTerm}
            className="rounded-2xl border border-[#DDD6FE] bg-[#FAF8FF] p-4 space-y-3 transition-all duration-200 dark:border-[#3B2A73] dark:bg-[#151230] motion-reduce:transition-none"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-extrabold text-[#5B21B6] dark:text-[#DDD6FE]">
                {termFormMode === "create"
                  ? `Add Term to ${activeYearName}`
                  : `Edit Term (${termName})`}
              </p>
              <button
                type="button"
                onClick={() => setTermFormMode(null)}
                aria-label="Close term form"
                className="rounded-lg p-1 text-[#64748B] hover:bg-slate-200/60 dark:text-[#94A3B8] dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-6 gap-2.5">
              <input
                type="text"
                required
                placeholder="Term Name (e.g. Term 1)"
                value={termName}
                onChange={(e) => setTermName(e.target.value)}
                className={`${INPUT_CLS} sm:col-span-2`}
              />
              <input
                type="text"
                required
                placeholder="Code (T1)"
                value={termCode}
                onChange={(e) => setTermCode(e.target.value)}
                className={INPUT_CLS}
              />
              <input
                type="date"
                aria-label="Term start date"
                value={termStartDate}
                onChange={(e) => setTermStartDate(e.target.value)}
                className={INPUT_CLS}
              />
              <input
                type="date"
                aria-label="Term end date"
                value={termEndDate}
                onChange={(e) => setTermEndDate(e.target.value)}
                className={INPUT_CLS}
              />
              <select
                aria-label="Term status"
                value={termStatus}
                onChange={(e) =>
                  setTermStatus(e.target.value as "UPCOMING" | "ACTIVE" | "COMPLETED")
                }
                className={INPUT_CLS}
              >
                <option value="UPCOMING">Upcoming</option>
                <option value="ACTIVE">Active</option>
                <option value="COMPLETED">Completed</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#334155] dark:text-[#CBD5E1] cursor-pointer">
                <input
                  type="checkbox"
                  checked={termIsCurrent}
                  onChange={(e) => setTermIsCurrent(e.target.checked)}
                  className="h-4 w-4 rounded border-[#CBD5E1] accent-[#7A38E5]"
                />
                <span>Set as current active term</span>
              </label>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-4 py-2 text-xs font-extrabold text-white shadow-sm transition hover:brightness-110 disabled:opacity-50 cursor-pointer"
              >
                <Check className="h-3.5 w-3.5" />
                <span>Save Term</span>
              </button>
            </div>
          </form>
        )}

        {/* Clean Unified Term List (Divided rows, zero nested cards) */}
        {scopedTerms.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#CBD5E1] py-8 px-4 text-center dark:border-[#334155]">
            <p className="text-xs font-semibold text-[#475569] dark:text-[#94A3B8]">
              No terms configured for <span className="font-extrabold">{activeYearName}</span> yet.
            </p>
            {canManageSettings && (
              <button
                type="button"
                onClick={openCreateTerm}
                className="mt-2.5 inline-flex items-center gap-1.5 rounded-xl bg-[#F6F2FF] px-3 py-1.5 text-xs font-extrabold text-[#5B21B6] hover:bg-[#EDE9FE] dark:bg-[#1D1538] dark:text-[#DDD6FE] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add First Term</span>
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
            {scopedTerms.map((term, idx) => {
              const palette = TERM_PALETTE[idx % TERM_PALETTE.length]!;
              return (
                <div
                  key={term.id}
                  className="group flex flex-wrap items-center justify-between gap-3 py-3 px-2 -mx-2 rounded-xl transition-colors duration-150 hover:bg-[#F8FAFF] dark:hover:bg-[#131C35]/70 motion-reduce:transition-none"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`inline-flex h-8 min-w-[42px] shrink-0 items-center justify-center rounded-lg border px-2 font-mono text-[11px] font-black ${palette.badge}`}
                    >
                      {term.code}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                          {term.name}
                        </span>
                        {term.isCurrent && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                            <CheckCircle2 className="h-3 w-3" />
                            Current
                          </span>
                        )}
                        <span className="rounded-full bg-[#F1F5F9] px-2 py-0.5 text-[10px] font-bold text-[#475569] dark:bg-[#1E293B] dark:text-[#94A3B8]">
                          {term.status}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                        {formatShortDate(term.startDate)} → {formatShortDate(term.endDate)}
                      </p>
                    </div>
                  </div>

                  {canManageSettings && (
                    <div className="flex items-center gap-1.5">
                      {!term.isCurrent && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void onMutate(
                              {
                                action: "UPSERT_TERM",
                                id: term.id,
                                academicYear: term.academicYear,
                                name: term.name,
                                code: term.code,
                                startDate: term.startDate.slice(0, 10),
                                endDate: term.endDate.slice(0, 10),
                                status: "ACTIVE",
                                isCurrent: true,
                              },
                              `Term "${term.name}" set as current.`,
                            )
                          }
                          className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-bold text-[#475569] transition hover:border-[#7A38E5] hover:text-[#7A38E5] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#CBD5E1] dark:hover:border-[#1FA2FF] cursor-pointer"
                        >
                          Set Current
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busy}
                        aria-label={`Edit term ${term.name}`}
                        onClick={() => openEditTerm(term)}
                        className="rounded-lg p-1.5 text-[#64748B] transition hover:bg-[#EFEAFF] hover:text-[#5B21B6] dark:text-[#94A3B8] dark:hover:bg-[#23194B] dark:hover:text-[#DDD6FE] cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        aria-label={`Delete term ${term.name}`}
                        onClick={() =>
                          void onMutate(
                            { action: "DELETE_TERM", termId: term.id },
                            `Term "${term.name}" removed.`,
                          )
                        }
                        className="rounded-lg p-1.5 text-rose-500 transition hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
