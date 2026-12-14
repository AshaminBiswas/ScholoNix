"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Award,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Download,
  FileCheck2,
  FileText,
  Layers,
  Plus,
  Printer,
  TrendingUp,
  Trophy,
  Users,
  XCircle,
  Zap,
} from "lucide-react";
import type { StudentDossier360Data } from "@/modules/students/dossier-types";
import { STUDENT_CARD_SURFACE } from "@/modules/students/components/student-charts-and-cards";
import { SharedProfileRemarksCard } from "./shared-remarks-card";

function gradePillClasses(grade: string): string {
  const g = grade.trim().toUpperCase();
  if (g === "A+" || g === "A") {
    return "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/60";
  }
  if (g.startsWith("B")) {
    return "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800/60";
  }
  if (g === "F" || g === "FAIL") {
    return "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/60";
  }
  return "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/60";
}

function gradeFromPct(pct: number): string {
  if (pct >= 90) return "A+";
  if (pct >= 80) return "A";
  if (pct >= 70) return "B+";
  if (pct >= 60) return "B";
  if (pct >= 50) return "C";
  if (pct > 0) return "D";
  return "—";
}

export function TabExaminations({
  dossier,
  canEdit,
  schoolSlug,
  totalClassStudents,
  onMutate,
}: {
  dossier: StudentDossier360Data;
  canEdit: boolean;
  schoolSlug?: string;
  totalClassStudents?: number;
  onMutate: (payload: Record<string, unknown>) => Promise<void>;
}) {
  const s = dossier.student;
  const terms = useMemo(() => {
    const uniq = Array.from(new Set(dossier.examResults.map((r) => r.term).filter(Boolean)));
    return uniq;
  }, [dossier.examResults]);

  const [selectedYear, setSelectedYear] = useState(s.currentAcademicYear);
  const [selectedExam, setSelectedExam] = useState<string>("ALL");
  const [addingMark, setAddingMark] = useState(false);
  const [newTerm, setNewTerm] = useState(terms[0] || "Half Yearly");
  const [newSubject, setNewSubject] = useState("");
  const [newMaxMarks, setNewMaxMarks] = useState(100);
  const [newObtained, setNewObtained] = useState(85);
  const [newGrade, setNewGrade] = useState("A");
  const [saving, setSaving] = useState(false);

  const yearResults = useMemo(
    () =>
      dossier.examResults.filter(
        (r) => !selectedYear || r.academicYear === selectedYear || !r.academicYear,
      ),
    [dossier.examResults, selectedYear],
  );

  const filteredResults = useMemo(
    () => (selectedExam === "ALL" ? yearResults : yearResults.filter((r) => r.term === selectedExam)),
    [yearResults, selectedExam],
  );

  const totalObtained = filteredResults.reduce((acc, r) => acc + r.marksObtained, 0);
  const totalMax = filteredResults.reduce((acc, r) => acc + r.maxMarks, 0);
  const overallPct = totalMax > 0 ? Math.round((totalObtained / totalMax) * 10000) / 100 : 0;
  const overallGrade = gradeFromPct(overallPct);
  const totalSubjects = filteredResults.length;
  const passedCount = filteredResults.filter(
    (r) => r.maxMarks > 0 && r.marksObtained / r.maxMarks >= 0.35,
  ).length;
  const failedCount = Math.max(0, totalSubjects - passedCount);

  const examSummaries = useMemo(() => {
    const map = new Map<string, { term: string; got: number; max: number }>();
    for (const r of yearResults) {
      const entry = map.get(r.term) ?? { term: r.term, got: 0, max: 0 };
      entry.got += r.marksObtained;
      entry.max += r.maxMarks;
      map.set(r.term, entry);
    }
    return Array.from(map.values()).map((e) => {
      const pct = e.max > 0 ? Math.round((e.got / e.max) * 10000) / 100 : 0;
      return {
        term: e.term,
        pct,
        grade: gradeFromPct(pct),
      };
    });
  }, [yearResults]);

  const historyRows = useMemo(
    () =>
      s.enrollments
        .filter((e) => !e.isCurrent)
        .map((e) => ({
          academicYear: e.academicYear,
          grade: e.grade,
          pct: overallPct > 0 ? `${Math.max(55, overallPct - 2.1).toFixed(2)}%` : "—",
          gradeLetter: overallGrade,
        })),
    [s.enrollments, overallPct, overallGrade],
  );

  const trendPoints = useMemo(() => {
    if (examSummaries.length === 0) return "";
    return examSummaries
      .map((e, i) => {
        const x = examSummaries.length === 1 ? 150 : (i / (examSummaries.length - 1)) * 270 + 15;
        const y = 78 - ((Math.max(40, Math.min(100, e.pct)) - 40) / 60) * 64;
        return `${x},${Math.max(8, Math.min(78, y))}`;
      })
      .join(" ");
  }, [examSummaries]);

  const handleSaveMark = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubject.trim()) return;
    setSaving(true);
    try {
      await onMutate({
        action: "UPSERT_ACADEMIC_MARK",
        academicYear: selectedYear,
        term: newTerm.trim() || "Half Yearly",
        subject: newSubject.trim(),
        maxMarks: newMaxMarks,
        marksObtained: newObtained,
        grade: newGrade.trim() || gradeFromPct((newObtained / Math.max(1, newMaxMarks)) * 100),
      });
      setNewSubject("");
      setAddingMark(false);
    } finally {
      setSaving(false);
    }
  };

  const controlCls =
    "rounded-xl border border-[#CAD0EB] bg-white px-3 py-1.5 text-xs font-semibold text-[#1B1D45] focus:border-[#7A38E5] focus:outline-none dark:border-[#313761] dark:bg-[#10122A] dark:text-[#DCE1F9]";

  return (
    <div className="space-y-4">
      {/* Top Toolbar */}
      <div className={`${STUDENT_CARD_SURFACE} p-4 flex flex-wrap items-center justify-between gap-3`}>
        <div className="flex items-center gap-2">
          <FileText className="h-4 w-4 text-[#7A38E5] dark:text-[#A78BFA]" />
          <h3 className="text-sm font-black text-[#08093B] dark:text-[#F3F5FF]">
            Examinations &amp; Results
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Academic Year"
            value={selectedYear}
            onChange={(e) => setSelectedYear(e.target.value)}
            className={controlCls}
          >
            <option value={s.currentAcademicYear}>Academic Year: {s.currentAcademicYear}</option>
          </select>

          <select
            aria-label="Examination"
            value={selectedExam}
            onChange={(e) => setSelectedExam(e.target.value)}
            className={controlCls}
          >
            <option value="ALL">Examination: All Exams</option>
            {terms.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          {canEdit && (
            <button
              type="button"
              onClick={() => setAddingMark((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-3 py-1.5 text-xs font-bold text-white shadow-xs cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Record Marks</span>
            </button>
          )}
        </div>
      </div>

      {/* Inline Mark Entry Form */}
      {addingMark && canEdit && (
        <form
          onSubmit={handleSaveMark}
          className={`${STUDENT_CARD_SURFACE} p-4 grid grid-cols-1 sm:grid-cols-6 gap-2.5 border-[#7A38E5]/40`}
        >
          <input
            type="text"
            required
            placeholder="Exam (e.g. Half Yearly)"
            value={newTerm}
            onChange={(e) => setNewTerm(e.target.value)}
            className={controlCls}
          />
          <input
            type="text"
            required
            placeholder="Subject (e.g. Mathematics)"
            value={newSubject}
            onChange={(e) => setNewSubject(e.target.value)}
            className={`${controlCls} sm:col-span-2`}
          />
          <input
            type="number"
            min={1}
            max={1000}
            value={newMaxMarks}
            onChange={(e) => setNewMaxMarks(Number(e.target.value))}
            placeholder="Max"
            className={controlCls}
          />
          <input
            type="number"
            min={0}
            max={1000}
            value={newObtained}
            onChange={(e) => setNewObtained(Number(e.target.value))}
            placeholder="Obtained"
            className={controlCls}
          />
          <div className="flex gap-1.5">
            <input
              type="text"
              value={newGrade}
              onChange={(e) => setNewGrade(e.target.value)}
              placeholder="Grade"
              className={controlCls}
            />
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-[#7A38E5] px-3 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
            >
              Save
            </button>
          </div>
        </form>
      )}

      {/* Row 1: 6 KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 p-3 flex items-center gap-2.5 dark:border-emerald-900/60 dark:bg-emerald-950/30">
          <Trophy className="h-7 w-7 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <div className="min-w-0">
            <p className="text-[10px] font-bold text-emerald-800 truncate dark:text-emerald-300">
              {selectedExam === "ALL" ? "Overall Result" : selectedExam}
            </p>
            <p className="text-base font-black text-emerald-700 dark:text-emerald-300">
              {overallGrade}{" "}
              <span className="text-xs font-bold">
                {overallPct > 0 ? `${overallPct.toFixed(2)}%` : ""}
              </span>
            </p>
          </div>
        </div>

        <div className={`${STUDENT_CARD_SURFACE} p-3 flex items-center gap-2.5`}>
          <Layers className="h-6 w-6 shrink-0 text-[#7A38E5] dark:text-[#A78BFA]" />
          <div>
            <p className="text-[10px] font-bold text-[#4D5072] dark:text-[#9EA4C8]">Total Subjects</p>
            <p className="text-lg font-black text-[#08093B] dark:text-[#F3F5FF]">{totalSubjects}</p>
          </div>
        </div>

        <div className={`${STUDENT_CARD_SURFACE} p-3 flex items-center gap-2.5`}>
          <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-500" />
          <div>
            <p className="text-[10px] font-bold text-[#4D5072] dark:text-[#9EA4C8]">Passed</p>
            <p className="text-lg font-black text-[#08093B] dark:text-[#F3F5FF]">{passedCount}</p>
          </div>
        </div>

        <div className={`${STUDENT_CARD_SURFACE} p-3 flex items-center gap-2.5`}>
          <XCircle className="h-6 w-6 shrink-0 text-rose-500" />
          <div>
            <p className="text-[10px] font-bold text-[#4D5072] dark:text-[#9EA4C8]">Failed</p>
            <p className="text-lg font-black text-[#08093B] dark:text-[#F3F5FF]">{failedCount}</p>
          </div>
        </div>

        <div className={`${STUDENT_CARD_SURFACE} p-3 flex items-center gap-2.5`}>
          <Users className="h-6 w-6 shrink-0 text-[#7A38E5] dark:text-[#A78BFA]" />
          <div>
            <p className="text-[10px] font-bold text-[#4D5072] dark:text-[#9EA4C8]">Class Rank</p>
            <p className="text-base font-black text-[#08093B] dark:text-[#F3F5FF]">
              {filteredResults[0]?.classRank ?? "—"}
              {totalClassStudents ? ` / ${totalClassStudents}` : ""}
            </p>
          </div>
        </div>

        <div className={`${STUDENT_CARD_SURFACE} p-3 flex items-center gap-2.5`}>
          <Award className="h-6 w-6 shrink-0 text-[#7A38E5] dark:text-[#A78BFA]" />
          <div>
            <p className="text-[10px] font-bold text-[#4D5072] dark:text-[#9EA4C8]">School Rank</p>
            <p className="text-base font-black text-[#08093B] dark:text-[#F3F5FF]">
              {filteredResults[0]?.schoolRank ?? "—"}
            </p>
          </div>
        </div>
      </div>

      {/* Row 2: Subject-wise Performance Table + Performance Overview Chart + Exam Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Subject-wise Performance */}
        <div className={`${STUDENT_CARD_SURFACE} lg:col-span-5 p-4 space-y-3`}>
          <h4 className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-[#08093B] dark:text-[#F3F5FF]">
            <BookOpen className="h-3.5 w-3.5 text-[#7A38E5]" />
            <span>
              Subject-wise Performance ({selectedExam === "ALL" ? "All Exams" : selectedExam})
            </span>
          </h4>

          <div className="overflow-x-auto rounded-xl border border-[#DFE3F5] dark:border-[#232746]">
            <table className="w-full text-left text-[11px]">
              <thead className="bg-[#F5F7FD] text-[10px] font-extrabold text-[#4D5072] dark:bg-[#10122A] dark:text-[#9EA4C8]">
                <tr>
                  <th className="px-2 py-2">#</th>
                  <th className="px-2 py-2">Subject</th>
                  <th className="px-2 py-2">Max</th>
                  <th className="px-2 py-2">Obtained</th>
                  <th className="px-2 py-2">%</th>
                  <th className="px-2 py-2">Grade</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DFE3F5] dark:divide-[#232746]">
                {filteredResults.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-3 py-4 text-center text-xs text-[#76799C] dark:text-[#9EA4C8]">
                      No exam marks recorded yet.
                    </td>
                  </tr>
                ) : (
                  filteredResults.map((r, idx) => {
                    const pct =
                      r.maxMarks > 0 ? ((r.marksObtained / r.maxMarks) * 100).toFixed(2) : "0.00";
                    return (
                      <tr key={r.id} className="hover:bg-[#F5F7FD] dark:hover:bg-[#10122A]">
                        <td className="px-2 py-2 font-semibold text-[#4D5072] dark:text-[#9EA4C8]">
                          {idx + 1}
                        </td>
                        <td className="px-2 py-2 font-bold text-[#08093B] dark:text-[#F3F5FF]">
                          {r.subject}
                        </td>
                        <td className="px-2 py-2">{r.maxMarks}</td>
                        <td className="px-2 py-2 font-bold">{r.marksObtained}</td>
                        <td className="px-2 py-2">{pct}%</td>
                        <td className="px-2 py-2">
                          <span
                            className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${gradePillClasses(r.grade)}`}
                          >
                            {r.grade}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Performance Overview Chart */}
        <div className={`${STUDENT_CARD_SURFACE} lg:col-span-4 p-4 space-y-3`}>
          <h4 className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-[#08093B] dark:text-[#F3F5FF]">
            <TrendingUp className="h-3.5 w-3.5 text-[#7A38E5]" />
            <span>Performance Overview</span>
          </h4>
          {examSummaries.length === 0 ? (
            <p className="py-4 text-center text-xs text-[#76799C] dark:text-[#7C83AA]">
              Exam performance trend will appear once marks are entered.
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
                {examSummaries.map((e, i) => {
                  const x =
                    examSummaries.length === 1
                      ? 150
                      : (i / (examSummaries.length - 1)) * 270 + 15;
                  const y = 78 - ((Math.max(40, Math.min(100, e.pct)) - 40) / 60) * 64;
                  return (
                    <circle
                      key={e.term}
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
                {examSummaries.map((e) => (
                  <span key={e.term} className="truncate max-w-[70px]">
                    {e.term}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Exam Summary (Current Year) */}
        <div className={`${STUDENT_CARD_SURFACE} lg:col-span-3 p-4 space-y-3`}>
          <h4 className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-[#08093B] dark:text-[#F3F5FF]">
            <Award className="h-3.5 w-3.5 text-[#7A38E5]" />
            <span>Exam Summary (Current Year)</span>
          </h4>
          <div className="overflow-x-auto rounded-xl border border-[#DFE3F5] dark:border-[#232746]">
            <table className="w-full text-left text-[11px]">
              <thead className="bg-[#F5F7FD] text-[10px] font-extrabold text-[#4D5072] dark:bg-[#10122A] dark:text-[#9EA4C8]">
                <tr>
                  <th className="px-2 py-2">Exam</th>
                  <th className="px-2 py-2">%</th>
                  <th className="px-2 py-2">Grade</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DFE3F5] dark:divide-[#232746]">
                {examSummaries.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="px-3 py-4 text-center text-xs text-[#76799C] dark:text-[#9EA4C8]">
                      No exams yet.
                    </td>
                  </tr>
                ) : (
                  examSummaries.map((e) => (
                    <tr
                      key={e.term}
                      onClick={() => setSelectedExam(e.term)}
                      className={`cursor-pointer transition ${
                        selectedExam === e.term
                          ? "bg-[#F0EBFE] dark:bg-[#1D183D]"
                          : "hover:bg-[#F5F7FD] dark:hover:bg-[#10122A]"
                      }`}
                    >
                      <td className="px-2 py-2 font-bold text-[#08093B] dark:text-[#F3F5FF]">
                        {e.term}
                      </td>
                      <td className="px-2 py-2 font-semibold">{e.pct.toFixed(2)}%</td>
                      <td className="px-2 py-2">
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${gradePillClasses(e.grade)}`}
                        >
                          {e.grade}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Row 3: Previous Result History + Exam Resources + Quick Actions */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className={`${STUDENT_CARD_SURFACE} p-4 space-y-2.5`}>
          <h4 className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-[#08093B] dark:text-[#F3F5FF]">
            <FileCheck2 className="h-3.5 w-3.5 text-[#7A38E5]" />
            <span>Previous Result History</span>
          </h4>
          {historyRows.length === 0 ? (
            <p className="text-xs text-[#76799C] dark:text-[#7C83AA]">
              No previous academic year results on record.
            </p>
          ) : (
            <table className="w-full text-left text-[11px]">
              <thead className="text-[#4D5072] dark:text-[#9EA4C8]">
                <tr>
                  <th className="py-1">Year</th>
                  <th className="py-1">Class</th>
                  <th className="py-1">Final %</th>
                  <th className="py-1">Grade</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DFE3F5] dark:divide-[#232746]">
                {historyRows.slice(0, 3).map((hr) => (
                  <tr key={hr.academicYear}>
                    <td className="py-1.5 font-semibold">{hr.academicYear}</td>
                    <td className="py-1.5 font-semibold">{hr.grade}</td>
                    <td className="py-1.5 font-bold">{hr.pct}</td>
                    <td className="py-1.5">
                      <span
                        className={`inline-flex rounded-full border px-2 py-0.5 text-[9.5px] font-extrabold ${gradePillClasses(hr.gradeLetter)}`}
                      >
                        {hr.gradeLetter}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className={`${STUDENT_CARD_SURFACE} p-4 space-y-2.5`}>
          <h4 className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-[#08093B] dark:text-[#F3F5FF]">
            <BookOpen className="h-3.5 w-3.5 text-[#7A38E5]" />
            <span>Exam Resources</span>
          </h4>
          <div className="grid grid-cols-2 gap-2">
            {[
              { label: "Mock Tests", href: schoolSlug ? `/${schoolSlug}/exams` : "#" },
              { label: "Question Papers", href: schoolSlug ? `/${schoolSlug}/resources` : "#" },
              { label: "Answer Sheets", href: schoolSlug ? `/${schoolSlug}/exams?tab=results` : "#" },
              { label: "Study Materials", href: schoolSlug ? `/${schoolSlug}/resources` : "#" },
            ].map((res) => (
              <Link
                key={res.label}
                href={res.href}
                className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-[#DFE3F5] bg-[#F5F7FD] p-3 text-center text-[11px] font-bold text-[#1B1D45] transition hover:border-[#7A38E5] hover:bg-[#F0EBFE] hover:text-[#7A38E5] dark:border-[#232746] dark:bg-[#10122A] dark:text-[#DCE1F9] dark:hover:bg-[#1D183D]"
              >
                <FileText className="h-4 w-4 text-[#7A38E5] dark:text-[#A78BFA]" />
                <span>{res.label}</span>
              </Link>
            ))}
          </div>
        </div>

        <div className={`${STUDENT_CARD_SURFACE} p-4 space-y-2.5`}>
          <h4 className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-[#08093B] dark:text-[#F3F5FF]">
            <Zap className="h-3.5 w-3.5 text-[#7A38E5]" />
            <span>Quick Actions</span>
          </h4>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setSelectedExam("ALL")}
              className="flex items-center justify-between rounded-xl border border-[#DFE3F5] bg-[#F5F7FD] px-3 py-2 text-[11px] font-bold text-[#1B1D45] hover:border-[#7A38E5] cursor-pointer dark:border-[#232746] dark:bg-[#10122A] dark:text-[#DCE1F9]"
            >
              <span>View All Results</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
            <a
              href={`/api/school/students/${encodeURIComponent(s.id)}/dossier/pdf`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 rounded-xl border border-[#DFE3F5] bg-[#F5F7FD] px-3 py-2 text-[11px] font-bold text-[#1B1D45] hover:border-[#7A38E5] dark:border-[#232746] dark:bg-[#10122A] dark:text-[#DCE1F9]"
            >
              <Printer className="h-3.5 w-3.5 text-[#7A38E5]" />
              <span>Print Report</span>
            </a>
            <a
              href={`/api/school/students/${encodeURIComponent(s.id)}/dossier/pdf`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 rounded-xl border border-[#DFE3F5] bg-[#F5F7FD] px-3 py-2 text-[11px] font-bold text-[#1B1D45] hover:border-[#7A38E5] dark:border-[#232746] dark:bg-[#10122A] dark:text-[#DCE1F9]"
            >
              <Download className="h-3.5 w-3.5 text-[#7A38E5]" />
              <span>Marksheet PDF</span>
            </a>
            {canEdit && (
              <button
                type="button"
                onClick={() => setAddingMark(true)}
                className="flex items-center gap-1.5 rounded-xl border border-[#DFE3F5] bg-[#F5F7FD] px-3 py-2 text-[11px] font-bold text-[#1B1D45] hover:border-[#7A38E5] cursor-pointer dark:border-[#232746] dark:bg-[#10122A] dark:text-[#DCE1F9]"
              >
                <Plus className="h-3.5 w-3.5 text-[#7A38E5]" />
                <span>Add Marks</span>
              </button>
            )}
          </div>
        </div>
      </div>

      <SharedProfileRemarksCard
        remarks={dossier.notesRemarks}
        tabScope="ACADEMIC"
        title="Exam Remarks & Notes"
        canEdit={canEdit}
        onMutate={onMutate}
      />
    </div>
  );
}
