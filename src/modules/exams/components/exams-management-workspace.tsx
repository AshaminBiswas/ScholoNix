"use client";

import React, { useMemo, useState } from "react";
import {
  Award,
  CalendarClock,
  CheckCircle2,
  ClipboardEdit,
  FileDown,
  GraduationCap,
  History,
  LayoutGrid,
  ListChecks,
  Lock,
  Megaphone,
  Plus,
  RefreshCw,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Unlock,
} from "lucide-react";
import type {
  ExamRecord,
  ExamSettingsConfig,
  ExamsWorkspaceSnapshot,
  GradingScaleBand,
  RoundingMode,
} from "@/modules/exams/types";
import { ExamsPlanMicroStrip } from "./exams-plan-micro-strip";
import { ExamsDashboardPanel, type ExamsWorkspaceTab } from "./exams-dashboard-panel";
import { ManageExamsPanel } from "./manage-exams-panel";
import { ExamTimetablePanel } from "./exam-timetable-panel";
import { MarksEntryPanel } from "./marks-entry-panel";

const VALID_EXAM_TABS: ReadonlySet<ExamsWorkspaceTab> = new Set([
  "dashboard",
  "manage",
  "timetable",
  "marks",
  "grading",
  "results",
  "report-cards",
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
  "rounded-[20px] border border-[#DCE0F4] bg-white p-5 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]";
const SUBTLE_BOX =
  "rounded-xl border border-[#F7F9FC] bg-[#F9FAFE] p-4 dark:border-[#1E293B] dark:bg-[#0B1222]";
const INPUT_CLASS =
  "w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] placeholder:text-[#64748B] focus:border-[#7A38E5] focus:outline-none focus:ring-2 focus:ring-[#7A38E5]/20 dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC] dark:placeholder:text-[#7E87B5]";
const LABEL_CLASS =
  "mb-1 block text-[11px] font-bold uppercase tracking-wide text-[#475569] dark:text-[#94A3B8]";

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
  planTier,
  initialTab,
}: ExamsManagementWorkspaceProps) {
  const canManageStructure = isLeadershipRole(actorRole);
  const canWriteMarks = canManageStructure || actorRole.toUpperCase() === "TEACHER";

  const [workspace, setWorkspace] = useState<ExamsWorkspaceSnapshot>(initialWorkspace);
  const [activeTab, setActiveTab] = useState<ExamsWorkspaceTab>(() =>
    resolveInitialExamTab(initialTab),
  );
  const [selectedExamId, setSelectedExamId] = useState<string>(
    initialWorkspace.exams[0]?.id ?? "",
  );
  const [selectedStudentId, setSelectedStudentId] = useState<string>(
    initialWorkspace.selectedStudentId ?? initialWorkspace.students[0]?.id ?? "",
  );

  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  // Create Exam form trigger for Manage Exams
  const [showCreateExam, setShowCreateExam] = useState(initialWorkspace.exams.length === 0);

  // Editable grading scale state
  const [scaleRounding, setScaleRounding] = useState<RoundingMode>(
    initialWorkspace.gradingScale.roundingMode,
  );
  const [scalePassPct, setScalePassPct] = useState<string>(
    String(initialWorkspace.gradingScale.overallPassPercentage),
  );
  const [scaleBands, setScaleBands] = useState<GradingScaleBand[]>(
    initialWorkspace.gradingScale.bands,
  );

  // Exam Settings state (persisted in exam_settings table)
  const [examSettings, setExamSettings] = useState<ExamSettingsConfig>(
    initialWorkspace.examSettings ?? {
      allowTeacherMarksEntry: true,
      requireApprovalBeforePublish: true,
      lockMarksAfterPublish: true,
      showRankOnReportCard: true,
      showClassAverage: true,
      notifyParentsOnPublish: true,
    },
  );

  const selectedExam = useMemo(
    () => workspace.exams.find((e) => e.id === selectedExamId) ?? workspace.exams[0] ?? null,
    [workspace.exams, selectedExamId],
  );

  const examResults = useMemo(() => {
    if (!selectedExam) return [];
    return workspace.calculatedResultsByExam[selectedExam.id] ?? [];
  }, [workspace.calculatedResultsByExam, selectedExam]);

  const selectedReportResult = useMemo(() => {
    return examResults.find((r) => r.studentId === selectedStudentId) ?? examResults[0] ?? null;
  }, [examResults, selectedStudentId]);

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
    setScaleRounding(snap.gradingScale.roundingMode);
    setScalePassPct(String(snap.gradingScale.overallPassPercentage));
    setScaleBands(snap.gradingScale.bands);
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

  async function handleSaveGradingScale(e: React.FormEvent) {
    e.preventDefault();
    await postAction(
      {
        action: "UPDATE_GRADING_SCALE",
        roundingMode: scaleRounding,
        overallPassPercentage: Number(scalePassPct),
        bands: scaleBands,
      },
      "Grading scale configuration updated.",
    );
  }

  async function handleSaveExamSettings(e: React.FormEvent) {
    e.preventDefault();
    await postAction(
      {
        action: "UPDATE_EXAM_SETTINGS",
        ...examSettings,
      },
      "Examination settings saved.",
    );
  }

  async function handleStudentHistoryChange(nextId: string) {
    setSelectedStudentId(nextId);
    try {
      await refreshWorkspace(nextId);
    } catch {
      // Keep UI responsive
    }
  }

  const publishedCount = workspace.exams.filter((e) => e.status === "PUBLISHED").length;

  const EXAM_TABS: Array<{ id: ExamsWorkspaceTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: "dashboard", label: "Exams Dashboard", icon: LayoutGrid },
    { id: "manage", label: "Manage Exams", icon: ListChecks },
    { id: "timetable", label: "Exam Timetable", icon: CalendarClock },
    { id: "marks", label: "Marks Entry", icon: ClipboardEdit },
    { id: "grading", label: "Grading Scale", icon: SlidersHorizontal },
    { id: "results", label: "Results & Publishing", icon: Megaphone },
    { id: "report-cards", label: "Report Cards", icon: FileDown },
    { id: "history", label: "Result History", icon: History },
    { id: "settings", label: "Settings", icon: Settings },
  ];

  const activeTabLabel = EXAM_TABS.find((t) => t.id === activeTab)?.label ?? "Exams Dashboard";

  return (
    <div className="space-y-5">
      {/* Header & Breadcrumb */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8]">
            Home &rsaquo; Examinations &amp; Results &rsaquo;{" "}
            <span className="text-[#0F172A] dark:text-[#F8FAFC]">{activeTabLabel}</span>
          </p>
          <div className="mt-1.5 flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50 text-[#7A38E5] dark:bg-violet-950/60 dark:text-[#29D8F5]">
              <GraduationCap className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h1 className="text-xl font-extrabold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
                Examinations &amp; Results
              </h1>
              <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
                Create and manage exams, timetables, marks, grading, results and report cards.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* 9-Tab Navigation Strip */}
      <div
        role="tablist"
        aria-label="Examinations Workspace Sections"
        className="flex flex-wrap gap-1.5 rounded-2xl border border-[#DCE0F4] bg-white p-1.5 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]"
      >
        {EXAM_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              role="tab"
              type="button"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition ${
                active
                  ? "bg-gradient-to-r from-[#7A38E5] to-[#4666E5] text-white shadow-xs"
                  : "text-[#475569] hover:bg-[#F7F9FC] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:bg-[#0B1222] dark:hover:text-[#F8FAFC]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      <ExamsPlanMicroStrip
        planTier={planTier}
        examsCount={workspace.exams.length}
        papersCount={workspace.papers.length}
        publishedCount={publishedCount}
        onSelectTab={(t) => setActiveTab(t)}
      />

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

      {/* Top Exam Control Bar (hidden on Dashboard to match clean dashboard view) */}
      {activeTab !== "dashboard" && (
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
            {canManageStructure && (
              <button
                type="button"
                onClick={() => {
                  setShowCreateExam(true);
                  setActiveTab("manage");
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-3.5 py-2 text-xs font-extrabold text-white shadow-xs hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A38E5]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>New Exam</span>
              </button>
            )}

            {canManageStructure && selectedExam && selectedExam.status !== "PUBLISHED" && (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void postAction(
                    { action: "PUBLISH_EXAM", examId: selectedExam.id },
                    `Published results for "${selectedExam.title}". Student & Parent portals synced.`,
                    selectedExam.id,
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-emerald-700 disabled:opacity-50 dark:bg-emerald-500 dark:hover:bg-emerald-600"
              >
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Publish Results</span>
              </button>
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
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE0F4] bg-[#F7F9FC] px-3 py-2 text-xs font-bold text-[#3D4270] hover:bg-[#EDEFFF] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#C5CCE8]"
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
            setActiveTab(tab);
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
            setActiveTab(tab);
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
            setActiveTab(tab);
          }}
          onErrorBanner={(text) => setBanner({ kind: "error", text })}
        />
      )}
      {/* TAB 3: RESULTS & STUDENT HISTORY */}
      {activeTab === "results" && (
        <div className="space-y-6">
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
                              setActiveTab("report-cards");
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
        <form onSubmit={handleSaveGradingScale} className={SURFACE_CARD}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Grading Scale Configuration
              </h2>
              <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
                Configure school-wide percentage bands, rounding rules, and minimum overall pass threshold.
              </p>
            </div>
            {canManageStructure && (
              <button
                type="submit"
                disabled={busy}
                className="rounded-xl bg-[#7A38E5] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#4666E5] disabled:opacity-50"
              >
                Save Grading Scale
              </button>
            )}
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 max-w-xl">
            <div>
              <label htmlFor="scale-rounding" className={LABEL_CLASS}>Percentage Rounding</label>
              <select
                id="scale-rounding"
                disabled={!canManageStructure}
                value={scaleRounding}
                onChange={(e) => setScaleRounding(e.target.value as RoundingMode)}
                className={INPUT_CLASS}
              >
                <option value="NONE">Exact (2 Decimal Places)</option>
                <option value="NEAREST">Nearest Whole %</option>
                <option value="FLOOR">Floor Whole %</option>
                <option value="CEIL">Ceiling Whole %</option>
              </select>
            </div>
            <div>
              <label htmlFor="scale-pass-pct" className={LABEL_CLASS}>Minimum Pass %</label>
              <input
                id="scale-pass-pct"
                type="number"
                min={1}
                max={100}
                disabled={!canManageStructure}
                value={scalePassPct}
                onChange={(e) => setScalePassPct(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div className="mt-5 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#F7F9FC] text-[11px] font-extrabold uppercase text-[#475569] dark:border-[#1E293B] dark:text-[#94A3B8]">
                  <th className="py-2 pr-3">Grade</th>
                  <th className="py-2 pr-3">Min %</th>
                  <th className="py-2 pr-3">Max %</th>
                  <th className="py-2 pr-3">Points</th>
                  <th className="py-2 pr-3">Remark</th>
                  <th className="py-2">Passing Band</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F7F9FC] dark:divide-[#202447]">
                {scaleBands.map((band, index) => (
                  <tr key={band.id}>
                    <td className="py-2.5 pr-3 w-24">
                      <input
                        disabled={!canManageStructure}
                        value={band.grade}
                        onChange={(e) => {
                          const next = [...scaleBands];
                          next[index] = { ...band, grade: e.target.value };
                          setScaleBands(next);
                        }}
                        className={INPUT_CLASS}
                      />
                    </td>
                    <td className="py-2.5 pr-3 w-28">
                      <input
                        type="number"
                        step="0.01"
                        disabled={!canManageStructure}
                        value={band.minPercentage}
                        onChange={(e) => {
                          const next = [...scaleBands];
                          next[index] = { ...band, minPercentage: Number(e.target.value) };
                          setScaleBands(next);
                        }}
                        className={INPUT_CLASS}
                      />
                    </td>
                    <td className="py-2.5 pr-3 w-28">
                      <input
                        type="number"
                        step="0.01"
                        disabled={!canManageStructure}
                        value={band.maxPercentage}
                        onChange={(e) => {
                          const next = [...scaleBands];
                          next[index] = { ...band, maxPercentage: Number(e.target.value) };
                          setScaleBands(next);
                        }}
                        className={INPUT_CLASS}
                      />
                    </td>
                    <td className="py-2.5 pr-3 w-24">
                      <input
                        type="number"
                        step="0.5"
                        disabled={!canManageStructure}
                        value={band.gradePoint}
                        onChange={(e) => {
                          const next = [...scaleBands];
                          next[index] = { ...band, gradePoint: Number(e.target.value) };
                          setScaleBands(next);
                        }}
                        className={INPUT_CLASS}
                      />
                    </td>
                    <td className="py-2.5 pr-3">
                      <input
                        disabled={!canManageStructure}
                        value={band.remark}
                        onChange={(e) => {
                          const next = [...scaleBands];
                          next[index] = { ...band, remark: e.target.value };
                          setScaleBands(next);
                        }}
                        className={INPUT_CLASS}
                      />
                    </td>
                    <td className="py-2.5">
                      <input
                        type="checkbox"
                        disabled={!canManageStructure}
                        checked={band.isPassing}
                        onChange={(e) => {
                          const next = [...scaleBands];
                          next[index] = { ...band, isPassing: e.target.checked };
                          setScaleBands(next);
                        }}
                        className="h-4 w-4 rounded border-[#CBD2EB] text-[#7A38E5]"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </form>
      )}

      {/* TAB 5: REPORT CARDS & DOWNLOAD */}
      {activeTab === "report-cards" && (
        <section className={SURFACE_CARD}>
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#F7F9FC] pb-4 dark:border-[#242848]">
            <div>
              <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Student Report Card Preview &amp; Download
              </h2>
              <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
                Generate official PDF report cards per student and examination.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="min-w-[220px]">
                <label htmlFor="rc-student-select" className={LABEL_CLASS}>Student</label>
                <select
                  id="rc-student-select"
                  value={selectedReportResult?.studentId ?? selectedStudentId}
                  onChange={(e) => setSelectedStudentId(e.target.value)}
                  className={INPUT_CLASS}
                >
                  {workspace.students.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.studentName} ({st.className}-{st.sectionName})
                    </option>
                  ))}
                </select>
              </div>
              {selectedExam && selectedReportResult && (
                <a
                  href={`/api/school/exams/report-card/pdf?examId=${encodeURIComponent(selectedExam.id)}&studentId=${encodeURIComponent(selectedReportResult.studentId)}${selectedExam.status !== "PUBLISHED" ? "&preview=draft" : ""}`}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#7A38E5] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#4666E5]"
                >
                  <FileDown className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {selectedExam.status === "PUBLISHED"
                      ? "Download Report Card PDF"
                      : "Download Draft PDF"}
                  </span>
                </a>
              )}
            </div>
          </div>

          {!selectedExam || !selectedReportResult ? (
            <div className={`mt-4 ${SUBTLE_BOX}`}>
              <p className="text-xs font-semibold text-[#475569] dark:text-[#94A3B8]">
                Schedule exam papers and record marks to preview a student report card.
              </p>
            </div>
          ) : (
            <div className="mt-5 rounded-2xl border border-[#E2E8F0] bg-[#F6F2FF] p-5 dark:border-[#2E3460] dark:bg-[#0D1025]">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#F7F9FC] pb-4 dark:border-[#242848]">
                <div>
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#7A38E5] dark:text-[#29D8F5]">
                    {workspace.schoolName}
                  </p>
                  <h3 className="mt-0.5 text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    {selectedReportResult.studentName}
                  </h3>
                  <p className="text-xs font-semibold text-[#475569] dark:text-[#94A3B8]">
                    Adm No: {selectedReportResult.admissionNumber} &middot; Class{" "}
                    {selectedReportResult.className}-{selectedReportResult.sectionName} &middot;{" "}
                    {selectedExam.title} ({selectedExam.term})
                  </p>
                </div>
                <div className="text-right">
                  <div className="inline-flex items-center gap-2 rounded-xl bg-white px-3 py-1.5 text-xs font-extrabold text-[#0F172A] shadow-xs dark:bg-[#171B3A] dark:text-[#F8FAFC]">
                    <Award className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" aria-hidden="true" />
                    <span>
                      {selectedReportResult.totalObtainedMarks}/{selectedReportResult.totalMaxMarks} ({selectedReportResult.percentage}%) &middot; Grade {selectedReportResult.grade}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                    Result: {selectedReportResult.overallStatus}
                    {selectedReportResult.classRank ? ` · Class Rank #${selectedReportResult.classRank}` : ""}
                  </p>
                </div>
              </div>

              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#F7F9FC] text-[11px] font-extrabold uppercase text-[#475569] dark:border-[#1E293B] dark:text-[#94A3B8]">
                      <th className="py-2 pr-3">Subject</th>
                      <th className="py-2 pr-3">Max</th>
                      <th className="py-2 pr-3">Pass</th>
                      <th className="py-2 pr-3">Obtained</th>
                      <th className="py-2 pr-3">Grade</th>
                      <th className="py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F7F9FC] dark:divide-[#202447]">
                    {selectedReportResult.subjects.map((sub) => (
                      <tr key={sub.paperId}>
                        <td className="py-2.5 pr-3 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          {sub.subjectName}
                        </td>
                        <td className="py-2.5 pr-3 text-[#475569] dark:text-[#94A3B8]">
                          {sub.maxMarks}
                        </td>
                        <td className="py-2.5 pr-3 text-[#475569] dark:text-[#94A3B8]">
                          {sub.passingMarks}
                        </td>
                        <td className="py-2.5 pr-3 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          {sub.isAbsent ? "AB" : (sub.marksObtained ?? "—")}
                        </td>
                        <td className="py-2.5 pr-3 font-extrabold text-[#4666E5] dark:text-[#C4B5FD]">
                          {sub.grade}
                        </td>
                        <td className="py-2.5 font-bold">
                          <span
                            className={
                              sub.status === "PASS"
                                ? "text-emerald-600 dark:text-emerald-400"
                                : sub.status === "FAIL" || sub.status === "ABSENT"
                                  ? "text-rose-600 dark:text-rose-400"
                                  : "text-[#475569] dark:text-[#94A3B8]"
                            }
                          >
                            {sub.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}

      {/* TAB 7: RESULT HISTORY & AUDIT LOG */}
      {activeTab === "history" && (
        <section className={SURFACE_CARD}>
          <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            Result History &amp; Marks Audit Trail
          </h2>
          <p className="mt-0.5 text-xs text-[#475569] dark:text-[#94A3B8]">
            Chronological log of marks updates and exam publication changes stored in <code>exam_audit_logs</code>.
          </p>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#DCE0F4] text-[11px] font-bold uppercase text-[#475569] dark:border-[#1E293B] dark:text-[#94A3B8]">
                  <th className="py-2 pr-3">When</th>
                  <th className="py-2 pr-3">Student / Target</th>
                  <th className="py-2 pr-3">Subject</th>
                  <th className="py-2 pr-3">Change</th>
                  <th className="py-2 pr-3">Changed By</th>
                  <th className="py-2">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F7F9FC] dark:divide-[#1E293B]">
                {workspace.recentChanges.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
                      No marks or publication changes logged yet.
                    </td>
                  </tr>
                ) : (
                  workspace.recentChanges.map((ch) => (
                    <tr key={ch.id}>
                      <td className="py-2.5 pr-3 text-[#475569] dark:text-[#94A3B8]">
                        {new Date(ch.changedAt).toLocaleString()}
                      </td>
                      <td className="py-2.5 pr-3 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        {ch.studentName}
                      </td>
                      <td className="py-2.5 pr-3 text-[#475569] dark:text-[#94A3B8]">
                        {ch.subjectName}
                      </td>
                      <td className="py-2.5 pr-3 font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                        {ch.previousAbsent ? "AB" : ch.previousMarks ?? "—"} &rarr;{" "}
                        {ch.nextAbsent ? "AB" : ch.nextMarks ?? "—"}
                      </td>
                      <td className="py-2.5 pr-3 text-[#475569] dark:text-[#94A3B8]">
                        {ch.changedByName}
                      </td>
                      <td className="py-2.5 text-[#475569] dark:text-[#94A3B8]">
                        {ch.reason || "—"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 8: EXAM SETTINGS */}
      {activeTab === "settings" && (
        <form onSubmit={handleSaveExamSettings} className={SURFACE_CARD}>
          <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            Examinations &amp; Results Settings
          </h2>
          <p className="mt-0.5 text-xs text-[#475569] dark:text-[#94A3B8]">
            Configure marks entry permissions, locking, report card display, and parent notifications.
          </p>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {(
              [
                {
                  key: "allowTeacherMarksEntry",
                  label: "Allow Teachers to Enter Marks",
                  desc: "Assigned subject teachers can enter and update draft marks.",
                },
                {
                  key: "requireApprovalBeforePublish",
                  label: "Require Admin Approval Before Publish",
                  desc: "Only School Admins or Principals can publish final results.",
                },
                {
                  key: "lockMarksAfterPublish",
                  label: "Lock Marks After Result Publication",
                  desc: "Prevent edits once results are published unless reopened with a reason.",
                },
                {
                  key: "showRankOnReportCard",
                  label: "Show Class Rank on Report Card",
                  desc: "Display student class rank on generated PDF report cards.",
                },
                {
                  key: "showClassAverage",
                  label: "Show Class Average on Analytics",
                  desc: "Include class average comparisons on result dashboards.",
                },
                {
                  key: "notifyParentsOnPublish",
                  label: "Notify Parents on Result Publish",
                  desc: "Send notifications to parents when exam results are published.",
                },
              ] as const
            ).map((item) => (
              <label
                key={item.key}
                className="flex cursor-pointer items-start justify-between gap-3 rounded-xl border border-[#DCE0F4] bg-[#F9FAFE] p-3.5 dark:border-[#1E293B] dark:bg-[#0B1222]"
              >
                <div>
                  <p className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    {item.label}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                    {item.desc}
                  </p>
                </div>
                <input
                  type="checkbox"
                  disabled={!canManageStructure}
                  checked={examSettings[item.key]}
                  onChange={(e) =>
                    setExamSettings((prev) => ({ ...prev, [item.key]: e.target.checked }))
                  }
                  className="mt-1 h-4 w-4 accent-[#7A38E5]"
                />
              </label>
            ))}
          </div>

          {canManageStructure && (
            <div className="mt-4 flex justify-end">
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-5 py-2.5 text-xs font-extrabold text-white shadow-xs hover:opacity-95 disabled:opacity-60"
              >
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{busy ? "Saving..." : "Save Exam Settings"}</span>
              </button>
            </div>
          )}
        </form>
      )}
    </div>
  );
}
