"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Award,
  CalendarDays,
  ClipboardCheck,
  FileDown,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  History,
  LayoutDashboard,
  Lock,
  Palette,
  Plus,
  RefreshCw,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Ticket,
  Unlock,
} from "lucide-react";
import { buildSchoolRoute } from "@/modules/school/utils/shell-props";
import type {
  ExamRecord,
  ExamsWorkspaceSnapshot,
} from "@/modules/exams/types";
import { ExamsDashboardPanel, type ExamsWorkspaceTab } from "./exams-dashboard-panel";
import { ManageExamsPanel } from "./manage-exams-panel";
import { ExamTimetablePanel } from "./exam-timetable-panel";
import { MarksEntryPanel } from "./marks-entry-panel";
import { GradingScalePanel } from "./grading-scale-panel";
import { ReportCardsPanel } from "./report-cards-panel";
import { ReportCardThemeStudio } from "./report-card-theme-studio";
import { ResultHistoryPanel } from "./result-history-panel";
import { ExamSettingsPanel } from "./exam-settings-panel";

const VALID_EXAM_TABS: ReadonlySet<ExamsWorkspaceTab> = new Set([
  "dashboard",
  "manage",
  "timetable",
  "marks",
  "results",
  "report-cards",
  "themes",
  "grading",
  "history",
  "settings",
]);

function resolveInitialExamTab(tab?: string): ExamsWorkspaceTab {
  if (tab && VALID_EXAM_TABS.has(tab as ExamsWorkspaceTab)) {
    return tab as ExamsWorkspaceTab;
  }
  return "dashboard";
}

interface ExamsManagementWorkspaceProps {
  initialWorkspace: ExamsWorkspaceSnapshot;
  actorRole: string;
  planTier: string;
  initialTab?: string;
}

const SURFACE_CARD =
  "rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 shadow-2xs dark:border-[#1E293B] dark:bg-[#0F172A]";
const SUBTLE_BOX =
  "rounded-xl border border-[#E2E8F0] bg-[#F1F5F9]/80 p-4 dark:border-[#1E293B] dark:bg-[#0B1222]";
const INPUT_CLASS =
  "w-full rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs font-semibold text-[#1E293B] placeholder:text-[#64748B] focus:border-[#5B46C6] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#5B46C6]/15 dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC] dark:placeholder:text-[#7E87B5] dark:focus:bg-[#0D1025]";
const LABEL_CLASS =
  "mb-1 block text-[11px] font-bold uppercase tracking-wide text-[#475569] dark:text-[#94A3B8]";

const EXAM_SIMPLE_TABS: ReadonlyArray<{
  tab: ExamsWorkspaceTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  highlight?: boolean;
}> = [
  { tab: "dashboard", label: "Overview", icon: LayoutDashboard },
  { tab: "manage", label: "Exams", icon: GraduationCap },
  { tab: "timetable", label: "Timetable", icon: CalendarDays },
  { tab: "marks", label: "Marks Entry", icon: ClipboardCheck },
  { tab: "results", label: "Results & Publish", icon: Award },
  { tab: "report-cards", label: "Report Cards", icon: FileText },
  { tab: "themes", label: "Result Themes (12)", icon: Palette, highlight: true },
  { tab: "grading", label: "Grading Scale", icon: SlidersHorizontal },
  { tab: "history", label: "History", icon: History },
  { tab: "settings", label: "Settings", icon: Settings },
];

function isLeadershipRole(role: string): boolean {
  const upper = String(role || "").toUpperCase();
  return upper === "PLATFORM_SUPER_ADMIN" || upper === "SCHOOL_ADMIN" || upper === "PRINCIPAL";
}

function getStatusBadgeClass(status: ExamRecord["status"]): string {
  if (status === "PUBLISHED") {
    return "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/70";
  }
  if (status === "SCHEDULED") {
    return "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800/70";
  }
  return "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70";
}

export function ExamsManagementWorkspace({
  initialWorkspace,
  actorRole,
  initialTab,
}: ExamsManagementWorkspaceProps) {
  const canManageStructure = isLeadershipRole(actorRole);
  const canWriteMarks = canManageStructure || actorRole.toUpperCase() === "TEACHER";

  const [workspace, setWorkspace] = useState<ExamsWorkspaceSnapshot>(initialWorkspace);
  const [activeTab, setActiveTab] = useState<ExamsWorkspaceTab>(() =>
    resolveInitialExamTab(initialTab),
  );

  useEffect(() => {
    setActiveTab(resolveInitialExamTab(initialTab));
  }, [initialTab]);

  useEffect(() => {
    const onWorkspaceTab = (ev: Event) => {
      const detail = (ev as CustomEvent<{ nav?: string; value?: string }>).detail;
      if (detail?.nav === "exams" && detail.value) {
        setActiveTab(resolveInitialExamTab(detail.value));
      }
    };
    window.addEventListener("scholonix:workspace-tab", onWorkspaceTab);
    return () => window.removeEventListener("scholonix:workspace-tab", onWorkspaceTab);
  }, []);
  const [selectedExamId, setSelectedExamId] = useState<string>(
    initialWorkspace.exams[0]?.id ?? "",
  );
  const [selectedStudentId, setSelectedStudentId] = useState<string>(
    initialWorkspace.selectedStudentId ?? initialWorkspace.students[0]?.id ?? "",
  );
  const [publishDateInput, setPublishDateInput] = useState<string>("");

  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  // Create Exam form trigger for Manage Exams
  const [showCreateExam, setShowCreateExam] = useState(initialWorkspace.exams.length === 0);

  const selectedExam = useMemo(
    () => workspace.exams.find((e) => e.id === selectedExamId) ?? workspace.exams[0] ?? null,
    [workspace.exams, selectedExamId],
  );

  const examResults = useMemo(() => {
    if (!selectedExam) return [];
    return workspace.calculatedResultsByExam[selectedExam.id] ?? [];
  }, [workspace.calculatedResultsByExam, selectedExam]);

  async function refreshWorkspace(nextStudentId?: string, focusExamId?: string) {
    const studentParam = nextStudentId ?? selectedStudentId;
    const query = studentParam ? `?studentId=${encodeURIComponent(studentParam)}` : "";
    const res = await fetch(`/api/school/exams${query}`, { cache: "no-store" });
    const json = await res.json();
    if (!res.ok || !json.workspace) {
      throw new Error(json?.error?.message || "Failed to refresh exams workspace.");
    }
    const snap = json.workspace as ExamsWorkspaceSnapshot;
    setWorkspace(snap);
    if (focusExamId) setSelectedExamId(focusExamId);
    else if (!snap.exams.some((e) => e.id === selectedExamId)) {
      setSelectedExamId(snap.exams[0]?.id ?? "");
    }
  }

  async function postAction(payload: Record<string, unknown>, successText: string, focusExamId?: string) {
    setBusy(true);
    setBanner(null);
    try {
      const res = await fetch("/api/school/exams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error?.message || "Unable to complete action.");
      }
      await refreshWorkspace(selectedStudentId, focusExamId ?? (json.examId as string | undefined));
      setBanner({ kind: "success", text: successText });
      return json;
    } catch (err) {
      setBanner({
        kind: "error",
        text: err instanceof Error ? err.message : "Operation failed.",
      });
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function handleStudentHistoryChange(nextId: string) {
    setSelectedStudentId(nextId);
    try {
      await refreshWorkspace(nextId);
    } catch {
      // Keep UI responsive
    }
  }

  const selectExamTab = (nextTab: ExamsWorkspaceTab) => {
    setActiveTab(nextTab);
    if (typeof window !== "undefined") {
      const subPath = nextTab === "dashboard" ? "exams" : `exams?tab=${nextTab}`;
      const route = buildSchoolRoute(workspace.schoolSlug, subPath);
      window.history.replaceState(null, "", route);
      window.dispatchEvent(
        new CustomEvent("scholonix:nav-sync", { detail: { tab: nextTab } }),
      );
    }
  };

  const EXAM_TAB_LABELS: Record<ExamsWorkspaceTab, string> = {
    dashboard: "Overview",
    manage: "Exams",
    timetable: "Timetable",
    marks: "Marks Entry",
    results: "Results & Publish",
    "report-cards": "Report Cards",
    themes: "Result Themes (12)",
    grading: "Grading Scale",
    history: "Result History",
    settings: "Settings",
  };

  const activeTabLabel = EXAM_TAB_LABELS[activeTab] ?? "Overview";

  return (
    <div className="space-y-4">
      {/* Clean Single-Bar A-to-Z Examinations Header */}
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-2xs dark:border-[#1E293B] dark:bg-[#0F172A]">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
              Home &rsaquo; Examinations &rsaquo;{" "}
              <span className="text-[#0F172A] dark:text-[#F8FAFC]">{activeTabLabel}</span>
            </p>
            <div className="mt-1.5 flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#7A38E5]/15 to-[#4666E5]/15 text-[#6D28D9] dark:from-[#7A38E5]/30 dark:to-[#29D8F5]/20 dark:text-[#C4B5FD]">
                <GraduationCap className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h1 className="text-lg sm:text-xl font-extrabold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
                  Examinations &amp; Results
                </h1>
                <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
                  Complete A-to-Z exam setup, timetable, admit cards, marks, results, report cards &amp; 12 print themes.
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => selectExamTab("themes")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#7A38E5]/40 bg-violet-50 px-3 py-2 text-xs font-extrabold text-[#5B21B6] transition hover:bg-violet-100 cursor-pointer dark:border-[#29D8F5]/40 dark:bg-violet-950/40 dark:text-[#C4B5FD]"
            >
              <Palette className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Result Themes (12)</span>
            </button>

            {canManageStructure && (
              <button
                type="button"
                onClick={() => {
                  setShowCreateExam(true);
                  selectExamTab("manage");
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#5B46C6] px-3.5 py-2 text-xs font-bold text-white shadow-2xs transition hover:bg-[#4C38B0] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5B46C6]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>New Exam</span>
              </button>
            )}
          </div>
        </div>

        {/* Simple Single-Row Horizontal Tab Strip (1 click to every exam tool) */}
        <div
          role="tablist"
          aria-label="Examination sections"
          className="mt-4 flex gap-1.5 overflow-x-auto border-t border-[#E2E8F0] pt-3 pb-0.5 dark:border-[#1E293B]"
        >
          {EXAM_SIMPLE_TABS.map(({ tab, label, icon: Icon, highlight }) => {
            const isSelected = activeTab === tab;
            return (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => selectExamTab(tab)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition-colors cursor-pointer ${
                  isSelected
                    ? "bg-[#5B46C6] text-white shadow-2xs dark:bg-[#6D28D9]"
                    : highlight
                      ? "border border-[#7A38E5]/30 bg-violet-50/70 text-[#5B21B6] hover:bg-violet-100 dark:border-[#29D8F5]/30 dark:bg-violet-950/40 dark:text-[#C4B5FD]"
                      : "bg-[#F1F5F9] text-[#334155] hover:bg-[#E2E8F0] dark:bg-[#1E293B] dark:text-[#CBD5E1] dark:hover:bg-[#334155]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {banner && (
        <div
          role={banner.kind === "error" ? "alert" : "status"}
          className={`rounded-2xl border px-4 py-3 text-xs font-bold ${
            banner.kind === "error"
              ? "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-200"
              : "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-200"
          }`}
        >
          {banner.text}
        </div>
      )}

      {/* Top Exam Control & Export Bar (hidden on Dashboard & Themes Studio) */}
      {activeTab !== "dashboard" && activeTab !== "themes" && (
      <section className={SURFACE_CARD}>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <div className="min-w-[230px]">
              <label htmlFor="active-exam-select" className={LABEL_CLASS}>
                Active Examination
              </label>
              <select
                id="active-exam-select"
                value={selectedExam?.id ?? ""}
                onChange={(e) => {
                  setSelectedExamId(e.target.value);
                }}
                className={INPUT_CLASS}
              >
                {workspace.exams.length === 0 ? (
                  <option value="">No examinations created yet</option>
                ) : (
                  workspace.exams.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.title} ({ex.term} &middot; {ex.academicYear})
                    </option>
                  ))
                )}
              </select>
            </div>

            {selectedExam && (
              <div className="pt-4 flex items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-extrabold ${getStatusBadgeClass(selectedExam.status)}`}
                >
                  {selectedExam.status === "PUBLISHED" ? (
                    <Lock className="h-3 w-3" aria-hidden="true" />
                  ) : null}
                  {selectedExam.status}
                </span>
                <span className="text-xs font-semibold text-[#475569] dark:text-[#94A3B8]">
                  {selectedExam.startDate} to {selectedExam.endDate}
                </span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {selectedExam && (
              <>
                <a
                  href={`/api/school/exams/timetable/pdf?examId=${encodeURIComponent(selectedExam.id)}&disposition=inline`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-2.5 py-2 text-xs font-bold text-[#334155] hover:border-[#5B46C6] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
                >
                  <CalendarDays className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                  <span>Timetable PDF</span>
                </a>
                <a
                  href={`/api/school/exams/admit-cards/pdf?examId=${encodeURIComponent(selectedExam.id)}&disposition=inline`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-2.5 py-2 text-xs font-bold text-[#334155] hover:border-[#5B46C6] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
                >
                  <Ticket className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400" aria-hidden="true" />
                  <span>Admit Cards</span>
                </a>
                <a
                  href={`/api/school/exams/results/export?examId=${encodeURIComponent(selectedExam.id)}`}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-2.5 py-2 text-xs font-bold text-[#334155] hover:border-[#5B46C6] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  <span>Export CSV</span>
                </a>
              </>
            )}

            {canManageStructure && selectedExam && selectedExam.status !== "PUBLISHED" && (
              <div className="flex flex-wrap items-center gap-1.5">
                <input
                  type="date"
                  aria-label="Scheduled publish date (optional)"
                  title="Optional publish date — PDFs pre-generate in background on R2 and unlock automatically on this date"
                  value={publishDateInput}
                  onChange={(e) => setPublishDateInput(e.target.value)}
                  className="rounded-xl border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0F172A] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void postAction(
                      {
                        action: "PUBLISH_EXAM",
                        examId: selectedExam.id,
                        ...(publishDateInput ? { scheduledPublishAt: publishDateInput } : {}),
                      },
                      publishDateInput
                        ? `Scheduled results for "${selectedExam.title}" (unlocks ${publishDateInput}). PDFs pre-generating on CDN.`
                        : `Published results for "${selectedExam.title}". Student & Parent portals synced & PDFs generating on CDN.`,
                      selectedExam.id,
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50 dark:bg-emerald-500 dark:hover:bg-emerald-600"
                >
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{publishDateInput ? "Schedule Publish" : "Publish Results"}</span>
                </button>
              </div>
            )}

            {canManageStructure && selectedExam && selectedExam.status === "PUBLISHED" && (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void postAction(
                    {
                      action: "REOPEN_EXAM",
                      examId: selectedExam.id,
                      reason: "Admin reopened exam marks for correction",
                    },
                    `Reopened "${selectedExam.title}" for marks editing.`,
                    selectedExam.id,
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800 hover:bg-amber-100 disabled:opacity-50 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-300"
              >
                <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reopen Exam</span>
              </button>
            )}

            <button
              type="button"
              disabled={busy}
              onClick={() => void refreshWorkspace()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-bold text-[#334155] hover:bg-[#F1F5F9] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#C5CCE8]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} aria-hidden="true" />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Navigation Micro-Tabs removed from control bar since top 9-tab strip handles navigation */}
      </section>
      )}

      {/* TAB 0: EXAMS DASHBOARD */}
      {activeTab === "dashboard" && (
        <ExamsDashboardPanel
          workspace={workspace}
          canManageStructure={canManageStructure}
          canWriteMarks={canWriteMarks}
          onNavigateTab={(tab, opts) => {
            if (opts?.examId) setSelectedExamId(opts.examId);
            if (opts?.openCreate) setShowCreateExam(true);
            selectExamTab(tab);
          }}
        />
      )}

      {/* TAB 1: MANAGE EXAMS */}
      {activeTab === "manage" && (
        <ManageExamsPanel
          workspace={workspace}
          canManageStructure={canManageStructure}
          canWriteMarks={canWriteMarks}
          busy={busy}
          initialShowCreate={showCreateExam}
          onCreateExam={async (input) => {
            const res = await postAction(
              { action: "CREATE_EXAM", ...input },
              `Created exam "${input.title}".`,
            );
            return Boolean(res);
          }}
          onUpdateExam={async (input) => {
            const res = await postAction(
              { action: "UPDATE_EXAM", ...input },
              `Updated exam "${input.title}".`,
              input.examId,
            );
            return Boolean(res);
          }}
          onDeleteExams={async (examIds) => {
            for (const id of examIds) {
              await postAction(
                { action: "DELETE_EXAM", examId: id },
                "Deleted examination.",
              );
            }
          }}
          onNavigateTab={(tab, examId) => {
            setSelectedExamId(examId);
            selectExamTab(tab);
          }}
        />
      )}

      {/* TAB 1: EXAM TIMETABLE */}
      {activeTab === "timetable" && (
        <ExamTimetablePanel
          workspace={workspace}
          selectedExamId={selectedExam?.id ?? ""}
          onSelectExamId={(id) => {
            setSelectedExamId(id);
          }}
          canManageStructure={canManageStructure}
          busy={busy}
          onUpsertPaper={async (input) => {
            const res = await postAction(
              { action: "UPSERT_TIMETABLE_PAPER", ...input },
              `Scheduled ${input.subjectName} for ${input.className}.`,
              input.examId,
            );
            return Boolean(res);
          }}
          onDeletePaper={async (examId, paperId) => {
            await postAction(
              { action: "DELETE_TIMETABLE_PAPER", examId, paperId },
              "Removed timetable paper.",
              examId,
            );
          }}
          onPublishTimetable={async (examId) => {
            await postAction(
              { action: "PUBLISH_TIMETABLE", examId },
              "Timetable published.",
              examId,
            );
          }}
          onCopyTimetable={async (input) => {
            const res = await postAction(
              { action: "COPY_TIMETABLE", ...input },
              "Copied timetable papers.",
              input.targetExamId,
            );
            return Boolean(res);
          }}
        />
      )}
      {/* TAB 2: MARKS ENTRY */}
      {activeTab === "marks" && (
        <MarksEntryPanel
          workspace={workspace}
          selectedExamId={selectedExam?.id ?? ""}
          onSelectExamId={(id) => {
            setSelectedExamId(id);
          }}
          canWriteMarks={canWriteMarks}
          busy={busy}
          onSaveMarks={async (input) => {
            const res = await postAction(
              { action: "SAVE_SUBJECT_MARKS", ...input },
              `Saved ${input.entries.length} marks entries.`,
              input.examId,
            );
            return Boolean(res);
          }}
          onNavigateTab={(tab, examId) => {
            setSelectedExamId(examId);
            selectExamTab(tab);
          }}
          onErrorBanner={(text) => setBanner({ kind: "error", text })}
        />
      )}
      {/* TAB 3: RESULTS & STUDENT HISTORY */}
      {activeTab === "results" && (
        <div className="space-y-4">
          <section className={SURFACE_CARD}>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  Calculated Results &amp; Class Rankings
                </h2>
                <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
                  Automatically aggregated from marks entries using your Grading Scale ({workspace.gradingScale.roundingMode} rounding).
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => selectExamTab("themes")}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#7A38E5]/35 bg-violet-50 px-3 py-1.5 text-xs font-bold text-[#5B21B6] hover:bg-violet-100 dark:border-[#29D8F5]/35 dark:bg-violet-950/40 dark:text-[#C4B5FD]"
                >
                  <Palette className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Customize Theme (12)</span>
                </button>
                <button
                  type="button"
                  onClick={() => selectExamTab("report-cards")}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#5B46C6] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#4C38B0]"
                >
                  <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Bulk Report Cards</span>
                </button>
              </div>
            </div>

            {examResults.length === 0 ? (
              <div className={SUBTLE_BOX}>
                <p className="text-xs font-semibold text-[#475569] dark:text-[#94A3B8]">
                  No calculated results yet for this exam. Enter subject marks first.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#F7F9FC] text-[11px] font-extrabold uppercase text-[#475569] dark:border-[#1E293B] dark:text-[#94A3B8]">
                      <th className="py-2.5 pr-3">Student</th>
                      <th className="py-2.5 pr-3">Class</th>
                      <th className="py-2.5 pr-3">Total Obtained</th>
                      <th className="py-2.5 pr-3">Percentage</th>
                      <th className="py-2.5 pr-3">Grade</th>
                      <th className="py-2.5 pr-3">Rank</th>
                      <th className="py-2.5 pr-3">Status</th>
                      <th className="py-2.5 text-right">Report Card</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F7F9FC] dark:divide-[#202447]">
                    {examResults.map((res) => (
                      <tr key={res.studentId}>
                        <td className="py-3 pr-3 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          {res.studentName}
                          <div className="text-[10px] font-medium text-[#475569] dark:text-[#94A3B8]">
                            {res.admissionNumber}
                          </div>
                        </td>
                        <td className="py-3 pr-3 font-semibold text-[#3D4270] dark:text-[#C5CCE8]">
                          {res.className}-{res.sectionName}
                        </td>
                        <td className="py-3 pr-3 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          {res.totalObtainedMarks} / {res.totalMaxMarks}
                        </td>
                        <td className="py-3 pr-3 font-bold text-[#4666E5] dark:text-[#C4B5FD]">
                          {res.percentage}%
                        </td>
                        <td className="py-3 pr-3 font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                          {res.grade}
                        </td>
                        <td className="py-3 pr-3 font-semibold text-[#475569] dark:text-[#94A3B8]">
                          {res.classRank ? `#${res.classRank}` : "—"}
                        </td>
                        <td className="py-3 pr-3">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                              res.overallStatus === "PASS"
                                ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                                : res.overallStatus === "FAIL"
                                  ? "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                                  : "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                            }`}
                          >
                            {res.overallStatus}
                          </span>
                        </td>
                        <td className="py-3 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedStudentId(res.studentId);
                              selectExamTab("report-cards");
                            }}
                            className="rounded-lg border border-[#DCE0F4] bg-[#F7F9FC] px-2.5 py-1 text-[11px] font-bold text-[#4666E5] hover:bg-[#F6F2FF] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#C4B5FD]"
                          >
                            Preview Card
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Student Result History */}
          <section className={SURFACE_CARD}>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  Student Published Result History
                </h3>
                <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
                  Historical longitudinal record across published term examinations.
                </p>
              </div>
              <div className="min-w-[240px]">
                <label htmlFor="history-student-select" className={LABEL_CLASS}>
                  Select Student
                </label>
                <select
                  id="history-student-select"
                  value={selectedStudentId}
                  onChange={(e) => void handleStudentHistoryChange(e.target.value)}
                  className={INPUT_CLASS}
                >
                  {workspace.students.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.studentName} ({st.className}-{st.sectionName})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {workspace.studentHistory.length === 0 ? (
              <div className={`mt-4 ${SUBTLE_BOX}`}>
                <p className="text-xs font-semibold text-[#475569] dark:text-[#94A3B8]">
                  No published examinations recorded for this student yet.
                </p>
              </div>
            ) : (
              <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
                {workspace.studentHistory.map((item) => (
                  <div key={item.examId} className={SUBTLE_BOX}>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                          {item.examTitle}
                        </p>
                        <p className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                          {item.term} &middot; {item.academicYear}
                        </p>
                      </div>
                      <span className="rounded-full bg-[#F6F2FF] px-2.5 py-0.5 text-[11px] font-extrabold text-[#4666E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
                        Grade {item.grade} ({item.percentage}%)
                      </span>
                    </div>
                    <div className="mt-3 flex items-center justify-between text-xs font-semibold text-[#3D4270] dark:text-[#C5CCE8]">
                      <span>
                        Score: {item.totalObtainedMarks} / {item.totalMaxMarks}
                      </span>
                      <a
                        href={`/api/school/exams/report-card/pdf?examId=${encodeURIComponent(item.examId)}&studentId=${encodeURIComponent(selectedStudentId)}`}
                        className="inline-flex items-center gap-1 font-extrabold text-[#4666E5] hover:underline dark:text-[#C4B5FD]"
                      >
                        <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Download PDF</span>
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 4: GRADING SCALE */}
      {activeTab === "grading" && (
        <GradingScalePanel
          gradingScale={workspace.gradingScale}
          canManageStructure={canManageStructure}
          busy={busy}
          onSaveGradingScale={async (input) => {
            const res = await postAction(
              { action: "UPDATE_GRADING_SCALE", ...input },
              "Grading scale configuration updated.",
            );
            return Boolean(res);
          }}
          onErrorBanner={(text) => setBanner({ kind: "error", text })}
        />
      )}
      {/* TAB 5: REPORT CARDS */}
      {activeTab === "report-cards" && (
        <ReportCardsPanel
          workspace={workspace}
          actorRole={actorRole}
          selectedExamId={selectedExam?.id ?? ""}
          onSelectExamId={(id) => setSelectedExamId(id)}
          selectedStudentId={selectedStudentId}
          onSelectStudentId={(id) => setSelectedStudentId(id)}
          onGenerateFeedback={(text) => setBanner({ kind: "success", text })}
          onWorkspaceRefresh={() => void refreshWorkspace()}
          onOpenThemeStudio={() => selectExamTab("themes")}
        />
      )}
      {/* TAB 6: RESULT THEMES STUDIO (12 THEMES — DIRECT TOP-LEVEL TAB) */}
      {activeTab === "themes" && (
        <ReportCardThemeStudio
          schoolName={workspace.schoolName}
          canActivateSchoolTheme={canManageStructure}
          previewExam={selectedExam}
          previewResult={
            examResults.find((r) => r.studentId === selectedStudentId) ??
            examResults[0] ??
            null
          }
          onFeedback={(kind, text) => setBanner({ kind, text })}
          onActiveThemeChanged={() => void refreshWorkspace()}
        />
      )}
      {/* TAB 7: RESULT HISTORY */}
      {activeTab === "history" && (
        <ResultHistoryPanel
          workspace={workspace}
          selectedStudentId={selectedStudentId}
          onSelectStudentId={(id) => setSelectedStudentId(id)}
          onNavigateTab={(tab, examId) => {
            if (examId) setSelectedExamId(examId);
            selectExamTab(tab);
          }}
        />
      )}
      {/* TAB 8: EXAM SETTINGS */}
      {activeTab === "settings" && (
        <ExamSettingsPanel
          examSettings={
            workspace.examSettings ?? {
              allowTeacherMarksEntry: true,
              requireApprovalBeforePublish: true,
              lockMarksAfterPublish: true,
              showRankOnReportCard: true,
              showClassAverage: true,
              notifyParentsOnPublish: true,
            }
          }
          examTypes={workspace.examTypes ?? []}
          gradingScale={workspace.gradingScale}
          canManageStructure={canManageStructure}
          busy={busy}
          onSaveSettings={async (input) => {
            const res = await postAction(
              { action: "UPDATE_EXAM_SETTINGS", ...input },
              "Examination settings saved.",
            );
            return Boolean(res);
          }}
        />
      )}
    </div>
  );
}
