"use client";

import React, { useMemo, useState } from "react";
import {
  Award,
  BarChart3,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Eye,
  FileDown,
  FileText,
  Layers,
  Palette,
  Printer,
  Star,
  Users,
} from "lucide-react";
import type {
  CalculatedStudentExamResult,
  ExamRecord,
  ExamsWorkspaceSnapshot,
} from "@/modules/exams/types";
import { ReportCardThemeStudio } from "./report-card-theme-studio";

interface ReportCardsPanelProps {
  workspace: ExamsWorkspaceSnapshot;
  actorRole?: string;
  selectedExamId: string;
  onSelectExamId: (examId: string) => void;
  selectedStudentId: string;
  onSelectStudentId: (studentId: string) => void;
  onGenerateFeedback: (message: string) => void;
  onWorkspaceRefresh?: () => void;
  onOpenThemeStudio?: () => void;
}

const CARD_SURFACE =
  "rounded-[20px] border border-[#DCE0F4] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]";
const INPUT_CLASS =
  "w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] placeholder:text-[#64748B] focus:border-[#7A38E5] focus:outline-none focus:ring-2 focus:ring-[#7A38E5]/20 dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC] dark:placeholder:text-[#7E87B5]";
const LABEL_CLASS =
  "mb-1 block text-[11px] font-bold uppercase tracking-wide text-[#475569] dark:text-[#94A3B8]";

function buildPdfUrl(exam: ExamRecord, studentId: string, disposition: "attachment" | "inline" = "attachment"): string {
  return `/api/school/exams/report-card/pdf?examId=${encodeURIComponent(exam.id)}&studentId=${encodeURIComponent(studentId)}&disposition=${disposition}${exam.status !== "PUBLISHED" ? "&preview=draft" : ""}`;
}

function buildBulkPdfUrl(
  exam: ExamRecord,
  className: string,
  sectionName: string,
  disposition: "attachment" | "inline" = "attachment",
): string {
  return `/api/school/exams/report-card/bulk?examId=${encodeURIComponent(exam.id)}&className=${encodeURIComponent(className)}&sectionName=${encodeURIComponent(sectionName)}&disposition=${disposition}${exam.status !== "PUBLISHED" ? "&preview=draft" : ""}`;
}

export function ReportCardsPanel({
  workspace,
  actorRole = "",
  selectedExamId,
  onSelectExamId,
  selectedStudentId,
  onSelectStudentId,
  onGenerateFeedback,
  onWorkspaceRefresh,
  onOpenThemeStudio,
}: ReportCardsPanelProps) {
  const firstClass = workspace.classes[0];
  const [subView, setSubView] = useState<"cards" | "themes">("cards");
  const [academicYearFilter, setAcademicYearFilter] = useState(
    workspace.currentAcademicYear || "ALL",
  );
  const [selectedClass, setSelectedClass] = useState(firstClass?.className ?? "Class V");
  const [selectedSection, setSelectedSection] = useState("ALL");
  const [checkedIds, setCheckedIds] = useState<Set<string>>(new Set());
  const [generatedIds, setGeneratedIds] = useState<Set<string>>(new Set());
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [page, setPage] = useState(1);

  const canActivateSchoolTheme = ["PLATFORM_SUPER_ADMIN", "SCHOOL_ADMIN", "PRINCIPAL", "SUPER_ADMIN"].includes(
    actorRole.toUpperCase(),
  );

  // Edit Template quick toggles
  const [showTemplateEditor, setShowTemplateEditor] = useState(false);
  const [tplShowHeader, setTplShowHeader] = useState(true);
  const [tplShowRank, setTplShowRank] = useState(
    workspace.examSettings?.showRankOnReportCard ?? true,
  );
  const [tplShowRemarks, setTplShowRemarks] = useState(true);
  const [tplShowSignatures, setTplShowSignatures] = useState(true);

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

  const classResults: CalculatedStudentExamResult[] = useMemo(() => {
    if (!activeExam) return [];
    const all = workspace.calculatedResultsByExam[activeExam.id] ?? [];
    return all.filter((r) => {
      if (r.className.toLowerCase() !== selectedClass.toLowerCase()) return false;
      if (
        selectedSection !== "ALL" &&
        r.sectionName.toLowerCase() !== selectedSection.toLowerCase()
      ) {
        return false;
      }
      return true;
    });
  }, [activeExam, workspace.calculatedResultsByExam, selectedClass, selectedSection]);

  const kpis = useMemo(() => {
    const total = classResults.length;
    const generatedCount = classResults.filter(
      (r) => r.overallStatus !== "INCOMPLETE" || generatedIds.has(r.studentId),
    ).length;
    const pendingCount = Math.max(0, total - generatedCount);
    const subjectsCount = activeExam
      ? new Set(
          workspace.papers
            .filter(
              (p) =>
                p.examId === activeExam.id &&
                p.className.toLowerCase() === selectedClass.toLowerCase(),
            )
            .map((p) => p.subjectName),
        ).size
      : 0;
    const evaluated = classResults.filter((r) => r.overallStatus !== "INCOMPLETE");
    const passed = evaluated.filter((r) => r.overallStatus === "PASS").length;
    const passPct = evaluated.length > 0 ? Math.round((passed / evaluated.length) * 1000) / 10 : 0;
    const avgPct =
      evaluated.length > 0
        ? Math.round(
            (evaluated.reduce((acc, r) => acc + r.percentage, 0) / evaluated.length) * 10,
          ) / 10
        : 0;

    return { total, generatedCount, pendingCount, subjectsCount, passPct, avgPct };
  }, [classResults, generatedIds, activeExam, workspace.papers, selectedClass]);

  const totalPages = Math.max(1, Math.ceil(classResults.length / rowsPerPage));
  const safePage = Math.min(page, totalPages);
  const paginatedRows = classResults.slice(
    (safePage - 1) * rowsPerPage,
    safePage * rowsPerPage,
  );

  const previewResult = useMemo(
    () =>
      classResults.find((r) => r.studentId === selectedStudentId) ??
      classResults[0] ??
      null,
    [classResults, selectedStudentId],
  );

  const allOnPageChecked =
    paginatedRows.length > 0 && paginatedRows.every((r) => checkedIds.has(r.studentId));

  const toggleSelectAll = () => {
    const next = new Set(checkedIds);
    if (allOnPageChecked) {
      for (const r of paginatedRows) next.delete(r.studentId);
    } else {
      for (const r of paginatedRows) next.add(r.studentId);
    }
    setCheckedIds(next);
  };

  const handleGenerate = (targetIds?: string[]) => {
    const ids = targetIds && targetIds.length > 0 ? targetIds : classResults.map((r) => r.studentId);
    if (ids.length === 0) return;
    setGeneratedIds((prev) => {
      const next = new Set(prev);
      for (const id of ids) next.add(id);
      return next;
    });
    onGenerateFeedback(`Generated report cards for ${ids.length} student(s).`);
  };

  return (
    <div className="space-y-4">
      {/* Mode Switcher: Student Report Cards | Theme Studio (12 Themes) */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-xl border border-[#DCE0F4] bg-white p-1 shadow-2xs dark:border-[#1E293B] dark:bg-[#0F172A]">
          <button
            type="button"
            onClick={() => setSubView("cards")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-extrabold transition ${
              subView === "cards"
                ? "bg-[#7A38E5] text-white shadow-xs"
                : "text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]"
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            <span>Student Report Cards &amp; Bulk Print</span>
          </button>
          <button
            type="button"
            onClick={() => (onOpenThemeStudio ? onOpenThemeStudio() : setSubView("themes"))}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-extrabold transition ${
              subView === "themes"
                ? "bg-[#7A38E5] text-white shadow-xs"
                : "text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]"
            }`}
          >
            <Palette className="h-3.5 w-3.5" />
            <span>Theme Studio (12 Themes)</span>
          </button>
        </div>

        {activeExam?.scheduledPublishAt && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-[11px] font-bold text-indigo-800 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200">
            <Clock className="h-3 w-3" />
            <span>Publish Date: {activeExam.scheduledPublishAt}</span>
          </span>
        )}
      </div>

      {subView === "themes" ? (
        <ReportCardThemeStudio
          schoolName={workspace.schoolName}
          canActivateSchoolTheme={canActivateSchoolTheme}
          previewExam={activeExam}
          previewResult={previewResult}
          onFeedback={(_kind, text) => onGenerateFeedback(text)}
          onActiveThemeChanged={() => onWorkspaceRefresh?.()}
        />
      ) : (
        <>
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
              <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{kpis.generatedCount}</p>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">Report Cards Generated</p>
            </div>
          </div>
        </div>

        <div className={CARD_SURFACE}>
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300">
              <Clock className="h-5 w-5" />
            </span>
            <div>
              <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{kpis.pendingCount}</p>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">Pending Generation</p>
            </div>
          </div>
        </div>

        <div className={CARD_SURFACE}>
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300">
              <Layers className="h-5 w-5" />
            </span>
            <div>
              <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{kpis.subjectsCount}</p>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">Subjects</p>
            </div>
          </div>
        </div>

        <div className={CARD_SURFACE}>
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-50 text-orange-600 dark:bg-orange-950/60 dark:text-orange-300">
              <Star className="h-5 w-5" />
            </span>
            <div>
              <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{kpis.passPct}%</p>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">Pass Percentage</p>
            </div>
          </div>
        </div>

        <div className={CARD_SURFACE}>
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-300">
              <BarChart3 className="h-5 w-5" />
            </span>
            <div>
              <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{kpis.avgPct}%</p>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">Class Average</p>
            </div>
          </div>
        </div>
      </div>

      {/* Filter & Generate Bar */}
      <div className={`${CARD_SURFACE} flex flex-wrap items-end gap-3`}>
        <div className="w-36">
          <label htmlFor="rc-year" className={LABEL_CLASS}>Academic Year</label>
          <select
            id="rc-year"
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
          <label htmlFor="rc-exam" className={LABEL_CLASS}>Examination</label>
          <select
            id="rc-exam"
            value={activeExam?.id ?? ""}
            onChange={(e) => {
              onSelectExamId(e.target.value);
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
          <label htmlFor="rc-class" className={LABEL_CLASS}>Class</label>
          <select
            id="rc-class"
            value={selectedClass}
            onChange={(e) => {
              setSelectedClass(e.target.value);
              setSelectedSection("ALL");
              setPage(1);
            }}
            className={INPUT_CLASS}
          >
            {workspace.classes.map((c) => (
              <option key={c.className} value={c.className}>{c.className}</option>
            ))}
          </select>
        </div>

        <div className="w-32">
          <label htmlFor="rc-section" className={LABEL_CLASS}>Section</label>
          <select
            id="rc-section"
            value={selectedSection}
            onChange={(e) => {
              setSelectedSection(e.target.value);
              setPage(1);
            }}
            className={INPUT_CLASS}
          >
            {sectionOptions.map((sec) => (
              <option key={sec} value={sec}>{sec === "ALL" ? "All" : sec}</option>
            ))}
          </select>
        </div>

        <button
          type="button"
          disabled={classResults.length === 0}
          onClick={() => handleGenerate()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-4 py-2.5 text-xs font-extrabold text-white shadow-xs hover:opacity-95 disabled:opacity-50"
        >
          <FileText className="h-3.5 w-3.5" />
          <span>Generate Report Cards</span>
        </button>
      </div>

      {/* 2-Column Content */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Left 7 cols: Student Report Card Generation Table */}
        <section className={`${CARD_SURFACE} xl:col-span-7`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
              <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Report Card Generation – {activeExam?.title ?? "Select Exam"} ({selectedClass}
                {selectedSection !== "ALL" ? ` - ${selectedSection}` : ""})
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={classResults.length === 0}
                onClick={() => handleGenerate(Array.from(checkedIds))}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5] disabled:opacity-50 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
              >
                <CheckCircle2 className="h-3.5 w-3.5 text-[#7A38E5]" />
                <span>Generate</span>
              </button>

              {activeExam && classResults.length > 0 && (
                <>
                  <a
                    href={buildBulkPdfUrl(activeExam, selectedClass, selectedSection, "attachment")}
                    aria-label="Download Whole Class Bulk PDF"
                    className="inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-3 py-1.5 text-xs font-bold text-white shadow-xs hover:opacity-95"
                  >
                    <FileDown className="h-3.5 w-3.5" />
                    <span>Bulk Class PDF ({classResults.length})</span>
                  </a>
                  <a
                    href={buildBulkPdfUrl(activeExam, selectedClass, selectedSection, "inline")}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Print Whole Class Report Cards"
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                  >
                    <Printer className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                    <span>Print Class</span>
                  </a>
                </>
              )}

              {activeExam && previewResult && (
                <a
                  href={buildPdfUrl(activeExam, previewResult.studentId, "attachment")}
                  aria-label="Download Report Card PDF"
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                >
                  <Download className="h-3.5 w-3.5 text-sky-600" />
                  <span>Single PDF</span>
                </a>
              )}
            </div>
          </div>

          <div className="mt-3.5 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] font-bold text-[#64748B] dark:border-[#1E293B] dark:text-[#94A3B8]">
                  <th className="py-2 pr-2">
                    <input
                      type="checkbox"
                      aria-label="Select all students on page"
                      checked={allOnPageChecked}
                      onChange={toggleSelectAll}
                    />
                  </th>
                  <th className="py-2 pr-2">#</th>
                  <th className="py-2 pr-3">Admission No.</th>
                  <th className="py-2 pr-3">Student Name</th>
                  <th className="py-2 pr-3">Percentage</th>
                  <th className="py-2 pr-3">Grade</th>
                  <th className="py-2 pr-3">Result</th>
                  <th className="py-2 pr-3">Report Card</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#1E293B]">
                {paginatedRows.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-4 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
                      Schedule exam papers and enter marks to generate report cards.
                    </td>
                  </tr>
                ) : (
                  paginatedRows.map((r, idx) => {
                    const rowNum = (safePage - 1) * rowsPerPage + idx + 1;
                    const isGenerated = r.overallStatus !== "INCOMPLETE" || generatedIds.has(r.studentId);
                    const isPreviewed = previewResult?.studentId === r.studentId;
                    return (
                      <tr
                        key={r.studentId}
                        onClick={() => onSelectStudentId(r.studentId)}
                        className={`cursor-pointer transition ${
                          isPreviewed
                            ? "bg-violet-50/50 dark:bg-violet-950/20"
                            : "hover:bg-slate-50/60 dark:hover:bg-[#0B1222]/70"
                        }`}
                      >
                        <td className="py-2.5 pr-2" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            aria-label={`Select ${r.studentName}`}
                            checked={checkedIds.has(r.studentId)}
                            onChange={(e) => {
                              const next = new Set(checkedIds);
                              if (e.target.checked) next.add(r.studentId);
                              else next.delete(r.studentId);
                              setCheckedIds(next);
                            }}
                          />
                        </td>
                        <td className="py-2.5 pr-2 font-semibold text-[#64748B] dark:text-[#94A3B8]">
                          {rowNum}
                        </td>
                        <td className="py-2.5 pr-3 font-mono text-[11px] font-semibold text-[#475569] dark:text-[#CBD5E1]">
                          {r.admissionNumber}
                        </td>
                        <td className="py-2.5 pr-3 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          {r.studentName}
                        </td>
                        <td className="py-2.5 pr-3 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          {r.percentage}%
                        </td>
                        <td className="py-2.5 pr-3">
                          <span className="inline-flex rounded-full bg-violet-50 px-2.5 py-0.5 text-[10px] font-extrabold text-violet-700 dark:bg-violet-950/60 dark:text-violet-300">
                            {r.grade}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                              r.overallStatus === "PASS"
                                ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                                : r.overallStatus === "FAIL"
                                  ? "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                                  : "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                            }`}
                          >
                            {r.overallStatus}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                              isGenerated
                                ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                                : "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                            }`}
                          >
                            {isGenerated ? "Generated" : "Pending"}
                          </span>
                        </td>
                        <td className="py-2.5 text-right" onClick={(e) => e.stopPropagation()}>
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              title="Preview Report Card"
                              onClick={() => onSelectStudentId(r.studentId)}
                              className="rounded-lg p-1.5 text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-950/60"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </button>
                            {activeExam && (
                              <>
                                <a
                                  href={buildPdfUrl(activeExam, r.studentId, "inline")}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title="Print Report Card"
                                  className="rounded-lg p-1.5 text-emerald-600 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/60"
                                >
                                  <Printer className="h-3.5 w-3.5" />
                                </a>
                                <a
                                  href={buildPdfUrl(activeExam, r.studentId, "attachment")}
                                  title="Download Official PDF"
                                  className="rounded-lg p-1.5 text-sky-600 hover:bg-sky-50 dark:text-sky-400 dark:hover:bg-sky-950/60"
                                >
                                  <Download className="h-3.5 w-3.5" />
                                </a>
                              </>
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

          {/* Pagination Footer */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-xs dark:border-[#1E293B]">
            <span className="font-semibold text-[#64748B] dark:text-[#94A3B8]">
              Showing {classResults.length === 0 ? 0 : (safePage - 1) * rowsPerPage + 1} –{" "}
              {Math.min(safePage * rowsPerPage, classResults.length)} of {classResults.length} students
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

        {/* Right 5 cols: Report Card Preview */}
        <section className={`${CARD_SURFACE} xl:col-span-5`}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Eye className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
              <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Report Card Preview
              </h2>
            </div>

            <button
              type="button"
              onClick={() => (onOpenThemeStudio ? onOpenThemeStudio() : setSubView("themes"))}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
            >
              <Palette className="h-3 w-3 text-[#7A38E5]" />
              <span>Customize Theme</span>
            </button>
            <button
              type="button"
              onClick={() => setShowTemplateEditor((v) => !v)}
              className="sr-only"
            >
              Toggle Quick Options
            </button>
          </div>

          {showTemplateEditor && (
            <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl border border-[#DCE0F4] bg-[#F9FAFE] p-3 text-xs dark:border-[#1E293B] dark:bg-[#0B1222]">
              <label className="inline-flex items-center gap-1.5 font-semibold text-[#334155] dark:text-[#CBD5E1]">
                <input
                  type="checkbox"
                  checked={tplShowHeader}
                  onChange={(e) => setTplShowHeader(e.target.checked)}
                />
                <span>School Header</span>
              </label>
              <label className="inline-flex items-center gap-1.5 font-semibold text-[#334155] dark:text-[#CBD5E1]">
                <input
                  type="checkbox"
                  checked={tplShowRank}
                  onChange={(e) => setTplShowRank(e.target.checked)}
                />
                <span>Class Rank</span>
              </label>
              <label className="inline-flex items-center gap-1.5 font-semibold text-[#334155] dark:text-[#CBD5E1]">
                <input
                  type="checkbox"
                  checked={tplShowRemarks}
                  onChange={(e) => setTplShowRemarks(e.target.checked)}
                />
                <span>Remarks</span>
              </label>
              <label className="inline-flex items-center gap-1.5 font-semibold text-[#334155] dark:text-[#CBD5E1]">
                <input
                  type="checkbox"
                  checked={tplShowSignatures}
                  onChange={(e) => setTplShowSignatures(e.target.checked)}
                />
                <span>Signatures</span>
              </label>
            </div>
          )}

          {!activeExam || !previewResult ? (
            <div className="mt-4 rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-[#64748B] dark:border-[#1E293B] dark:text-[#94A3B8]">
              Select a student with marks to preview their report card.
            </div>
          ) : (
            <div className="mt-4 rounded-2xl border border-[#DCE0F4] bg-[#F9FAFE] p-4 dark:border-[#1E293B] dark:bg-[#0B1222]">
              {tplShowHeader && (
                <div className="border-b border-slate-200 pb-3 text-center dark:border-[#1E293B]">
                  <p className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    {workspace.schoolName}
                  </p>
                  <span className="mt-1.5 inline-flex rounded-lg bg-indigo-700 px-3 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white">
                    Report Card
                  </span>
                  <p className="mt-1 text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
                    {activeExam.title} ({activeExam.academicYear})
                  </p>
                </div>
              )}

              <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-[11px]">
                <div className="flex justify-between">
                  <span className="text-[#64748B] dark:text-[#94A3B8]">Student Name</span>
                  <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">{previewResult.studentName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#64748B] dark:text-[#94A3B8]">Exam</span>
                  <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">{activeExam.term}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#64748B] dark:text-[#94A3B8]">Admission No.</span>
                  <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">{previewResult.admissionNumber}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#64748B] dark:text-[#94A3B8]">Academic Year</span>
                  <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">{activeExam.academicYear}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#64748B] dark:text-[#94A3B8]">Class &amp; Sec</span>
                  <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    {previewResult.className} - {previewResult.sectionName}
                  </span>
                </div>
                {tplShowRank && (
                  <div className="flex justify-between">
                    <span className="text-[#64748B] dark:text-[#94A3B8]">Class Rank</span>
                    <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      {previewResult.classRank ? `#${previewResult.classRank}` : "—"}
                    </span>
                  </div>
                )}
              </div>

              <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-[#1E293B] dark:bg-[#0F172A]">
                <table className="w-full text-left text-[11px]">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50/70 font-bold text-[#475569] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#94A3B8]">
                      <th className="px-2.5 py-2">Sl.</th>
                      <th className="px-2.5 py-2">Subject</th>
                      <th className="px-2.5 py-2 text-right">Max</th>
                      <th className="px-2.5 py-2 text-right">Obtained</th>
                      <th className="px-2.5 py-2 text-right">%</th>
                      <th className="px-2.5 py-2 text-center">Grade</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-[#1E293B]">
                    {previewResult.subjects.map((sub, i) => (
                      <tr key={sub.paperId}>
                        <td className="px-2.5 py-1.5 text-[#64748B]">{i + 1}</td>
                        <td className="px-2.5 py-1.5 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          {sub.subjectName}
                        </td>
                        <td className="px-2.5 py-1.5 text-right">{sub.maxMarks}</td>
                        <td className="px-2.5 py-1.5 text-right font-bold">
                          {sub.isAbsent ? "AB" : (sub.marksObtained ?? "—")}
                        </td>
                        <td className="px-2.5 py-1.5 text-right">
                          {sub.percentage !== null ? `${sub.percentage}%` : "—"}
                        </td>
                        <td className="px-2.5 py-1.5 text-center font-extrabold text-[#4666E5] dark:text-[#C4B5FD]">
                          {sub.grade}
                        </td>
                      </tr>
                    ))}
                    <tr className="bg-slate-50/80 font-extrabold text-[#0F172A] dark:bg-[#0B1222] dark:text-[#F8FAFC]">
                      <td className="px-2.5 py-2" colSpan={2}>Total</td>
                      <td className="px-2.5 py-2 text-right">{previewResult.totalMaxMarks}</td>
                      <td className="px-2.5 py-2 text-right">{previewResult.totalObtainedMarks}</td>
                      <td className="px-2.5 py-2 text-right">{previewResult.percentage}%</td>
                      <td className="px-2.5 py-2 text-center">{previewResult.grade}</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div className="mt-3 grid grid-cols-3 gap-2 text-[11px]">
                <div className="rounded-xl border border-slate-200 bg-white p-2.5 text-center dark:border-[#1E293B] dark:bg-[#0F172A]">
                  <p className="text-[10px] font-semibold text-[#64748B]">Result</p>
                  <p className="mt-0.5 font-extrabold text-emerald-700 dark:text-emerald-300">
                    {previewResult.overallStatus}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-2.5 text-center dark:border-[#1E293B] dark:bg-[#0F172A]">
                  <p className="text-[10px] font-semibold text-[#64748B]">Grade</p>
                  <p className="mt-0.5 inline-flex items-center gap-1 font-extrabold text-[#7A38E5] dark:text-[#29D8F5]">
                    <Award className="h-3 w-3" />
                    {previewResult.grade}
                  </p>
                </div>
                {tplShowRemarks && (
                  <div className="rounded-xl border border-slate-200 bg-white p-2.5 dark:border-[#1E293B] dark:bg-[#0F172A]">
                    <p className="text-[10px] font-semibold text-[#64748B]">Remarks</p>
                    <p className="mt-0.5 truncate font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                      {previewResult.overallStatus === "PASS"
                        ? "Good performance. Keep it up!"
                        : "Needs focused improvement."}
                    </p>
                  </div>
                )}
              </div>

              {tplShowSignatures && (
                <div className="mt-4 flex items-center justify-between border-t border-slate-200 pt-3 text-[10px] font-bold text-[#475569] dark:border-[#1E293B] dark:text-[#94A3B8]">
                  <span>Class Teacher</span>
                  <span>Principal</span>
                  <span>Date: {activeExam.endDate}</span>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
        </>
      )}
    </div>
  );
}
