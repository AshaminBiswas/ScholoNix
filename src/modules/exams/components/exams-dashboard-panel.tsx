"use client";

import React, { useMemo } from "react";
import {
  ArrowRight,
  Award,
  BarChart3,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  ClipboardEdit,
  Clock,
  Eye,
  FileText,
  Megaphone,
  Palette,
  PlayCircle,
  PlusCircle,
  SlidersHorizontal,
  TrendingUp,
  Users,
  Zap,
} from "lucide-react";
import type {
  CalculatedStudentExamResult,
  ExamRecord,
  ExamType,
  ExamsWorkspaceSnapshot,
} from "@/modules/exams/types";

export type ExamsWorkspaceTab =
  | "dashboard"
  | "manage"
  | "timetable"
  | "marks"
  | "grading"
  | "results"
  | "report-cards"
  | "themes"
  | "history"
  | "settings";

interface ExamsDashboardPanelProps {
  workspace: ExamsWorkspaceSnapshot;
  canManageStructure: boolean;
  canWriteMarks: boolean;
  onNavigateTab: (tab: ExamsWorkspaceTab, options?: { examId?: string; openCreate?: boolean }) => void;
}

const CARD_SURFACE =
  "rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 shadow-2xs dark:border-[#1E293B] dark:bg-[#0F172A]";

function formatDateRange(start: string, end: string): string {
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

function getExamTypeMeta(type?: ExamType): { label: string; cls: string } {
  switch (type) {
    case "UNIT_TEST":
      return {
        label: "Unit Test",
        cls: "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800/70",
      };
    case "FINAL_EXAM":
      return {
        label: "Final Exam",
        cls: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/70",
      };
    case "PRACTICAL":
      return {
        label: "Practical",
        cls: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70",
      };
    default:
      return {
        label: "Term Exam",
        cls: "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-800/70",
      };
  }
}

export function ExamsDashboardPanel({
  workspace,
  canManageStructure,
  canWriteMarks,
  onNavigateTab,
}: ExamsDashboardPanelProps) {
  const todayIso = new Date().toISOString().slice(0, 10);

  const kpis = useMemo(() => {
    let ongoing = 0;
    let upcoming = 0;
    let completed = 0;

    for (const ex of workspace.exams) {
      if (ex.status === "PUBLISHED" || ex.endDate < todayIso) {
        completed += 1;
      } else if (ex.startDate <= todayIso && ex.endDate >= todayIso) {
        ongoing += 1;
      } else {
        upcoming += 1;
      }
    }

    return {
      totalExams: workspace.exams.length,
      ongoing,
      upcoming,
      completed,
      totalStudents: workspace.students.length,
    };
  }, [workspace.exams, workspace.students.length, todayIso]);

  const upcomingExams = useMemo(
    () =>
      workspace.exams
        .filter((ex) => ex.status !== "PUBLISHED" && ex.endDate >= todayIso)
        .sort((a, b) => a.startDate.localeCompare(b.startDate))
        .slice(0, 4),
    [workspace.exams, todayIso],
  );

  // Pick latest exam that has calculated results (preferring PUBLISHED)
  const latestResultExam: ExamRecord | null = useMemo(() => {
    const published = workspace.exams.find(
      (ex) => ex.status === "PUBLISHED" && (workspace.calculatedResultsByExam[ex.id]?.length ?? 0) > 0,
    );
    if (published) return published;
    const withResults = workspace.exams.find(
      (ex) => (workspace.calculatedResultsByExam[ex.id]?.length ?? 0) > 0,
    );
    return withResults ?? workspace.exams[0] ?? null;
  }, [workspace.exams, workspace.calculatedResultsByExam]);

  const latestResults: CalculatedStudentExamResult[] = useMemo(() => {
    if (!latestResultExam) return [];
    return workspace.calculatedResultsByExam[latestResultExam.id] ?? [];
  }, [latestResultExam, workspace.calculatedResultsByExam]);

  const overviewStats = useMemo(() => {
    const evaluated = latestResults.filter((r) => r.overallStatus !== "INCOMPLETE");
    const passed = evaluated.filter((r) => r.overallStatus === "PASS").length;
    const failed = evaluated.filter((r) => r.overallStatus === "FAIL").length;
    const total = evaluated.length;
    const passRate = total > 0 ? Math.round((passed / total) * 1000) / 10 : 0;

    let highestObtained = 0;
    let highestMax = 0;
    let sumObtained = 0;
    for (const r of evaluated) {
      sumObtained += r.totalObtainedMarks;
      if (r.totalObtainedMarks > highestObtained) {
        highestObtained = r.totalObtainedMarks;
        highestMax = r.totalMaxMarks;
      }
    }
    const avgMarks = total > 0 ? Math.round((sumObtained / total) * 10) / 10 : 0;
    const subjectsCount = latestResultExam
      ? new Set(
          workspace.papers
            .filter((p) => p.examId === latestResultExam.id)
            .map((p) => p.subjectName),
        ).size
      : 0;

    return { passed, failed, total, passRate, highestObtained, highestMax, avgMarks, subjectsCount };
  }, [latestResults, latestResultExam, workspace.papers]);

  const gradeBuckets = useMemo(() => {
    const defs = [
      { label: "A+ (90–100)", color: "#16A34A", match: (pct: number) => pct >= 90 },
      { label: "A (80–89)", color: "#84CC16", match: (pct: number) => pct >= 80 && pct < 90 },
      { label: "B+ (70–79)", color: "#FACC15", match: (pct: number) => pct >= 70 && pct < 80 },
      { label: "B (60–69)", color: "#F97316", match: (pct: number) => pct >= 60 && pct < 70 },
      { label: "C (50–59)", color: "#3B82F6", match: (pct: number) => pct >= 50 && pct < 60 },
      { label: "Below 50", color: "#EF4444", match: (pct: number) => pct < 50 },
    ];
    const total = latestResults.length;
    return defs.map((d) => {
      const count = latestResults.filter((r) => d.match(r.percentage)).length;
      const pct = total > 0 ? Math.round((count / total) * 1000) / 10 : 0;
      return { ...d, count, pct };
    });
  }, [latestResults]);

  const classWiseSummary = useMemo(() => {
    const byClass = new Map<string, { students: number; passed: number }>();
    for (const r of latestResults) {
      const cur = byClass.get(r.className) ?? { students: 0, passed: 0 };
      cur.students += 1;
      if (r.overallStatus === "PASS") cur.passed += 1;
      byClass.set(r.className, cur);
    }
    if (byClass.size === 0) {
      return workspace.classes.slice(0, 5).map((c) => {
        const count = workspace.students.filter((s) => s.className === c.className).length;
        return { className: c.className, students: count, passed: 0, passPct: 0 };
      });
    }
    return Array.from(byClass.entries())
      .slice(0, 6)
      .map(([className, stats]) => ({
        className,
        students: stats.students,
        passed: stats.passed,
        passPct: stats.students > 0 ? Math.round((stats.passed / stats.students) * 1000) / 10 : 0,
      }));
  }, [latestResults, workspace.classes, workspace.students]);

  const trendPoints = useMemo(() => {
    const ordered = [...workspace.exams].sort((a, b) => a.startDate.localeCompare(b.startDate)).slice(-5);
    return ordered.map((ex) => {
      const results = workspace.calculatedResultsByExam[ex.id] ?? [];
      const evals = results.filter((r) => r.overallStatus !== "INCOMPLETE");
      const avgPct =
        evals.length > 0
          ? Math.round((evals.reduce((acc, r) => acc + r.percentage, 0) / evals.length) * 10) / 10
          : 0;
      return {
        id: ex.id,
        label: ex.title.length > 14 ? `${ex.title.slice(0, 12)}…` : ex.title,
        pct: avgPct,
      };
    });
  }, [workspace.exams, workspace.calculatedResultsByExam]);

  const circumference = 2 * Math.PI * 44;
  const passDash = (overviewStats.passRate / 100) * circumference;

  let gradeOffset = 0;

  return (
    <div className="space-y-4">
      {/* Guided 4-Step Exam Workflow */}
      <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 dark:border-[#1E293B] dark:bg-[#0F172A]">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#475569] dark:text-[#94A3B8]">
            Examination Workflow
          </h2>
          <span className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
            Click any step to jump directly
          </span>
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              step: "Step 1",
              title: "Create Exam",
              desc: "Define title, term & class scope",
              tab: "manage" as const,
              icon: PlusCircle,
            },
            {
              step: "Step 2",
              title: "Schedule Timetable",
              desc: "Assign dates, rooms & max marks",
              tab: "timetable" as const,
              icon: CalendarClock,
            },
            {
              step: "Step 3",
              title: "Enter Marks",
              desc: "Record or import student scores",
              tab: "marks" as const,
              icon: ClipboardEdit,
            },
            {
              step: "Step 4",
              title: "Publish & Report Cards",
              desc: "Review ranks & generate PDFs",
              tab: "results" as const,
              icon: Megaphone,
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.step}
                type="button"
                onClick={() => onNavigateTab(item.tab, { openCreate: item.tab === "manage" })}
                className="group flex items-start gap-3 rounded-xl border border-[#E2E8F0] bg-[#F1F5F9]/70 p-3 text-left transition-colors hover:border-[#5B46C6]/40 hover:bg-white cursor-pointer dark:border-[#1E293B] dark:bg-[#0B1222] dark:hover:border-[#818CF8]/40 dark:hover:bg-[#141A33]"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#5B46C6]/10 text-[#5B46C6] dark:bg-[#5B46C6]/25 dark:text-[#C4B5FD]">
                  <Icon className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
                    {item.step}
                  </p>
                  <p className="text-xs font-bold text-[#1E293B] group-hover:text-[#5B46C6] dark:text-[#F8FAFC] dark:group-hover:text-[#C4B5FD]">
                    {item.title}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#64748B] truncate dark:text-[#94A3B8]">
                    {item.desc}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 5 KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        <div className={CARD_SURFACE}>
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-100/70 text-[#5B46C6] dark:bg-violet-950/60 dark:text-violet-300">
              <CalendarDays className="h-5 w-5" />
            </span>
            <div>
              <p className="text-2xl font-extrabold text-[#1E293B] dark:text-[#F8FAFC]">
                {kpis.totalExams}
              </p>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                Total Exams
              </p>
            </div>
          </div>
        </div>

        <div className={CARD_SURFACE}>
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100/70 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
              <PlayCircle className="h-5 w-5" />
            </span>
            <div>
              <p className="text-2xl font-extrabold text-[#1E293B] dark:text-[#F8FAFC]">
                {kpis.ongoing}
              </p>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                Ongoing Exams
              </p>
            </div>
          </div>
        </div>

        <div className={CARD_SURFACE}>
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-100/70 text-orange-700 dark:bg-orange-950/60 dark:text-orange-300">
              <Clock className="h-5 w-5" />
            </span>
            <div>
              <p className="text-2xl font-extrabold text-[#1E293B] dark:text-[#F8FAFC]">
                {kpis.upcoming}
              </p>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                Upcoming Exam
              </p>
            </div>
          </div>
        </div>

        <div className={CARD_SURFACE}>
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100/70 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
              <CheckCircle2 className="h-5 w-5" />
            </span>
            <div>
              <p className="text-2xl font-extrabold text-[#1E293B] dark:text-[#F8FAFC]">
                {kpis.completed}
              </p>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                Completed Exam
              </p>
            </div>
          </div>
        </div>

        <div className={CARD_SURFACE}>
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-100/70 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
              <Users className="h-5 w-5" />
            </span>
            <div>
              <p className="text-2xl font-extrabold text-[#1E293B] dark:text-[#F8FAFC]">
                {kpis.totalStudents.toLocaleString()}
              </p>
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                Total Students
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Row 1: Result Overview + Upcoming Schedule + Quick Actions */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Result Overview (Latest Exam) */}
        <section className={`${CARD_SURFACE} lg:col-span-4`}>
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
            <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Result Overview <span className="font-semibold text-[#64748B] dark:text-[#94A3B8]">(Latest Exam)</span>
            </h2>
          </div>
          <p className="mt-0.5 text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
            {latestResultExam ? `${latestResultExam.title} – ${latestResultExam.classScope === "ALL" ? "All Classes" : latestResultExam.classScope}` : "No examination created yet"}
          </p>

          <div className="mt-4 flex items-center gap-4">
            <div className="relative h-28 w-28 shrink-0">
              <svg viewBox="0 0 110 110" className="h-full w-full -rotate-90">
                <circle
                  cx="55"
                  cy="55"
                  r="44"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="12"
                  className="text-rose-100 dark:text-rose-950/60"
                />
                {overviewStats.total > 0 && (
                  <circle
                    cx="55"
                    cy="55"
                    r="44"
                    fill="none"
                    stroke="#16A34A"
                    strokeWidth="12"
                    strokeDasharray={`${passDash} ${circumference}`}
                    strokeLinecap="round"
                  />
                )}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {overviewStats.passRate}%
                </span>
                <span className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  Pass Rate
                </span>
              </div>
            </div>

            <div className="flex-1 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 font-semibold text-[#334155] dark:text-[#CBD5E1]">
                  <span className="h-2.5 w-2.5 rounded-sm bg-emerald-600" />
                  Passed
                </span>
                <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {overviewStats.passed} ({overviewStats.passRate}%)
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 font-semibold text-[#334155] dark:text-[#CBD5E1]">
                  <span className="h-2.5 w-2.5 rounded-sm bg-rose-500" />
                  Failed
                </span>
                <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {overviewStats.failed} (
                  {overviewStats.total > 0
                    ? Math.round((overviewStats.failed / overviewStats.total) * 1000) / 10
                    : 0}
                  %)
                </span>
              </div>
              <div className="mt-2 space-y-1 border-t border-slate-100 pt-2 text-[11px] dark:border-[#1E293B]">
                <div className="flex justify-between">
                  <span className="text-[#64748B] dark:text-[#94A3B8]">Highest Marks</span>
                  <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    {overviewStats.highestMax > 0
                      ? `${overviewStats.highestObtained} / ${overviewStats.highestMax}`
                      : "—"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#64748B] dark:text-[#94A3B8]">Class Average</span>
                  <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    {overviewStats.total > 0 ? overviewStats.avgMarks : "—"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#64748B] dark:text-[#94A3B8]">Subjects</span>
                  <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    {overviewStats.subjectsCount}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Exam Schedule (Upcoming) */}
        <section className={`${CARD_SURFACE} lg:col-span-4`}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CalendarClock className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
              <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Exam Schedule <span className="font-semibold text-[#64748B] dark:text-[#94A3B8]">(Upcoming)</span>
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab("timetable")}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-[#7A38E5] hover:underline dark:text-[#29D8F5]"
            >
              View Timetable <ArrowRight className="h-3 w-3" />
            </button>
          </div>

          <div className="mt-3.5 space-y-2.5">
            {upcomingExams.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-[#64748B] dark:border-[#1E293B] dark:text-[#94A3B8]">
                No upcoming exams scheduled. Create an exam or set a timetable to get started.
              </div>
            ) : (
              upcomingExams.map((ex) => (
                <div
                  key={ex.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2.5 dark:border-[#1E293B] dark:bg-[#0B1222]"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      {ex.title}
                    </p>
                    <p className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                      {ex.classScope === "ALL" ? "All Classes" : ex.classScope} &middot;{" "}
                      {formatDateRange(ex.startDate, ex.endDate)}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-indigo-50 px-2.5 py-0.5 text-[10px] font-bold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                    Upcoming
                  </span>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Quick Actions */}
        <section className={`${CARD_SURFACE} lg:col-span-4`}>
          <div className="flex items-center gap-2">
            <Zap className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
            <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Quick Actions
            </h2>
          </div>

          <div className="mt-3.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <button
              type="button"
              disabled={!canManageStructure}
              onClick={() => onNavigateTab("manage", { openCreate: true })}
              className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-center text-[11px] font-bold text-[#0F172A] transition hover:border-[#7A38E5] hover:bg-violet-50/50 disabled:opacity-50 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC] dark:hover:border-[#29D8F5]"
            >
              <PlusCircle className="h-5 w-5 text-[#7A38E5] dark:text-[#29D8F5]" />
              <span>Create Exam</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab("timetable")}
              className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-center text-[11px] font-bold text-[#0F172A] transition hover:border-[#7A38E5] hover:bg-violet-50/50 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC] dark:hover:border-[#29D8F5]"
            >
              <CalendarClock className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
              <span>Timetable</span>
            </button>

            <button
              type="button"
              disabled={!canWriteMarks}
              onClick={() => onNavigateTab("marks")}
              className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-center text-[11px] font-bold text-[#0F172A] transition hover:border-[#7A38E5] hover:bg-violet-50/50 disabled:opacity-50 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC] dark:hover:border-[#29D8F5]"
            >
              <ClipboardEdit className="h-5 w-5 text-sky-600 dark:text-sky-400" />
              <span>Enter Marks</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab("results")}
              className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-center text-[11px] font-bold text-[#0F172A] transition hover:border-[#7A38E5] hover:bg-violet-50/50 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC] dark:hover:border-[#29D8F5]"
            >
              <Megaphone className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
              <span>Publish Result</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab("report-cards")}
              className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-center text-[11px] font-bold text-[#0F172A] transition hover:border-[#7A38E5] hover:bg-violet-50/50 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC] dark:hover:border-[#29D8F5]"
            >
              <FileText className="h-5 w-5 text-amber-600 dark:text-amber-400" />
              <span>Report Cards</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab("themes")}
              className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-[#7A38E5]/40 bg-violet-50/70 p-3 text-center text-[11px] font-extrabold text-[#5B21B6] transition hover:border-[#7A38E5] hover:bg-violet-100/70 dark:border-[#29D8F5]/40 dark:bg-violet-950/40 dark:text-[#C4B5FD] dark:hover:border-[#29D8F5]"
            >
              <Palette className="h-5 w-5 text-[#7A38E5] dark:text-[#29D8F5]" />
              <span>Result Themes (12)</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab("grading")}
              className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-center text-[11px] font-bold text-[#0F172A] transition hover:border-[#7A38E5] hover:bg-violet-50/50 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC] dark:hover:border-[#29D8F5]"
            >
              <SlidersHorizontal className="h-5 w-5 text-violet-600 dark:text-violet-400" />
              <span>Grading Scale</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab("history")}
              className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-center text-[11px] font-bold text-[#0F172A] transition hover:border-[#7A38E5] hover:bg-violet-50/50 dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#F8FAFC] dark:hover:border-[#29D8F5]"
            >
              <BarChart3 className="h-5 w-5 text-cyan-600 dark:text-cyan-400" />
              <span>Result History</span>
            </button>
          </div>
        </section>
      </div>

      {/* Row 2: Performance Trend + Grade Distribution + Class-wise Summary */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Exam Performance Trend */}
        <section className={`${CARD_SURFACE} lg:col-span-4`}>
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
            <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Exam Performance Trend
            </h2>
          </div>

          {trendPoints.length === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-[#64748B] dark:border-[#1E293B] dark:text-[#94A3B8]">
              Performance trend appears once exams and marks are recorded.
            </div>
          ) : (
            <div className="mt-4">
              <svg viewBox="0 0 320 140" className="h-36 w-full overflow-visible">
                <defs>
                  <linearGradient id="examTrendFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#7A38E5" stopOpacity="0.28" />
                    <stop offset="100%" stopColor="#7A38E5" stopOpacity="0.02" />
                  </linearGradient>
                </defs>
                {[25, 55, 85, 115].map((y) => (
                  <line
                    key={y}
                    x1="15"
                    y1={y}
                    x2="305"
                    y2={y}
                    stroke="currentColor"
                    strokeDasharray="3 3"
                    className="text-slate-200 dark:text-[#1E293B]"
                  />
                ))}
                {(() => {
                  const pts = trendPoints.map((pt, idx) => {
                    const x =
                      trendPoints.length === 1
                        ? 160
                        : 25 + (idx / (trendPoints.length - 1)) * 270;
                    const y = 115 - (Math.min(100, Math.max(0, pt.pct)) / 100) * 90;
                    return { ...pt, x, y };
                  });
                  const linePath = pts.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");
                  const areaPath = `${linePath} L ${pts[pts.length - 1]!.x} 115 L ${pts[0]!.x} 115 Z`;
                  return (
                    <>
                      {pts.length > 1 && <path d={areaPath} fill="url(#examTrendFill)" />}
                      {pts.length > 1 && (
                        <path
                          d={linePath}
                          fill="none"
                          stroke="#7A38E5"
                          strokeWidth="2.5"
                          strokeLinecap="round"
                        />
                      )}
                      {pts.map((p) => (
                        <g key={p.id}>
                          <circle cx={p.x} cy={p.y} r="4.5" fill="#7A38E5" stroke="#fff" strokeWidth="1.5" />
                          <text
                            x={p.x}
                            y={p.y - 10}
                            textAnchor="middle"
                            className="fill-[#475569] text-[10px] font-bold dark:fill-[#CBD5E1]"
                          >
                            {p.pct}%
                          </text>
                          <text
                            x={p.x}
                            y="133"
                            textAnchor="middle"
                            className="fill-[#64748B] text-[9px] font-semibold dark:fill-[#94A3B8]"
                          >
                            {p.label}
                          </text>
                        </g>
                      ))}
                    </>
                  );
                })()}
              </svg>
            </div>
          )}
        </section>

        {/* Grade Distribution (Latest Exam) */}
        <section className={`${CARD_SURFACE} lg:col-span-4`}>
          <div className="flex items-center gap-2">
            <Award className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
            <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Grade Distribution <span className="font-semibold text-[#64748B] dark:text-[#94A3B8]">(Latest Exam)</span>
            </h2>
          </div>

          <div className="mt-4 flex items-center gap-4">
            <div className="relative h-28 w-28 shrink-0">
              <svg viewBox="0 0 110 110" className="h-full w-full -rotate-90">
                <circle
                  cx="55"
                  cy="55"
                  r="44"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="12"
                  className="text-slate-100 dark:text-[#1E293B]"
                />
                {latestResults.length > 0 &&
                  gradeBuckets.map((b) => {
                    const dash = (b.pct / 100) * circumference;
                    const curOffset = gradeOffset;
                    gradeOffset += dash;
                    if (dash <= 0) return null;
                    return (
                      <circle
                        key={b.label}
                        cx="55"
                        cy="55"
                        r="44"
                        fill="none"
                        stroke={b.color}
                        strokeWidth="12"
                        strokeDasharray={`${dash} ${circumference}`}
                        strokeDashoffset={-curOffset}
                      />
                    );
                  })}
              </svg>
              <div className="absolute inset-0 flex items-center justify-center">
                <Award className="h-6 w-6 text-[#7A38E5] dark:text-[#29D8F5]" />
              </div>
            </div>

            <div className="flex-1 space-y-1.5 text-[11px]">
              {gradeBuckets.map((b) => (
                <div key={b.label} className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 font-semibold text-[#334155] dark:text-[#CBD5E1]">
                    <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: b.color }} />
                    {b.label}
                  </span>
                  <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">{b.pct}%</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Class-wise Result Summary */}
        <section className={`${CARD_SURFACE} lg:col-span-4`}>
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
            <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Class-wise Result Summary
            </h2>
          </div>

          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] font-bold text-[#64748B] dark:border-[#1E293B] dark:text-[#94A3B8]">
                  <th className="py-2 pr-2">Class</th>
                  <th className="py-2 pr-2 text-right">Students</th>
                  <th className="py-2 pr-2 text-right">Pass</th>
                  <th className="py-2 text-right">Pass %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#1E293B]">
                {classWiseSummary.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-4 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
                      No classes or student results yet.
                    </td>
                  </tr>
                ) : (
                  classWiseSummary.map((row) => (
                    <tr key={row.className}>
                      <td className="py-2 pr-2 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        {row.className}
                      </td>
                      <td className="py-2 pr-2 text-right font-semibold text-[#475569] dark:text-[#CBD5E1]">
                        {row.students}
                      </td>
                      <td className="py-2 pr-2 text-right font-semibold text-[#475569] dark:text-[#CBD5E1]">
                        {row.passed}
                      </td>
                      <td className="py-2 text-right">
                        <span className="inline-flex rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                          {row.passPct}%
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Bottom Card: Recent Exams */}
      <section className={CARD_SURFACE}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
            <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Recent Exams
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab("manage")}
            className="inline-flex items-center gap-1 text-[11px] font-bold text-[#7A38E5] hover:underline dark:text-[#29D8F5]"
          >
            View All Exams <ArrowRight className="h-3 w-3" />
          </button>
        </div>

        <div className="mt-3.5 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-[11px] font-bold text-[#64748B] dark:border-[#1E293B] dark:text-[#94A3B8]">
                <th className="py-2.5 pr-3">#</th>
                <th className="py-2.5 pr-3">Exam Name</th>
                <th className="py-2.5 pr-3">Exam Type</th>
                <th className="py-2.5 pr-3">Classes</th>
                <th className="py-2.5 pr-3">Exam Period</th>
                <th className="py-2.5 pr-3">Status</th>
                <th className="py-2.5 pr-3">Result</th>
                <th className="py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#1E293B]">
              {workspace.exams.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-4 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
                    No examinations found. Click &ldquo;Create Exam&rdquo; in Quick Actions to schedule your first exam.
                  </td>
                </tr>
              ) : (
                workspace.exams.slice(0, 6).map((ex, idx) => {
                  const typeMeta = getExamTypeMeta(ex.examType);
                  const isPublished = ex.status === "PUBLISHED";
                  const statusLabel = isPublished
                    ? "Completed"
                    : ex.status === "SCHEDULED"
                      ? "Scheduled"
                      : "Draft";
                  return (
                    <tr key={ex.id} className="hover:bg-slate-50/60 dark:hover:bg-[#0B1222]/70">
                      <td className="py-2.5 pr-3 font-semibold text-[#64748B] dark:text-[#94A3B8]">
                        {idx + 1}
                      </td>
                      <td className="py-2.5 pr-3 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        {ex.title}
                      </td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${typeMeta.cls}`}
                        >
                          {typeMeta.label}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 font-semibold text-[#475569] dark:text-[#CBD5E1]">
                        {ex.classScope === "ALL" ? "All Classes" : ex.classScope}
                      </td>
                      <td className="py-2.5 pr-3 font-semibold text-[#475569] dark:text-[#CBD5E1]">
                        {formatDateRange(ex.startDate, ex.endDate)}
                      </td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                            isPublished
                              ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                              : "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
                          }`}
                        >
                          {statusLabel}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                            isPublished
                              ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                              : "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                          }`}
                        >
                          {isPublished ? "Published" : "Pending"}
                        </span>
                      </td>
                      <td className="py-2.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            title="View Results"
                            onClick={() => onNavigateTab("results", { examId: ex.id })}
                            className="rounded-lg p-1.5 text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-950/60"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Enter Marks"
                            onClick={() => onNavigateTab("marks", { examId: ex.id })}
                            className="rounded-lg p-1.5 text-sky-600 hover:bg-sky-50 dark:text-sky-400 dark:hover:bg-sky-950/60"
                          >
                            <ClipboardEdit className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Exam Timetable"
                            onClick={() => onNavigateTab("timetable", { examId: ex.id })}
                            className="rounded-lg p-1.5 text-violet-600 hover:bg-violet-50 dark:text-violet-400 dark:hover:bg-violet-950/60"
                          >
                            <BarChart3 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
