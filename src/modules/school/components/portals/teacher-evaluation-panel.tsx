"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowLeft,
  Award,
  BarChart3,
  BookOpen,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  FileText,
  Filter,
  GraduationCap,
  Layers,
  PieChart,
  Search,
  TrendingUp,
  Trophy,
  Upload,
  Users,
  X,
  XCircle,
} from "lucide-react";
import type {
  EvaluationExportFormat,
  EvaluationSortBy,
  EvaluationWorkspaceResponse,
  StudentEvaluationRow,
  StudentEvaluationStatus,
} from "@/modules/exam-evaluation/types";
import type { ExamSubmissionSource } from "@/modules/exam-submissions/types";
import {
  TEACHER_CARD,
  TEACHER_INPUT,
  TEACHER_PRIMARY_BTN,
  TEACHER_SECONDARY_BTN,
  TEACHER_SUBTLE,
} from "./teacher-portal-styles";

type EvalTab = "evaluate" | "summary" | "report";

function getInitials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "ST"
  );
}

export function TeacherEvaluationPanel({
  onBackToExams,
}: {
  onBackToExams: () => void;
}) {
  const [activeTab, setActiveTab] = useState<EvalTab>("evaluate");
  const [selectedExamId, setSelectedExamId] = useState("");
  const [selectedExamSource, setSelectedExamSource] = useState<ExamSubmissionSource | "">("");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | StudentEvaluationStatus>("all");
  const [resultFilter, setResultFilter] = useState<"all" | "PASSED" | "FAILED">("all");
  const [sortBy, setSortBy] = useState<EvaluationSortBy>("roll");
  const [advFilterOpen, setAdvFilterOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [downloadMenuOpen, setDownloadMenuOpen] = useState<"summary" | "report" | null>(null);
  const [page, setPage] = useState(1);
  const pageSize = 5;

  const [workspace, setWorkspace] = useState<EvaluationWorkspaceResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Evaluation Workspace Modal
  const [evalRow, setEvalRow] = useState<StudentEvaluationRow | null>(null);
  const [qMarksDraft, setQMarksDraft] = useState<Record<string, string>>({});
  const [feedbackDraft, setFeedbackDraft] = useState("");
  const [isAbsentDraft, setIsAbsentDraft] = useState(false);
  const [savingEval, setSavingEval] = useState(false);

  // Publish Modal
  const [publishOpen, setPublishOpen] = useState(false);
  const [publishing, setPublishing] = useState(false);

  const fetchWorkspace = useCallback(async () => {
    setLoading(true);
    setErrorText(null);
    try {
      const qs = new URLSearchParams();
      if (selectedExamId) qs.set("examId", selectedExamId);
      if (selectedExamSource) qs.set("examSource", selectedExamSource);
      if (searchQuery.trim()) qs.set("search", searchQuery.trim());
      if (activeTab === "evaluate" && statusFilter !== "all") qs.set("status", statusFilter);
      if (activeTab === "report" && resultFilter !== "all") qs.set("result", resultFilter);
      qs.set("sortBy", sortBy);
      qs.set("page", String(page));
      qs.set("pageSize", String(pageSize));

      const res = await fetch(`/api/school/exam-evaluation?${qs.toString()}`, {
        cache: "no-store",
      });
      const json = (await res.json()) as {
        success?: boolean;
        data?: EvaluationWorkspaceResponse;
        error?: { message?: string };
      };
      if (!res.ok || !json.success || !json.data) {
        throw new Error(json.error?.message || "Failed to load evaluation workspace.");
      }
      setWorkspace(json.data);
      if (!selectedExamId && json.data.selectedExam) {
        setSelectedExamId(json.data.selectedExam.id);
        setSelectedExamSource(json.data.selectedExam.source);
      }
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : "Failed to load evaluation workspace.");
    } finally {
      setLoading(false);
    }
  }, [activeTab, page, resultFilter, searchQuery, selectedExamId, selectedExamSource, sortBy, statusFilter]);

  useEffect(() => {
    void fetchWorkspace();
  }, [fetchWorkspace]);

  const selectedExam = workspace?.selectedExam ?? null;
  const availableExams = workspace?.availableExams ?? [];
  const overview = workspace?.overview ?? {
    totalStudents: 0,
    evaluatedCount: 0,
    pendingCount: 0,
    notAttemptedCount: 0,
    evaluatedPct: 0,
    pendingPct: 0,
    notAttemptedPct: 0,
    awardedMarksSum: 0,
    possibleMarksSum: 0,
    passedCount: 0,
    failedCount: 0,
    passedPct: 0,
    failedPct: 0,
    highestMarks: 0,
    lowestMarks: 0,
    averageMarks: 0,
    passPercentage: 0,
  };
  const gradeBuckets = useMemo(() => workspace?.gradeBuckets ?? [], [workspace?.gradeBuckets]);
  const rows = useMemo(() => workspace?.rows ?? [], [workspace?.rows]);

  const ringRadius = 39;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = ringCirc * (1 - Math.min(100, Math.max(0, overview.evaluatedPct)) / 100);

  const donutSegments = useMemo(() => {
    const r = 38;
    const circ = 2 * Math.PI * r;
    const totalEval = Math.max(
      1,
      gradeBuckets.reduce((acc, b) => acc + b.count, 0),
    );
    let offset = 0;
    return gradeBuckets.map((b) => {
      const len = (b.count / totalEval) * circ;
      const seg = {
        ...b,
        dasharray: `${len.toFixed(2)} ${circ.toFixed(2)}`,
        dashoffset: `${(-offset).toFixed(2)}`,
      };
      offset += len;
      return seg;
    });
  }, [gradeBuckets]);

  const trendPolyline = useMemo(() => {
    const order = ["A+", "A", "B", "C", "D"] as const;
    const maxPct = Math.max(25, ...gradeBuckets.map((b) => b.pct));
    const xs = [35, 95, 155, 215, 275];
    const pts = order.map((g, idx) => {
      const b = gradeBuckets.find((item) => item.grade === g);
      const y = Math.round(70 - ((b?.pct ?? 0) / maxPct) * 52);
      return { grade: g, x: xs[idx]!, y };
    });
    const polyline = pts.map((p) => `${p.x},${p.y}`).join(" ");
    const areaPath =
      pts.length > 0
        ? `M ${pts[0]!.x} ${pts[0]!.y} ` +
          pts
            .slice(1)
            .map((p) => `L ${p.x} ${p.y}`)
            .join(" ") +
          ` L ${pts[pts.length - 1]!.x} 75 L ${pts[0]!.x} 75 Z`
        : "";
    return { pts, polyline, areaPath };
  }, [gradeBuckets]);

  const openEvalModal = (row: StudentEvaluationRow) => {
    const draft: Record<string, string> = {};
    for (const q of row.questions) {
      draft[q.questionId] = String(row.status === "NOT_ATTEMPTED" ? 0 : q.awardedMarks);
    }
    setQMarksDraft(draft);
    setFeedbackDraft(row.teacherFeedback || "");
    setIsAbsentDraft(row.status === "NOT_ATTEMPTED");
    setEvalRow(row);
  };

  const liveTotal = useMemo(() => {
    if (!evalRow || isAbsentDraft) return 0;
    return evalRow.questions.reduce((acc, q) => {
      const raw = Number(qMarksDraft[q.questionId] ?? 0);
      return acc + (Number.isFinite(raw) ? Math.min(q.maxMarks, Math.max(0, raw)) : 0);
    }, 0);
  }, [evalRow, isAbsentDraft, qMarksDraft]);

  const handleSaveEval = async (isDraft: boolean) => {
    if (!evalRow || !selectedExam) return;
    setSavingEval(true);
    setFeedback(null);
    try {
      const questionMarks: Record<string, number> = {};
      for (const q of evalRow.questions) {
        const raw = Number(qMarksDraft[q.questionId] ?? 0);
        questionMarks[q.questionId] = Number.isFinite(raw)
          ? Math.min(q.maxMarks, Math.max(0, raw))
          : 0;
      }

      const res = await fetch("/api/school/exam-evaluation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: isDraft ? "SAVE_EVALUATION_DRAFT" : "SUBMIT_EVALUATION",
          examId: selectedExam.id,
          examSource: selectedExam.source,
          studentId: evalRow.studentId,
          questionMarks,
          totalMarksObtained: liveTotal,
          isAbsent: isAbsentDraft,
          teacherFeedback: feedbackDraft.trim(),
        }),
      });
      const json = (await res.json()) as { success?: boolean; error?: { message?: string } };
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || "Failed to save evaluation.");
      }
      setEvalRow(null);
      setFeedback({
        ok: true,
        text: isDraft
          ? "Evaluation draft saved."
          : `Evaluation submitted (${liveTotal} / ${selectedExam.totalMarks}).`,
      });
      await fetchWorkspace();
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Could not save evaluation.",
      });
    } finally {
      setSavingEval(false);
    }
  };

  const handleBulkReviewed = async () => {
    if (!selectedExam) return;
    const chosen = rows.filter((r) => selectedIds[r.studentId]).map((r) => r.studentId);
    const targetIds = chosen.length > 0 ? chosen : rows.map((r) => r.studentId);
    if (targetIds.length === 0) return;

    try {
      const res = await fetch("/api/school/exam-evaluation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "BULK_MARK_REVIEWED",
          examId: selectedExam.id,
          examSource: selectedExam.source,
          studentIds: targetIds,
        }),
      });
      const json = (await res.json()) as { success?: boolean; error?: { message?: string } };
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || "Bulk update failed.");
      }
      setSelectedIds({});
      setFeedback({ ok: true, text: `Marked ${targetIds.length} student(s) as reviewed.` });
      await fetchWorkspace();
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Bulk update failed.",
      });
    }
  };

  const handlePublish = async (allowWithPending = false) => {
    if (!selectedExam) return;
    setPublishing(true);
    try {
      const res = await fetch("/api/school/exam-evaluation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "PUBLISH_RESULTS",
          examId: selectedExam.id,
          examSource: selectedExam.source,
          allowWithPending,
        }),
      });
      const json = (await res.json()) as { success?: boolean; error?: { message?: string } };
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || "Failed to publish results.");
      }
      setPublishOpen(false);
      setFeedback({ ok: true, text: `Results published for ${selectedExam.title}.` });
      await fetchWorkspace();
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Publish failed.",
      });
    } finally {
      setPublishing(false);
    }
  };

  const handleExport = async (format: EvaluationExportFormat) => {
    setDownloadMenuOpen(null);
    if (!selectedExam) return;
    try {
      const qs = new URLSearchParams({
        examId: selectedExam.id,
        examSource: selectedExam.source,
        format,
        mode: "json",
      });
      const res = await fetch(`/api/school/exam-evaluation/export?${qs.toString()}`);
      const json = (await res.json()) as {
        success?: boolean;
        filename?: string;
        mimeType?: string;
        content?: string;
        htmlPreview?: string;
        error?: { message?: string };
      };
      if (!res.ok || !json.success || !json.content) {
        throw new Error(json.error?.message || "Export failed.");
      }
      if (format === "pdf" && json.htmlPreview) {
        const w = window.open("", "_blank", "noopener,noreferrer");
        if (w) {
          w.document.write(json.htmlPreview);
          w.document.close();
          w.focus();
          setTimeout(() => w.print(), 250);
        }
      } else {
        const blob = new Blob([json.content], {
          type: json.mimeType || "text/csv;charset=utf-8",
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = json.filename || "evaluation-report.csv";
        a.click();
        URL.revokeObjectURL(url);
      }
      setFeedback({ ok: true, text: `Exported Evaluation Report (${format.toUpperCase()}).` });
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Export failed.",
      });
    }
  };

  const renderStatusPill = (status: StudentEvaluationRow["status"]) => {
    if (status === "EVALUATED") {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
          <Check className="h-3 w-3" /> Evaluated
        </span>
      );
    }
    if (status === "PENDING") {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
          <Clock className="h-3 w-3" /> Pending
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-bold text-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
        <X className="h-3 w-3" /> Not Attempted
      </span>
    );
  };

  const startIndex = (page - 1) * pageSize;
  const totalFiltered = workspace?.totalFiltered ?? 0;
  const totalPages = workspace?.totalPages ?? 1;
  const allOnPageChecked = rows.length > 0 && rows.every((r) => Boolean(selectedIds[r.studentId]));

  return (
    <div className="space-y-4">
      {/* Exam Header + Switcher */}
      <section className={TEACHER_CARD}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-[#7028E4] to-[#2878F0] text-white shadow-sm">
              <CheckSquare className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {selectedExam?.title ?? (loading ? "Loading Exam..." : "Exam Evaluation")}
                </h2>
                {selectedExam && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                    <Check className="h-3 w-3" />
                    {workspace?.resultsPublished ? "Published" : selectedExam.status}
                  </span>
                )}
              </div>
              {selectedExam && (
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#F1ECFF] px-2.5 py-0.5 text-[11px] font-semibold text-[#17172E] dark:bg-[#1D183D] dark:text-[#E2E8F0]">
                    <BookOpen className="h-3 w-3 text-[#7028E4] dark:text-[#A78BFA]" />
                    {selectedExam.subjectName}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#F1ECFF] px-2.5 py-0.5 text-[11px] font-semibold text-[#17172E] dark:bg-[#1D183D] dark:text-[#E2E8F0]">
                    <GraduationCap className="h-3 w-3 text-[#7028E4] dark:text-[#A78BFA]" />
                    {selectedExam.className} – {selectedExam.sectionName}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#F1ECFF] px-2.5 py-0.5 text-[11px] font-semibold text-[#17172E] dark:bg-[#1D183D] dark:text-[#E2E8F0]">
                    <Layers className="h-3 w-3 text-[#7028E4] dark:text-[#A78BFA]" />
                    {selectedExam.examType}
                  </span>
                </div>
              )}
            </div>
          </div>

          {availableExams.length > 0 && (
            <select
              aria-label="Select Exam"
              value={selectedExam ? `${selectedExam.source}:${selectedExam.id}` : ""}
              onChange={(e) => {
                const [src, id] = e.target.value.split(":");
                if (id && (src === "mock" || src === "paper")) {
                  setSelectedExamSource(src);
                  setSelectedExamId(id);
                  setPage(1);
                }
              }}
              className={TEACHER_INPUT}
            >
              {availableExams.map((ex) => (
                <option key={`${ex.source}:${ex.id}`} value={`${ex.source}:${ex.id}`}>
                  {ex.title} ({ex.className} – {ex.sectionName})
                </option>
              ))}
            </select>
          )}
        </div>
      </section>

      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
            feedback.ok
              ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
              : "border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300"
          }`}
        >
          {feedback.ok ? <CheckCircle2 className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}
          <span>{feedback.text}</span>
        </div>
      )}

      {errorText && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs font-semibold text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300">
          {errorText}
        </div>
      )}

      {/* 3-Tab Switcher */}
      <div
        role="tablist"
        aria-label="Evaluation Sections"
        className={`${TEACHER_CARD} grid grid-cols-3 gap-1.5 p-1.5`}
      >
        {(
          [
            { key: "evaluate", label: "Evaluate Responses", Icon: CheckSquare },
            { key: "summary", label: "Marking Summary", Icon: BarChart3 },
            { key: "report", label: "Evaluation Report", Icon: FileText },
          ] as const
        ).map((t) => {
          const active = activeTab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setDownloadMenuOpen(null);
                setActiveTab(t.key);
                setPage(1);
              }}
              className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition-all ${
                active
                  ? "bg-gradient-to-r from-[#7028E4] to-[#2878F0] text-white shadow-sm"
                  : "text-[#475569] hover:bg-[#F5F3FF] dark:text-[#94A3B8] dark:hover:bg-[#1E1B4B]/70"
              }`}
            >
              <t.Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{t.label}</span>
            </button>
          );
        })}
      </div>

      {activeTab === "evaluate" ? (
        <div className="space-y-4">
          {/* Evaluation Overview + Marks Overview */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <section className={TEACHER_CARD}>
              <div className="mb-3 flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  <BarChart3 className="h-4 w-4 text-[#7028E4] dark:text-[#A78BFA]" />
                  <span>Evaluation Overview</span>
                </h3>
                <span className="rounded-full bg-[#F1ECFF] px-2.5 py-0.5 text-[11px] font-bold text-[#7028E4] dark:bg-[#1D183D] dark:text-[#A78BFA]">
                  {overview.evaluatedPct}% Done
                </span>
              </div>

              <div className="flex items-center gap-4">
                <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
                  <svg className="h-24 w-24 -rotate-90" viewBox="0 0 96 96" aria-hidden="true">
                    <circle
                      cx="48"
                      cy="48"
                      r={ringRadius}
                      fill="none"
                      className="stroke-[#E5E7F5] dark:stroke-[#2A2B50]"
                      strokeWidth="7"
                    />
                    <circle
                      cx="48"
                      cy="48"
                      r={ringRadius}
                      fill="none"
                      stroke="#7028E4"
                      strokeWidth="7"
                      strokeLinecap="round"
                      strokeDasharray={ringCirc}
                      strokeDashoffset={ringOffset}
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      {overview.evaluatedCount}/{overview.totalStudents}
                    </span>
                    <span className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                      Evaluated
                    </span>
                  </div>
                </div>

                <div className="grid flex-1 grid-cols-4 gap-1.5 text-center">
                  <div className="rounded-xl bg-emerald-50 p-2 dark:bg-emerald-950/35">
                    <Users className="mx-auto h-3.5 w-3.5 text-emerald-600" />
                    <p className="mt-1 text-sm font-extrabold">{overview.totalStudents}</p>
                    <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">Total</p>
                  </div>
                  <div className="rounded-xl bg-[#F1ECFF] p-2 dark:bg-[#1D183D]">
                    <CheckCircle2 className="mx-auto h-3.5 w-3.5 text-[#7028E4]" />
                    <p className="mt-1 text-sm font-extrabold">{overview.evaluatedCount}</p>
                    <p className="text-[10px] font-bold text-[#7028E4] dark:text-[#A78BFA]">
                      ({overview.evaluatedPct}%)
                    </p>
                  </div>
                  <div className="rounded-xl bg-amber-50 p-2 dark:bg-amber-950/35">
                    <Clock className="mx-auto h-3.5 w-3.5 text-amber-600" />
                    <p className="mt-1 text-sm font-extrabold">{overview.pendingCount}</p>
                    <p className="text-[10px] font-bold text-amber-700 dark:text-amber-300">
                      ({overview.pendingPct}%)
                    </p>
                  </div>
                  <div className="rounded-xl bg-rose-50 p-2 dark:bg-rose-950/35">
                    <XCircle className="mx-auto h-3.5 w-3.5 text-rose-600" />
                    <p className="mt-1 text-sm font-extrabold">{overview.notAttemptedCount}</p>
                    <p className="text-[10px] font-bold text-rose-700 dark:text-rose-300">
                      ({overview.notAttemptedPct}%)
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-3 border-t border-[#E5E7F5] pt-3 dark:border-[#272B4D]">
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="text-[#64748B] dark:text-[#94A3B8]">
                    Overall Progress ·{" "}
                    <strong className="text-amber-700 dark:text-amber-300">
                      {overview.pendingCount} remaining
                    </strong>
                  </span>
                  <span className="font-bold">
                    {overview.awardedMarksSum.toLocaleString()} /{" "}
                    {overview.possibleMarksSum.toLocaleString()} marks
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[#F1F5F9] dark:bg-[#1E1B4B]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#7028E4] to-[#2878F0]"
                    style={{ width: `${overview.evaluatedPct}%` }}
                  />
                </div>
              </div>
            </section>

            <section className={TEACHER_CARD}>
              <h3 className="mb-3 flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                <Layers className="h-4 w-4 text-[#7028E4] dark:text-[#A78BFA]" />
                <span>Marks Overview</span>
              </h3>
              <div className="grid grid-cols-2 gap-2.5">
                <div className={`${TEACHER_SUBTLE} flex items-center gap-3 p-3`}>
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#F1ECFF] text-[#7028E4] dark:bg-[#1D183D] dark:text-[#A78BFA]">
                    <Award className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-base font-extrabold">{selectedExam?.totalMarks ?? 0}</p>
                    <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">Total Marks</p>
                  </div>
                </div>
                <div className={`${TEACHER_SUBTLE} flex items-center gap-3 p-3`}>
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-sky-100 text-sky-600 dark:bg-sky-950/60 dark:text-sky-300">
                    <BarChart3 className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-base font-extrabold">{overview.averageMarks}</p>
                    <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">Class Average</p>
                  </div>
                </div>
                <div className={`${TEACHER_SUBTLE} flex items-center gap-3 p-3`}>
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-100 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300">
                    <TrendingUp className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-base font-extrabold">{overview.highestMarks}</p>
                    <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">Highest Marks</p>
                  </div>
                </div>
                <div className={`${TEACHER_SUBTLE} flex items-center gap-3 p-3`}>
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-rose-100 text-rose-600 dark:bg-rose-950/60 dark:text-rose-300">
                    <ArrowDown className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-base font-extrabold">{overview.lowestMarks}</p>
                    <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">Lowest Marks</p>
                  </div>
                </div>
              </div>
            </section>
          </div>

          {/* Student Evaluation List */}
          <section className={TEACHER_CARD}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                <Users className="h-4 w-4 text-[#7028E4] dark:text-[#A78BFA]" />
                <span>Student Evaluation List ({overview.totalStudents})</span>
              </h3>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setPage(1);
                    }}
                    placeholder="Search name or roll..."
                    className={`${TEACHER_INPUT} pl-8 text-xs`}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setAdvFilterOpen((p) => !p)}
                  className={`${TEACHER_SECONDARY_BTN} inline-flex items-center gap-1 text-xs`}
                >
                  <Filter className="h-3.5 w-3.5" /> Filters &amp; Bulk
                </button>
              </div>
            </div>

            <div className="mb-3 flex flex-wrap gap-1.5">
              {(
                [
                  { key: "all", label: `All (${overview.totalStudents})` },
                  { key: "EVALUATED", label: `Evaluated (${overview.evaluatedCount})` },
                  { key: "PENDING", label: `Pending (${overview.pendingCount})` },
                  { key: "NOT_ATTEMPTED", label: `Not Attempted (${overview.notAttemptedCount})` },
                ] as const
              ).map((pill) => (
                <button
                  key={pill.key}
                  type="button"
                  onClick={() => {
                    setStatusFilter(pill.key);
                    setPage(1);
                  }}
                  className={`rounded-full px-3 py-1 text-xs font-bold ${
                    statusFilter === pill.key
                      ? "bg-gradient-to-r from-[#7028E4] to-[#2878F0] text-white"
                      : "border border-[#E2E8F0] text-[#475569] dark:border-[#272B4D] dark:text-[#CBD5E1]"
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>

            {advFilterOpen && (
              <div className={`${TEACHER_SUBTLE} mb-3 flex flex-wrap items-center justify-between gap-2 p-3`}>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 text-xs font-semibold">
                    <input
                      type="checkbox"
                      checked={allOnPageChecked}
                      onChange={() => {
                        const next: Record<string, boolean> = {};
                        if (!allOnPageChecked) {
                          for (const r of rows) next[r.studentId] = true;
                        }
                        setSelectedIds(next);
                      }}
                    />
                    Select Page
                  </label>
                  <select
                    aria-label="Sort students"
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as EvaluationSortBy)}
                    className={`${TEACHER_INPUT} text-xs`}
                  >
                    <option value="roll">Sort: Roll No.</option>
                    <option value="name">Sort: Name</option>
                    <option value="status">Sort: Status</option>
                    <option value="marks">Sort: Marks</option>
                  </select>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void handleBulkReviewed()}
                    className={`${TEACHER_SECONDARY_BTN} text-xs`}
                  >
                    Mark Selected Reviewed
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleExport("excel")}
                    className={`${TEACHER_SECONDARY_BTN} text-xs`}
                  >
                    Export CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleExport("pending")}
                    className={`${TEACHER_SECONDARY_BTN} text-xs`}
                  >
                    Export Pending
                  </button>
                </div>
              </div>
            )}

            {rows.length === 0 ? (
              <div className="py-8 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
                {loading ? "Loading evaluation roster..." : "No students match your filters."}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[540px] border-collapse text-left">
                  <thead>
                    <tr className="border-b border-[#E5E7F5] text-[11px] font-bold text-[#64748B] dark:border-[#272B4D] dark:text-[#94A3B8]">
                      <th className="py-2 pr-2">#</th>
                      <th className="py-2 pr-3">Student Name</th>
                      <th className="py-2 pr-3">Roll No.</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 pr-3">Marks / {selectedExam?.totalMarks ?? 50}</th>
                      <th className="py-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7F5]/60 dark:divide-[#272B4D]/60">
                    {rows.map((row, idx) => (
                      <tr key={row.id} className="hover:bg-[#F7F8FF] dark:hover:bg-[#1D183D]/30">
                        <td className="py-2.5 pr-2 text-xs text-[#64748B] dark:text-[#94A3B8]">
                          {startIndex + idx + 1}
                        </td>
                        <td className="py-2.5 pr-3">
                          <div className="flex items-center gap-2">
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#F1ECFF] text-[11px] font-extrabold text-[#7028E4] dark:bg-[#1D183D] dark:text-[#A78BFA]">
                              {getInitials(row.studentName)}
                            </span>
                            <span className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                              {row.studentName}
                            </span>
                          </div>
                        </td>
                        <td className="py-2.5 pr-3 text-xs text-[#475569] dark:text-[#CBD5E1]">
                          {row.rollNumber}
                        </td>
                        <td className="py-2.5 pr-3">{renderStatusPill(row.status)}</td>
                        <td className="py-2.5 pr-3 text-xs font-bold">
                          {row.marksObtained !== null ? (
                            <span className="rounded-full bg-[#F1ECFF] px-2.5 py-0.5 text-[#7028E4] dark:bg-[#1D183D] dark:text-[#A78BFA]">
                              {row.marksObtained} / {row.totalMarks}
                            </span>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td className="py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => openEvalModal(row)}
                            aria-label={`Evaluate ${row.studentName}`}
                            className="inline-flex h-8 w-9 items-center justify-center rounded-full border border-[#E2E8F0] text-[#7028E4] hover:bg-[#F1ECFF] dark:border-[#272B4D] dark:text-[#A78BFA]"
                          >
                            {row.status === "PENDING" ? (
                              <Edit3 className="h-4 w-4" />
                            ) : (
                              <Eye className="h-4 w-4" />
                            )}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {totalFiltered > 0 && (
              <div className="mt-3 flex items-center justify-between border-t border-[#E5E7F5] pt-3 dark:border-[#272B4D]">
                <span className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                  Showing {startIndex + 1}–{Math.min(startIndex + pageSize, totalFiltered)} of{" "}
                  {totalFiltered}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="flex h-7 w-7 items-center justify-center rounded-full border border-[#E2E8F0] disabled:opacity-40 dark:border-[#272B4D]"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <span className="px-1.5 text-xs font-bold">
                    {page} / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="flex h-7 w-7 items-center justify-center rounded-full border border-[#E2E8F0] disabled:opacity-40 dark:border-[#272B4D]"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      ) : activeTab === "summary" ? (
        <div className="space-y-4">
          <section className={TEACHER_CARD}>
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  <BarChart3 className="h-4 w-4 text-[#7028E4] dark:text-[#A78BFA]" />
                  <span>Marking Summary</span>
                </h3>
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                  Overall marks distribution and performance analysis.
                </p>
              </div>
              <div className="relative">
                <button
                  type="button"
                  onClick={() =>
                    setDownloadMenuOpen((p) => (p === "summary" ? null : "summary"))
                  }
                  className={`${TEACHER_SECONDARY_BTN} inline-flex items-center gap-1.5 text-xs`}
                >
                  <Download className="h-3.5 w-3.5" /> Download Summary
                  <ChevronDown className="h-3.5 w-3.5" />
                </button>
                {downloadMenuOpen === "summary" && (
                  <div className="absolute right-0 top-full z-30 mt-1.5 w-44 rounded-xl border border-[#E5E7F5] bg-white p-1 shadow-xl dark:border-[#272B4D] dark:bg-[#141731]">
                    <button
                      type="button"
                      onClick={() => void handleExport("pdf")}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold hover:bg-[#F1ECFF] dark:hover:bg-[#1D183D]"
                    >
                      <FileText className="h-4 w-4 text-rose-500" /> PDF Summary
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleExport("summary")}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold hover:bg-[#F1ECFF] dark:hover:bg-[#1D183D]"
                    >
                      <FileSpreadsheet className="h-4 w-4 text-emerald-600" /> Excel (.csv)
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className={`${TEACHER_SUBTLE} flex items-center gap-4 p-3`}>
                <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
                  <svg className="h-24 w-24 -rotate-90" viewBox="0 0 96 96" aria-hidden="true">
                    <circle
                      cx="48"
                      cy="48"
                      r="38"
                      fill="none"
                      className="stroke-[#E5E7F5] dark:stroke-[#2A2B50]"
                      strokeWidth="10"
                    />
                    {donutSegments.map(
                      (seg) =>
                        seg.count > 0 && (
                          <circle
                            key={seg.grade}
                            cx="48"
                            cy="48"
                            r="38"
                            fill="none"
                            stroke={seg.color}
                            strokeWidth="10"
                            strokeDasharray={seg.dasharray}
                            strokeDashoffset={seg.dashoffset}
                          />
                        ),
                    )}
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-base font-extrabold">{overview.evaluatedCount}</span>
                    <span className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                      Evaluated
                    </span>
                  </div>
                </div>
                <div className="flex-1 space-y-1.5 text-xs">
                  {gradeBuckets.map((b) => (
                    <div key={b.grade} className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: b.color }}
                        />
                        {b.grade} ({b.rangeLabel})
                      </span>
                      <span className="font-bold">
                        {b.count} ({b.pct}%)
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className={`${TEACHER_SUBTLE} p-3`}>
                <h4 className="mb-2 flex items-center gap-1.5 text-xs font-bold">
                  <TrendingUp className="h-4 w-4 text-[#7028E4]" /> Performance Trend
                </h4>
                <svg viewBox="0 0 300 92" className="h-24 w-full">
                  <defs>
                    <linearGradient id="saasEvalTrend" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#7028E4" stopOpacity="0.28" />
                      <stop offset="100%" stopColor="#7028E4" stopOpacity="0.02" />
                    </linearGradient>
                  </defs>
                  <line x1="20" y1="20" x2="285" y2="20" stroke="#E5E7F5" />
                  <line x1="20" y1="45" x2="285" y2="45" stroke="#E5E7F5" />
                  <line x1="20" y1="70" x2="285" y2="70" stroke="#E5E7F5" />
                  {trendPolyline.areaPath && (
                    <path d={trendPolyline.areaPath} fill="url(#saasEvalTrend)" />
                  )}
                  {trendPolyline.polyline && (
                    <polyline
                      fill="none"
                      stroke="#7028E4"
                      strokeWidth="2.5"
                      points={trendPolyline.polyline}
                    />
                  )}
                  {trendPolyline.pts.map((p) => (
                    <circle
                      key={p.grade}
                      cx={p.x}
                      cy={p.y}
                      r="4"
                      fill="#FFFFFF"
                      stroke="#7028E4"
                      strokeWidth="2"
                    />
                  ))}
                  {trendPolyline.pts.map((p) => (
                    <text
                      key={p.grade}
                      x={p.x}
                      y="88"
                      textAnchor="middle"
                      fontSize="10"
                      fill="#64748B"
                    >
                      {p.grade}
                    </text>
                  ))}
                </svg>
              </div>
            </div>
          </section>

          <section className={TEACHER_CARD}>
            <h3 className="mb-3 flex items-center gap-2 text-sm font-extrabold">
              <Award className="h-4 w-4 text-[#7028E4]" /> Grade Summary
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-center text-xs">
                <thead>
                  <tr className="border-b border-[#E5E7F5] dark:border-[#272B4D]">
                    <th className="py-2 text-left text-[#64748B]">Grade</th>
                    {gradeBuckets.map((b) => (
                      <th key={b.grade} className="py-2 font-bold">
                        {b.grade} ({b.rangeLabel})
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-b border-[#E5E7F5]/60 dark:border-[#272B4D]/60">
                    <td className="py-2 text-left text-[#64748B]">Students</td>
                    {gradeBuckets.map((b) => (
                      <td key={b.grade} className="py-2 font-bold">
                        {b.count}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2 text-left text-[#64748B]">Percentage</td>
                    {gradeBuckets.map((b) => (
                      <td key={b.grade} className="py-2">
                        {b.pct}%
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        </div>
      ) : (
        <div className="space-y-4">
          <section className={TEACHER_CARD}>
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="flex items-center gap-2 text-sm font-extrabold">
                  <Trophy className="h-4 w-4 text-[#7028E4]" /> Evaluation Report
                </h3>
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                  Comprehensive evaluation, marks and performance report.
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => void handleExport("pdf")}
                  className={`${TEACHER_SECONDARY_BTN} text-xs`}
                >
                  PDF Report
                </button>
                <button
                  type="button"
                  onClick={() => void handleExport("excel")}
                  className={`${TEACHER_SECONDARY_BTN} text-xs`}
                >
                  Excel (.csv)
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className={`${TEACHER_SUBTLE} flex items-center gap-4 p-3`}>
                <div className="relative flex h-20 w-20 shrink-0 items-center justify-center">
                  <svg className="h-20 w-20 -rotate-90" viewBox="0 0 96 96">
                    <circle
                      cx="48"
                      cy="48"
                      r={ringRadius}
                      fill="none"
                      className="stroke-[#E5E7F5] dark:stroke-[#2A2B50]"
                      strokeWidth="8"
                    />
                    <circle
                      cx="48"
                      cy="48"
                      r={ringRadius}
                      fill="none"
                      stroke="#7028E4"
                      strokeWidth="8"
                      strokeLinecap="round"
                      strokeDasharray={ringCirc}
                      strokeDashoffset={ringOffset}
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-sm font-extrabold">{overview.evaluatedPct}%</span>
                  </div>
                </div>
                <div className="space-y-1 text-xs">
                  <p>
                    Pass Criteria: <strong>≥ {selectedExam?.passingMarks ?? 20} Marks</strong>
                  </p>
                  <p>
                    Passed: <strong>{overview.passedCount}</strong> ({overview.passedPct}%)
                  </p>
                  <p>
                    Failed: <strong>{overview.failedCount}</strong> ({overview.failedPct}%)
                  </p>
                </div>
              </div>

              <div className={`${TEACHER_SUBTLE} flex items-center gap-4 p-3`}>
                <PieChart className="h-8 w-8 text-[#7028E4]" />
                <div className="space-y-1 text-xs">
                  <p>
                    Highest Marks: <strong>{overview.highestMarks}</strong>
                  </p>
                  <p>
                    Class Average: <strong>{overview.averageMarks}</strong>
                  </p>
                  <p>
                    Pass Percentage: <strong>{overview.passPercentage}%</strong>
                  </p>
                </div>
              </div>
            </div>
          </section>

          <section className={TEACHER_CARD}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold">
                Student-wise Evaluation Report ({overview.totalStudents})
              </h3>
              <div className="flex gap-2">
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search by name or roll..."
                  className={`${TEACHER_INPUT} text-xs`}
                />
                <select
                  aria-label="Filter by pass result"
                  value={resultFilter}
                  onChange={(e) => {
                    setResultFilter(e.target.value as "all" | "PASSED" | "FAILED");
                    setPage(1);
                  }}
                  className={`${TEACHER_INPUT} text-xs`}
                >
                  <option value="all">All Results</option>
                  <option value="PASSED">Passed</option>
                  <option value="FAILED">Failed</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[540px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E5E7F5] text-[11px] font-bold text-[#64748B] dark:border-[#272B4D] dark:text-[#94A3B8]">
                    <th className="py-2">#</th>
                    <th className="py-2">Student Name</th>
                    <th className="py-2">Roll No.</th>
                    <th className="py-2">Marks / {selectedExam?.totalMarks ?? 50}</th>
                    <th className="py-2">%</th>
                    <th className="py-2">Grade</th>
                    <th className="py-2 text-right">Result</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7F5]/60 dark:divide-[#272B4D]/60">
                  {rows.map((row, idx) => (
                    <tr
                      key={row.id}
                      onClick={() => openEvalModal(row)}
                      className="cursor-pointer hover:bg-[#F7F8FF] dark:hover:bg-[#1D183D]/30"
                    >
                      <td className="py-2.5">{startIndex + idx + 1}</td>
                      <td className="py-2.5 font-bold">{row.studentName}</td>
                      <td className="py-2.5">{row.rollNumber}</td>
                      <td className="py-2.5 font-bold">{row.marksObtained ?? "—"}</td>
                      <td className="py-2.5">
                        {row.percentage !== null ? `${row.percentage}%` : "—"}
                      </td>
                      <td className="py-2.5 font-bold">{row.grade ?? "—"}</td>
                      <td className="py-2.5 text-right">{row.result}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* Bottom Actions */}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={onBackToExams}
          className={`${TEACHER_SECONDARY_BTN} inline-flex items-center justify-center gap-2 py-2.5 text-xs`}
        >
          <ArrowLeft className="h-4 w-4" /> Back to Exam
        </button>
        <button
          type="button"
          onClick={() => setPublishOpen(true)}
          className={`${TEACHER_PRIMARY_BTN} inline-flex items-center justify-center gap-2 py-2.5 text-xs`}
        >
          <Check className="h-4 w-4" />{" "}
          {workspace?.resultsPublished ? "Results Published" : "Publish Results"}
        </button>
      </div>

      {/* Individual Student Evaluation Modal */}
      {evalRow && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
        >
          <div className={`${TEACHER_CARD} flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden p-0`}>
            <div className="flex items-center justify-between bg-gradient-to-r from-[#4920B8] to-[#7028E4] px-4 py-3 text-white">
              <div>
                <h4 className="text-sm font-extrabold">{evalRow.studentName}</h4>
                <p className="text-xs text-white/85">
                  Roll {evalRow.rollNumber} · {evalRow.className} – {evalRow.sectionName} ·{" "}
                  {selectedExam?.subjectName}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setEvalRow(null)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/20"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center justify-between border-b border-[#E5E7F5] bg-[#F1ECFF] px-4 py-2 text-xs font-bold dark:border-[#272B4D] dark:bg-[#1D183D]">
              <span>Total Obtained Marks</span>
              <div className="flex items-center gap-3">
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={isAbsentDraft}
                    onChange={(e) => setIsAbsentDraft(e.target.checked)}
                  />
                  Absent
                </label>
                <span className="text-sm text-[#7028E4] dark:text-[#A78BFA]">
                  {liveTotal} / {evalRow.totalMarks}
                </span>
              </div>
            </div>

            <div className="flex-1 space-y-2.5 overflow-y-auto p-4">
              {evalRow.questions.map((q, idx) => (
                <div key={q.questionId} className={`${TEACHER_SUBTLE} space-y-1 p-3`}>
                  <div className="flex items-center justify-between text-[11px] font-bold">
                    <span className="rounded-full bg-[#F1ECFF] px-2 py-0.5 text-[#7028E4] dark:bg-[#1D183D] dark:text-[#A78BFA]">
                      {q.questionType}
                      {q.isObjective ? " (Auto)" : ""}
                    </span>
                    <span className="text-[#64748B]">Max: {q.maxMarks}</span>
                  </div>
                  <p className="text-xs font-bold">
                    Q{idx + 1}. {q.prompt}
                  </p>
                  <p className="text-xs text-[#475569] dark:text-[#CBD5E1]">
                    Student: {isAbsentDraft ? "Absent" : q.studentResponse || "—"}
                  </p>
                  {q.answerKey && (
                    <p className="text-xs text-emerald-700 dark:text-emerald-300">
                      Key: {q.answerKey}
                    </p>
                  )}
                  <div className="flex items-center justify-between pt-1">
                    <label className="text-xs font-semibold">Marks Awarded</label>
                    <input
                      type="number"
                      min={0}
                      max={q.maxMarks}
                      disabled={isAbsentDraft}
                      value={isAbsentDraft ? "0" : qMarksDraft[q.questionId] ?? "0"}
                      onChange={(e) =>
                        setQMarksDraft((prev) => ({ ...prev, [q.questionId]: e.target.value }))
                      }
                      className={`${TEACHER_INPUT} w-24 text-right text-xs font-bold`}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-2 border-t border-[#E5E7F5] p-4 dark:border-[#272B4D]">
              <input
                type="text"
                value={feedbackDraft}
                onChange={(e) => setFeedbackDraft(e.target.value)}
                placeholder="Add overall teacher feedback..."
                className={`${TEACHER_INPUT} w-full text-xs`}
              />
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={savingEval}
                  onClick={() => void handleSaveEval(true)}
                  className={`${TEACHER_SECONDARY_BTN} text-xs`}
                >
                  Save Draft
                </button>
                <button
                  type="button"
                  disabled={savingEval}
                  onClick={() => void handleSaveEval(false)}
                  className={`${TEACHER_PRIMARY_BTN} text-xs`}
                >
                  {savingEval ? "Saving..." : "Submit Evaluation"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Publish Confirmation Modal */}
      {publishOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
        >
          <div className={`${TEACHER_CARD} w-full max-w-sm space-y-3`}>
            <div className="flex items-center gap-2">
              <Upload className="h-5 w-5 text-[#7028E4]" />
              <h4 className="text-sm font-extrabold">Publish Exam Results?</h4>
            </div>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              {overview.pendingCount > 0
                ? `${overview.pendingCount} pending evaluation(s) remain. You can review pending students first or publish currently evaluated results now.`
                : `All ${overview.evaluatedCount} attempted submissions are evaluated. Publish results to students and parents now?`}
            </p>
            <div className="grid grid-cols-2 gap-2 pt-2">
              {overview.pendingCount > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setPublishOpen(false);
                    setActiveTab("evaluate");
                    setStatusFilter("PENDING");
                    setPage(1);
                  }}
                  className={`${TEACHER_SECONDARY_BTN} text-xs`}
                >
                  Review Pending
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setPublishOpen(false)}
                  className={`${TEACHER_SECONDARY_BTN} text-xs`}
                >
                  Cancel
                </button>
              )}
              <button
                type="button"
                disabled={publishing || !selectedExam}
                onClick={() => void handlePublish(overview.pendingCount > 0)}
                className={`${TEACHER_PRIMARY_BTN} text-xs disabled:opacity-40`}
              >
                {publishing
                  ? "Publishing..."
                  : overview.pendingCount > 0
                    ? "Publish Anyway"
                    : "Confirm Publish"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
