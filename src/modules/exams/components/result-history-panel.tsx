"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  BarChart3,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  Download,
  Eye,
  FileText,
  Filter,
  History,
  Layers,
  RefreshCw,
  RotateCcw,
  Search,
  UserCheck,
  Users,
  Zap,
} from "lucide-react";
import { buildSchoolRoute } from "@/modules/school/utils/shell-props";
import type {
  ExamRecord,
  ExamType,
  ExamsWorkspaceSnapshot,
} from "@/modules/exams/types";
import type { ExamsWorkspaceTab } from "./exams-dashboard-panel";

interface ResultHistoryPanelProps {
  workspace: ExamsWorkspaceSnapshot;
  selectedStudentId: string;
  onSelectStudentId: (studentId: string) => void;
  onNavigateTab: (tab: ExamsWorkspaceTab, examId?: string) => void;
}

const CARD_SURFACE =
  "rounded-[20px] border border-[#DCE0F4] bg-white p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]";
const INPUT_CLASS =
  "w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] placeholder:text-[#64748B] focus:border-[#7A38E5] focus:outline-none focus:ring-2 focus:ring-[#7A38E5]/20 dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC] dark:placeholder:text-[#7E87B5]";
const LABEL_CLASS =
  "mb-1 block text-[11px] font-bold uppercase tracking-wide text-[#475569] dark:text-[#94A3B8]";

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00Z` : iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function getExamTypeLabel(t?: ExamType): string {
  switch (t) {
    case "UNIT_TEST":
      return "Unit Test";
    case "FINAL_EXAM":
      return "Annual";
    case "PRACTICAL":
      return "Practical";
    default:
      return "Term";
  }
}

export function ResultHistoryPanel({
  workspace,
  selectedStudentId,
  onSelectStudentId,
  onNavigateTab,
}: ResultHistoryPanelProps) {
  const [yearFilter, setYearFilter] = useState("ALL");
  const [classFilter, setClassFilter] = useState(workspace.classes[0]?.className ?? "ALL");
  const [sectionFilter, setSectionFilter] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [showCorrectionLog, setShowCorrectionLog] = useState(false);

  const academicYears = useMemo(() => {
    const set = new Set<string>();
    if (workspace.currentAcademicYear) set.add(workspace.currentAcademicYear);
    for (const ex of workspace.exams) set.add(ex.academicYear);
    return Array.from(set);
  }, [workspace.exams, workspace.currentAcademicYear]);

  const activeClassObj = useMemo(
    () => workspace.classes.find((c) => c.className === classFilter) ?? null,
    [workspace.classes, classFilter],
  );

  const sectionOptions = useMemo(() => {
    const secs = activeClassObj?.sections ?? ["A"];
    return ["ALL", ...secs];
  }, [activeClassObj]);

  const kpis = useMemo(() => {
    const publishedExams = workspace.exams.filter((e) => e.status === "PUBLISHED").length;
    const allResultRows = Object.values(workspace.calculatedResultsByExam).flat();
    const yearsCount = new Set(workspace.exams.map((e) => e.academicYear)).size;
    return {
      totalExams: workspace.exams.length,
      publishedResults: publishedExams,
      totalResultRecords: allResultRows.length,
      reportCardsCount: allResultRows.filter((r) => r.overallStatus !== "INCOMPLETE").length,
      correctionsCount: workspace.recentChanges.length,
      yearsCount: Math.max(1, yearsCount),
    };
  }, [workspace.exams, workspace.calculatedResultsByExam, workspace.recentChanges.length]);

  const historyRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const rows: Array<{
      key: string;
      exam: ExamRecord;
      studentId: string;
      studentName: string;
      admissionNumber: string;
      className: string;
      sectionName: string;
      totalMaxMarks: number;
      percentage: number;
      grade: string;
      overallStatus: string;
    }> = [];

    for (const ex of workspace.exams) {
      if (yearFilter !== "ALL" && ex.academicYear !== yearFilter) continue;
      const results = workspace.calculatedResultsByExam[ex.id] ?? [];
      for (const r of results) {
        if (classFilter !== "ALL" && r.className.toLowerCase() !== classFilter.toLowerCase()) {
          continue;
        }
        if (
          sectionFilter !== "ALL" &&
          r.sectionName.toLowerCase() !== sectionFilter.toLowerCase()
        ) {
          continue;
        }
        if (
          q &&
          !r.studentName.toLowerCase().includes(q) &&
          !r.admissionNumber.toLowerCase().includes(q) &&
          !ex.title.toLowerCase().includes(q)
        ) {
          continue;
        }
        rows.push({
          key: `${ex.id}:${r.studentId}`,
          exam: ex,
          studentId: r.studentId,
          studentName: r.studentName,
          admissionNumber: r.admissionNumber,
          className: r.className,
          sectionName: r.sectionName,
          totalMaxMarks: r.totalMaxMarks,
          percentage: r.percentage,
          grade: r.grade,
          overallStatus: r.overallStatus,
        });
      }
    }
    return rows;
  }, [workspace.exams, workspace.calculatedResultsByExam, yearFilter, classFilter, sectionFilter, searchQuery]);

  const activeStudent = useMemo(
    () =>
      workspace.students.find((s) => s.id === selectedStudentId) ??
      workspace.students[0] ??
      null,
    [workspace.students, selectedStudentId],
  );

  const studentTimeline = useMemo(() => {
    if (!activeStudent) return [];
    const list: Array<{
      exam: ExamRecord;
      percentage: number;
      grade: string;
      overallStatus: string;
    }> = [];
    for (const ex of workspace.exams) {
      const match = (workspace.calculatedResultsByExam[ex.id] ?? []).find(
        (r) => r.studentId === activeStudent.id,
      );
      if (match) {
        list.push({
          exam: ex,
          percentage: match.percentage,
          grade: match.grade,
          overallStatus: match.overallStatus,
        });
      }
    }
    return list;
  }, [activeStudent, workspace.exams, workspace.calculatedResultsByExam]);

  const studentStats = useMemo(() => {
    const count = studentTimeline.length;
    const passed = studentTimeline.filter((t) => t.overallStatus === "PASS").length;
    const failed = studentTimeline.filter((t) => t.overallStatus === "FAIL").length;
    const best = count > 0 ? Math.max(...studentTimeline.map((t) => t.percentage)) : 0;
    const avg =
      count > 0
        ? Math.round(
            (studentTimeline.reduce((acc, t) => acc + t.percentage, 0) / count) * 10,
          ) / 10
        : 0;
    return { count, passed, failed, best, avg };
  }, [studentTimeline]);

  const summaryStats = useMemo(() => {
    const evaluated = historyRows.filter((r) => r.overallStatus !== "INCOMPLETE");
    const passed = evaluated.filter((r) => r.overallStatus === "PASS").length;
    const failed = evaluated.filter((r) => r.overallStatus === "FAIL").length;
    const total = evaluated.length;
    const passPct = total > 0 ? Math.round((passed / total) * 1000) / 10 : 0;
    return { passed, failed, total, passPct };
  }, [historyRows]);

  const yearWiseBars = useMemo(() => {
    const byLabel = new Map<string, { sum: number; count: number }>();
    for (const r of historyRows) {
      const label = `${r.exam.academicYear} (${r.exam.term})`;
      const cur = byLabel.get(label) ?? { sum: 0, count: 0 };
      cur.sum += r.percentage;
      cur.count += 1;
      byLabel.set(label, cur);
    }
    return Array.from(byLabel.entries())
      .slice(0, 4)
      .map(([label, v]) => ({
        label,
        avg: Math.round((v.sum / v.count) * 10) / 10,
      }));
  }, [historyRows]);

  const circumference = 2 * Math.PI * 42;
  const passDash = (summaryStats.passPct / 100) * circumference;
  const latestStudentExam = studentTimeline[0]?.exam ?? workspace.exams[0] ?? null;

  return (
    <div className="space-y-4">
      {/* 6 KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <div className={CARD_SURFACE}>
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50 text-violet-600 dark:bg-violet-950/60 dark:text-violet-300">
              <Layers className="h-5 w-5" />
            </span>
            <div>
              <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{kpis.totalExams}</p>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">Total Exams</p>
            </div>
          </div>
        </div>

        <div className={CARD_SURFACE}>
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300">
              <CheckCircle2 className="h-5 w-5" />
            </span>
            <div>
              <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{kpis.publishedResults}</p>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">Published Results</p>
            </div>
          </div>
        </div>

        <div className={CARD_SURFACE}>
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300">
              <Users className="h-5 w-5" />
            </span>
            <div>
              <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{kpis.totalResultRecords}</p>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">Total Result Records</p>
            </div>
          </div>
        </div>

        <div className={CARD_SURFACE}>
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-50 text-purple-600 dark:bg-purple-950/60 dark:text-purple-300">
              <FileText className="h-5 w-5" />
            </span>
            <div>
              <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{kpis.reportCardsCount}</p>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">Report Cards</p>
            </div>
          </div>
        </div>

        <div className={CARD_SURFACE}>
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300">
              <RefreshCw className="h-5 w-5" />
            </span>
            <div>
              <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{kpis.correctionsCount}</p>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">Corrections</p>
            </div>
          </div>
        </div>

        <div className={CARD_SURFACE}>
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-300">
              <CalendarDays className="h-5 w-5" />
            </span>
            <div>
              <p className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {kpis.yearsCount} {kpis.yearsCount === 1 ? "Year" : "Years"}
              </p>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">Result History</p>
            </div>
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className={`${CARD_SURFACE} flex flex-wrap items-end gap-3`}>
        <div className="w-44">
          <label htmlFor="rh-year" className={LABEL_CLASS}>Academic Year</label>
          <select
            id="rh-year"
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
            className={INPUT_CLASS}
          >
            <option value="ALL">All Academic Years</option>
            {academicYears.map((yr) => (
              <option key={yr} value={yr}>{yr}</option>
            ))}
          </select>
        </div>

        <div className="w-36">
          <label htmlFor="rh-class" className={LABEL_CLASS}>Class</label>
          <select
            id="rh-class"
            value={classFilter}
            onChange={(e) => {
              setClassFilter(e.target.value);
              setSectionFilter("ALL");
            }}
            className={INPUT_CLASS}
          >
            <option value="ALL">All Classes</option>
            {workspace.classes.map((c) => (
              <option key={c.className} value={c.className}>{c.className}</option>
            ))}
          </select>
        </div>

        <div className="w-28">
          <label htmlFor="rh-section" className={LABEL_CLASS}>Section</label>
          <select
            id="rh-section"
            value={sectionFilter}
            onChange={(e) => setSectionFilter(e.target.value)}
            className={INPUT_CLASS}
          >
            {sectionOptions.map((sec) => (
              <option key={sec} value={sec}>{sec === "ALL" ? "All" : sec}</option>
            ))}
          </select>
        </div>

        <div className="min-w-[210px] flex-1">
          <label htmlFor="rh-search" className={LABEL_CLASS}>Student</label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#64748B] dark:text-[#94A3B8]" />
            <input
              id="rh-search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by name or admission no. ..."
              className={`${INPUT_CLASS} pl-10`}
            />
          </div>
        </div>

        <button
          type="button"
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE0F4] bg-white px-3.5 py-2 text-xs font-bold text-[#0F172A] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
        >
          <Filter className="h-3.5 w-3.5 text-[#7A38E5]" />
          <span>Filter</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setYearFilter("ALL");
            setClassFilter("ALL");
            setSectionFilter("ALL");
            setSearchQuery("");
          }}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE0F4] bg-white px-3.5 py-2 text-xs font-bold text-[#475569] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#94A3B8]"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Reset</span>
        </button>
      </div>

      {/* 2-Column Content */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Left 8 cols: Result History Table + Summary */}
        <div className="space-y-4 xl:col-span-8">
          <section className={CARD_SURFACE}>
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
              <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Result History – {classFilter === "ALL" ? "All Classes" : classFilter}
                {sectionFilter !== "ALL" ? ` (Section ${sectionFilter})` : ""}
              </h2>
            </div>

            <div className="mt-3.5 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-[11px] font-bold text-[#64748B] dark:border-[#1E293B] dark:text-[#94A3B8]">
                    <th className="py-2 pr-2">#</th>
                    <th className="py-2 pr-3">Examination</th>
                    <th className="py-2 pr-3">Exam Type</th>
                    <th className="py-2 pr-3">Exam Period</th>
                    <th className="py-2 pr-3 text-right">Total Marks</th>
                    <th className="py-2 pr-3 text-right">Percentage</th>
                    <th className="py-2 pr-3 text-center">Grade</th>
                    <th className="py-2 pr-3">Result</th>
                    <th className="py-2 pr-3">Published On</th>
                    <th className="py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#1E293B]">
                  {historyRows.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="py-4 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
                        No historical result records match the selected filters.
                      </td>
                    </tr>
                  ) : (
                    historyRows.slice(0, 15).map((row, idx) => (
                      <tr
                        key={row.key}
                        onClick={() => onSelectStudentId(row.studentId)}
                        className="cursor-pointer hover:bg-slate-50/60 dark:hover:bg-[#0B1222]/70"
                      >
                        <td className="py-2.5 pr-2 font-semibold text-[#64748B] dark:text-[#94A3B8]">
                          {idx + 1}
                        </td>
                        <td className="py-2.5 pr-3">
                          <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">{row.exam.title}</p>
                          <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                            {row.studentName} ({row.admissionNumber})
                          </p>
                        </td>
                        <td className="py-2.5 pr-3 font-semibold text-[#475569] dark:text-[#CBD5E1]">
                          {getExamTypeLabel(row.exam.examType)}
                        </td>
                        <td className="py-2.5 pr-3 font-semibold text-[#475569] dark:text-[#CBD5E1]">
                          {formatDate(row.exam.startDate)} – {formatDate(row.exam.endDate)}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          {row.totalMaxMarks}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          {row.percentage}%
                        </td>
                        <td className="py-2.5 pr-3 text-center">
                          <span className="inline-flex rounded-full bg-violet-50 px-2.5 py-0.5 text-[10px] font-extrabold text-violet-700 dark:bg-violet-950/60 dark:text-violet-300">
                            {row.grade}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                              row.overallStatus === "PASS"
                                ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                                : "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                            }`}
                          >
                            {row.overallStatus === "PASS" ? "Pass" : row.overallStatus}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3 font-semibold text-[#475569] dark:text-[#CBD5E1]">
                          {formatDate(row.exam.publishedAt)}
                        </td>
                        <td className="py-2.5 text-right" onClick={(e) => e.stopPropagation()}>
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              title="Inspect Student Timeline"
                              onClick={() => onSelectStudentId(row.studentId)}
                              className="rounded-lg p-1.5 text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-950/60"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </button>
                            <a
                              href={`/api/school/exams/report-card/pdf?examId=${encodeURIComponent(row.exam.id)}&studentId=${encodeURIComponent(row.studentId)}${row.exam.status !== "PUBLISHED" ? "&preview=draft" : ""}`}
                              title="Download Report Card PDF"
                              className="rounded-lg p-1.5 text-sky-600 hover:bg-sky-50 dark:text-sky-400 dark:hover:bg-sky-950/60"
                            >
                              <Download className="h-3.5 w-3.5" />
                            </a>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* Result History Summary */}
          <section className={CARD_SURFACE}>
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
              <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Result History Summary
              </h2>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="flex items-center gap-4">
                <div className="relative h-24 w-24 shrink-0">
                  <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
                    <circle
                      cx="50"
                      cy="50"
                      r="42"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="11"
                      className="text-rose-100 dark:text-rose-950/60"
                    />
                    {summaryStats.total > 0 && (
                      <circle
                        cx="50"
                        cy="50"
                        r="42"
                        fill="none"
                        stroke="#16A34A"
                        strokeWidth="11"
                        strokeDasharray={`${passDash} ${circumference}`}
                        strokeLinecap="round"
                      />
                    )}
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      {summaryStats.passPct}%
                    </span>
                    <span className="text-[9px] font-semibold text-[#64748B] dark:text-[#94A3B8]">Overall Pass</span>
                  </div>
                </div>

                <div className="flex-1 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-2 font-semibold text-[#334155] dark:text-[#CBD5E1]">
                      <span className="h-2.5 w-2.5 rounded-sm bg-emerald-600" />
                      Passed Students
                    </span>
                    <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      {summaryStats.passed} ({summaryStats.passPct}%)
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-2 font-semibold text-[#334155] dark:text-[#CBD5E1]">
                      <span className="h-2.5 w-2.5 rounded-sm bg-rose-500" />
                      Failed Students
                    </span>
                    <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      {summaryStats.failed}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-2 font-semibold text-[#334155] dark:text-[#CBD5E1]">
                      <span className="h-2.5 w-2.5 rounded-sm bg-violet-500" />
                      Total Records
                    </span>
                    <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      {summaryStats.total}
                    </span>
                  </div>
                </div>
              </div>

              <div>
                <p className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  Year-wise Performance
                </p>
                {yearWiseBars.length === 0 ? (
                  <p className="mt-4 text-xs text-[#64748B] dark:text-[#94A3B8]">
                    No performance bars available yet.
                  </p>
                ) : (
                  <div className="mt-3 grid grid-cols-4 items-end gap-3 pt-2">
                    {yearWiseBars.map((b) => (
                      <div key={b.label} className="flex flex-col items-center">
                        <span className="text-[10px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          {b.avg}%
                        </span>
                        <div className="mt-1 flex h-20 w-full items-end justify-center rounded-lg bg-slate-100 p-1 dark:bg-[#0B1222]">
                          <div
                            className="w-full rounded-md bg-gradient-to-t from-[#7A38E5] to-[#4666E5]"
                            style={{ height: `${Math.max(10, Math.min(100, b.avg))}%` }}
                          />
                        </div>
                        <span className="mt-1.5 line-clamp-2 text-center text-[9px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                          {b.label}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* Optional Correction Log Drawer */}
          {showCorrectionLog && (
            <section className={CARD_SURFACE}>
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  Marks &amp; Publication Correction Log ({workspace.recentChanges.length})
                </h3>
                <button
                  type="button"
                  onClick={() => setShowCorrectionLog(false)}
                  className="text-xs font-bold text-[#7A38E5] dark:text-[#29D8F5]"
                >
                  Hide
                </button>
              </div>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8] dark:border-[#1E293B]">
                      <th className="py-2 pr-3">When</th>
                      <th className="py-2 pr-3">Student</th>
                      <th className="py-2 pr-3">Subject</th>
                      <th className="py-2 pr-3">Change</th>
                      <th className="py-2">By / Reason</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-[#1E293B]">
                    {workspace.recentChanges.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-4 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
                          No corrections logged yet.
                        </td>
                      </tr>
                    ) : (
                      workspace.recentChanges.map((ch) => (
                        <tr key={ch.id}>
                          <td className="py-2 pr-3 text-[#64748B] dark:text-[#94A3B8]">
                            {new Date(ch.changedAt).toLocaleString()}
                          </td>
                          <td className="py-2 pr-3 font-bold">{ch.studentName}</td>
                          <td className="py-2 pr-3">{ch.subjectName}</td>
                          <td className="py-2 pr-3 font-semibold">
                            {ch.previousAbsent ? "AB" : ch.previousMarks ?? "—"} &rarr;{" "}
                            {ch.nextAbsent ? "AB" : ch.nextMarks ?? "—"}
                          </td>
                          <td className="py-2 text-[#64748B] dark:text-[#94A3B8]">
                            {ch.changedByName} {ch.reason ? `· ${ch.reason}` : ""}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>

        {/* Right 4 cols: Student Result History + Examination Timeline + Quick Actions */}
        <div className="space-y-4 xl:col-span-4">
          <section className={CARD_SURFACE}>
            <div className="flex items-center gap-2">
              <UserCheck className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
              <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Student Result History
              </h2>
            </div>

            {!activeStudent ? (
              <p className="mt-4 text-xs text-[#64748B] dark:text-[#94A3B8]">
                Select a student row to view their historical summary.
              </p>
            ) : (
              <div className="mt-3.5 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-violet-100 text-xs font-extrabold text-[#7A38E5] dark:bg-violet-950/60 dark:text-[#29D8F5]">
                      {activeStudent.studentName.slice(0, 2).toUpperCase()}
                    </span>
                    <div>
                      <p className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                        {activeStudent.studentName}
                      </p>
                      <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                        Adm. No.: {activeStudent.admissionNumber} &middot; {activeStudent.className} - {activeStudent.sectionName}
                      </p>
                    </div>
                  </div>
                  <Link
                    href={buildSchoolRoute(
                      workspace.schoolSlug,
                      `students/profile/${encodeURIComponent(activeStudent.id)}`,
                    )}
                    className="rounded-xl border border-[#DCE0F4] px-2.5 py-1 text-[11px] font-bold text-[#7A38E5] hover:bg-violet-50 dark:border-[#1E293B] dark:text-[#29D8F5]"
                  >
                    View Profile
                  </Link>
                </div>

                <div className="grid grid-cols-5 gap-2 border-t border-slate-100 pt-3 text-center dark:border-[#1E293B]">
                  <div>
                    <p className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{studentStats.count}</p>
                    <p className="text-[10px] font-semibold text-[#64748B]">Exams</p>
                  </div>
                  <div>
                    <p className="text-sm font-extrabold text-emerald-600">{studentStats.passed}</p>
                    <p className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">Passed</p>
                  </div>
                  <div>
                    <p className="text-sm font-extrabold text-rose-600">{studentStats.failed}</p>
                    <p className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">Failed</p>
                  </div>
                  <div>
                    <p className="text-sm font-extrabold text-[#7A38E5] dark:text-[#29D8F5]">{studentStats.best}%</p>
                    <p className="text-[10px] font-semibold text-[#64748B]">Best %</p>
                  </div>
                  <div>
                    <p className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{studentStats.avg}%</p>
                    <p className="text-[10px] font-semibold text-[#64748B]">Average %</p>
                  </div>
                </div>
              </div>
            )}
          </section>

          <section className={CARD_SURFACE}>
            <div className="flex items-center gap-2">
              <CalendarClock className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
              <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Examination Timeline
              </h2>
            </div>

            <div className="mt-3.5 space-y-3">
              {studentTimeline.length === 0 ? (
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                  No examination timeline entries for this student yet.
                </p>
              ) : (
                studentTimeline.slice(0, 5).map((item) => (
                  <div
                    key={item.exam.id}
                    className="flex items-start justify-between gap-2 border-l-2 border-[#7A38E5] pl-3 dark:border-[#29D8F5]"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        {item.exam.title} ({item.exam.academicYear})
                      </p>
                      <p className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                        {formatDate(item.exam.startDate)} – {formatDate(item.exam.endDate)} &middot;{" "}
                        {item.percentage}% &middot; {item.grade}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        item.exam.status === "PUBLISHED"
                          ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                          : "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                      }`}
                    >
                      {item.exam.status === "PUBLISHED" ? "Published" : "Pending"}
                    </span>
                  </div>
                ))
              )}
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
                onClick={() => onNavigateTab("results", latestStudentExam?.id)}
                className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-center text-[11px] font-bold text-[#0F172A] transition hover:border-[#7A38E5] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
              >
                <Eye className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                <span>View Result</span>
              </button>

              {activeStudent && latestStudentExam ? (
                <a
                  href={`/api/school/exams/report-card/pdf?examId=${encodeURIComponent(latestStudentExam.id)}&studentId=${encodeURIComponent(activeStudent.id)}${latestStudentExam.status !== "PUBLISHED" ? "&preview=draft" : ""}`}
                  className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-center text-[11px] font-bold text-[#0F172A] transition hover:border-[#7A38E5] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                >
                  <FileText className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                  <span>Download Report Card</span>
                </a>
              ) : (
                <button
                  type="button"
                  disabled
                  className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-center text-[11px] font-bold text-[#0F172A] opacity-50 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
                >
                  <FileText className="h-4 w-4" />
                  <span>Download Report Card</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => typeof window !== "undefined" && window.print()}
                className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-center text-[11px] font-bold text-[#0F172A] transition hover:border-[#7A38E5] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
              >
                <Download className="h-4 w-4 text-violet-600 dark:text-violet-400" />
                <span>Result History (PDF)</span>
              </button>

              <button
                type="button"
                onClick={() => setShowCorrectionLog((v) => !v)}
                className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-center text-[11px] font-bold text-[#0F172A] transition hover:border-[#7A38E5] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
              >
                <History className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <span>Correction Log</span>
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
