"use client";

import React, { useMemo, useState } from "react";
import {
  Award,
  CalendarClock,
  CheckCircle2,
  ClipboardEdit,
  FileDown,
  History,
  Lock,
  Plus,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Unlock,
} from "lucide-react";
import type {
  ExamRecord,
  ExamTimetablePaperRecord,
  ExamsWorkspaceSnapshot,
  GradingScaleBand,
  RoundingMode,
} from "@/modules/exams/types";
import { ExamsPlanMicroStrip } from "./exams-plan-micro-strip";

type ExamsWorkspaceTab = "timetable" | "marks" | "results" | "grading" | "report-cards";

interface ExamsManagementWorkspaceProps {
  initialWorkspace: ExamsWorkspaceSnapshot;
  actorRole: string;
  planTier: string;
}

const SURFACE_CARD =
  "rounded-[20px] border border-[#DCE0F4] bg-white p-5 shadow-xs dark:border-[#272B4D] dark:bg-[#141731]";
const SUBTLE_BOX =
  "rounded-xl border border-[#E5E8F5] bg-[#F9FAFE] p-4 dark:border-[#272B4D] dark:bg-[#10132C]";
const INPUT_CLASS =
  "w-full rounded-xl border border-[#D4DAF0] bg-white px-3 py-2 text-xs font-semibold text-[#08093B] placeholder:text-[#76799C] focus:border-[#663CF6] focus:outline-none focus:ring-2 focus:ring-[#663CF6]/20 dark:border-[#2F355E] dark:bg-[#0D1025] dark:text-[#F3F5FF] dark:placeholder:text-[#7E87B5]";
const LABEL_CLASS =
  "mb-1 block text-[11px] font-bold uppercase tracking-wide text-[#4D5072] dark:text-[#9DA6CC]";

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
}: ExamsManagementWorkspaceProps) {
  const canManageStructure = isLeadershipRole(actorRole);
  const canWriteMarks = canManageStructure || actorRole.toUpperCase() === "TEACHER";

  const [workspace, setWorkspace] = useState<ExamsWorkspaceSnapshot>(initialWorkspace);
  const [activeTab, setActiveTab] = useState<ExamsWorkspaceTab>("timetable");
  const [selectedExamId, setSelectedExamId] = useState<string>(
    initialWorkspace.exams[0]?.id ?? "",
  );
  const [selectedPaperId, setSelectedPaperId] = useState<string>("");
  const [selectedStudentId, setSelectedStudentId] = useState<string>(
    initialWorkspace.selectedStudentId ?? initialWorkspace.students[0]?.id ?? "",
  );

  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  // Create Exam form state
  const [showCreateExam, setShowCreateExam] = useState(initialWorkspace.exams.length === 0);
  const [examTitle, setExamTitle] = useState("");
  const [examYear, setExamYear] = useState(initialWorkspace.currentAcademicYear || "2026 – 2027");
  const [examTerm, setExamTerm] = useState(initialWorkspace.terms[0] ?? "Term 1");
  const [examClassScope, setExamClassScope] = useState("ALL");
  const [examStartDate, setExamStartDate] = useState("2026-09-14");
  const [examEndDate, setExamEndDate] = useState("2026-09-25");
  const [examDesc, setExamDesc] = useState("");

  // Add Timetable Paper form state
  const firstClass = workspace.classes[0];
  const [paperClass, setPaperClass] = useState(firstClass?.className ?? "Class V");
  const [paperSection, setPaperSection] = useState("ALL");
  const [paperSubject, setPaperSubject] = useState(firstClass?.subjects[0] ?? "Mathematics");
  const [paperDate, setPaperDate] = useState("2026-09-15");
  const [paperStartTime, setPaperStartTime] = useState("09:00");
  const [paperEndTime, setPaperEndTime] = useState("12:00");
  const [paperRoom, setPaperRoom] = useState("Hall A");
  const [paperMaxMarks, setPaperMaxMarks] = useState("100");
  const [paperPassMarks, setPaperPassMarks] = useState("33");

  // Local editable marks map for selected paper: studentId -> { marks: string; isAbsent: boolean; remarks: string }
  const [marksDraft, setMarksDraft] = useState<
    Record<string, { marks: string; isAbsent: boolean; remarks: string }>
  >({});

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

  const selectedExam = useMemo(
    () => workspace.exams.find((e) => e.id === selectedExamId) ?? workspace.exams[0] ?? null,
    [workspace.exams, selectedExamId],
  );

  const examPapers = useMemo(() => {
    if (!selectedExam) return [];
    return workspace.papers
      .filter((p) => p.examId === selectedExam.id)
      .sort((a, b) => a.examDate.localeCompare(b.examDate) || a.startTime.localeCompare(b.startTime));
  }, [workspace.papers, selectedExam]);

  const activePaper: ExamTimetablePaperRecord | null = useMemo(() => {
    if (examPapers.length === 0) return null;
    return examPapers.find((p) => p.id === selectedPaperId) ?? examPapers[0] ?? null;
  }, [examPapers, selectedPaperId]);

  const paperRosterStudents = useMemo(() => {
    if (!activePaper) return [];
    return workspace.students.filter((st) => {
      if (st.className.toLowerCase() !== activePaper.className.toLowerCase()) return false;
      if (activePaper.sectionName.toUpperCase() === "ALL") return true;
      return st.sectionName.toLowerCase() === activePaper.sectionName.toLowerCase();
    });
  }, [workspace.students, activePaper]);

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

  async function handleCreateExam(e: React.FormEvent) {
    e.preventDefault();
    const res = await postAction(
      {
        action: "CREATE_EXAM",
        title: examTitle,
        academicYear: examYear,
        term: examTerm,
        classScope: examClassScope,
        startDate: examStartDate,
        endDate: examEndDate,
        description: examDesc || null,
      },
      `Created exam "${examTitle}". Now add subject timetable papers.`,
    );
    if (res) {
      setExamTitle("");
      setExamDesc("");
      setShowCreateExam(false);
    }
  }

  async function handleAddPaper(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedExam) return;
    await postAction(
      {
        action: "UPSERT_TIMETABLE_PAPER",
        examId: selectedExam.id,
        className: paperClass,
        sectionName: paperSection,
        subjectName: paperSubject,
        examDate: paperDate,
        startTime: paperStartTime,
        endTime: paperEndTime,
        roomName: paperRoom || null,
        maxMarks: Number(paperMaxMarks),
        passingMarks: Number(paperPassMarks),
      },
      `Scheduled ${paperSubject} for ${paperClass}.`,
      selectedExam.id,
    );
  }

  function getMarkDraftValue(studentId: string) {
    if (marksDraft[studentId]) return marksDraft[studentId]!;
    if (!activePaper || !selectedExam) {
      return { marks: "", isAbsent: false, remarks: "" };
    }
    const existing = workspace.marks.find(
      (m) =>
        m.examId === selectedExam.id &&
        m.paperId === activePaper.id &&
        m.studentId === studentId,
    );
    return {
      marks: existing && existing.marksObtained !== null ? String(existing.marksObtained) : "",
      isAbsent: existing?.isAbsent ?? false,
      remarks: existing?.remarks ?? "",
    };
  }

  function updateMarkDraft(
    studentId: string,
    patch: Partial<{ marks: string; isAbsent: boolean; remarks: string }>,
  ) {
    const current = getMarkDraftValue(studentId);
    setMarksDraft((prev) => ({
      ...prev,
      [studentId]: { ...current, ...patch },
    }));
  }

  async function handleSaveMarks() {
    if (!selectedExam || !activePaper || paperRosterStudents.length === 0) return;
    const entries: Array<{
      studentId: string;
      marksObtained: number | null;
      isAbsent: boolean;
      remarks: string | null;
    }> = [];

    for (const st of paperRosterStudents) {
      const draft = getMarkDraftValue(st.id);
      if (!draft.isAbsent && draft.marks.trim() === "") continue;
      const numeric = draft.isAbsent ? null : Number(draft.marks);
      if (!draft.isAbsent) {
        if (!Number.isFinite(numeric) || Number(numeric) < 0) {
          setBanner({ kind: "error", text: `Invalid marks for ${st.studentName}: must be >= 0.` });
          return;
        }
        if (Number(numeric) > activePaper.maxMarks) {
          setBanner({
            kind: "error",
            text: `Marks for ${st.studentName} exceed max marks (${activePaper.maxMarks}).`,
          });
          return;
        }
      }
      entries.push({
        studentId: st.id,
        marksObtained: numeric,
        isAbsent: draft.isAbsent,
        remarks: draft.remarks.trim() || null,
      });
    }

    if (entries.length === 0) {
      setBanner({ kind: "error", text: "Enter marks or mark absent for at least one student." });
      return;
    }

    const res = await postAction(
      {
        action: "SAVE_SUBJECT_MARKS",
        examId: selectedExam.id,
        paperId: activePaper.id,
        entries,
      },
      `Saved ${entries.length} marks entries for ${activePaper.subjectName}.`,
      selectedExam.id,
    );
    if (res) {
      setMarksDraft({});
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

  async function handleStudentHistoryChange(nextId: string) {
    setSelectedStudentId(nextId);
    try {
      await refreshWorkspace(nextId);
    } catch {
      // Keep UI responsive
    }
  }

  const publishedCount = workspace.exams.filter((e) => e.status === "PUBLISHED").length;

  return (
    <div className="space-y-6">
      <ExamsPlanMicroStrip
        planTier={planTier}
        examsCount={workspace.exams.length}
        papersCount={workspace.papers.length}
        publishedCount={publishedCount}
        onSelectTab={setActiveTab}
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

      {/* Top Exam Control Bar */}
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
                  setSelectedPaperId("");
                  setMarksDraft({});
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
                <span className="text-xs font-semibold text-[#5E638B] dark:text-[#98A0CA]">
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
                  setActiveTab("timetable");
                  setShowCreateExam((v) => !v);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7C3AED] to-[#4F27E8] px-3.5 py-2 text-xs font-extrabold text-white shadow-xs hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#663CF6]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{showCreateExam ? "Hide Exam Form" : "New Exam"}</span>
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
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE0F4] bg-[#F5F7FD] px-3 py-2 text-xs font-bold text-[#3D4270] hover:bg-[#EDEFFF] dark:border-[#272B4D] dark:bg-[#10132C] dark:text-[#C5CCE8]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} aria-hidden="true" />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Navigation Micro-Tabs */}
        <div
          role="tablist"
          aria-label="Examinations Workspace Sections"
          className="mt-4 flex flex-wrap gap-1.5 rounded-xl border border-[#DCE0F4] bg-[#F5F7FD] p-1 dark:border-[#272B4D] dark:bg-[#10132C]"
        >
          {[
            { id: "timetable" as const, label: "Exams & Timetable", icon: CalendarClock },
            { id: "marks" as const, label: "Marks Entry", icon: ClipboardEdit },
            { id: "results" as const, label: "Results & History", icon: History },
            { id: "grading" as const, label: "Grading Scale", icon: SlidersHorizontal },
            { id: "report-cards" as const, label: "Report Cards", icon: FileDown },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition ${
                  active
                    ? "bg-white text-[#4F27E8] shadow-xs dark:bg-[#221D4A] dark:text-[#E2D9FF]"
                    : "text-[#4D5072] hover:text-[#08093B] dark:text-[#9DA6CC] dark:hover:text-[#F3F5FF]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* TAB 1: EXAMS & TIMETABLE */}
      {activeTab === "timetable" && (
        <div className="space-y-6">
          {showCreateExam && canManageStructure && (
            <form onSubmit={handleCreateExam} className={SURFACE_CARD}>
              <h2 className="text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                Create New Examination
              </h2>
              <p className="mt-0.5 text-xs text-[#4D5072] dark:text-[#9DA6CC]">
                Define an exam term, date range, and target class scope for timetable scheduling.
              </p>
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label htmlFor="exam-title" className={LABEL_CLASS}>Exam Title</label>
                  <input
                    id="exam-title"
                    required
                    value={examTitle}
                    onChange={(e) => setExamTitle(e.target.value)}
                    placeholder="e.g. Mid-Term Examination 2026"
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label htmlFor="exam-term" className={LABEL_CLASS}>Term / Assessment</label>
                  <input
                    id="exam-term"
                    required
                    value={examTerm}
                    onChange={(e) => setExamTerm(e.target.value)}
                    placeholder="Term 1"
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label htmlFor="exam-year" className={LABEL_CLASS}>Academic Year</label>
                  <input
                    id="exam-year"
                    required
                    value={examYear}
                    onChange={(e) => setExamYear(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label htmlFor="exam-scope" className={LABEL_CLASS}>Class Scope</label>
                  <select
                    id="exam-scope"
                    value={examClassScope}
                    onChange={(e) => setExamClassScope(e.target.value)}
                    className={INPUT_CLASS}
                  >
                    <option value="ALL">All Classes</option>
                    {workspace.classes.map((cls) => (
                      <option key={cls.className} value={cls.className}>{cls.className}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="exam-start" className={LABEL_CLASS}>Start Date</label>
                  <input
                    id="exam-start"
                    type="date"
                    required
                    value={examStartDate}
                    onChange={(e) => setExamStartDate(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label htmlFor="exam-end" className={LABEL_CLASS}>End Date</label>
                  <input
                    id="exam-end"
                    type="date"
                    required
                    value={examEndDate}
                    onChange={(e) => setExamEndDate(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="exam-desc" className={LABEL_CLASS}>Notes (Optional)</label>
                  <input
                    id="exam-desc"
                    value={examDesc}
                    onChange={(e) => setExamDesc(e.target.value)}
                    placeholder="Instructions for teachers and invigilators"
                    className={INPUT_CLASS}
                  />
                </div>
              </div>
              <div className="mt-4 flex justify-end">
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#663CF6] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#4F27E8] disabled:opacity-50"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Create Examination</span>
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Schedule Paper Form */}
            {canManageStructure && selectedExam && selectedExam.status !== "PUBLISHED" && (
              <form onSubmit={handleAddPaper} className={`${SURFACE_CARD} lg:col-span-4 space-y-3`}>
                <h3 className="text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                  Add Exam Timetable Paper
                </h3>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="paper-class" className={LABEL_CLASS}>Class</label>
                    <select
                      id="paper-class"
                      value={paperClass}
                      onChange={(e) => {
                        const clsName = e.target.value;
                        setPaperClass(clsName);
                        const match = workspace.classes.find((c) => c.className === clsName);
                        if (match?.subjects[0]) setPaperSubject(match.subjects[0]);
                      }}
                      className={INPUT_CLASS}
                    >
                      {(workspace.classes.length > 0
                        ? workspace.classes
                        : [{ className: "Class V", sections: ["A"], subjects: ["Mathematics", "English", "Science"] }]
                      ).map((c) => (
                        <option key={c.className} value={c.className}>{c.className}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="paper-section" className={LABEL_CLASS}>Section</label>
                    <select
                      id="paper-section"
                      value={paperSection}
                      onChange={(e) => setPaperSection(e.target.value)}
                      className={INPUT_CLASS}
                    >
                      <option value="ALL">All Sections</option>
                      {(workspace.classes.find((c) => c.className === paperClass)?.sections ?? ["A", "B"]).map((sec) => (
                        <option key={sec} value={sec}>Section {sec}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="paper-subject" className={LABEL_CLASS}>Subject</label>
                  <input
                    id="paper-subject"
                    required
                    value={paperSubject}
                    onChange={(e) => setPaperSubject(e.target.value)}
                    placeholder="Mathematics"
                    className={INPUT_CLASS}
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="paper-date" className={LABEL_CLASS}>Exam Date</label>
                    <input
                      id="paper-date"
                      type="date"
                      required
                      value={paperDate}
                      onChange={(e) => setPaperDate(e.target.value)}
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label htmlFor="paper-room" className={LABEL_CLASS}>Room / Hall</label>
                    <input
                      id="paper-room"
                      value={paperRoom}
                      onChange={(e) => setPaperRoom(e.target.value)}
                      placeholder="Room 101"
                      className={INPUT_CLASS}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="paper-start" className={LABEL_CLASS}>Start Time</label>
                    <input
                      id="paper-start"
                      type="time"
                      required
                      value={paperStartTime}
                      onChange={(e) => setPaperStartTime(e.target.value)}
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label htmlFor="paper-end" className={LABEL_CLASS}>End Time</label>
                    <input
                      id="paper-end"
                      type="time"
                      required
                      value={paperEndTime}
                      onChange={(e) => setPaperEndTime(e.target.value)}
                      className={INPUT_CLASS}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="paper-max" className={LABEL_CLASS}>Max Marks</label>
                    <input
                      id="paper-max"
                      type="number"
                      min={1}
                      max={1000}
                      required
                      value={paperMaxMarks}
                      onChange={(e) => setPaperMaxMarks(e.target.value)}
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label htmlFor="paper-pass" className={LABEL_CLASS}>Pass Marks</label>
                    <input
                      id="paper-pass"
                      type="number"
                      min={0}
                      max={1000}
                      required
                      value={paperPassMarks}
                      onChange={(e) => setPaperPassMarks(e.target.value)}
                      className={INPUT_CLASS}
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-xl bg-[#663CF6] py-2.5 text-xs font-extrabold text-white hover:bg-[#4F27E8] disabled:opacity-50"
                >
                  Schedule Subject Paper
                </button>
              </form>
            )}

            {/* Scheduled Papers List */}
            <section
              className={`${SURFACE_CARD} ${
                canManageStructure && selectedExam && selectedExam.status !== "PUBLISHED"
                  ? "lg:col-span-8"
                  : "lg:col-span-12"
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-4">
                <div>
                  <h3 className="text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                    Exam Timetable Schedule
                  </h3>
                  <p className="text-xs text-[#4D5072] dark:text-[#9DA6CC]">
                    {selectedExam ? `${selectedExam.title} · ${examPapers.length} scheduled papers` : "Create or select an exam"}
                  </p>
                </div>
              </div>

              {examPapers.length === 0 ? (
                <div className={SUBTLE_BOX}>
                  <p className="text-xs font-semibold text-[#4D5072] dark:text-[#9DA6CC]">
                    No timetable papers scheduled yet. Add class subjects and dates to unlock marks entry.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#E5E8F5] text-[11px] font-extrabold uppercase text-[#5E638B] dark:border-[#272B4D] dark:text-[#98A0CA]">
                        <th className="py-2.5 pr-3">Date &amp; Time</th>
                        <th className="py-2.5 pr-3">Class</th>
                        <th className="py-2.5 pr-3">Subject</th>
                        <th className="py-2.5 pr-3">Max / Pass</th>
                        <th className="py-2.5 pr-3">Room</th>
                        <th className="py-2.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EEF1FA] dark:divide-[#202447]">
                      {examPapers.map((paper) => (
                        <tr key={paper.id}>
                          <td className="py-3 pr-3 font-semibold text-[#08093B] dark:text-[#F3F5FF]">
                            <div>{paper.examDate}</div>
                            <div className="text-[11px] text-[#5E638B] dark:text-[#98A0CA]">
                              {paper.startTime} &ndash; {paper.endTime}
                            </div>
                          </td>
                          <td className="py-3 pr-3 font-semibold text-[#3D4270] dark:text-[#C5CCE8]">
                            {paper.className} ({paper.sectionName})
                          </td>
                          <td className="py-3 pr-3 font-extrabold text-[#4F27E8] dark:text-[#C4B5FD]">
                            {paper.subjectName}
                          </td>
                          <td className="py-3 pr-3 font-semibold text-[#08093B] dark:text-[#F3F5FF]">
                            {paper.maxMarks} / {paper.passingMarks}
                          </td>
                          <td className="py-3 pr-3 text-[#4D5072] dark:text-[#9DA6CC]">
                            {paper.roomName || "—"}
                          </td>
                          <td className="py-3 text-right space-x-2">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedPaperId(paper.id);
                                setActiveTab("marks");
                              }}
                              className="rounded-lg border border-[#DCE0F4] bg-[#F5F7FD] px-2.5 py-1 text-[11px] font-bold text-[#4F27E8] hover:bg-[#EDE7FF] dark:border-[#2F355E] dark:bg-[#10132C] dark:text-[#C4B5FD]"
                            >
                              Enter Marks
                            </button>
                            {canManageStructure && selectedExam?.status !== "PUBLISHED" && (
                              <button
                                type="button"
                                aria-label={`Delete ${paper.subjectName}`}
                                onClick={() =>
                                  void postAction(
                                    {
                                      action: "DELETE_TIMETABLE_PAPER",
                                      examId: selectedExam!.id,
                                      paperId: paper.id,
                                    },
                                    `Removed ${paper.subjectName} from timetable.`,
                                    selectedExam!.id,
                                  )
                                }
                                className="inline-flex items-center rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50 dark:border-rose-800/70 dark:text-rose-400 dark:hover:bg-rose-950/50"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* TAB 2: MARKS ENTRY */}
      {activeTab === "marks" && (
        <div className="space-y-6">
          <section className={SURFACE_CARD}>
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="min-w-[260px] flex-1 max-w-md">
                <label htmlFor="marks-paper-select" className={LABEL_CLASS}>
                  Select Scheduled Subject Paper
                </label>
                <select
                  id="marks-paper-select"
                  value={activePaper?.id ?? ""}
                  onChange={(e) => {
                    setSelectedPaperId(e.target.value);
                    setMarksDraft({});
                  }}
                  className={INPUT_CLASS}
                >
                  {examPapers.length === 0 ? (
                    <option value="">No scheduled papers in this exam</option>
                  ) : (
                    examPapers.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.className} ({p.sectionName}) &middot; {p.subjectName} (Max {p.maxMarks})
                      </option>
                    ))
                  )}
                </select>
              </div>

              {activePaper && selectedExam && canWriteMarks && selectedExam.status !== "PUBLISHED" && (
                <button
                  type="button"
                  disabled={busy || paperRosterStudents.length === 0}
                  onClick={() => void handleSaveMarks()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#663CF6] px-4 py-2.5 text-xs font-extrabold text-white hover:bg-[#4F27E8] disabled:opacity-50"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Save Subject Marks</span>
                </button>
              )}
            </div>

            {selectedExam?.status === "PUBLISHED" && (
              <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs font-bold text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-200">
                <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  This exam is published and marks are locked. Reopen the exam from the header bar to amend marks.
                </span>
              </div>
            )}

            {!activePaper ? (
              <div className={`mt-4 ${SUBTLE_BOX}`}>
                <p className="text-xs font-semibold text-[#4D5072] dark:text-[#9DA6CC]">
                  Schedule at least one subject paper under Exams &amp; Timetable first.
                </p>
              </div>
            ) : paperRosterStudents.length === 0 ? (
              <div className={`mt-4 ${SUBTLE_BOX}`}>
                <p className="text-xs font-semibold text-[#4D5072] dark:text-[#9DA6CC]">
                  No enrolled students matched {activePaper.className} ({activePaper.sectionName}).
                </p>
              </div>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E5E8F5] text-[11px] font-extrabold uppercase text-[#5E638B] dark:border-[#272B4D] dark:text-[#98A0CA]">
                      <th className="py-2.5 pr-3">Student</th>
                      <th className="py-2.5 pr-3">Admission No</th>
                      <th className="py-2.5 pr-3">Marks (/{activePaper.maxMarks})</th>
                      <th className="py-2.5 pr-3">Absent</th>
                      <th className="py-2.5">Remarks</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF1FA] dark:divide-[#202447]">
                    {paperRosterStudents.map((st) => {
                      const draft = getMarkDraftValue(st.id);
                      const disabled = !canWriteMarks || selectedExam?.status === "PUBLISHED";
                      return (
                        <tr key={st.id}>
                          <td className="py-2.5 pr-3 font-bold text-[#08093B] dark:text-[#F3F5FF]">
                            {st.studentName}
                          </td>
                          <td className="py-2.5 pr-3 font-semibold text-[#5E638B] dark:text-[#98A0CA]">
                            {st.admissionNumber} &middot; {st.className}-{st.sectionName}
                          </td>
                          <td className="py-2.5 pr-3 w-36">
                            <input
                              type="number"
                              min={0}
                              max={activePaper.maxMarks}
                              step="0.5"
                              aria-label={`Marks for ${st.studentName}`}
                              disabled={disabled || draft.isAbsent}
                              value={draft.isAbsent ? "" : draft.marks}
                              onChange={(e) =>
                                updateMarkDraft(st.id, { marks: e.target.value })
                              }
                              placeholder={draft.isAbsent ? "Absent" : `0 - ${activePaper.maxMarks}`}
                              className={INPUT_CLASS}
                            />
                          </td>
                          <td className="py-2.5 pr-3">
                            <label className="inline-flex items-center gap-1.5 font-semibold text-[#3D4270] dark:text-[#C5CCE8]">
                              <input
                                type="checkbox"
                                disabled={disabled}
                                checked={draft.isAbsent}
                                onChange={(e) =>
                                  updateMarkDraft(st.id, {
                                    isAbsent: e.target.checked,
                                    marks: e.target.checked ? "" : draft.marks,
                                  })
                                }
                                className="h-4 w-4 rounded border-[#CBD2EB] text-[#663CF6] focus:ring-[#663CF6]"
                              />
                              <span>Absent</span>
                            </label>
                          </td>
                          <td className="py-2.5">
                            <input
                              type="text"
                              disabled={disabled}
                              value={draft.remarks}
                              onChange={(e) =>
                                updateMarkDraft(st.id, { remarks: e.target.value })
                              }
                              placeholder="Optional remark"
                              className={INPUT_CLASS}
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Change History Audit Log */}
          {workspace.recentChanges.length > 0 && (
            <section className={SURFACE_CARD}>
              <h3 className="text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                Marks Change Audit Trail
              </h3>
              <div className="mt-3 space-y-2 max-h-56 overflow-y-auto">
                {workspace.recentChanges.slice(0, 10).map((ch) => (
                  <div
                    key={ch.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5E8F5] bg-[#F9FAFE] px-3.5 py-2 text-xs dark:border-[#272B4D] dark:bg-[#10132C]"
                  >
                    <div>
                      <span className="font-bold text-[#08093B] dark:text-[#F3F5FF]">
                        {ch.studentName}
                      </span>{" "}
                      &middot;{" "}
                      <span className="font-semibold text-[#4F27E8] dark:text-[#C4B5FD]">
                        {ch.subjectName}
                      </span>
                    </div>
                    <div className="font-semibold text-[#4D5072] dark:text-[#9DA6CC]">
                      {ch.previousAbsent ? "AB" : (ch.previousMarks ?? "—")} &rarr;{" "}
                      <span className="text-[#08093B] dark:text-[#F3F5FF]">
                        {ch.nextAbsent ? "AB" : (ch.nextMarks ?? "Updated")}
                      </span>{" "}
                      by {ch.changedByName}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* TAB 3: RESULTS & STUDENT HISTORY */}
      {activeTab === "results" && (
        <div className="space-y-6">
          <section className={SURFACE_CARD}>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                  Calculated Results &amp; Class Rankings
                </h2>
                <p className="text-xs text-[#4D5072] dark:text-[#9DA6CC]">
                  Automatically aggregated from marks entries using your Grading Scale ({workspace.gradingScale.roundingMode} rounding).
                </p>
              </div>
            </div>

            {examResults.length === 0 ? (
              <div className={SUBTLE_BOX}>
                <p className="text-xs font-semibold text-[#4D5072] dark:text-[#9DA6CC]">
                  No calculated results yet for this exam. Enter subject marks first.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E5E8F5] text-[11px] font-extrabold uppercase text-[#5E638B] dark:border-[#272B4D] dark:text-[#98A0CA]">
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
                  <tbody className="divide-y divide-[#EEF1FA] dark:divide-[#202447]">
                    {examResults.map((res) => (
                      <tr key={res.studentId}>
                        <td className="py-3 pr-3 font-bold text-[#08093B] dark:text-[#F3F5FF]">
                          {res.studentName}
                          <div className="text-[10px] font-medium text-[#5E638B] dark:text-[#98A0CA]">
                            {res.admissionNumber}
                          </div>
                        </td>
                        <td className="py-3 pr-3 font-semibold text-[#3D4270] dark:text-[#C5CCE8]">
                          {res.className}-{res.sectionName}
                        </td>
                        <td className="py-3 pr-3 font-bold text-[#08093B] dark:text-[#F3F5FF]">
                          {res.totalObtainedMarks} / {res.totalMaxMarks}
                        </td>
                        <td className="py-3 pr-3 font-bold text-[#4F27E8] dark:text-[#C4B5FD]">
                          {res.percentage}%
                        </td>
                        <td className="py-3 pr-3 font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                          {res.grade}
                        </td>
                        <td className="py-3 pr-3 font-semibold text-[#4D5072] dark:text-[#9DA6CC]">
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
                            className="rounded-lg border border-[#DCE0F4] bg-[#F5F7FD] px-2.5 py-1 text-[11px] font-bold text-[#4F27E8] hover:bg-[#EDE7FF] dark:border-[#2F355E] dark:bg-[#10132C] dark:text-[#C4B5FD]"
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
                <h3 className="text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                  Student Published Result History
                </h3>
                <p className="text-xs text-[#4D5072] dark:text-[#9DA6CC]">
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
                <p className="text-xs font-semibold text-[#4D5072] dark:text-[#9DA6CC]">
                  No published examinations recorded for this student yet.
                </p>
              </div>
            ) : (
              <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
                {workspace.studentHistory.map((item) => (
                  <div key={item.examId} className={SUBTLE_BOX}>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                          {item.examTitle}
                        </p>
                        <p className="text-[11px] font-semibold text-[#5E638B] dark:text-[#98A0CA]">
                          {item.term} &middot; {item.academicYear}
                        </p>
                      </div>
                      <span className="rounded-full bg-[#EDE7FF] px-2.5 py-0.5 text-[11px] font-extrabold text-[#4F27E8] dark:bg-[#251D4A] dark:text-[#C4B5FD]">
                        Grade {item.grade} ({item.percentage}%)
                      </span>
                    </div>
                    <div className="mt-3 flex items-center justify-between text-xs font-semibold text-[#3D4270] dark:text-[#C5CCE8]">
                      <span>
                        Score: {item.totalObtainedMarks} / {item.totalMaxMarks}
                      </span>
                      <a
                        href={`/api/school/exams/report-card/pdf?examId=${encodeURIComponent(item.examId)}&studentId=${encodeURIComponent(selectedStudentId)}`}
                        className="inline-flex items-center gap-1 font-extrabold text-[#4F27E8] hover:underline dark:text-[#C4B5FD]"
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
              <h2 className="text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                Grading Scale Configuration
              </h2>
              <p className="text-xs text-[#4D5072] dark:text-[#9DA6CC]">
                Configure school-wide percentage bands, rounding rules, and minimum overall pass threshold.
              </p>
            </div>
            {canManageStructure && (
              <button
                type="submit"
                disabled={busy}
                className="rounded-xl bg-[#663CF6] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#4F27E8] disabled:opacity-50"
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
                <tr className="border-b border-[#E5E8F5] text-[11px] font-extrabold uppercase text-[#5E638B] dark:border-[#272B4D] dark:text-[#98A0CA]">
                  <th className="py-2 pr-3">Grade</th>
                  <th className="py-2 pr-3">Min %</th>
                  <th className="py-2 pr-3">Max %</th>
                  <th className="py-2 pr-3">Points</th>
                  <th className="py-2 pr-3">Remark</th>
                  <th className="py-2">Passing Band</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF1FA] dark:divide-[#202447]">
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
                        className="h-4 w-4 rounded border-[#CBD2EB] text-[#663CF6]"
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
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E5E8F5] pb-4 dark:border-[#242848]">
            <div>
              <h2 className="text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                Student Report Card Preview &amp; Download
              </h2>
              <p className="text-xs text-[#4D5072] dark:text-[#9DA6CC]">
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
                  className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#663CF6] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#4F27E8]"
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
              <p className="text-xs font-semibold text-[#4D5072] dark:text-[#9DA6CC]">
                Schedule exam papers and record marks to preview a student report card.
              </p>
            </div>
          ) : (
            <div className="mt-5 rounded-2xl border border-[#D4DAF0] bg-[#FAF8FE] p-5 dark:border-[#2E3460] dark:bg-[#0D1025]">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E5E8F5] pb-4 dark:border-[#242848]">
                <div>
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#663CF6] dark:text-[#A78BFA]">
                    {workspace.schoolName}
                  </p>
                  <h3 className="mt-0.5 text-base font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                    {selectedReportResult.studentName}
                  </h3>
                  <p className="text-xs font-semibold text-[#4D5072] dark:text-[#9DA6CC]">
                    Adm No: {selectedReportResult.admissionNumber} &middot; Class{" "}
                    {selectedReportResult.className}-{selectedReportResult.sectionName} &middot;{" "}
                    {selectedExam.title} ({selectedExam.term})
                  </p>
                </div>
                <div className="text-right">
                  <div className="inline-flex items-center gap-2 rounded-xl bg-white px-3 py-1.5 text-xs font-extrabold text-[#08093B] shadow-xs dark:bg-[#171B3A] dark:text-[#F3F5FF]">
                    <Award className="h-4 w-4 text-[#663CF6] dark:text-[#A78BFA]" aria-hidden="true" />
                    <span>
                      {selectedReportResult.totalObtainedMarks}/{selectedReportResult.totalMaxMarks} ({selectedReportResult.percentage}%) &middot; Grade {selectedReportResult.grade}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] font-bold text-[#5E638B] dark:text-[#98A0CA]">
                    Result: {selectedReportResult.overallStatus}
                    {selectedReportResult.classRank ? ` · Class Rank #${selectedReportResult.classRank}` : ""}
                  </p>
                </div>
              </div>

              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E5E8F5] text-[11px] font-extrabold uppercase text-[#5E638B] dark:border-[#272B4D] dark:text-[#98A0CA]">
                      <th className="py-2 pr-3">Subject</th>
                      <th className="py-2 pr-3">Max</th>
                      <th className="py-2 pr-3">Pass</th>
                      <th className="py-2 pr-3">Obtained</th>
                      <th className="py-2 pr-3">Grade</th>
                      <th className="py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF1FA] dark:divide-[#202447]">
                    {selectedReportResult.subjects.map((sub) => (
                      <tr key={sub.paperId}>
                        <td className="py-2.5 pr-3 font-bold text-[#08093B] dark:text-[#F3F5FF]">
                          {sub.subjectName}
                        </td>
                        <td className="py-2.5 pr-3 text-[#4D5072] dark:text-[#9DA6CC]">
                          {sub.maxMarks}
                        </td>
                        <td className="py-2.5 pr-3 text-[#4D5072] dark:text-[#9DA6CC]">
                          {sub.passingMarks}
                        </td>
                        <td className="py-2.5 pr-3 font-bold text-[#08093B] dark:text-[#F3F5FF]">
                          {sub.isAbsent ? "AB" : (sub.marksObtained ?? "—")}
                        </td>
                        <td className="py-2.5 pr-3 font-extrabold text-[#4F27E8] dark:text-[#C4B5FD]">
                          {sub.grade}
                        </td>
                        <td className="py-2.5 font-bold">
                          <span
                            className={
                              sub.status === "PASS"
                                ? "text-emerald-600 dark:text-emerald-400"
                                : sub.status === "FAIL" || sub.status === "ABSENT"
                                  ? "text-rose-600 dark:text-rose-400"
                                  : "text-[#5E638B] dark:text-[#98A0CA]"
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
    </div>
  );
}
