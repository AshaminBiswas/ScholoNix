"use client";

import React, { useMemo, useState } from "react";
import {
  BookOpen,
  CalendarClock,
  CalendarDays,
  Clock,
  Copy,
  Download,
  FileText,
  Layers,
  Megaphone,
  Pencil,
  Plus,
  Printer,
  Trash2,
  Users,
  Zap,
} from "lucide-react";
import type {
  ExamRecord,
  ExamTimetablePaperRecord,
  ExamsWorkspaceSnapshot,
} from "@/modules/exams/types";

interface ExamTimetablePanelProps {
  workspace: ExamsWorkspaceSnapshot;
  selectedExamId: string;
  onSelectExamId: (examId: string) => void;
  canManageStructure: boolean;
  busy: boolean;
  onUpsertPaper: (input: {
    id?: string;
    examId: string;
    className: string;
    sectionName: string;
    subjectName: string;
    examDate: string;
    startTime: string;
    endTime: string;
    roomName: string | null;
    invigilatorName: string | null;
    maxMarks: number;
    passingMarks: number;
  }) => Promise<boolean>;
  onDeletePaper: (examId: string, paperId: string) => Promise<void>;
  onPublishTimetable: (examId: string) => Promise<void>;
  onCopyTimetable: (input: {
    sourceExamId: string;
    sourceClassName: string;
    targetExamId: string;
    targetClassName: string;
    targetSectionName: string;
  }) => Promise<boolean>;
}

const CARD_SURFACE =
  "rounded-[20px] border border-[#DCE0F4] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]";
const INPUT_CLASS =
  "w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] placeholder:text-[#64748B] focus:border-[#7A38E5] focus:outline-none focus:ring-2 focus:ring-[#7A38E5]/20 dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC] dark:placeholder:text-[#7E87B5]";
const LABEL_CLASS =
  "mb-1 block text-[11px] font-bold uppercase tracking-wide text-[#475569] dark:text-[#94A3B8]";

function parseMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  if (h === undefined || m === undefined || !Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return h * 60 + m;
}

function getDurationHours(startTime: string, endTime: string): number {
  const diff = parseMinutes(endTime) - parseMinutes(startTime);
  if (diff <= 0) return 0;
  return Math.round((diff / 60) * 10) / 10;
}

function formatTime12h(hhmm: string): string {
  const [hRaw, mRaw] = hhmm.split(":").map(Number);
  if (hRaw === undefined || mRaw === undefined || !Number.isFinite(hRaw) || !Number.isFinite(mRaw)) {
    return hhmm;
  }
  const period = hRaw >= 12 ? "PM" : "AM";
  const h12 = hRaw % 12 === 0 ? 12 : hRaw % 12;
  return `${String(h12).padStart(2, "0")}:${String(mRaw).padStart(2, "0")} ${period}`;
}

function formatDateDisplay(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function formatShortDateDay(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  const datePart = d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    timeZone: "UTC",
  });
  const dayPart = d.toLocaleDateString("en-US", {
    weekday: "short",
    timeZone: "UTC",
  });
  return `${datePart}, ${dayPart}`;
}

function getDayName(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" });
}

function triggerTimetablePrint(exam: ExamRecord | null, papers: ExamTimetablePaperRecord[]) {
  if (typeof window === "undefined") return;
  if (typeof window.print === "function") {
    // Also allow clean print if no popup blocker; standard browser print works seamlessly
    if (papers.length === 0 || !exam) {
      window.print();
      return;
    }
    window.print();
  }
}

function downloadTimetableCsv(
  exam: ExamRecord | null,
  className: string,
  sectionName: string,
  papers: ExamTimetablePaperRecord[],
) {
  if (typeof window === "undefined" || !exam) return;
  const header = [
    "Subject",
    "Exam Date",
    "Day",
    "Start Time",
    "End Time",
    "Duration (hrs)",
    "Max Marks",
    "Room",
    "Invigilator",
  ];
  const rows = papers.map((p) => [
    p.subjectName,
    p.examDate,
    getDayName(p.examDate),
    formatTime12h(p.startTime),
    formatTime12h(p.endTime),
    String(getDurationHours(p.startTime, p.endTime)),
    String(p.maxMarks),
    p.roomName ?? "",
    p.invigilatorName ?? "",
  ]);
  const csv = [header, ...rows]
    .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","))
    .join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `exam-timetable-${exam.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${className}-${sectionName}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function ExamTimetablePanel({
  workspace,
  selectedExamId,
  onSelectExamId,
  canManageStructure,
  busy,
  onUpsertPaper,
  onDeletePaper,
  onPublishTimetable,
  onCopyTimetable,
}: ExamTimetablePanelProps) {
  const firstClass = workspace.classes[0];
  const [academicYearFilter, setAcademicYearFilter] = useState(
    workspace.currentAcademicYear || "ALL",
  );
  const [selectedClass, setSelectedClass] = useState(firstClass?.className ?? "Class V");
  const [selectedSection, setSelectedSection] = useState("ALL");
  const [viewMode, setViewMode] = useState<"DATE_WISE" | "SUBJECT_WISE">("DATE_WISE");

  // Add / Edit Paper Form State
  const [showPaperForm, setShowPaperForm] = useState(false);
  const [editingPaperId, setEditingPaperId] = useState<string | null>(null);
  const [subjectName, setSubjectName] = useState(firstClass?.subjects[0] ?? "Mathematics");
  const [examDate, setExamDate] = useState("2026-03-10");
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("11:00");
  const [roomName, setRoomName] = useState("Room 101");
  const [invigilatorName, setInvigilatorName] = useState("");
  const [maxMarks, setMaxMarks] = useState("100");
  const [passingMarks, setPassingMarks] = useState("33");

  // Copy Timetable Form State
  const [showCopyForm, setShowCopyForm] = useState(false);
  const [copySourceExamId, setCopySourceExamId] = useState(workspace.exams[0]?.id ?? "");
  const [copySourceClass, setCopySourceClass] = useState(firstClass?.className ?? "Class V");

  const academicYears = useMemo(() => {
    const set = new Set<string>();
    if (workspace.currentAcademicYear) set.add(workspace.currentAcademicYear);
    for (const ex of workspace.exams) set.add(ex.academicYear);
    return Array.from(set);
  }, [workspace.exams, workspace.currentAcademicYear]);

  const filteredExams = useMemo(() => {
    if (academicYearFilter === "ALL") return workspace.exams;
    const matching = workspace.exams.filter((e) => e.academicYear === academicYearFilter);
    return matching.length > 0 ? matching : workspace.exams;
  }, [workspace.exams, academicYearFilter]);

  const activeExam = useMemo(
    () =>
      filteredExams.find((e) => e.id === selectedExamId) ??
      workspace.exams.find((e) => e.id === selectedExamId) ??
      filteredExams[0] ??
      null,
    [filteredExams, workspace.exams, selectedExamId],
  );

  const activeClassObj = useMemo(
    () => workspace.classes.find((c) => c.className === selectedClass) ?? workspace.classes[0],
    [workspace.classes, selectedClass],
  );

  const sectionOptions = useMemo(() => {
    const secs = activeClassObj?.sections ?? ["A"];
    return ["ALL", ...secs];
  }, [activeClassObj]);

  const filteredPapers = useMemo(() => {
    if (!activeExam) return [];
    const list = workspace.papers.filter(
      (p) =>
        p.examId === activeExam.id &&
        p.className.toLowerCase() === selectedClass.toLowerCase() &&
        (selectedSection === "ALL" ||
          p.sectionName === "ALL" ||
          p.sectionName.toLowerCase() === selectedSection.toLowerCase()),
    );
    return viewMode === "SUBJECT_WISE"
      ? [...list].sort((a, b) => a.subjectName.localeCompare(b.subjectName))
      : [...list].sort((a, b) => a.examDate.localeCompare(b.examDate) || a.startTime.localeCompare(b.startTime));
  }, [activeExam, workspace.papers, selectedClass, selectedSection, viewMode]);

  const kpis = useMemo(() => {
    const scheduleKeys = new Set(
      workspace.papers.map((p) => `${p.examId}:${p.className}:${p.sectionName}`),
    );
    const subjectsSet = new Set(
      (filteredPapers.length > 0 ? filteredPapers : workspace.papers).map((p) => p.subjectName),
    );
    const durationSource = filteredPapers.length > 0 ? filteredPapers : workspace.papers;
    const totalDur = durationSource.reduce(
      (sum, p) => sum + getDurationHours(p.startTime, p.endTime),
      0,
    );
    const avgDuration =
      durationSource.length > 0 ? Math.round((totalDur / durationSource.length) * 10) / 10 : 0;

    return {
      totalExams: workspace.exams.length,
      totalSchedules: scheduleKeys.size,
      classesCount: workspace.classes.length,
      subjectsCount: subjectsSet.size,
      avgDuration,
    };
  }, [workspace.exams.length, workspace.papers, workspace.classes.length, filteredPapers]);

  const detailsStats = useMemo(() => {
    const uniqueSubjects = new Set(filteredPapers.map((p) => p.subjectName)).size;
    const uniqueDays = new Set(filteredPapers.map((p) => p.examDate)).size;
    const totalDuration =
      Math.round(
        filteredPapers.reduce((acc, p) => acc + getDurationHours(p.startTime, p.endTime), 0) * 10,
      ) / 10;
    const dates = filteredPapers.map((p) => p.examDate).sort();
    const periodText =
      dates.length > 0
        ? `${formatDateDisplay(dates[0]!)} – ${formatDateDisplay(dates[dates.length - 1]!)}`
        : activeExam
          ? `${formatDateDisplay(activeExam.startDate)} – ${formatDateDisplay(activeExam.endDate)}`
          : "—";
    return { uniqueSubjects, uniqueDays, totalDuration, periodText };
  }, [filteredPapers, activeExam]);

  const openAddForm = () => {
    setEditingPaperId(null);
    setSubjectName(activeClassObj?.subjects[0] ?? "Mathematics");
    setExamDate(activeExam?.startDate ?? "2026-03-10");
    setStartTime("09:00");
    setEndTime("11:00");
    setRoomName("Room 101");
    setInvigilatorName("");
    setMaxMarks("100");
    setPassingMarks("33");
    setShowPaperForm(true);
    setShowCopyForm(false);
  };

  const openEditPaper = (paper: ExamTimetablePaperRecord) => {
    setEditingPaperId(paper.id);
    setSubjectName(paper.subjectName);
    setExamDate(paper.examDate);
    setStartTime(paper.startTime);
    setEndTime(paper.endTime);
    setRoomName(paper.roomName ?? "");
    setInvigilatorName(paper.invigilatorName ?? "");
    setMaxMarks(String(paper.maxMarks));
    setPassingMarks(String(paper.passingMarks));
    setShowPaperForm(true);
    setShowCopyForm(false);
  };

  const handlePaperSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeExam) return;
    const ok = await onUpsertPaper({
      ...(editingPaperId ? { id: editingPaperId } : {}),
      examId: activeExam.id,
      className: selectedClass,
      sectionName: selectedSection,
      subjectName,
      examDate,
      startTime,
      endTime,
      roomName: roomName.trim() || null,
      invigilatorName: invigilatorName.trim() || null,
      maxMarks: Number(maxMarks),
      passingMarks: Number(passingMarks),
    });
    if (ok) {
      setShowPaperForm(false);
      setEditingPaperId(null);
    }
  };

  const handleCopySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeExam || !copySourceExamId) return;
    const ok = await onCopyTimetable({
      sourceExamId: copySourceExamId,
      sourceClassName: copySourceClass,
      targetExamId: activeExam.id,
      targetClassName: selectedClass,
      targetSectionName: selectedSection,
    });
    if (ok) setShowCopyForm(false);
  };

  const isLocked = activeExam?.status === "PUBLISHED";

  return (
    <div className="space-y-4">
      {/* 5 KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        <div className={CARD_SURFACE}>
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50 text-violet-600 dark:bg-violet-950/60 dark:text-violet-300">
              <Layers className="h-5 w-5" />
            </span>
            <div>
              <p className="text-2xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{kpis.totalExams}</p>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">Total Exams</p>
            </div>
          </div>
        </div>

        <div className={CARD_SURFACE}>
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300">
              <CalendarDays className="h-5 w-5" />
            </span>
            <div>
              <p className="text-2xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{kpis.totalSchedules}</p>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">Total Schedules</p>
            </div>
          </div>
        </div>

        <div className={CARD_SURFACE}>
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300">
              <Users className="h-5 w-5" />
            </span>
            <div>
              <p className="text-2xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{kpis.classesCount}</p>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">Classes</p>
            </div>
          </div>
        </div>

        <div className={CARD_SURFACE}>
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-50 text-purple-600 dark:bg-purple-950/60 dark:text-purple-300">
              <BookOpen className="h-5 w-5" />
            </span>
            <div>
              <p className="text-2xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{kpis.subjectsCount}</p>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">Subjects</p>
            </div>
          </div>
        </div>

        <div className={CARD_SURFACE}>
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-50 text-orange-600 dark:bg-orange-950/60 dark:text-orange-300">
              <Clock className="h-5 w-5" />
            </span>
            <div>
              <p className="text-2xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {kpis.avgDuration} hrs
              </p>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">Avg. Exam Duration</p>
            </div>
          </div>
        </div>
      </div>

      {/* Filter & Create Timetable Bar */}
      <div className={`${CARD_SURFACE} flex flex-wrap items-end gap-3`}>
        <div className="w-40">
          <label htmlFor="tt-filter-year" className={LABEL_CLASS}>Academic Year</label>
          <select
            id="tt-filter-year"
            value={academicYearFilter}
            onChange={(e) => setAcademicYearFilter(e.target.value)}
            className={INPUT_CLASS}
          >
            <option value="ALL">All Years</option>
            {academicYears.map((yr) => (
              <option key={yr} value={yr}>{yr}</option>
            ))}
          </select>
        </div>

        <div className="min-w-[200px] flex-1">
          <label htmlFor="tt-filter-exam" className={LABEL_CLASS}>Exam</label>
          <select
            id="tt-filter-exam"
            value={activeExam?.id ?? ""}
            onChange={(e) => onSelectExamId(e.target.value)}
            className={INPUT_CLASS}
          >
            {filteredExams.length === 0 ? (
              <option value="">No examinations found</option>
            ) : (
              filteredExams.map((ex) => (
                <option key={ex.id} value={ex.id}>{ex.title}</option>
              ))
            )}
          </select>
        </div>

        <div className="w-40">
          <label htmlFor="tt-filter-class" className={LABEL_CLASS}>Class</label>
          <select
            id="tt-filter-class"
            value={selectedClass}
            onChange={(e) => {
              setSelectedClass(e.target.value);
              setSelectedSection("ALL");
            }}
            className={INPUT_CLASS}
          >
            {workspace.classes.map((c) => (
              <option key={c.className} value={c.className}>{c.className}</option>
            ))}
          </select>
        </div>

        <div className="w-32">
          <label htmlFor="tt-filter-section" className={LABEL_CLASS}>Section</label>
          <select
            id="tt-filter-section"
            value={selectedSection}
            onChange={(e) => setSelectedSection(e.target.value)}
            className={INPUT_CLASS}
          >
            {sectionOptions.map((sec) => (
              <option key={sec} value={sec}>{sec === "ALL" ? "All Sections" : sec}</option>
            ))}
          </select>
        </div>

        {canManageStructure && activeExam && !isLocked && (
          <button
            type="button"
            onClick={() => (showPaperForm ? setShowPaperForm(false) : openAddForm())}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-4 py-2.5 text-xs font-extrabold text-white shadow-xs hover:opacity-95"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Create Timetable</span>
          </button>
        )}
      </div>

      {/* Add / Edit Paper Form */}
      {showPaperForm && canManageStructure && activeExam && !isLocked && (
        <form onSubmit={handlePaperSubmit} className={CARD_SURFACE}>
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {editingPaperId ? "Edit Subject Schedule" : "Add Subject Schedule"} ({selectedClass} - {selectedSection})
              </h2>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                Persisted to <code>exam_timetable_papers</code> for {activeExam.title}.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowPaperForm(false)}
              className="rounded-lg border border-slate-200 px-3 py-1 text-xs font-bold text-[#475569] dark:border-[#1E293B] dark:text-[#94A3B8]"
            >
              Cancel
            </button>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label htmlFor="tt-subject" className={LABEL_CLASS}>Subject</label>
              <input
                id="tt-subject"
                required
                list="tt-subject-list"
                value={subjectName}
                onChange={(e) => setSubjectName(e.target.value)}
                className={INPUT_CLASS}
              />
              <datalist id="tt-subject-list">
                {(activeClassObj?.subjects ?? ["English", "Mathematics", "Science"]).map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </div>

            <div>
              <label htmlFor="tt-date" className={LABEL_CLASS}>Exam Date</label>
              <input
                id="tt-date"
                type="date"
                required
                value={examDate}
                onChange={(e) => setExamDate(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="tt-start" className={LABEL_CLASS}>Start Time</label>
              <input
                id="tt-start"
                type="time"
                required
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="tt-end" className={LABEL_CLASS}>End Time</label>
              <input
                id="tt-end"
                type="time"
                required
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="tt-max" className={LABEL_CLASS}>Max Marks</label>
              <input
                id="tt-max"
                type="number"
                min={1}
                max={1000}
                required
                value={maxMarks}
                onChange={(e) => setMaxMarks(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="tt-pass" className={LABEL_CLASS}>Passing Marks</label>
              <input
                id="tt-pass"
                type="number"
                min={0}
                max={1000}
                required
                value={passingMarks}
                onChange={(e) => setPassingMarks(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="tt-room" className={LABEL_CLASS}>Room / Hall</label>
              <input
                id="tt-room"
                value={roomName}
                onChange={(e) => setRoomName(e.target.value)}
                placeholder="Room 101"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="tt-invigilator" className={LABEL_CLASS}>Invigilator</label>
              <input
                id="tt-invigilator"
                value={invigilatorName}
                onChange={(e) => setInvigilatorName(e.target.value)}
                placeholder="e.g. Mr. S. Roy"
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
              {busy ? "Saving..." : editingPaperId ? "Update Paper" : "Save Paper"}
            </button>
          </div>
        </form>
      )}

      {/* Copy Timetable Form */}
      {showCopyForm && canManageStructure && activeExam && !isLocked && (
        <form onSubmit={handleCopySubmit} className={CARD_SURFACE}>
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Copy Timetable Into {activeExam.title} ({selectedClass} - {selectedSection})
            </h2>
            <button
              type="button"
              onClick={() => setShowCopyForm(false)}
              className="rounded-lg border border-slate-200 px-3 py-1 text-xs font-bold text-[#475569] dark:border-[#1E293B] dark:text-[#94A3B8]"
            >
              Cancel
            </button>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="copy-src-exam" className={LABEL_CLASS}>Source Exam</label>
              <select
                id="copy-src-exam"
                value={copySourceExamId}
                onChange={(e) => setCopySourceExamId(e.target.value)}
                className={INPUT_CLASS}
              >
                {workspace.exams.map((ex) => (
                  <option key={ex.id} value={ex.id}>{ex.title}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="copy-src-class" className={LABEL_CLASS}>Source Class</label>
              <select
                id="copy-src-class"
                value={copySourceClass}
                onChange={(e) => setCopySourceClass(e.target.value)}
                className={INPUT_CLASS}
              >
                {workspace.classes.map((c) => (
                  <option key={c.className} value={c.className}>{c.className}</option>
                ))}
              </select>
            </div>
            <div className="flex items-end">
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-4 py-2 text-xs font-extrabold text-white shadow-xs hover:opacity-95 disabled:opacity-60"
              >
                Copy Papers
              </button>
            </div>
          </div>
        </form>
      )}

      {/* 2-Column Main Content */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Left 8 cols: Timetable Table + Timetable View */}
        <div className="space-y-4 xl:col-span-8">
          <section className={CARD_SURFACE}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CalendarClock className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
                <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  Exam Timetable – {activeExam?.title ?? "Select Exam"} ({selectedClass}
                  {selectedSection !== "ALL" ? ` - ${selectedSection}` : ""})
                </h2>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => triggerTimetablePrint(activeExam, filteredPapers)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-[#0F172A] hover:bg-slate-50 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>Print</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadTimetableCsv(activeExam, selectedClass, selectedSection, filteredPapers)
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-300"
                >
                  <FileText className="h-3.5 w-3.5" />
                  <span>Export PDF / CSV</span>
                </button>
              </div>
            </div>

            <div className="mt-3.5 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-[11px] font-bold text-[#64748B] dark:border-[#1E293B] dark:text-[#94A3B8]">
                    <th className="py-2 pr-2">#</th>
                    <th className="py-2 pr-3">Subject</th>
                    <th className="py-2 pr-3">Exam Date</th>
                    <th className="py-2 pr-3">Day</th>
                    <th className="py-2 pr-3">Start Time</th>
                    <th className="py-2 pr-3">End Time</th>
                    <th className="py-2 pr-3">Duration</th>
                    <th className="py-2 pr-3">Max Marks</th>
                    <th className="py-2 pr-3">Room</th>
                    <th className="py-2 pr-3">Invigilator</th>
                    <th className="py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#1E293B]">
                  {filteredPapers.length === 0 ? (
                    <tr>
                      <td colSpan={11} className="py-4 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
                        No subject papers scheduled for {selectedClass} ({selectedSection}). Click &ldquo;+ Create Timetable&rdquo; to add papers.
                      </td>
                    </tr>
                  ) : (
                    filteredPapers.map((p, idx) => (
                      <tr key={p.id} className="hover:bg-slate-50/60 dark:hover:bg-[#0B1222]/70">
                        <td className="py-2.5 pr-2 font-semibold text-[#64748B] dark:text-[#94A3B8]">
                          {idx + 1}
                        </td>
                        <td className="py-2.5 pr-3 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          {p.subjectName}
                        </td>
                        <td className="py-2.5 pr-3 font-semibold text-[#475569] dark:text-[#CBD5E1]">
                          {formatDateDisplay(p.examDate)}
                        </td>
                        <td className="py-2.5 pr-3 font-semibold text-[#475569] dark:text-[#CBD5E1]">
                          {getDayName(p.examDate)}
                        </td>
                        <td className="py-2.5 pr-3 font-semibold text-[#475569] dark:text-[#CBD5E1]">
                          {formatTime12h(p.startTime)}
                        </td>
                        <td className="py-2.5 pr-3 font-semibold text-[#475569] dark:text-[#CBD5E1]">
                          {formatTime12h(p.endTime)}
                        </td>
                        <td className="py-2.5 pr-3 font-semibold text-[#475569] dark:text-[#CBD5E1]">
                          {getDurationHours(p.startTime, p.endTime)} hrs
                        </td>
                        <td className="py-2.5 pr-3 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          {p.maxMarks}
                        </td>
                        <td className="py-2.5 pr-3 font-semibold text-[#475569] dark:text-[#CBD5E1]">
                          {p.roomName || "—"}
                        </td>
                        <td className="py-2.5 pr-3 font-semibold text-[#475569] dark:text-[#CBD5E1]">
                          {p.invigilatorName || "—"}
                        </td>
                        <td className="py-2.5 text-right">
                          {canManageStructure && !isLocked && activeExam && (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                title="Edit Paper"
                                onClick={() => openEditPaper(p)}
                                className="rounded-lg p-1.5 text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-950/60"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                title="Delete Paper"
                                disabled={busy}
                                onClick={() => void onDeletePaper(activeExam.id, p.id)}
                                className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 disabled:opacity-50 dark:text-rose-400 dark:hover:bg-rose-950/60"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* Timetable View Cards */}
          <section className={CARD_SURFACE}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CalendarDays className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
                <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  Timetable View
                </h2>
              </div>

              <div className="inline-flex rounded-xl border border-[#DCE0F4] bg-[#F7F9FC] p-1 dark:border-[#1E293B] dark:bg-[#0B1222]">
                <button
                  type="button"
                  onClick={() => setViewMode("DATE_WISE")}
                  className={`rounded-lg px-3 py-1 text-xs font-bold transition ${
                    viewMode === "DATE_WISE"
                      ? "bg-gradient-to-r from-[#7A38E5] to-[#4666E5] text-white"
                      : "text-[#475569] dark:text-[#94A3B8]"
                  }`}
                >
                  Date Wise
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("SUBJECT_WISE")}
                  className={`rounded-lg px-3 py-1 text-xs font-bold transition ${
                    viewMode === "SUBJECT_WISE"
                      ? "bg-gradient-to-r from-[#7A38E5] to-[#4666E5] text-white"
                      : "text-[#475569] dark:text-[#94A3B8]"
                  }`}
                >
                  Subject Wise
                </button>
              </div>
            </div>

            {filteredPapers.length === 0 ? (
              <p className="mt-4 text-xs text-[#64748B] dark:text-[#94A3B8]">
                No papers scheduled to display.
              </p>
            ) : (
              <div className="mt-3.5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                {filteredPapers.map((p) => (
                  <div
                    key={p.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-[#1E293B] dark:bg-[#0B1222]"
                  >
                    <p className="text-[11px] font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      {formatShortDateDay(p.examDate)}
                    </p>
                    <p className="mt-1 truncate text-xs font-bold text-[#7A38E5] dark:text-[#29D8F5]">
                      {p.subjectName}
                    </p>
                    <p className="mt-1 text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                      {formatTime12h(p.startTime)} – {formatTime12h(p.endTime)}
                    </p>
                    <p className="mt-0.5 text-[10px] font-bold text-[#334155] dark:text-[#CBD5E1]">
                      {p.maxMarks} Marks
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right 4 cols: Timetable Details + Quick Actions */}
        <div className="space-y-4 xl:col-span-4">
          <section className={CARD_SURFACE}>
            <div className="flex items-center gap-2">
              <CalendarDays className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
              <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Timetable Details
              </h2>
            </div>

            <div className="mt-3.5 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[#64748B] dark:text-[#94A3B8]">Exam Name</span>
                <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {activeExam?.title ?? "—"}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#64748B] dark:text-[#94A3B8]">Class &amp; Section</span>
                <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {selectedClass}
                  {selectedSection !== "ALL" ? ` - ${selectedSection}` : ""}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#64748B] dark:text-[#94A3B8]">Academic Year</span>
                <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {activeExam?.academicYear ?? "—"}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#64748B] dark:text-[#94A3B8]">Exam Period</span>
                <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {detailsStats.periodText}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#64748B] dark:text-[#94A3B8]">Total Subjects</span>
                <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {detailsStats.uniqueSubjects}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#64748B] dark:text-[#94A3B8]">Total Exam Days</span>
                <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {detailsStats.uniqueDays}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#64748B] dark:text-[#94A3B8]">Total Duration</span>
                <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {detailsStats.totalDuration} hrs
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#64748B] dark:text-[#94A3B8]">Status</span>
                <span
                  className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                    activeExam?.status === "PUBLISHED" || activeExam?.status === "SCHEDULED"
                      ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                      : "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                  }`}
                >
                  {activeExam?.status === "PUBLISHED"
                    ? "Published"
                    : activeExam?.status === "SCHEDULED"
                      ? "Scheduled"
                      : "Draft"}
                </span>
              </div>
            </div>
          </section>

          <section className={CARD_SURFACE}>
            <div className="flex items-center gap-2">
              <Zap className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
              <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Quick Actions
              </h2>
            </div>

            <div className="mt-3.5 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={!canManageStructure || !activeExam || isLocked}
                onClick={openAddForm}
                className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-center text-[11px] font-bold text-[#0F172A] transition hover:border-[#7A38E5] disabled:opacity-50 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
              >
                <Pencil className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                <span>Edit Timetable</span>
              </button>

              <button
                type="button"
                disabled={!canManageStructure || !activeExam || isLocked || busy}
                onClick={() => activeExam && void onPublishTimetable(activeExam.id)}
                className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-center text-[11px] font-bold text-[#0F172A] transition hover:border-[#7A38E5] disabled:opacity-50 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
              >
                <Megaphone className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                <span>Publish Timetable</span>
              </button>

              <button
                type="button"
                disabled={!canManageStructure || !activeExam || isLocked}
                onClick={() => {
                  setShowCopyForm((v) => !v);
                  setShowPaperForm(false);
                }}
                className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-center text-[11px] font-bold text-[#0F172A] transition hover:border-[#7A38E5] disabled:opacity-50 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
              >
                <Copy className="h-4 w-4 text-violet-600 dark:text-violet-400" />
                <span>Copy Timetable</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  downloadTimetableCsv(activeExam, selectedClass, selectedSection, filteredPapers)
                }
                className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-center text-[11px] font-bold text-[#0F172A] transition hover:border-[#7A38E5] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
              >
                <Download className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <span>Download PDF</span>
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
