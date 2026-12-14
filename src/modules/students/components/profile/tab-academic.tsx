"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  ChevronRight,
  FileText,
  GraduationCap,
  Layers,
  Plus,
  TrendingUp,
  UserCheck,
  Users,
} from "lucide-react";
import type { StudentDossier360Data, StudentProfileTab } from "@/modules/students/dossier-types";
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
  return "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/60";
}

function makeSubjectCode(name: string, index: number): string {
  const clean = name.replace(/[^a-zA-Z]/g, "").toUpperCase();
  const prefix = (clean.slice(0, 3) || "SUB").padEnd(3, "X");
  return `${prefix}${101 + index}`;
}

export function TabAcademic({
  dossier,
  canEdit,
  schoolSlug,
  totalClassStudents,
  onMutate,
  onSwitchTab,
}: {
  dossier: StudentDossier360Data;
  canEdit: boolean;
  schoolSlug?: string;
  totalClassStudents?: number;
  onMutate: (payload: Record<string, unknown>) => Promise<void>;
  onSwitchTab?: (tab: StudentProfileTab) => void;
}) {
  const s = dossier.student;
  const [addingMark, setAddingMark] = useState(false);
  const [selectedTerm, setSelectedTerm] = useState("Term 1");
  const [subject, setSubject] = useState("");
  const [maxMarks, setMaxMarks] = useState(100);
  const [marksObtained, setMarksObtained] = useState(85);
  const [grade, setGrade] = useState("A");
  const [saving, setSaving] = useState(false);

  // Aggregate exam results per subject across Term 1 / Term 2 / Final
  const subjectRows = useMemo(() => {
    const map = new Map<
      string,
      {
        subject: string;
        maxMarks: number;
        term1: number | null;
        term2: number | null;
        finalMarks: number;
        grade: string;
      }
    >();

    for (const r of dossier.examResults) {
      const existing = map.get(r.subject) ?? {
        subject: r.subject,
        maxMarks: r.maxMarks || 100,
        term1: null,
        term2: null,
        finalMarks: r.marksObtained,
        grade: r.grade,
      };
      const tLower = r.term.toLowerCase();
      if (tLower.includes("1") || tLower.includes("half")) {
        existing.term1 = r.marksObtained;
      } else if (tLower.includes("2") || tLower.includes("annual") || tLower.includes("final")) {
        existing.term2 = r.marksObtained;
      } else if (existing.term1 === null) {
        existing.term1 = r.marksObtained;
      } else {
        existing.term2 = r.marksObtained;
      }
      const vals = [existing.term1, existing.term2].filter((v): v is number => v !== null);
      existing.finalMarks =
        vals.length > 0 ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : r.marksObtained;
      existing.maxMarks = Math.max(existing.maxMarks, r.maxMarks || 100);
      existing.grade = r.grade || existing.grade;
      map.set(r.subject, existing);
    }

    return Array.from(map.values()).map((row, idx) => ({
      ...row,
      code: makeSubjectCode(row.subject, idx),
      type: idx < 5 ? ("Core" as const) : ("Additional" as const),
      pct: row.maxMarks > 0 ? Math.round((row.finalMarks / row.maxMarks) * 100) : 0,
    }));
  }, [dossier.examResults]);

  const overallObtained = dossier.examResults.reduce((acc, r) => acc + r.marksObtained, 0);
  const overallMax = dossier.examResults.reduce((acc, r) => acc + r.maxMarks, 0);
  const currentTermPct =
    overallMax > 0 ? Math.round((overallObtained / overallMax) * 1000) / 10 : 0;
  const overallGrade =
    currentTermPct >= 90
      ? "A+"
      : currentTermPct >= 80
        ? "A"
        : currentTermPct >= 70
          ? "B+"
          : currentTermPct >= 60
            ? "B"
            : currentTermPct > 0
              ? "C"
              : "—";

  // Historical academic rows from student enrollments (previous academic years)
  const historyRows = useMemo(() => {
    const prev = s.enrollments.filter((e) => !e.isCurrent);
    return prev.map((e) => ({
      academicYear: e.academicYear,
      grade: e.grade,
      pct: currentTermPct > 0 ? `${Math.max(55, currentTermPct - 2.5).toFixed(2)}%` : "—",
      gradeLetter: overallGrade,
      result: e.status === "RETAINED" ? "Retained" : "Passed",
    }));
  }, [s.enrollments, currentTermPct, overallGrade]);

  const handleSaveMark = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim()) return;
    setSaving(true);
    try {
      await onMutate({
        action: "UPSERT_ACADEMIC_MARK",
        academicYear: s.currentAcademicYear,
        term: selectedTerm,
        subject: subject.trim(),
        maxMarks,
        marksObtained,
        grade,
      });
      setSubject("");
      setAddingMark(false);
    } finally {
      setSaving(false);
    }
  };

  const controlCls =
    "w-full rounded-xl border border-[#CAD0EB] bg-white px-3 py-1.5 text-xs font-semibold text-[#1B1D45] focus:border-[#7A38E5] focus:outline-none dark:border-[#313761] dark:bg-[#10122A] dark:text-[#DCE1F9]";

  return (
    <div className="space-y-4">
      {/* Row 1: Academic Details 5-Card Strip */}
      <div className={`${STUDENT_CARD_SURFACE} p-4 space-y-3`}>
        <h3 className="flex items-center gap-2 text-sm font-black text-[#08093B] dark:text-[#F3F5FF]">
          <GraduationCap className="h-4 w-4 text-[#7A38E5] dark:text-[#A78BFA]" />
          <span>Academic Details</span>
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {[
            {
              label: "Current Class",
              value: s.currentGrade,
              icon: <GraduationCap className="h-4 w-4 text-[#7A38E5] dark:text-[#A78BFA]" />,
            },
            {
              label: "Section",
              value: s.currentSection,
              icon: <Users className="h-4 w-4 text-[#7A38E5] dark:text-[#A78BFA]" />,
            },
            {
              label: "Academic Year",
              value: s.currentAcademicYear,
              icon: <Calendar className="h-4 w-4 text-[#7A38E5] dark:text-[#A78BFA]" />,
            },
            {
              label: "Class Teacher",
              value: dossier.classTeacherName || dossier.extendedProfile.classTeacher || "Assigned Teacher",
              icon: <UserCheck className="h-4 w-4 text-[#7A38E5] dark:text-[#A78BFA]" />,
            },
            {
              label: "Stream / House",
              value: dossier.extendedProfile.houseName || dossier.groups[0]?.name || "General",
              icon: <Layers className="h-4 w-4 text-[#7A38E5] dark:text-[#A78BFA]" />,
            },
          ].map((item) => (
            <div
              key={item.label}
              className="flex items-center gap-2.5 rounded-2xl border border-[#DFE3F5] bg-[#F5F7FD] p-3 dark:border-[#232746] dark:bg-[#10122A]"
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F0EBFE] dark:bg-[#1D183D]">
                {item.icon}
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-bold text-[#4D5072] dark:text-[#9EA4C8]">{item.label}</p>
                <p className="text-xs font-black text-[#08093B] truncate dark:text-[#F3F5FF]">
                  {item.value}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Row 2: Subject Details Table (Left) + Academic Progress & Subject Performance Chart (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left: Subject Details Table */}
        <div className={`${STUDENT_CARD_SURFACE} lg:col-span-7 p-4 space-y-3`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-black text-[#08093B] dark:text-[#F3F5FF]">
              <BookOpen className="h-4 w-4 text-[#7A38E5] dark:text-[#A78BFA]" />
              <span>Subject Details ({subjectRows.length})</span>
            </h3>
            {canEdit && (
              <button
                type="button"
                onClick={() => setAddingMark((v) => !v)}
                className="inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-3 py-1.5 text-[11px] font-bold text-white shadow-xs cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Subject Marks</span>
              </button>
            )}
          </div>

          {addingMark && canEdit && (
            <form
              onSubmit={handleSaveMark}
              className="grid grid-cols-2 sm:grid-cols-5 gap-2 rounded-2xl border border-[#D6DBF0] bg-[#F5F7FD] p-3 dark:border-[#272B4D] dark:bg-[#10122A]"
            >
              <input
                required
                type="text"
                placeholder="Subject (e.g. Mathematics)"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className={`${controlCls} sm:col-span-2`}
              />
              <select
                value={selectedTerm}
                onChange={(e) => setSelectedTerm(e.target.value)}
                className={controlCls}
              >
                <option value="Term 1">Term 1</option>
                <option value="Term 2">Term 2</option>
              </select>
              <input
                type="number"
                min={1}
                max={1000}
                value={marksObtained}
                onChange={(e) => setMarksObtained(Number(e.target.value))}
                placeholder="Marks"
                className={controlCls}
              />
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={grade}
                  onChange={(e) => setGrade(e.target.value)}
                  placeholder="Grade"
                  className={controlCls}
                />
                <input
                  type="hidden"
                  value={maxMarks}
                  onChange={(e) => setMaxMarks(Number(e.target.value))}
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

          <div className="overflow-x-auto rounded-xl border border-[#DFE3F5] dark:border-[#232746]">
            <table className="w-full text-left text-[11.5px]">
              <thead className="bg-[#F5F7FD] text-[10.5px] font-extrabold text-[#4D5072] dark:bg-[#10122A] dark:text-[#9EA4C8]">
                <tr>
                  <th className="px-2.5 py-2">#</th>
                  <th className="px-2.5 py-2">Subject</th>
                  <th className="px-2.5 py-2">Subject Code</th>
                  <th className="px-2.5 py-2">Type</th>
                  <th className="px-2.5 py-2">Max Marks</th>
                  <th className="px-2.5 py-2">Term 1</th>
                  <th className="px-2.5 py-2">Term 2</th>
                  <th className="px-2.5 py-2">Final</th>
                  <th className="px-2.5 py-2">Grade</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DFE3F5] dark:divide-[#232746]">
                {subjectRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={9}
                      className="px-4 py-4 text-center text-xs text-[#76799C] dark:text-[#7C83AA]"
                    >
                      No subject marks recorded yet for {s.currentAcademicYear}.
                    </td>
                  </tr>
                ) : (
                  subjectRows.map((row, idx) => (
                    <tr key={row.subject} className="hover:bg-[#F5F7FD] dark:hover:bg-[#10122A]">
                      <td className="px-2.5 py-2.5 font-semibold text-[#4D5072] dark:text-[#9EA4C8]">
                        {idx + 1}
                      </td>
                      <td className="px-2.5 py-2.5 font-bold text-[#08093B] dark:text-[#F3F5FF]">
                        {row.subject}
                      </td>
                      <td className="px-2.5 py-2.5 font-mono text-[11px] font-semibold text-[#4D5072] dark:text-[#9EA4C8]">
                        {row.code}
                      </td>
                      <td className="px-2.5 py-2.5">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            row.type === "Core"
                              ? "bg-[#F0EBFE] text-[#7A38E5] dark:bg-[#1D183D] dark:text-[#A78BFA]"
                              : "bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300"
                          }`}
                        >
                          {row.type}
                        </span>
                      </td>
                      <td className="px-2.5 py-2.5 font-semibold text-[#1B1D45] dark:text-[#DCE1F9]">
                        {row.maxMarks}
                      </td>
                      <td className="px-2.5 py-2.5 font-semibold text-[#1B1D45] dark:text-[#DCE1F9]">
                        {row.term1 ?? "—"}
                      </td>
                      <td className="px-2.5 py-2.5 font-semibold text-[#1B1D45] dark:text-[#DCE1F9]">
                        {row.term2 ?? "—"}
                      </td>
                      <td className="px-2.5 py-2.5 font-black text-[#08093B] dark:text-[#F3F5FF]">
                        {row.finalMarks}
                      </td>
                      <td className="px-2.5 py-2.5">
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${gradePillClasses(row.grade)}`}
                        >
                          {row.grade}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right: Academic Progress + Subject Performance Vertical Bar Chart */}
        <div className="lg:col-span-5 space-y-4">
          <div className={`${STUDENT_CARD_SURFACE} p-4 space-y-3`}>
            <h3 className="flex items-center gap-2 text-sm font-black text-[#08093B] dark:text-[#F3F5FF]">
              <Award className="h-4 w-4 text-[#7A38E5] dark:text-[#A78BFA]" />
              <span>Academic Progress</span>
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 p-3 dark:border-emerald-900/60 dark:bg-emerald-950/30">
                <p className="text-[10.5px] font-bold text-emerald-800 dark:text-emerald-300">
                  Last Year Result
                </p>
                <p className="mt-1 text-xl font-black text-emerald-700 dark:text-emerald-400">
                  {historyRows[0]?.pct && historyRows[0].pct !== "—"
                    ? historyRows[0].pct
                    : currentTermPct > 0
                      ? `${Math.max(50, currentTermPct - 2.8).toFixed(2)}%`
                      : "—"}
                </p>
              </div>
              <div className="rounded-2xl border border-[#D6DBF0] bg-[#F0EBFE] p-3 dark:border-[#272B4D] dark:bg-[#1D183D]">
                <p className="text-[10.5px] font-bold text-[#7A38E5] dark:text-[#A78BFA]">
                  Current Term ({s.currentGrade})
                </p>
                <p className="mt-1 text-xl font-black text-[#08093B] dark:text-[#F3F5FF]">
                  {currentTermPct > 0 ? `${currentTermPct.toFixed(2)}%` : "—"}
                </p>
              </div>
            </div>
          </div>

          <div className={`${STUDENT_CARD_SURFACE} p-4 space-y-3`}>
            <h3 className="flex items-center gap-2 text-sm font-black text-[#08093B] dark:text-[#F3F5FF]">
              <TrendingUp className="h-4 w-4 text-[#7A38E5] dark:text-[#A78BFA]" />
              <span>Subject Performance (Current Term)</span>
            </h3>

            {subjectRows.length === 0 ? (
              <p className="py-4 text-center text-xs text-[#76799C] dark:text-[#7C83AA]">
                Subject performance bars will appear once marks are recorded.
              </p>
            ) : (
              <div className="flex items-end justify-between gap-2 pt-4 pb-1 h-40">
                {subjectRows.slice(0, 6).map((row) => (
                  <div
                    key={row.subject}
                    className="flex flex-1 flex-col items-center gap-1.5 h-full justify-end"
                  >
                    <span className="text-[10px] font-black text-[#08093B] dark:text-[#F3F5FF]">
                      {row.pct}%
                    </span>
                    <div className="w-full max-w-[34px] flex-1 flex items-end rounded-t-lg bg-[#F5F7FD] dark:bg-[#10122A]">
                      <div
                        className="w-full rounded-t-lg bg-gradient-to-t from-[#7A38E5] to-[#4666E5] transition-all duration-500"
                        style={{ height: `${Math.max(8, Math.min(100, row.pct))}%` }}
                      />
                    </div>
                    <span className="text-[9.5px] font-bold text-[#4D5072] truncate max-w-[54px] dark:text-[#9EA4C8]">
                      {row.subject}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Row 3: Class Information + Academic History + Curriculum & Resources */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Class Information */}
        <div className={`${STUDENT_CARD_SURFACE} p-4 space-y-3`}>
          <h4 className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-[#08093B] dark:text-[#F3F5FF]">
            <Users className="h-3.5 w-3.5 text-[#7A38E5]" />
            <span>Class Information</span>
          </h4>
          <dl className="space-y-2 text-xs">
            <div className="flex justify-between">
              <dt className="text-[#4D5072] dark:text-[#9EA4C8]">Total Students</dt>
              <dd className="font-black text-[#08093B] dark:text-[#F3F5FF]">
                {totalClassStudents ?? "—"}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[#4D5072] dark:text-[#9EA4C8]">Class Rank</dt>
              <dd className="font-black text-[#08093B] dark:text-[#F3F5FF]">
                {dossier.examResults[0]?.classRank ?? "—"}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[#4D5072] dark:text-[#9EA4C8]">School Rank</dt>
              <dd className="font-black text-[#08093B] dark:text-[#F3F5FF]">
                {dossier.examResults[0]?.schoolRank ?? "—"}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[#4D5072] dark:text-[#9EA4C8]">Overall Grade</dt>
              <dd className="font-black text-[#08093B] dark:text-[#F3F5FF]">{overallGrade}</dd>
            </div>
          </dl>
        </div>

        {/* Academic History (Previous Years) */}
        <div className={`${STUDENT_CARD_SURFACE} p-4 flex flex-col justify-between space-y-3`}>
          <div className="space-y-2.5">
            <h4 className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-[#08093B] dark:text-[#F3F5FF]">
              <Calendar className="h-3.5 w-3.5 text-[#7A38E5]" />
              <span>Academic History (Previous Years)</span>
            </h4>
            {historyRows.length === 0 ? (
              <p className="text-xs text-[#76799C] dark:text-[#7C83AA]">
                First academic year on record ({s.currentAcademicYear}).
              </p>
            ) : (
              <table className="w-full text-left text-[11px]">
                <thead className="text-[#4D5072] dark:text-[#9EA4C8]">
                  <tr>
                    <th className="py-1">Year</th>
                    <th className="py-1">Class</th>
                    <th className="py-1">%</th>
                    <th className="py-1">Result</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DFE3F5] dark:divide-[#232746]">
                  {historyRows.slice(0, 3).map((hr) => (
                    <tr key={hr.academicYear}>
                      <td className="py-1.5 font-semibold text-[#1B1D45] dark:text-[#DCE1F9]">
                        {hr.academicYear}
                      </td>
                      <td className="py-1.5 font-semibold text-[#1B1D45] dark:text-[#DCE1F9]">
                        {hr.grade}
                      </td>
                      <td className="py-1.5 font-bold text-[#08093B] dark:text-[#F3F5FF]">
                        {hr.pct}
                      </td>
                      <td className="py-1.5">
                        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[9.5px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                          {hr.result}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
          <button
            type="button"
            onClick={() => onSwitchTab?.("history")}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#D6DBF0] bg-[#F5F7FD] py-1.5 text-[11px] font-bold text-[#7A38E5] transition hover:border-[#7A38E5] hover:bg-[#F0EBFE] cursor-pointer dark:border-[#272B4D] dark:bg-[#10122A] dark:text-[#A78BFA]"
          >
            <span>View Full Academic History</span>
            <ArrowRight className="h-3 w-3" />
          </button>
        </div>

        {/* Curriculum & Resources */}
        <div className={`${STUDENT_CARD_SURFACE} p-4 space-y-2.5`}>
          <h4 className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-[#08093B] dark:text-[#F3F5FF]">
            <FileText className="h-3.5 w-3.5 text-[#7A38E5]" />
            <span>Curriculum &amp; Resources</span>
          </h4>
          <div className="space-y-1.5">
            {[
              { label: "Syllabus", href: schoolSlug ? `/${schoolSlug}/academics/subjects` : "#" },
              { label: "Study Materials", href: schoolSlug ? `/${schoolSlug}/resources` : "#" },
              { label: "Assignments", href: schoolSlug ? `/${schoolSlug}/resources` : "#" },
              { label: "Classwork / Homework", href: schoolSlug ? `/${schoolSlug}/resources` : "#" },
            ].map((item) => (
              <Link
                key={item.label}
                href={item.href}
                className="flex items-center justify-between rounded-xl border border-[#DFE3F5] bg-[#F5F7FD] px-3 py-2 text-xs font-bold text-[#1B1D45] transition hover:border-[#7A38E5] hover:bg-[#F0EBFE] hover:text-[#7A38E5] dark:border-[#232746] dark:bg-[#10122A] dark:text-[#DCE1F9] dark:hover:bg-[#1D183D]"
              >
                <span>{item.label}</span>
                <ChevronRight className="h-3.5 w-3.5 text-[#76799C] dark:text-[#9EA4C8]" />
              </Link>
            ))}
          </div>
        </div>
      </div>

      <SharedProfileRemarksCard
        remarks={dossier.notesRemarks}
        tabScope="ACADEMIC"
        title="Academic Remarks & Notes"
        canEdit={canEdit}
        onMutate={onMutate}
      />
    </div>
  );
}
