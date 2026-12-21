"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  BarChart3,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Filter,
  FolderArchive,
  GraduationCap,
  Layers,
  Mail,
  MailCheck,
  Search,
  Send,
  Users,
  X,
  XCircle,
} from "lucide-react";
import type {
  ExamSubmissionExportFormat,
  ExamSubmissionSource,
  ExamSubmissionStatus,
  ExamSubmissionStudentRow,
  ExamSubmissionsWorkspaceResponse,
} from "@/modules/exam-submissions/types";
import {
  TEACHER_CARD,
  TEACHER_INPUT,
  TEACHER_PRIMARY_BTN,
  TEACHER_SECONDARY_BTN,
  TEACHER_SUBTLE,
} from "./teacher-portal-styles";

type SubTab = "submissions" | "reports";
type ExportMenuSource = "overview" | "reportsTop" | "reportsTable" | null;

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

export function TeacherSubmissionsPanel({
  onBackToExams,
  onEvaluateExam,
}: {
  onBackToExams: () => void;
  onEvaluateExam: (source: ExamSubmissionSource) => void;
}) {
  const [activeTab, setActiveTab] = useState<SubTab>("submissions");
  const [selectedExamId, setSelectedExamId] = useState<string>("");
  const [selectedExamSource, setSelectedExamSource] = useState<ExamSubmissionSource | "">("");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | ExamSubmissionStatus>("all");
  const [filterBarOpen, setFilterBarOpen] = useState(false);
  const [dateFilter, setDateFilter] = useState("all");
  const [page, setPage] = useState(1);
  const pageSize = 5;

  const [workspace, setWorkspace] = useState<ExamSubmissionsWorkspaceResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [exportMenuOpen, setExportMenuOpen] = useState<ExportMenuSource>(null);
  const [busyStudentId, setBusyStudentId] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [modalRow, setModalRow] = useState<ExamSubmissionStudentRow | null>(null);
  const [modalMode, setModalMode] = useState<"answers" | "details">("answers");

  const fetchWorkspace = useCallback(async () => {
    setLoading(true);
    setErrorText(null);
    try {
      const qs = new URLSearchParams();
      if (selectedExamId) qs.set("examId", selectedExamId);
      if (selectedExamSource) qs.set("examSource", selectedExamSource);
      if (searchQuery.trim()) qs.set("search", searchQuery.trim());
      if (statusFilter !== "all") qs.set("status", statusFilter);
      if (activeTab === "reports" && dateFilter !== "all") qs.set("dateFilter", dateFilter);
      qs.set("page", String(page));
      qs.set("pageSize", String(pageSize));

      const res = await fetch(`/api/school/exam-submissions?${qs.toString()}`, {
        cache: "no-store",
      });
      const json = (await res.json()) as {
        success?: boolean;
        data?: ExamSubmissionsWorkspaceResponse;
        error?: { message?: string };
      };
      if (!res.ok || !json.success || !json.data) {
        throw new Error(json.error?.message || "Failed to load exam submissions.");
      }
      setWorkspace(json.data);
      if (!selectedExamId && json.data.selectedExam) {
        setSelectedExamId(json.data.selectedExam.id);
        setSelectedExamSource(json.data.selectedExam.source);
      }
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : "Failed to load exam submissions.");
    } finally {
      setLoading(false);
    }
  }, [activeTab, dateFilter, page, searchQuery, selectedExamId, selectedExamSource, statusFilter]);

  useEffect(() => {
    void fetchWorkspace();
  }, [fetchWorkspace]);

  const selectedExam = workspace?.selectedExam ?? null;
  const availableExams = workspace?.availableExams ?? [];
  const summary = workspace?.summary ?? {
    totalStudents: 0,
    submittedCount: 0,
    pendingCount: 0,
    notAttemptedCount: 0,
    submittedPct: 0,
    pendingPct: 0,
    notAttemptedPct: 0,
    averageTimeMinutes: 0,
  };
  const rows = workspace?.rows ?? [];
  const trend = workspace?.trend ?? [];
  const classBreakdown = workspace?.classBreakdown ?? [];

  const ringRadius = 39;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = ringCirc * (1 - Math.min(100, Math.max(0, summary.submittedPct)) / 100);

  const handleSendReminder = async (row: ExamSubmissionStudentRow) => {
    if (!selectedExam) return;
    setBusyStudentId(row.studentId);
    setFeedback(null);
    try {
      const res = await fetch("/api/school/exam-submissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "SEND_REMINDER",
          examId: selectedExam.id,
          examSource: selectedExam.source,
          studentId: row.studentId,
        }),
      });
      const json = (await res.json()) as { success?: boolean; error?: { message?: string } };
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || "Could not send reminder.");
      }
      setFeedback({
        ok: true,
        text: `Reminder sent to ${row.studentName} (Roll ${row.rollNumber}).`,
      });
      await fetchWorkspace();
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Failed to send reminder.",
      });
    } finally {
      setBusyStudentId(null);
    }
  };

  const handleBulkRemind = async () => {
    if (!selectedExam) return;
    setBulkBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/school/exam-submissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "BULK_SEND_REMINDERS",
          examId: selectedExam.id,
          examSource: selectedExam.source,
          statuses: ["PENDING", "NOT_ATTEMPTED"],
        }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        sentCount?: number;
        error?: { message?: string };
      };
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || "Could not send bulk reminders.");
      }
      setFeedback({
        ok: true,
        text: `Reminders sent to ${json.sentCount ?? 0} student(s).`,
      });
      await fetchWorkspace();
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Failed to send reminders.",
      });
    } finally {
      setBulkBusy(false);
    }
  };

  const handleUpdateStatus = async (
    row: ExamSubmissionStudentRow,
    nextStatus: ExamSubmissionStatus,
  ) => {
    if (!selectedExam) return;
    setUpdatingStatus(true);
    try {
      const res = await fetch("/api/school/exam-submissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "UPDATE_SUBMISSION_STATUS",
          examId: selectedExam.id,
          examSource: selectedExam.source,
          studentId: row.studentId,
          status: nextStatus,
        }),
      });
      const json = (await res.json()) as { success?: boolean; error?: { message?: string } };
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || "Failed to update status.");
      }
      setModalRow((prev) => (prev ? { ...prev, status: nextStatus } : null));
      setFeedback({
        ok: true,
        text: `Updated ${row.studentName} to ${nextStatus.replace("_", " ")}.`,
      });
      await fetchWorkspace();
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Could not update status.",
      });
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleExport = async (format: ExamSubmissionExportFormat) => {
    setExportMenuOpen(null);
    if (!selectedExam) return;
    try {
      const qs = new URLSearchParams({
        examId: selectedExam.id,
        examSource: selectedExam.source,
        format,
        mode: "json",
      });
      const res = await fetch(`/api/school/exam-submissions/export?${qs.toString()}`);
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
        a.download = json.filename || "exam-submissions.csv";
        a.click();
        URL.revokeObjectURL(url);
      }
      setFeedback({ ok: true, text: `Prepared ${format.toUpperCase()} submission report.` });
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Export failed.",
      });
    }
  };

  const renderStatusPill = (status: ExamSubmissionStatus) => {
    if (status === "SUBMITTED") {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
          <Check className="h-3 w-3" /> Submitted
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

  return (
    <div className="space-y-4">
      {/* Header & Exam Selector Card */}
      <section className={TEACHER_CARD}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-[#7028E4] to-[#2878F0] text-white shadow-sm">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {selectedExam?.title ?? (loading ? "Loading Exam..." : "Exam Submissions & Reports")}
                </h2>
                {selectedExam && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                    <Check className="h-3 w-3" />
                    {selectedExam.status}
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
            <div className="min-w-[220px]">
              <label htmlFor="saas-submission-exam-select" className="sr-only">
                Select Exam
              </label>
              <select
                id="saas-submission-exam-select"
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
            </div>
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

      {/* Two-Tab Navigation */}
      <div
        role="tablist"
        aria-label="Submission Sections"
        className={`${TEACHER_CARD} grid grid-cols-2 gap-2 p-1.5`}
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "submissions"}
          onClick={() => {
            setExportMenuOpen(null);
            setActiveTab("submissions");
          }}
          className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-bold transition-all ${
            activeTab === "submissions"
              ? "bg-gradient-to-r from-[#7028E4] to-[#2878F0] text-white shadow-sm"
              : "text-[#475569] hover:bg-[#F5F3FF] dark:text-[#94A3B8] dark:hover:bg-[#1E1B4B]/70"
          }`}
        >
          <Send className="h-4 w-4" />
          Submissions
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "reports"}
          onClick={() => {
            setExportMenuOpen(null);
            setActiveTab("reports");
          }}
          className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-bold transition-all ${
            activeTab === "reports"
              ? "bg-gradient-to-r from-[#7028E4] to-[#2878F0] text-white shadow-sm"
              : "text-[#475569] hover:bg-[#F5F3FF] dark:text-[#94A3B8] dark:hover:bg-[#1E1B4B]/70"
          }`}
        >
          <Clock className="h-4 w-4" />
          Reports
        </button>
      </div>

      {activeTab === "submissions" ? (
        <div className="space-y-4">
          {/* Submission Overview */}
          <section className={TEACHER_CARD}>
            <div className="mb-4 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-[#7028E4] dark:text-[#A78BFA]" />
                <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  Submission Overview
                </h3>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#F1ECFF] px-2.5 py-1 text-[11px] font-bold text-[#7028E4] dark:bg-[#1D183D] dark:text-[#A78BFA]">
                <Clock className="h-3 w-3" />
                {selectedExam?.acceptingSubmissions ? "Accepting Submissions" : "Submission Ended"}
              </span>
            </div>

            <div className="flex flex-col items-center gap-4 sm:flex-row">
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
                  <span className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    {summary.submittedPct}%
                  </span>
                  <span className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                    Submitted
                  </span>
                </div>
              </div>

              <div className="grid w-full flex-1 grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="flex flex-col items-center rounded-xl bg-emerald-50 p-3 text-center dark:bg-emerald-950/35">
                  <Users className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  <span className="mt-1 text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    {summary.totalStudents}
                  </span>
                  <span className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                    Total Students
                  </span>
                </div>
                <div className="flex flex-col items-center rounded-xl bg-[#F1ECFF] p-3 text-center dark:bg-[#1D183D]">
                  <CheckCircle2 className="h-4 w-4 text-[#7028E4] dark:text-[#A78BFA]" />
                  <span className="mt-1 text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    {summary.submittedCount}
                  </span>
                  <span className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                    Submitted
                  </span>
                </div>
                <div className="flex flex-col items-center rounded-xl bg-amber-50 p-3 text-center dark:bg-amber-950/35">
                  <Clock className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                  <span className="mt-1 text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    {summary.pendingCount}
                  </span>
                  <span className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                    Pending
                  </span>
                </div>
                <div className="flex flex-col items-center rounded-xl bg-rose-50 p-3 text-center dark:bg-rose-950/35">
                  <XCircle className="h-4 w-4 text-rose-600 dark:text-rose-400" />
                  <span className="mt-1 text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    {summary.notAttemptedCount}
                  </span>
                  <span className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                    Not Attempted
                  </span>
                </div>
              </div>
            </div>
          </section>

          {/* Submission List */}
          <section className={TEACHER_CARD}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-[#7028E4] dark:text-[#A78BFA]" />
                <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  Submission List ({summary.totalStudents})
                </h3>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {summary.pendingCount + summary.notAttemptedCount > 0 && (
                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={() => void handleBulkRemind()}
                    className={`${TEACHER_SECONDARY_BTN} inline-flex items-center gap-1.5 text-xs`}
                  >
                    <Mail className="h-3.5 w-3.5 text-[#7028E4] dark:text-[#A78BFA]" />
                    {bulkBusy ? "Sending..." : "Remind Pending"}
                  </button>
                )}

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
                  aria-expanded={filterBarOpen}
                  aria-label="Filter by submission status"
                  onClick={() => setFilterBarOpen((prev) => !prev)}
                  className={`flex h-9 w-9 items-center justify-center rounded-full border transition-colors ${
                    filterBarOpen
                      ? "border-[#7028E4] bg-[#7028E4] text-white"
                      : "border-[#D6DBF0] bg-[#F1ECFF] text-[#7028E4] dark:border-[#272B4D] dark:bg-[#1D183D] dark:text-[#A78BFA]"
                  }`}
                >
                  <Filter className="h-4 w-4" />
                </button>
              </div>
            </div>

            {filterBarOpen && (
              <div className="mb-3 flex flex-wrap gap-1.5 border-b border-[#E5E7F5] pb-3 dark:border-[#272B4D]">
                {(
                  [
                    { key: "all", label: `All (${summary.totalStudents})` },
                    { key: "SUBMITTED", label: `Submitted (${summary.submittedCount})` },
                    { key: "PENDING", label: `Pending (${summary.pendingCount})` },
                    { key: "NOT_ATTEMPTED", label: `Not Attempted (${summary.notAttemptedCount})` },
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
                        ? "bg-[#7028E4] text-white"
                        : "border border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] dark:border-[#272B4D] dark:bg-[#10122A] dark:text-[#CBD5E1]"
                    }`}
                  >
                    {pill.label}
                  </button>
                ))}
              </div>
            )}

            {rows.length === 0 ? (
              <div className="py-8 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
                {loading ? "Loading student submissions..." : "No matching students found."}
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
                      <th className="py-2 pr-3">Submitted On</th>
                      <th className="py-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7F5]/60 dark:divide-[#272B4D]/60">
                    {rows.map((row, idx) => (
                      <tr key={row.id} className="hover:bg-[#F7F8FF] dark:hover:bg-[#1D183D]/30">
                        <td className="py-2.5 pr-2 text-xs font-semibold text-[#64748B] dark:text-[#94A3B8]">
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
                        <td className="py-2.5 pr-3 text-xs font-medium text-[#475569] dark:text-[#CBD5E1]">
                          {row.rollNumber}
                        </td>
                        <td className="py-2.5 pr-3">{renderStatusPill(row.status)}</td>
                        <td className="py-2.5 pr-3 text-xs text-[#64748B] dark:text-[#94A3B8]">
                          {row.submittedLabel}
                        </td>
                        <td className="py-2.5 text-right">
                          {row.status === "SUBMITTED" ? (
                            <button
                              type="button"
                              aria-label={`View answer sheet for ${row.studentName}`}
                              onClick={() => {
                                setModalMode("answers");
                                setModalRow(row);
                              }}
                              className="inline-flex h-8 w-9 items-center justify-center rounded-full border border-[#E2E8F0] bg-[#F8FAFC] text-[#7028E4] hover:bg-[#F1ECFF] dark:border-[#272B4D] dark:bg-[#10122A] dark:text-[#A78BFA]"
                            >
                              <Eye className="h-4 w-4" />
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={busyStudentId === row.studentId}
                              aria-label={`Send reminder to ${row.studentName}`}
                              onClick={() => void handleSendReminder(row)}
                              className={`inline-flex h-8 w-9 items-center justify-center rounded-full border ${
                                row.reminderSentAt
                                  ? "border-emerald-400 bg-emerald-50 text-emerald-700 dark:border-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                                  : "border-[#E2E8F0] bg-[#F8FAFC] text-[#7028E4] hover:bg-[#F1ECFF] dark:border-[#272B4D] dark:bg-[#10122A] dark:text-[#A78BFA]"
                              }`}
                            >
                              {row.reminderSentAt ? (
                                <MailCheck className="h-4 w-4" />
                              ) : (
                                <Mail className="h-4 w-4" />
                              )}
                            </button>
                          )}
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
                    aria-label="Previous page"
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="flex h-7 w-7 items-center justify-center rounded-full border border-[#E2E8F0] disabled:opacity-40 dark:border-[#272B4D]"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <span className="px-1.5 text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    {page} / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    aria-label="Next page"
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="flex h-7 w-7 items-center justify-center rounded-full border border-[#E2E8F0] disabled:opacity-40 dark:border-[#272B4D]"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Download Submissions Card */}
          <section className={`${TEACHER_CARD} flex flex-wrap items-center justify-between gap-3`}>
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-[#7028E4] to-[#2878F0] text-white">
                <Download className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  Download Submissions
                </h3>
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                  Get student responses, answer sheets and submission report.
                </p>
              </div>
            </div>

            <div className="relative">
              <button
                type="button"
                disabled={!selectedExam}
                onClick={() =>
                  setExportMenuOpen((prev) => (prev === "overview" ? null : "overview"))
                }
                className={`${TEACHER_SECONDARY_BTN} inline-flex items-center gap-1.5 text-xs`}
              >
                <Download className="h-3.5 w-3.5 text-[#7028E4] dark:text-[#A78BFA]" />
                Download Report
                <ChevronDown className="h-3.5 w-3.5" />
              </button>

              {exportMenuOpen === "overview" && (
                <div className="absolute bottom-full right-0 z-30 mb-1.5 w-52 rounded-xl border border-[#E5E7F5] bg-white p-1 shadow-xl dark:border-[#272B4D] dark:bg-[#141731]">
                  <button
                    type="button"
                    onClick={() => void handleExport("pdf")}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold text-[#0F172A] hover:bg-[#F1ECFF] dark:text-[#F8FAFC] dark:hover:bg-[#1D183D]"
                  >
                    <FileText className="h-4 w-4 text-rose-500" /> Download PDF Report
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleExport("excel")}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold text-[#0F172A] hover:bg-[#F1ECFF] dark:text-[#F8FAFC] dark:hover:bg-[#1D183D]"
                  >
                    <FileSpreadsheet className="h-4 w-4 text-emerald-600" /> Export Excel (.csv)
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleExport("answers")}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold text-[#0F172A] hover:bg-[#F1ECFF] dark:text-[#F8FAFC] dark:hover:bg-[#1D183D]"
                  >
                    <FolderArchive className="h-4 w-4 text-[#7028E4]" /> All Answer Sheets
                  </button>
                </div>
              )}
            </div>
          </section>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Submission Reports & Analytics Card */}
          <section className={TEACHER_CARD}>
            <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-start gap-2">
                <BarChart3 className="mt-0.5 h-5 w-5 text-[#7028E4] dark:text-[#A78BFA]" />
                <div>
                  <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    Submission Reports
                  </h3>
                  <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                    Detailed submission statistics and downloadable reports.
                  </p>
                </div>
              </div>

              <div className="relative">
                <button
                  type="button"
                  disabled={!selectedExam}
                  onClick={() =>
                    setExportMenuOpen((prev) => (prev === "reportsTop" ? null : "reportsTop"))
                  }
                  className={`${TEACHER_SECONDARY_BTN} inline-flex items-center gap-1.5 text-xs`}
                >
                  <Download className="h-3.5 w-3.5 text-[#7028E4] dark:text-[#A78BFA]" />
                  Download Report
                  <ChevronDown className="h-3.5 w-3.5" />
                </button>
                {exportMenuOpen === "reportsTop" && (
                  <div className="absolute right-0 top-full z-30 mt-1.5 w-52 rounded-xl border border-[#E5E7F5] bg-white p-1 shadow-xl dark:border-[#272B4D] dark:bg-[#141731]">
                    <button
                      type="button"
                      onClick={() => void handleExport("pdf")}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold text-[#0F172A] hover:bg-[#F1ECFF] dark:text-[#F8FAFC] dark:hover:bg-[#1D183D]"
                    >
                      <FileText className="h-4 w-4 text-rose-500" /> PDF Report
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleExport("excel")}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold text-[#0F172A] hover:bg-[#F1ECFF] dark:text-[#F8FAFC] dark:hover:bg-[#1D183D]"
                    >
                      <FileSpreadsheet className="h-4 w-4 text-emerald-600" /> Excel Report (.csv)
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleExport("student")}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold text-[#0F172A] hover:bg-[#F1ECFF] dark:text-[#F8FAFC] dark:hover:bg-[#1D183D]"
                    >
                      <Users className="h-4 w-4 text-[#7028E4]" /> Student-wise Report
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleExport("class")}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold text-[#0F172A] hover:bg-[#F1ECFF] dark:text-[#F8FAFC] dark:hover:bg-[#1D183D]"
                    >
                      <GraduationCap className="h-4 w-4 text-sky-500" /> Class-wise Report
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="flex flex-col items-center rounded-xl bg-[#F1ECFF] p-3 text-center dark:bg-[#1D183D]">
                <Users className="h-4 w-4 text-[#7028E4] dark:text-[#A78BFA]" />
                <span className="mt-1 text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {summary.totalStudents}
                </span>
                <span className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                  Total Students
                </span>
              </div>
              <div className="flex flex-col items-center rounded-xl bg-emerald-50 p-3 text-center dark:bg-emerald-950/35">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <span className="mt-1 text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {summary.submittedCount}
                </span>
                <span className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                  Submitted ({summary.submittedPct}%)
                </span>
              </div>
              <div className="flex flex-col items-center rounded-xl bg-amber-50 p-3 text-center dark:bg-amber-950/35">
                <Clock className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                <span className="mt-1 text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {summary.pendingCount}
                </span>
                <span className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                  Pending ({summary.pendingPct}%)
                </span>
              </div>
              <div className="flex flex-col items-center rounded-xl bg-rose-50 p-3 text-center dark:bg-rose-950/35">
                <XCircle className="h-4 w-4 text-rose-600 dark:text-rose-400" />
                <span className="mt-1 text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {summary.notAttemptedCount}
                </span>
                <span className="text-[11px] font-semibold text-rose-800 dark:text-rose-300">
                  Not Attempted ({summary.notAttemptedPct}%)
                </span>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-2">
              <div className={`${TEACHER_SUBTLE} flex items-center gap-4 p-3`}>
                <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
                  <svg className="h-24 w-24 -rotate-90" viewBox="0 0 96 96" aria-hidden="true">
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
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      {summary.submittedPct}%
                    </span>
                    <span className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                      Rate
                    </span>
                  </div>
                </div>
                <div className="flex-1 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-2 text-[#0F172A] dark:text-[#F8FAFC]">
                      <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Submitted
                    </span>
                    <span className="font-bold">
                      {summary.submittedCount} ({summary.submittedPct}%)
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-2 text-[#0F172A] dark:text-[#F8FAFC]">
                      <span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> Pending
                    </span>
                    <span className="font-bold">
                      {summary.pendingCount} ({summary.pendingPct}%)
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-2 text-[#0F172A] dark:text-[#F8FAFC]">
                      <span className="h-2.5 w-2.5 rounded-full bg-rose-500" /> Not Attempted
                    </span>
                    <span className="font-bold">
                      {summary.notAttemptedCount} ({summary.notAttemptedPct}%)
                    </span>
                  </div>
                </div>
              </div>

              <div className={`${TEACHER_SUBTLE} p-3`}>
                <div className="mb-2 flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      Submission Trend
                    </h4>
                    <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                      Submissions by date &amp; time
                    </p>
                  </div>
                  <span className="text-xs font-bold text-[#7028E4] dark:text-[#A78BFA]">
                    {workspace?.trendDateLabel ?? "Today"}
                  </span>
                </div>
                <div className="grid h-16 grid-cols-7 items-end gap-1.5 border-b border-[#E5E7F5] pt-2 dark:border-[#272B4D]">
                  {trend.map((pt, idx) => (
                    <div key={pt.label} className="flex h-full flex-col justify-end">
                      <div
                        className={`w-full rounded-t-sm ${
                          idx >= 4
                            ? "bg-gradient-to-t from-[#7028E4] to-[#2878F0]"
                            : "bg-[#7028E4]/40 dark:bg-[#A78BFA]/40"
                        }`}
                        style={{ height: `${pt.pctOfMax}%` }}
                        title={`${pt.label}: ${pt.count}`}
                      />
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-7 gap-1.5 pt-1 text-center text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  {trend.map((pt) => (
                    <span key={pt.label}>{pt.label}</span>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* Class-wise Submission */}
          <section className={TEACHER_CARD}>
            <h3 className="mb-3 flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              <Layers className="h-4 w-4 text-[#7028E4] dark:text-[#A78BFA]" />
              <span>
                Class-wise Submission {selectedExam ? `(${selectedExam.className})` : ""}
              </span>
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-center">
                <thead>
                  <tr className="border-b border-[#E5E7F5] text-[11px] font-bold text-[#64748B] dark:border-[#272B4D] dark:text-[#94A3B8]">
                    <th className="py-2 text-left">Section</th>
                    <th className="py-2">Total</th>
                    <th className="py-2">Submitted</th>
                    <th className="py-2">Pending</th>
                    <th className="py-2">Not Att.</th>
                    <th className="py-2 text-right">Rate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7F5]/60 dark:divide-[#272B4D]/60">
                  {classBreakdown.map((cls) => (
                    <tr key={`${cls.className}-${cls.sectionName}`}>
                      <td className="py-2.5 text-left">
                        <span className="rounded-full bg-[#F1ECFF] px-2.5 py-0.5 text-xs font-bold text-[#7028E4] dark:bg-[#1D183D] dark:text-[#A78BFA]">
                          {cls.label}
                        </span>
                      </td>
                      <td className="py-2.5 text-xs font-bold">{cls.totalStudents}</td>
                      <td className="py-2.5">
                        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                          {cls.submittedCount}
                        </span>
                      </td>
                      <td className="py-2.5">
                        <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                          {cls.pendingCount}
                        </span>
                      </td>
                      <td className="py-2.5">
                        <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-bold text-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
                          {cls.notAttemptedCount}
                        </span>
                      </td>
                      <td className="py-2.5 text-right">
                        <span className="rounded-full bg-gradient-to-r from-[#7028E4] to-[#2878F0] px-2.5 py-0.5 text-xs font-bold text-white">
                          {cls.submissionRatePct}%
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Student Report Table */}
          <section className={TEACHER_CARD}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                <Users className="h-4 w-4 text-[#7028E4] dark:text-[#A78BFA]" />
                <span>Submission Report (Students)</span>
              </h3>

              <div className="flex items-center gap-2">
                <select
                  aria-label="Filter by submission date"
                  value={dateFilter}
                  onChange={(e) => {
                    setDateFilter(e.target.value);
                    setPage(1);
                  }}
                  className={`${TEACHER_INPUT} text-xs`}
                >
                  <option value="all">All Dates</option>
                  {selectedExam?.scheduledDate && (
                    <option value={selectedExam.scheduledDate}>
                      {selectedExam.scheduledDate}
                    </option>
                  )}
                  <option value="none">No Submission</option>
                </select>
                <button
                  type="button"
                  onClick={() => void handleExport("excel")}
                  className={`${TEACHER_SECONDARY_BTN} text-xs`}
                >
                  Export (CSV)
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[540px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#E5E7F5] text-[11px] font-bold text-[#64748B] dark:border-[#272B4D] dark:text-[#94A3B8]">
                    <th className="py-2 pr-2">#</th>
                    <th className="py-2 pr-3">Student Name</th>
                    <th className="py-2 pr-3">Roll No.</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 pr-3">Submitted On</th>
                    <th className="py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7F5]/60 dark:divide-[#272B4D]/60">
                  {rows.map((row, idx) => (
                    <tr key={row.id}>
                      <td className="py-2.5 pr-2 text-xs font-semibold text-[#64748B] dark:text-[#94A3B8]">
                        {startIndex + idx + 1}
                      </td>
                      <td className="py-2.5 pr-3 text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        {row.studentName}
                      </td>
                      <td className="py-2.5 pr-3 text-xs text-[#475569] dark:text-[#CBD5E1]">
                        {row.rollNumber}
                      </td>
                      <td className="py-2.5 pr-3">{renderStatusPill(row.status)}</td>
                      <td className="py-2.5 pr-3 text-xs text-[#64748B] dark:text-[#94A3B8]">
                        {row.submittedLabel}
                      </td>
                      <td className="py-2.5 text-right">
                        {row.status === "PENDING" ? (
                          <button
                            type="button"
                            onClick={() => void handleSendReminder(row)}
                            className="inline-flex h-8 w-9 items-center justify-center rounded-full border border-[#E2E8F0] text-[#7028E4] dark:border-[#272B4D] dark:text-[#A78BFA]"
                          >
                            <Mail className="h-4 w-4" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setModalMode("details");
                              setModalRow(row);
                            }}
                            className="inline-flex h-8 w-9 items-center justify-center rounded-full border border-[#E2E8F0] text-[#7028E4] dark:border-[#272B4D] dark:text-[#A78BFA]"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                        )}
                      </td>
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
          onClick={() => onEvaluateExam(selectedExam?.source ?? "paper")}
          className={`${TEACHER_PRIMARY_BTN} inline-flex items-center justify-center gap-2 py-2.5 text-xs`}
        >
          <BarChart3 className="h-4 w-4" /> Evaluate Responses
        </button>
      </div>

      {/* Student Detail / Answer Modal */}
      {modalRow && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
        >
          <div className={`${TEACHER_CARD} w-full max-w-md space-y-4`}>
            <div className="flex items-center justify-between border-b border-[#E5E7F5] pb-3 dark:border-[#272B4D]">
              <div>
                <h4 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {modalRow.studentName}
                </h4>
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                  Roll No. {modalRow.rollNumber} · {modalRow.submittedLabel}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setModalRow(null)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F1ECFF] text-[#7028E4] dark:bg-[#1D183D] dark:text-[#A78BFA]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {modalMode === "answers" && modalRow.answers.length > 0 ? (
              <div className="max-h-64 space-y-2 overflow-y-auto">
                {modalRow.answers.map((ans, idx) => (
                  <div key={ans.questionId || String(idx)} className={`${TEACHER_SUBTLE} p-3`}>
                    <p className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      Q{idx + 1}. {ans.prompt}
                    </p>
                    <p className="mt-1 text-xs text-[#475569] dark:text-[#CBD5E1]">
                      Response: {ans.responseText || "No response recorded"}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-2 text-xs">
                <div className={`${TEACHER_SUBTLE} flex items-center justify-between p-2.5`}>
                  <span className="text-[#64748B] dark:text-[#94A3B8]">Submission Status</span>
                  {renderStatusPill(modalRow.status)}
                </div>
                <div className={`${TEACHER_SUBTLE} flex items-center justify-between p-2.5`}>
                  <span className="text-[#64748B] dark:text-[#94A3B8]">Questions Attempted</span>
                  <span className="font-bold">
                    {modalRow.questionsAttempted} / {modalRow.totalQuestions}
                  </span>
                </div>
                <div className={`${TEACHER_SUBTLE} flex items-center justify-between p-2.5`}>
                  <span className="text-[#64748B] dark:text-[#94A3B8]">Time Spent</span>
                  <span className="font-bold">{modalRow.timeSpentMinutes} mins</span>
                </div>
                <div className={`${TEACHER_SUBTLE} flex items-center justify-between p-2.5`}>
                  <span className="text-[#64748B] dark:text-[#94A3B8]">Marks</span>
                  <span className="font-bold">
                    {modalRow.marksObtained !== null
                      ? `${modalRow.marksObtained} / ${modalRow.totalMarks}`
                      : `Pending / ${modalRow.totalMarks}`}
                  </span>
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <p className="text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                Update Submission Status
              </p>
              <div className="grid grid-cols-3 gap-2">
                {(["SUBMITTED", "PENDING", "NOT_ATTEMPTED"] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    disabled={updatingStatus}
                    onClick={() => void handleUpdateStatus(modalRow, st)}
                    className={`rounded-full border py-1.5 text-[11px] font-bold ${
                      modalRow.status === st
                        ? "border-[#7028E4] bg-[#7028E4] text-white"
                        : "border-[#E2E8F0] text-[#475569] dark:border-[#272B4D] dark:text-[#CBD5E1]"
                    }`}
                  >
                    {st === "NOT_ATTEMPTED" ? "Not Att." : st === "SUBMITTED" ? "Submitted" : "Pending"}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalRow(null)}
                className={`${TEACHER_SECONDARY_BTN} text-xs`}
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  setModalRow(null);
                  onEvaluateExam(selectedExam?.source ?? "paper");
                }}
                className={`${TEACHER_PRIMARY_BTN} text-xs`}
              >
                Open in Evaluation
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
