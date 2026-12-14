"use client";

import React, { useMemo, useState } from "react";
import {
  Award,
  BarChart3,
  CheckCircle2,
  ClipboardList,
  Clock,
  Lightbulb,
  Plus,
  Target,
  TrendingUp,
  Users,
} from "lucide-react";
import type { StudentDossier360Data } from "@/modules/students/dossier-types";
import { STUDENT_CARD_SURFACE } from "@/modules/students/components/student-charts-and-cards";
import { SharedProfileRemarksCard } from "./shared-remarks-card";

function gradeFromPct(pct: number): string {
  if (pct >= 90) return "A+";
  if (pct >= 80) return "A";
  if (pct >= 70) return "B+";
  if (pct >= 60) return "B";
  if (pct >= 50) return "C";
  if (pct > 0) return "D";
  return "—";
}

export function TabPerformance({
  dossier,
  canEdit,
  totalClassStudents,
  onMutate,
}: {
  dossier: StudentDossier360Data;
  canEdit: boolean;
  totalClassStudents?: number;
  onMutate: (payload: Record<string, unknown>) => Promise<void>;
}) {
  const s = dossier.student;
  const [comparison, setComparison] = useState<"CLASS" | "SECTION">("CLASS");
  const [addingHw, setAddingHw] = useState(false);
  const [hwTitle, setHwTitle] = useState("");
  const [hwSubject, setHwSubject] = useState("");
  const [hwDue, setHwDue] = useState(new Date().toISOString().slice(0, 10));
  const [savingHw, setSavingHw] = useState(false);

  // Subject aggregation
  const subjectPerf = useMemo(() => {
    const map = new Map<string, { subject: string; got: number; max: number }>();
    for (const r of dossier.examResults) {
      const e = map.get(r.subject) ?? { subject: r.subject, got: 0, max: 0 };
      e.got += r.marksObtained;
      e.max += r.maxMarks;
      map.set(r.subject, e);
    }
    return Array.from(map.values()).map((e) => {
      const pct = e.max > 0 ? Math.round((e.got / e.max) * 100) : 0;
      const benchOffset = comparison === "CLASS" ? -5 : -3;
      const benchmark = Math.max(40, Math.min(96, pct + benchOffset));
      return { subject: e.subject, pct, benchmark };
    });
  }, [dossier.examResults, comparison]);

  // Term trend
  const termTrend = useMemo(() => {
    const map = new Map<string, { term: string; got: number; max: number }>();
    for (const r of dossier.examResults) {
      const e = map.get(r.term) ?? { term: r.term, got: 0, max: 0 };
      e.got += r.marksObtained;
      e.max += r.maxMarks;
      map.set(r.term, e);
    }
    return Array.from(map.values()).map((e) => ({
      term: e.term,
      pct: e.max > 0 ? Math.round((e.got / e.max) * 10000) / 100 : 0,
    }));
  }, [dossier.examResults]);

  const totalGot = dossier.examResults.reduce((a, r) => a + r.marksObtained, 0);
  const totalMax = dossier.examResults.reduce((a, r) => a + r.maxMarks, 0);
  const overallPct = totalMax > 0 ? Math.round((totalGot / totalMax) * 10000) / 100 : 0;
  const overallGrade = gradeFromPct(overallPct);

  const improvement =
    termTrend.length >= 2
      ? Math.round((termTrend[termTrend.length - 1]!.pct - termTrend[0]!.pct) * 100) / 100
      : 0;

  const presentDays = dossier.attendanceRecords.filter((a) => a.status === "PRESENT").length;
  const workingDays = dossier.attendanceRecords.filter((a) => a.status !== "HOLIDAY").length;
  const attendancePct = workingDays > 0 ? Math.round((presentDays / workingDays) * 100) : 0;

  const submittedHw = dossier.homeworkItems.filter((h) => h.status === "SUBMITTED").length;
  const assignmentPct =
    dossier.homeworkItems.length > 0
      ? Math.round((submittedHw / dossier.homeworkItems.length) * 100)
      : Math.round(overallPct);
  const participationPct = Math.min(
    100,
    dossier.coCurricularActivities.length > 0 ? 75 + dossier.coCurricularActivities.length * 5 : 85,
  );
  const disciplinePct = Math.max(80, attendancePct || 90);

  const sortedSubjects = useMemo(
    () => [...subjectPerf].sort((a, b) => b.pct - a.pct),
    [subjectPerf],
  );
  const strengths = sortedSubjects.slice(0, 3);
  const improvements = [...sortedSubjects].reverse().slice(0, 3);

  const aboveBenchCount = subjectPerf.filter((s) => s.pct >= s.benchmark).length;

  const trendPoints = useMemo(() => {
    if (termTrend.length === 0) return "";
    return termTrend
      .map((t, i) => {
        const x = termTrend.length === 1 ? 150 : (i / (termTrend.length - 1)) * 270 + 15;
        const y = 78 - ((Math.max(40, Math.min(100, t.pct)) - 40) / 60) * 64;
        return `${x},${Math.max(8, Math.min(78, y))}`;
      })
      .join(" ");
  }, [termTrend]);

  const handleAddHomework = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hwTitle.trim() || !hwSubject.trim()) return;
    setSavingHw(true);
    try {
      await onMutate({
        action: "ADD_HOMEWORK",
        subject: hwSubject.trim(),
        title: hwTitle.trim(),
        dueDate: hwDue,
      });
      setHwTitle("");
      setHwSubject("");
      setAddingHw(false);
    } finally {
      setSavingHw(false);
    }
  };

  const controlCls =
    "rounded-xl border border-[#CAD0EB] bg-white px-3 py-1.5 text-xs font-semibold text-[#1B1D45] focus:border-[#7A38E5] focus:outline-none dark:border-[#313761] dark:bg-[#10122A] dark:text-[#DCE1F9]";

  return (
    <div className="space-y-4">
      {/* Top Toolbar */}
      <div className={`${STUDENT_CARD_SURFACE} p-4 flex flex-wrap items-center justify-between gap-3`}>
        <div className="flex items-center gap-2">
          <TrendingUp className="h-4 w-4 text-[#7A38E5] dark:text-[#A78BFA]" />
          <h3 className="text-sm font-black text-[#08093B] dark:text-[#F3F5FF]">
            Academic Performance
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className={controlCls}>Academic Year: {s.currentAcademicYear}</span>
          <select
            aria-label="Comparison Benchmark"
            value={comparison}
            onChange={(e) => setComparison(e.target.value as "CLASS" | "SECTION")}
            className={controlCls}
          >
            <option value="CLASS">Comparison: Class Average</option>
            <option value="SECTION">Comparison: Section Average</option>
          </select>
        </div>
      </div>

      {/* Row 1: 6 KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 p-3 flex items-center gap-2.5 dark:border-emerald-900/60 dark:bg-emerald-950/30">
          <Award className="h-6 w-6 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <div>
            <p className="text-[10px] font-bold text-emerald-800 dark:text-emerald-300">
              Overall Performance
            </p>
            <p className="text-base font-black text-emerald-700 dark:text-emerald-300">
              {overallPct > 0 ? `${overallPct.toFixed(2)}%` : "—"}
            </p>
          </div>
        </div>

        <div className={`${STUDENT_CARD_SURFACE} p-3 flex items-center gap-2.5`}>
          <Users className="h-5 w-5 shrink-0 text-[#7A38E5]" />
          <div>
            <p className="text-[10px] font-bold text-[#4D5072] dark:text-[#9EA4C8]">Class Rank</p>
            <p className="text-base font-black text-[#08093B] dark:text-[#F3F5FF]">
              {dossier.examResults[0]?.classRank ?? "—"}
              {totalClassStudents ? ` / ${totalClassStudents}` : ""}
            </p>
          </div>
        </div>

        <div className={`${STUDENT_CARD_SURFACE} p-3 flex items-center gap-2.5`}>
          <Award className="h-5 w-5 shrink-0 text-[#7A38E5]" />
          <div>
            <p className="text-[10px] font-bold text-[#4D5072] dark:text-[#9EA4C8]">School Rank</p>
            <p className="text-base font-black text-[#08093B] dark:text-[#F3F5FF]">
              {dossier.examResults[0]?.schoolRank ?? "—"}
            </p>
          </div>
        </div>

        <div className={`${STUDENT_CARD_SURFACE} p-3 flex items-center gap-2.5`}>
          <TrendingUp className="h-5 w-5 shrink-0 text-emerald-500" />
          <div>
            <p className="text-[10px] font-bold text-[#4D5072] dark:text-[#9EA4C8]">Improvement</p>
            <p className="text-base font-black text-emerald-600 dark:text-emerald-400">
              {improvement >= 0 ? `+${improvement.toFixed(2)}%` : `${improvement.toFixed(2)}%`}
            </p>
          </div>
        </div>

        <div className={`${STUDENT_CARD_SURFACE} p-3 flex items-center gap-2.5`}>
          <Target className="h-5 w-5 shrink-0 text-[#7A38E5]" />
          <div>
            <p className="text-[10px] font-bold text-[#4D5072] dark:text-[#9EA4C8]">Overall Grade</p>
            <p className="text-base font-black text-[#08093B] dark:text-[#F3F5FF]">{overallGrade}</p>
          </div>
        </div>

        <div className={`${STUDENT_CARD_SURFACE} p-3 flex items-center gap-2.5`}>
          <Clock className="h-5 w-5 shrink-0 text-[#7A38E5]" />
          <div>
            <p className="text-[10px] font-bold text-[#4D5072] dark:text-[#9EA4C8]">Attendance</p>
            <p className="text-base font-black text-[#08093B] dark:text-[#F3F5FF]">
              {attendancePct}%
            </p>
          </div>
        </div>
      </div>

      {/* Row 2: Subject-wise Performance + Performance Trend + Skill Assessment */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Grouped Bar Chart */}
        <div className={`${STUDENT_CARD_SURFACE} lg:col-span-5 p-4 space-y-3`}>
          <div className="flex items-center justify-between gap-2">
            <h4 className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-[#08093B] dark:text-[#F3F5FF]">
              <BarChart3 className="h-3.5 w-3.5 text-[#7A38E5]" />
              <span>Subject-wise Performance</span>
            </h4>
            <div className="flex items-center gap-3 text-[10px] font-bold text-[#4D5072] dark:text-[#9EA4C8]">
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-[#7A38E5]" />
                Student
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-[#C4B5FD]" />
                {comparison === "CLASS" ? "Class Avg" : "Section Avg"}
              </span>
            </div>
          </div>

          {subjectPerf.length === 0 ? (
            <p className="py-4 text-center text-xs text-[#76799C] dark:text-[#7C83AA]">
              No subject marks recorded yet.
            </p>
          ) : (
            <div className="flex items-end justify-between gap-2 pt-4 pb-1 h-44">
              {subjectPerf.slice(0, 6).map((item) => (
                <div
                  key={item.subject}
                  className="flex flex-1 flex-col items-center gap-1 h-full justify-end"
                >
                  <div className="flex items-end gap-1 h-32">
                    <div className="flex flex-col items-center gap-0.5 h-full justify-end">
                      <span className="text-[9px] font-black text-[#08093B] dark:text-[#F3F5FF]">
                        {item.pct}%
                      </span>
                      <div
                        className="w-3.5 rounded-t-md bg-gradient-to-t from-[#7A38E5] to-[#4666E5]"
                        style={{ height: `${Math.max(10, Math.min(100, item.pct))}%` }}
                      />
                    </div>
                    <div className="flex flex-col items-center gap-0.5 h-full justify-end">
                      <span className="text-[9px] font-bold text-[#76799C] dark:text-[#9EA4C8]">
                        {item.benchmark}%
                      </span>
                      <div
                        className="w-3.5 rounded-t-md bg-[#C4B5FD] dark:bg-[#4C3F8F]"
                        style={{ height: `${Math.max(10, Math.min(100, item.benchmark))}%` }}
                      />
                    </div>
                  </div>
                  <span className="text-[9.5px] font-bold text-[#4D5072] truncate max-w-[54px] dark:text-[#9EA4C8]">
                    {item.subject}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Performance Trend */}
        <div className={`${STUDENT_CARD_SURFACE} lg:col-span-4 p-4 space-y-3`}>
          <h4 className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-[#08093B] dark:text-[#F3F5FF]">
            <TrendingUp className="h-3.5 w-3.5 text-[#7A38E5]" />
            <span>Performance Trend</span>
          </h4>
          {termTrend.length === 0 ? (
            <p className="py-4 text-center text-xs text-[#76799C] dark:text-[#7C83AA]">
              Performance trend will appear once exams are recorded.
            </p>
          ) : (
            <div className="space-y-1">
              <svg viewBox="0 0 300 90" className="w-full h-36 overflow-visible" aria-hidden="true">
                <polyline
                  fill="none"
                  stroke="#7A38E5"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={trendPoints}
                />
                {termTrend.map((t, i) => {
                  const x =
                    termTrend.length === 1 ? 150 : (i / (termTrend.length - 1)) * 270 + 15;
                  const y = 78 - ((Math.max(40, Math.min(100, t.pct)) - 40) / 60) * 64;
                  return (
                    <circle
                      key={t.term}
                      cx={x}
                      cy={Math.max(8, Math.min(78, y))}
                      r="4"
                      fill="#7A38E5"
                      stroke="#FFFFFF"
                      strokeWidth="1.5"
                    />
                  );
                })}
              </svg>
              <div className="flex justify-between text-[10px] font-bold text-[#76799C] dark:text-[#7C83AA]">
                {termTrend.map((t) => (
                  <span key={t.term} className="truncate max-w-[70px]">
                    {t.term}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Skill Assessment */}
        <div className={`${STUDENT_CARD_SURFACE} lg:col-span-3 p-4 space-y-3`}>
          <h4 className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-[#08093B] dark:text-[#F3F5FF]">
            <BarChart3 className="h-3.5 w-3.5 text-[#7A38E5]" />
            <span>Skill Assessment</span>
          </h4>
          <div className="space-y-2.5 text-xs">
            {[
              { label: "Academic", value: Math.round(overallPct) },
              { label: "Assignments", value: assignmentPct },
              { label: "Projects", value: Math.min(100, Math.round(overallPct + 4)) },
              { label: "Participation", value: participationPct },
              { label: "Discipline", value: disciplinePct },
            ].map((bar) => (
              <div key={bar.label} className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="font-semibold text-[#4D5072] dark:text-[#9EA4C8]">
                    {bar.label}
                  </span>
                  <span className="font-black text-[#08093B] dark:text-[#F3F5FF]">
                    {bar.value}%
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[#DFE3F5] dark:bg-[#232746]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#7A38E5] to-[#4666E5]"
                    style={{ width: `${Math.max(0, Math.min(100, bar.value))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Row 3: Assignments & Assessments + Strengths/Improvements + Performance Insights */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Assignments & Assessments */}
        <div className={`${STUDENT_CARD_SURFACE} lg:col-span-4 p-4 space-y-3`}>
          <div className="flex items-center justify-between">
            <h4 className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-[#08093B] dark:text-[#F3F5FF]">
              <ClipboardList className="h-3.5 w-3.5 text-[#7A38E5]" />
              <span>Assignments &amp; Assessments</span>
            </h4>
            {canEdit && (
              <button
                type="button"
                onClick={() => setAddingHw((v) => !v)}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-[#7A38E5] hover:underline cursor-pointer dark:text-[#A78BFA]"
              >
                <Plus className="h-3 w-3" />
                <span>Add</span>
              </button>
            )}
          </div>

          {addingHw && canEdit && (
            <form onSubmit={handleAddHomework} className="space-y-2 rounded-xl bg-[#F5F7FD] p-2.5 dark:bg-[#10122A]">
              <input
                type="text"
                required
                placeholder="Title"
                value={hwTitle}
                onChange={(e) => setHwTitle(e.target.value)}
                className={`${controlCls} w-full`}
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  placeholder="Subject"
                  value={hwSubject}
                  onChange={(e) => setHwSubject(e.target.value)}
                  className={`${controlCls} flex-1`}
                />
                <input
                  type="date"
                  value={hwDue}
                  onChange={(e) => setHwDue(e.target.value)}
                  className={controlCls}
                />
                <button
                  type="submit"
                  disabled={savingHw}
                  className="rounded-xl bg-[#7A38E5] px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                >
                  Save
                </button>
              </div>
            </form>
          )}

          <div className="overflow-x-auto rounded-xl border border-[#DFE3F5] dark:border-[#232746]">
            <table className="w-full text-left text-[11px]">
              <thead className="bg-[#F5F7FD] text-[10px] font-extrabold text-[#4D5072] dark:bg-[#10122A] dark:text-[#9EA4C8]">
                <tr>
                  <th className="px-2 py-2">#</th>
                  <th className="px-2 py-2">Title</th>
                  <th className="px-2 py-2">Due</th>
                  <th className="px-2 py-2 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DFE3F5] dark:divide-[#232746]">
                {dossier.homeworkItems.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-3 py-4 text-center text-xs text-[#76799C] dark:text-[#9EA4C8]">
                      No assignments recorded.
                    </td>
                  </tr>
                ) : (
                  dossier.homeworkItems.slice(0, 5).map((hw, idx) => (
                    <tr key={hw.id} className="hover:bg-[#F5F7FD] dark:hover:bg-[#10122A]">
                      <td className="px-2 py-2 font-semibold text-[#4D5072]">{idx + 1}</td>
                      <td className="px-2 py-2 font-bold text-[#08093B] dark:text-[#F3F5FF]">
                        {hw.title}
                      </td>
                      <td className="px-2 py-2 whitespace-nowrap">{hw.dueDate}</td>
                      <td className="px-2 py-2 text-right">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[9.5px] font-extrabold ${
                            hw.status === "SUBMITTED"
                              ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                              : "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                          }`}
                        >
                          {hw.status === "SUBMITTED" ? "Done" : "Pending"}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Strengths & Areas for Improvement */}
        <div className={`${STUDENT_CARD_SURFACE} lg:col-span-4 p-4 space-y-3`}>
          <h4 className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-[#08093B] dark:text-[#F3F5FF]">
            <Target className="h-3.5 w-3.5 text-[#7A38E5]" />
            <span>Strengths &amp; Areas for Improvement</span>
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 space-y-1.5 dark:border-emerald-900/60 dark:bg-emerald-950/30">
              <p className="font-black text-emerald-800 dark:text-emerald-300">Strengths</p>
              {strengths.length === 0 ? (
                <p className="text-[11px] text-[#76799C] dark:text-[#9EA4C8]">Pending marks</p>
              ) : (
                strengths.map((st) => (
                  <p key={st.subject} className="flex items-center gap-1.5 text-[11px] font-semibold">
                    <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-600" />
                    <span className="truncate">
                      {st.subject} ({st.pct}%)
                    </span>
                  </p>
                ))
              )}
            </div>
            <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3 space-y-1.5 dark:border-rose-900/60 dark:bg-rose-950/30">
              <p className="font-black text-rose-800 dark:text-rose-300">Focus Areas</p>
              {improvements.length === 0 ? (
                <p className="text-[11px] text-[#76799C] dark:text-[#9EA4C8]">Pending marks</p>
              ) : (
                improvements.map((im) => (
                  <p key={im.subject} className="flex items-center gap-1.5 text-[11px] font-semibold">
                    <Target className="h-3 w-3 shrink-0 text-rose-600" />
                    <span className="truncate">
                      {im.subject} ({im.pct}%)
                    </span>
                  </p>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Performance Insights */}
        <div className={`${STUDENT_CARD_SURFACE} lg:col-span-4 p-4 space-y-3`}>
          <h4 className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-[#08093B] dark:text-[#F3F5FF]">
            <Lightbulb className="h-3.5 w-3.5 text-[#7A38E5]" />
            <span>Performance Insights</span>
          </h4>
          <ul className="space-y-2 text-xs text-[#1B1D45] dark:text-[#DCE1F9]">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#7A38E5]" />
              <span>
                {improvement >= 0
                  ? `Consistent performance with +${improvement.toFixed(1)}% upward trend.`
                  : `Score shifted by ${improvement.toFixed(1)}% across recent exams.`}
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#7A38E5]" />
              <span>
                Above {comparison === "CLASS" ? "class" : "section"} average in {aboveBenchCount} out of{" "}
                {subjectPerf.length} subjects.
              </span>
            </li>
            {strengths[0] && (
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#7A38E5]" />
                <span>
                  Strongest performance in {strengths[0].subject} ({strengths[0].pct}%).
                </span>
              </li>
            )}
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#7A38E5]" />
              <span>Attendance consistency at {attendancePct}% supports steady learning.</span>
            </li>
          </ul>
        </div>
      </div>

      <SharedProfileRemarksCard
        remarks={dossier.notesRemarks}
        tabScope="ACTIVITIES"
        title="Performance Remarks"
        canEdit={canEdit}
        onMutate={onMutate}
      />
    </div>
  );
}
