"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  BarChart3,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardEdit,
  Clock,
  Download,
  FileSpreadsheet,
  Info,
  Percent,
  RotateCcw,
  Save,
  Upload,
  Users,
  Zap,
} from "lucide-react";
import type {
  ExamRecord,
  ExamTimetablePaperRecord,
  ExamsWorkspaceSnapshot,
} from "@/modules/exams/types";
import type { ExamsWorkspaceTab } from "./exams-dashboard-panel";

interface MarksEntryPanelProps {
  workspace: ExamsWorkspaceSnapshot;
  selectedExamId: string;
  onSelectExamId: (examId: string) => void;
  canWriteMarks: boolean;
  busy: boolean;
  onSaveMarks: (input: {
    examId: string;
    paperId: string;
    entries: Array<{
      studentId: string;
      marksObtained: number | null;
      isAbsent: boolean;
      remarks: string | null;
    }>;
  }) => Promise<boolean>;
  onNavigateTab: (tab: ExamsWorkspaceTab, examId: string) => void;
  onErrorBanner: (message: string) => void;
}

type MarkDraftRow = {
  marks: string;
  isAbsent: boolean;
  remarks: string;
};

const CARD_SURFACE =
  "rounded-[20px] border border-[#DCE0F4] bg-white p-5 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]";
const INPUT_CLASS =
  "w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] placeholder:text-[#64748B] focus:border-[#7A38E5] focus:outline-none focus:ring-2 focus:ring-[#7A38E5]/20 dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC] dark:placeholder:text-[#7E87B5]";
const LABEL_CLASS =
  "mb-1 block text-[11px] font-bold uppercase tracking-wide text-[#475569] dark:text-[#94A3B8]";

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

function downloadCsvFile(filename: string, header: string[], rows: string[][]) {
  if (typeof window === "undefined") return;
  const csv = [header, ...rows]
    .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","))
    .join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function MarksEntryPanel({
  workspace,
  selectedExamId,
  onSelectExamId,
  canWriteMarks,
  busy,
  onSaveMarks,
  onNavigateTab,
  onErrorBanner,
}: MarksEntryPanelProps) {
  const firstClass = workspace.classes[0];
  const [academicYearFilter, setAcademicYearFilter] = useState(
    workspace.currentAcademicYear || "ALL",
  );
  const [selectedClass, setSelectedClass] = useState(firstClass?.className ?? "Class V");
  const [selectedSection, setSelectedSection] = useState(firstClass?.sections[0] ?? "ALL");
  const [selectedSubject, setSelectedSubject] = useState("");
  const [showAbsentOnly, setShowAbsentOnly] = useState(false);
  const [bulkAction, setBulkAction] = useState("");
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [page, setPage] = useState(1);
  const [draft, setDraft] = useState<Record<string, MarkDraftRow>>({});
  const fileInputRef = useRef<HTMLInputElement | null>(null);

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

  const activeExam: ExamRecord | null = useMemo(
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

  const matchingPapers: ExamTimetablePaperRecord[] = useMemo(() => {
    if (!activeExam) return [];
    return workspace.papers.filter(
      (p) =>
        p.examId === activeExam.id &&
        p.className.toLowerCase() === selectedClass.toLowerCase() &&
        (selectedSection === "ALL" ||
          p.sectionName === "ALL" ||
          p.sectionName.toLowerCase() === selectedSection.toLowerCase()),
    );
  }, [activeExam, workspace.papers, selectedClass, selectedSection]);

  const activePaper: ExamTimetablePaperRecord | null = useMemo(() => {
    if (matchingPapers.length === 0) return null;
    if (selectedSubject) {
      const found = matchingPapers.find(
        (p) => p.subjectName.toLowerCase() === selectedSubject.toLowerCase(),
      );
      if (found) return found;
    }
    return matchingPapers[0] ?? null;
  }, [matchingPapers, selectedSubject]);

  const rosterStudents = useMemo(() => {
    return workspace.students.filter((st) => {
      if (st.className.toLowerCase() !== selectedClass.toLowerCase()) return false;
      if (
        selectedSection !== "ALL" &&
        st.sectionName.toLowerCase() !== selectedSection.toLowerCase()
      ) {
        return false;
      }
      return true;
    });
  }, [workspace.students, selectedClass, selectedSection]);

  const getRowValue = (studentId: string): MarkDraftRow => {
    if (draft[studentId]) return draft[studentId]!;
    if (!activeExam || !activePaper) {
      return { marks: "", isAbsent: false, remarks: "" };
    }
    const saved = workspace.marks.find(
      (m) =>
        m.examId === activeExam.id &&
        m.paperId === activePaper.id &&
        m.studentId === studentId,
    );
    return {
      marks: saved && saved.marksObtained !== null ? String(saved.marksObtained) : "",
      isAbsent: saved?.isAbsent ?? false,
      remarks: saved?.remarks ?? "",
    };
  };

  const updateRowValue = (studentId: string, patch: Partial<MarkDraftRow>) => {
    const cur = getRowValue(studentId);
    setDraft((prev) => ({
      ...prev,
      [studentId]: { ...cur, ...patch },
    }));
  };

  const kpis = useMemo(() => {
    const total = rosterStudents.length;
    let entered = 0;
    let sumMarks = 0;
    let numericCount = 0;

    for (const st of rosterStudents) {
      const val = getRowValue(st.id);
      if (val.isAbsent || val.marks.trim() !== "") {
        entered += 1;
      }
      if (!val.isAbsent && val.marks.trim() !== "") {
        const num = Number(val.marks);
        if (Number.isFinite(num)) {
          sumMarks += num;
          numericCount += 1;
        }
      }
    }

    const pending = Math.max(0, total - entered);
    const completionPct = total > 0 ? Math.round((entered / total) * 1000) / 10 : 0;
    const avg = numericCount > 0 ? Math.round((sumMarks / numericCount) * 10) / 10 : 0;
    return {
      total,
      entered,
      pending,
      completionPct,
      maxMarks: activePaper?.maxMarks ?? 100,
      avg,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rosterStudents, draft, workspace.marks, activeExam?.id, activePaper?.id, activePaper?.maxMarks]);

  const displayedStudents = useMemo(() => {
    if (!showAbsentOnly) return rosterStudents;
    return rosterStudents.filter((st) => getRowValue(st.id).isAbsent);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rosterStudents, showAbsentOnly, draft, workspace.marks, activeExam?.id, activePaper?.id]);

  const totalPages = Math.max(1, Math.ceil(displayedStudents.length / rowsPerPage));
  const safePage = Math.min(page, totalPages);
  const paginatedStudents = displayedStudents.slice(
    (safePage - 1) * rowsPerPage,
    safePage * rowsPerPage,
  );

  const isLocked = activeExam?.status === "PUBLISHED";
  const canEdit = canWriteMarks && !isLocked && Boolean(activePaper);

  const handleSave = async () => {
    if (!activeExam || !activePaper || rosterStudents.length === 0) return;
    const entries: Array<{
      studentId: string;
      marksObtained: number | null;
      isAbsent: boolean;
      remarks: string | null;
    }> = [];

    for (const st of rosterStudents) {
      const row = getRowValue(st.id);
      if (!row.isAbsent && row.marks.trim() === "") continue;
      const numeric = row.isAbsent ? null : Number(row.marks);
      if (!row.isAbsent) {
        if (!Number.isFinite(numeric) || Number(numeric) < 0) {
          onErrorBanner(`Invalid marks for ${st.studentName}: must be >= 0.`);
          return;
        }
        if (Number(numeric) > activePaper.maxMarks) {
          onErrorBanner(
            `Marks for ${st.studentName} exceed max marks (${activePaper.maxMarks}).`,
          );
          return;
        }
      }
      entries.push({
        studentId: st.id,
        marksObtained: numeric,
        isAbsent: row.isAbsent,
        remarks: row.remarks.trim() || null,
      });
    }

    if (entries.length === 0) {
      onErrorBanner("Enter marks or mark absent for at least one student before saving.");
      return;
    }

    const ok = await onSaveMarks({
      examId: activeExam.id,
      paperId: activePaper.id,
      entries,
    });
    if (ok) setDraft({});
  };

  const applyBulkAction = (action: string) => {
    setBulkAction("");
    if (!canEdit || !activePaper) return;
    const next: Record<string, MarkDraftRow> = { ...draft };
    for (const st of rosterStudents) {
      const cur = getRowValue(st.id);
      if (action === "MARK_ABSENT") {
        next[st.id] = { ...cur, isAbsent: true, marks: "" };
      } else if (action === "CLEAR") {
        next[st.id] = { marks: "", isAbsent: false, remarks: "" };
      } else if (action === "SET_PASSING") {
        next[st.id] = { ...cur, isAbsent: false, marks: String(activePaper.passingMarks) };
      }
    }
    setDraft(next);
  };

  const handleImportCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !activePaper) return;
    const text = await file.text();
    const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) {
      onErrorBanner("CSV file must include a header row and at least one student row.");
      return;
    }
    const byAdm = new Map(
      rosterStudents.map((s) => [s.admissionNumber.trim().toLowerCase(), s]),
    );
    const next: Record<string, MarkDraftRow> = { ...draft };
    let matched = 0;
    for (let i = 1; i < lines.length; i += 1) {
      const cols = lines[i]!.split(",").map((c) => c.replace(/^"|"$/g, "").trim());
      const adm = cols[0]?.toLowerCase() ?? "";
      const st = byAdm.get(adm);
      if (!st) continue;
      const rawMark = cols[2] ?? "";
      const isAb = rawMark.toUpperCase() === "AB" || cols[3]?.toLowerCase() === "true";
      next[st.id] = {
        marks: isAb ? "" : rawMark,
        isAbsent: isAb,
        remarks: cols[4] ?? "",
      };
      matched += 1;
    }
    if (matched === 0) {
      onErrorBanner("No matching Admission Numbers found in CSV for this class.");
      return;
    }
    setDraft(next);
  };

  const passPct =
    activePaper && activePaper.maxMarks > 0
      ? Math.round((activePaper.passingMarks / activePaper.maxMarks) * 100)
      : 0;

  const entryStatusLabel = isLocked
    ? "Locked"
    : kpis.total > 0 && kpis.entered === kpis.total
      ? "Completed"
      : kpis.entered > 0
        ? "In Progress"
        : "Not Started";

  return (
    <div className="space-y-5">
      {/* 6 KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <div className={CARD_SURFACE}>
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50 text-violet-600 dark:bg-violet-950/60 dark:text-violet-300">
              <Users className="h-5 w-5" />
            </span>
            <div>
              <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{kpis.total}</p>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">Total Students</p>
            </div>
          </div>
        </div>

        <div className={CARD_SURFACE}>
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300">
              <CheckCircle2 className="h-5 w-5" />
            </span>
            <div>
              <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{kpis.entered}</p>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">Marks Entered</p>
            </div>
          </div>
        </div>

        <div className={CARD_SURFACE}>
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300">
              <Clock className="h-5 w-5" />
            </span>
            <div>
              <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{kpis.pending}</p>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">Pending</p>
            </div>
          </div>
        </div>

        <div className={CARD_SURFACE}>
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300">
              <Percent className="h-5 w-5" />
            </span>
            <div>
              <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{kpis.completionPct}%</p>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">Completion</p>
            </div>
          </div>
        </div>

        <div className={CARD_SURFACE}>
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-50 text-purple-600 dark:bg-purple-950/60 dark:text-purple-300">
              <ClipboardEdit className="h-5 w-5" />
            </span>
            <div>
              <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{kpis.maxMarks}</p>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">Max Marks</p>
            </div>
          </div>
        </div>

        <div className={CARD_SURFACE}>
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-300">
              <BarChart3 className="h-5 w-5" />
            </span>
            <div>
              <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{kpis.avg}</p>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">Class Average</p>
            </div>
          </div>
        </div>
      </div>

      {/* Filter & Action Bar */}
      <div className={`${CARD_SURFACE} flex flex-wrap items-end gap-3`}>
        <div className="w-36">
          <label htmlFor="marks-year" className={LABEL_CLASS}>Academic Year</label>
          <select
            id="marks-year"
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

        <div className="min-w-[190px] flex-1">
          <label htmlFor="marks-exam" className={LABEL_CLASS}>Examination</label>
          <select
            id="marks-exam"
            value={activeExam?.id ?? ""}
            onChange={(e) => {
              onSelectExamId(e.target.value);
              setDraft({});
              setPage(1);
            }}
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

        <div className="w-36">
          <label htmlFor="marks-class" className={LABEL_CLASS}>Class</label>
          <select
            id="marks-class"
            value={selectedClass}
            onChange={(e) => {
              setSelectedClass(e.target.value);
              setSelectedSection("ALL");
              setSelectedSubject("");
              setDraft({});
              setPage(1);
            }}
            className={INPUT_CLASS}
          >
            {workspace.classes.map((c) => (
              <option key={c.className} value={c.className}>{c.className}</option>
            ))}
          </select>
        </div>

        <div className="w-28">
          <label htmlFor="marks-section" className={LABEL_CLASS}>Section</label>
          <select
            id="marks-section"
            value={selectedSection}
            onChange={(e) => {
              setSelectedSection(e.target.value);
              setDraft({});
              setPage(1);
            }}
            className={INPUT_CLASS}
          >
            {sectionOptions.map((sec) => (
              <option key={sec} value={sec}>{sec === "ALL" ? "All" : sec}</option>
            ))}
          </select>
        </div>

        <div className="w-40">
          <label htmlFor="marks-subject" className={LABEL_CLASS}>Subject</label>
          <select
            id="marks-subject"
            value={activePaper?.subjectName ?? ""}
            onChange={(e) => {
              setSelectedSubject(e.target.value);
              setDraft({});
              setPage(1);
            }}
            className={INPUT_CLASS}
          >
            {matchingPapers.length === 0 ? (
              <option value="">No papers scheduled</option>
            ) : (
              matchingPapers.map((p) => (
                <option key={p.id} value={p.subjectName}>{p.subjectName}</option>
              ))
            )}
          </select>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".csv"
          className="hidden"
          onChange={handleImportCsv}
        />

        <button
          type="button"
          disabled={!canEdit}
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE0F4] bg-white px-3.5 py-2.5 text-xs font-bold text-[#0F172A] hover:bg-slate-50 disabled:opacity-50 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
        >
          <Upload className="h-3.5 w-3.5" />
          <span>Import Marks</span>
        </button>

        <button
          type="button"
          disabled={!canEdit || busy}
          onClick={() => void handleSave()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-4 py-2.5 text-xs font-extrabold text-white shadow-xs hover:opacity-95 disabled:opacity-50"
        >
          <Save className="h-3.5 w-3.5" />
          <span>{busy ? "Saving..." : "Save Marks"}</span>
        </button>
      </div>

      {/* 2-Column Content */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Left 8 cols: Marks Entry Table */}
        <section className={`${CARD_SURFACE} xl:col-span-8`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ClipboardEdit className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
              <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Marks Entry – {activePaper?.subjectName ?? "Select Subject"} ({selectedClass}
                {selectedSection !== "ALL" ? ` - ${selectedSection}` : ""})
              </h2>
            </div>

            <div className="flex items-center gap-2.5">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-[#475569] dark:border-[#1E293B] dark:text-[#CBD5E1]">
                <input
                  type="checkbox"
                  checked={showAbsentOnly}
                  onChange={(e) => {
                    setShowAbsentOnly(e.target.checked);
                    setPage(1);
                  }}
                />
                <span>Show Absent Only</span>
              </label>

              <select
                aria-label="Bulk Actions"
                disabled={!canEdit}
                value={bulkAction}
                onChange={(e) => applyBulkAction(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-[#0F172A] disabled:opacity-50 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
              >
                <option value="">Bulk Actions</option>
                <option value="SET_PASSING">Set Passing Marks</option>
                <option value="MARK_ABSENT">Mark All Absent</option>
                <option value="CLEAR">Clear All Marks</option>
              </select>
            </div>
          </div>

          <div className="mt-3.5 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] font-bold text-[#64748B] dark:border-[#1E293B] dark:text-[#94A3B8]">
                  <th className="py-2 pr-2">#</th>
                  <th className="py-2 pr-3">Admission No.</th>
                  <th className="py-2 pr-3">Student Name</th>
                  <th className="py-2 pr-3">
                    Marks Obtained (Out of {activePaper?.maxMarks ?? 100})
                  </th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2">Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#1E293B]">
                {!activePaper ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
                      No timetable paper scheduled for {selectedClass} ({selectedSection}). Schedule a paper in Exam Timetable first.
                    </td>
                  </tr>
                ) : paginatedStudents.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
                      No students match the selected class/section filter.
                    </td>
                  </tr>
                ) : (
                  paginatedStudents.map((st, idx) => {
                    const rowNum = (safePage - 1) * rowsPerPage + idx + 1;
                    const row = getRowValue(st.id);
                    const statusLabel = row.isAbsent
                      ? "Absent"
                      : row.marks.trim() !== ""
                        ? "Entered"
                        : "Pending";

                    return (
                      <tr key={st.id} className="hover:bg-slate-50/60 dark:hover:bg-[#0B1222]/70">
                        <td className="py-2.5 pr-2 font-semibold text-[#64748B] dark:text-[#94A3B8]">
                          {rowNum}
                        </td>
                        <td className="py-2.5 pr-3 font-mono text-[11px] font-semibold text-[#475569] dark:text-[#CBD5E1]">
                          {st.admissionNumber}
                        </td>
                        <td className="py-2.5 pr-3 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          {st.studentName}
                        </td>
                        <td className="py-2.5 pr-3">
                          <div className="flex items-center gap-2">
                            {row.isAbsent ? (
                              <button
                                type="button"
                                disabled={!canEdit}
                                onClick={() => updateRowValue(st.id, { isAbsent: false })}
                                className="inline-flex h-8 w-24 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-xs font-extrabold text-rose-700 dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-300"
                              >
                                AB (Undo)
                              </button>
                            ) : (
                              <>
                                <input
                                  type="number"
                                  min={0}
                                  max={activePaper.maxMarks}
                                  step="0.5"
                                  disabled={!canEdit}
                                  aria-label={`Marks for ${st.studentName}`}
                                  value={row.marks}
                                  onChange={(e) =>
                                    updateRowValue(st.id, { marks: e.target.value, isAbsent: false })
                                  }
                                  placeholder="0"
                                  className="h-8 w-20 rounded-xl border border-[#E2E8F0] bg-white px-2.5 text-xs font-bold text-[#0F172A] dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
                                />
                                {row.marks.trim() !== "" && (
                                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                                )}
                                <button
                                  type="button"
                                  disabled={!canEdit}
                                  onClick={() =>
                                    updateRowValue(st.id, { isAbsent: true, marks: "" })
                                  }
                                  title="Mark Absent"
                                  className="rounded-lg border border-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-[#64748B] hover:border-rose-300 hover:text-rose-600 dark:border-[#1E293B] dark:text-[#94A3B8]"
                                >
                                  AB
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                        <td className="py-2.5 pr-3">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                              statusLabel === "Entered"
                                ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                                : statusLabel === "Absent"
                                  ? "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                                  : "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                            }`}
                          >
                            {statusLabel}
                          </span>
                        </td>
                        <td className="py-2.5">
                          <input
                            type="text"
                            maxLength={240}
                            disabled={!canEdit}
                            aria-label={`Remarks for ${st.studentName}`}
                            value={row.remarks}
                            onChange={(e) => updateRowValue(st.id, { remarks: e.target.value })}
                            placeholder={row.isAbsent ? "Not appeared" : "Add remarks (optional)"}
                            className="h-8 w-full min-w-[140px] rounded-xl border border-[#E2E8F0] bg-white px-2.5 text-xs text-[#0F172A] placeholder:text-[#94A3B8] dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC]"
                          />
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Footer */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-xs dark:border-[#1E293B]">
            <span className="font-semibold text-[#64748B] dark:text-[#94A3B8]">
              Showing {displayedStudents.length === 0 ? 0 : (safePage - 1) * rowsPerPage + 1} –{" "}
              {Math.min(safePage * rowsPerPage, displayedStudents.length)} of{" "}
              {displayedStudents.length} students
            </span>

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

        {/* Right 4 cols: Exam & Subject Details + Progress + Quick Actions */}
        <div className="space-y-4 xl:col-span-4">
          <section className={CARD_SURFACE}>
            <div className="flex items-center gap-2">
              <Info className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
              <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Exam &amp; Subject Details
              </h2>
            </div>

            <div className="mt-3.5 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[#64748B] dark:text-[#94A3B8]">Examination</span>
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
                <span className="text-[#64748B] dark:text-[#94A3B8]">Subject</span>
                <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {activePaper?.subjectName ?? "—"}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#64748B] dark:text-[#94A3B8]">Maximum Marks</span>
                <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {activePaper?.maxMarks ?? "—"}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#64748B] dark:text-[#94A3B8]">Passing Marks</span>
                <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {activePaper ? `${activePaper.passingMarks} (${passPct}%)` : "—"}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#64748B] dark:text-[#94A3B8]">Exam Period</span>
                <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {activeExam ? formatPeriod(activeExam.startDate, activeExam.endDate) : "—"}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#64748B] dark:text-[#94A3B8]">Entry Status</span>
                <span
                  className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                    entryStatusLabel === "Completed"
                      ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                      : entryStatusLabel === "Locked"
                        ? "bg-slate-100 text-slate-700 dark:bg-[#1E293B] dark:text-[#CBD5E1]"
                        : "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                  }`}
                >
                  {entryStatusLabel}
                </span>
              </div>
            </div>
          </section>

          <section className={CARD_SURFACE}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
                <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  Marks Entry Progress
                </h2>
              </div>
              <span className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {kpis.entered} / {kpis.total}
              </span>
            </div>

            <div className="mt-3 flex items-center gap-2.5">
              <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-[#1E293B]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#7A38E5] to-[#4666E5] transition-all"
                  style={{ width: `${kpis.completionPct}%` }}
                />
              </div>
              <span className="text-xs font-bold text-[#7A38E5] dark:text-[#29D8F5]">
                {kpis.completionPct}%
              </span>
            </div>
          </section>

          <section className={CARD_SURFACE}>
            <div className="flex items-center gap-2">
              <Zap className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
              <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Quick Actions
              </h2>
            </div>

            <div className="mt-3.5 grid grid-cols-3 gap-2">
              <button
                type="button"
                disabled={!canEdit || busy}
                onClick={() => void handleSave()}
                className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 text-center text-[11px] font-bold text-[#0F172A] transition hover:border-[#7A38E5] disabled:opacity-50 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
              >
                <Save className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                <span>Save as Draft</span>
              </button>

              <button
                type="button"
                disabled={!canEdit || busy}
                onClick={() => void handleSave()}
                className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 text-center text-[11px] font-bold text-[#0F172A] transition hover:border-[#7A38E5] disabled:opacity-50 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
              >
                <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <span>Submit Marks</span>
              </button>

              <button
                type="button"
                disabled={!canEdit}
                onClick={() => setDraft({})}
                className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 text-center text-[11px] font-bold text-[#0F172A] transition hover:border-[#7A38E5] disabled:opacity-50 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
              >
                <RotateCcw className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                <span>Reset Marks</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  downloadCsvFile(
                    `marks-template-${selectedClass}-${activePaper?.subjectName ?? "subject"}.csv`,
                    ["Admission No", "Student Name", "Marks", "Absent (true/false)", "Remarks"],
                    rosterStudents.map((s) => [s.admissionNumber, s.studentName, "", "false", ""]),
                  )
                }
                className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 text-center text-[11px] font-bold text-[#0F172A] transition hover:border-[#7A38E5] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
              >
                <Download className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                <span>Download Template</span>
              </button>

              <button
                type="button"
                disabled={!activeExam}
                onClick={() => activeExam && onNavigateTab("results", activeExam.id)}
                className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 text-center text-[11px] font-bold text-[#0F172A] transition hover:border-[#7A38E5] disabled:opacity-50 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
              >
                <BarChart3 className="h-4 w-4 text-violet-600 dark:text-violet-400" />
                <span>View Report</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  downloadCsvFile(
                    `marks-export-${selectedClass}-${activePaper?.subjectName ?? "subject"}.csv`,
                    ["Admission No", "Student Name", "Marks", "Status", "Remarks"],
                    rosterStudents.map((s) => {
                      const row = getRowValue(s.id);
                      const status = row.isAbsent ? "Absent" : row.marks ? "Entered" : "Pending";
                      return [
                        s.admissionNumber,
                        s.studentName,
                        row.isAbsent ? "AB" : row.marks,
                        status,
                        row.remarks,
                      ];
                    }),
                  )
                }
                className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 text-center text-[11px] font-bold text-[#0F172A] transition hover:border-[#7A38E5] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
              >
                <Upload className="h-4 w-4 rotate-180 text-rose-600 dark:text-rose-400" />
                <span>Export Marks</span>
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
