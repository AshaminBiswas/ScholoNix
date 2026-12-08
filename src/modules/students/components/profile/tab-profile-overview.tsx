"use client";

import React from "react";
import {
  Activity,
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  CalendarCheck,
  CreditCard,
  FileText,
  GraduationCap,
  Link2,
  Phone,
  ShieldCheck,
  User,
  Users,
} from "lucide-react";
import type { StudentDossier360Data, StudentProfileTab } from "@/modules/students/dossier-types";
import { STUDENT_CARD_SURFACE } from "@/modules/students/components/student-charts-and-cards";

function formatInr(paise: number): string {
  return `₹${Math.round(paise / 100).toLocaleString("en-IN")}`;
}

function formatDateLabel(raw?: string | null): string {
  if (!raw) return "—";
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function computeAge(dob?: string | null): string | null {
  if (!dob) return null;
  const d = new Date(dob);
  if (Number.isNaN(d.getTime())) return null;
  const diff = Date.now() - d.getTime();
  const age = Math.floor(diff / (365.25 * 24 * 60 * 60 * 1000));
  return age >= 0 && age < 120 ? `${age} Years` : null;
}

function perfBadge(pct: number): { label: string; cls: string } {
  if (pct >= 85) {
    return {
      label: "Excellent",
      cls: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
    };
  }
  if (pct >= 70) {
    return {
      label: "Good",
      cls: "bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300",
    };
  }
  if (pct >= 50) {
    return {
      label: "Average",
      cls: "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300",
    };
  }
  return {
    label: "Needs Focus",
    cls: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  };
}

export function TabProfileOverview({
  dossier,
  onSwitchTab,
}: {
  dossier: StudentDossier360Data;
  canEdit?: boolean;
  onMutate?: (payload: Record<string, unknown>) => Promise<void>;
  onEditStudent?: () => void;
  onSwitchTab?: (tab: StudentProfileTab) => void;
}) {
  const s = dossier.student;
  const ext = dossier.extendedProfile;
  const ageLabel = computeAge(s.dateOfBirth);

  // Attendance summary (from daily/session records)
  const presentDays = dossier.attendanceRecords.filter((a) => a.status === "PRESENT").length;
  const absentDays = dossier.attendanceRecords.filter((a) => a.status === "ABSENT").length;
  const totalWorkingDays = dossier.attendanceRecords.length;
  const attendancePct =
    totalWorkingDays > 0 ? Math.round((presentDays / totalWorkingDays) * 100) : 0;

  // Exam summary
  const subjectCount = new Set(dossier.examResults.map((r) => r.subject)).size;
  const totalObtained = dossier.examResults.reduce((acc, r) => acc + r.marksObtained, 0);
  const totalMax = dossier.examResults.reduce((acc, r) => acc + r.maxMarks, 0);
  const avgExamPct = totalMax > 0 ? Math.round((totalObtained / totalMax) * 1000) / 10 : 0;
  const latestExam = dossier.examResults[0] ?? null;
  const cgpa = avgExamPct > 0 ? (avgExamPct / 9.5).toFixed(2) : "—";
  const badge = perfBadge(avgExamPct);

  // Homework / assignments completion
  const completedHw = dossier.homeworkItems.filter((h) => h.status === "SUBMITTED").length;
  const assignmentPct =
    dossier.homeworkItems.length > 0
      ? Math.round((completedHw / dossier.homeworkItems.length) * 100)
      : avgExamPct > 0
        ? Math.min(100, Math.round(avgExamPct + 4))
        : 0;
  const overallPerfPct = Math.round(
    (avgExamPct * 0.45 + attendancePct * 0.35 + assignmentPct * 0.2) || 0,
  );

  // Parent & Guardian info
  const fatherName =
    ext.father?.name || (s.guardianRelation.toLowerCase() === "father" ? s.guardianName : "—");
  const fatherPhone =
    ext.father?.phone || (s.guardianRelation.toLowerCase() === "father" ? s.guardianPhone : "—");
  const motherName =
    ext.mother?.name || (s.guardianRelation.toLowerCase() === "mother" ? s.guardianName : "—");
  const motherPhone =
    ext.mother?.phone || (s.guardianRelation.toLowerCase() === "mother" ? s.guardianPhone : "—");

  // SVG Donut ring calculations
  const radius = 32;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (attendancePct / 100) * circumference;

  const recentTimeline = dossier.activities.slice(0, 4);

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
      {/* 1. Basic Information */}
      <div className={`${STUDENT_CARD_SURFACE} p-4 space-y-3`}>
        <h4 className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-[#08093B] dark:text-[#F3F5FF]">
          <User className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#A78BFA]" />
          <span>Basic Information</span>
        </h4>
        <dl className="space-y-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <dt className="text-[#4D5072] dark:text-[#9EA4C8]">Date of Birth</dt>
            <dd className="font-bold text-[#08093B] text-right dark:text-[#F3F5FF]">
              {formatDateLabel(s.dateOfBirth)}
              {ageLabel ? ` (${ageLabel})` : ""}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-[#4D5072] dark:text-[#9EA4C8]">Gender</dt>
            <dd className="font-bold text-[#08093B] dark:text-[#F3F5FF]">{s.gender || "—"}</dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-[#4D5072] dark:text-[#9EA4C8]">Blood Group</dt>
            <dd className="font-bold text-[#08093B] dark:text-[#F3F5FF]">{s.bloodGroup || "—"}</dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-[#4D5072] dark:text-[#9EA4C8]">Category</dt>
            <dd className="font-bold text-[#08093B] dark:text-[#F3F5FF]">{ext.category || "General"}</dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-[#4D5072] dark:text-[#9EA4C8]">Nationality</dt>
            <dd className="font-bold text-[#08093B] dark:text-[#F3F5FF]">{s.nationality || "Indian"}</dd>
          </div>
        </dl>
      </div>

      {/* 2. Academic Snapshot */}
      <div className={`${STUDENT_CARD_SURFACE} p-4 space-y-3`}>
        <h4 className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-[#08093B] dark:text-[#F3F5FF]">
          <GraduationCap className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#A78BFA]" />
          <span>Academic Snapshot</span>
        </h4>
        <dl className="space-y-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <dt className="text-[#4D5072] dark:text-[#9EA4C8]">Subjects</dt>
            <dd className="font-bold text-[#08093B] dark:text-[#F3F5FF]">{subjectCount || "—"}</dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-[#4D5072] dark:text-[#9EA4C8]">Current CGPA</dt>
            <dd className="font-bold text-[#08093B] dark:text-[#F3F5FF]">{cgpa}</dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-[#4D5072] dark:text-[#9EA4C8]">Section / House</dt>
            <dd className="font-bold text-[#08093B] dark:text-[#F3F5FF]">
              {s.currentSection}
              {s.houseName ? ` · ${s.houseName}` : ""}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-[#4D5072] dark:text-[#9EA4C8]">Last Result</dt>
            <dd className="font-bold text-[#08093B] dark:text-[#F3F5FF]">
              {avgExamPct > 0 ? `${avgExamPct}%` : "—"}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-[#4D5072] dark:text-[#9EA4C8]">Performance</dt>
            <dd>
              <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${badge.cls}`}>
                {avgExamPct > 0 ? badge.label : "Pending"}
              </span>
            </dd>
          </div>
        </dl>
      </div>

      {/* 3. Attendance Donut Card */}
      <div className={`${STUDENT_CARD_SURFACE} p-4 flex flex-col justify-between space-y-3`}>
        <h4 className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-[#08093B] dark:text-[#F3F5FF]">
          <CalendarCheck className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#A78BFA]" />
          <span>Attendance</span>
        </h4>
        <div className="flex items-center gap-4">
          <div className="relative h-20 w-20 shrink-0">
            <svg className="h-20 w-20 -rotate-90" viewBox="0 0 80 80" aria-hidden="true">
              <circle
                cx="40"
                cy="40"
                r={radius}
                fill="transparent"
                stroke="currentColor"
                strokeWidth="8"
                className="text-[#DFE3F5] dark:text-[#232746]"
              />
              <circle
                cx="40"
                cy="40"
                r={radius}
                fill="transparent"
                stroke="currentColor"
                strokeWidth="8"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                strokeLinecap="round"
                className="text-emerald-500 transition-all duration-500"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-sm font-black text-[#08093B] dark:text-[#F3F5FF]">
                {attendancePct}%
              </span>
              <span className="text-[9px] font-bold text-[#4D5072] dark:text-[#9EA4C8]">Present</span>
            </div>
          </div>
          <div className="flex-1 space-y-1.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-[#4D5072] dark:text-[#9EA4C8]">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                Present Days
              </span>
              <strong className="text-[#08093B] dark:text-[#F3F5FF]">{presentDays}</strong>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-[#4D5072] dark:text-[#9EA4C8]">
                <span className="h-2 w-2 rounded-full bg-rose-500" />
                Absent Days
              </span>
              <strong className="text-[#08093B] dark:text-[#F3F5FF]">{absentDays}</strong>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#4D5072] dark:text-[#9EA4C8]">Total Working</span>
              <strong className="text-[#08093B] dark:text-[#F3F5FF]">{totalWorkingDays}</strong>
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onSwitchTab?.("attendance")}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#D6DBF0] bg-[#F5F7FD] py-1.5 text-[11px] font-bold text-[#7A38E5] transition hover:border-[#7A38E5] hover:bg-[#F0EBFE] cursor-pointer dark:border-[#272B4D] dark:bg-[#10122A] dark:text-[#A78BFA] dark:hover:bg-[#1D183D]"
        >
          <span>View Attendance</span>
          <ArrowRight className="h-3 w-3" />
        </button>
      </div>

      {/* 4. Fees Status */}
      <div className={`${STUDENT_CARD_SURFACE} p-4 flex flex-col justify-between space-y-3`}>
        <h4 className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-[#08093B] dark:text-[#F3F5FF]">
          <CreditCard className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#A78BFA]" />
          <span>Fees Status</span>
        </h4>
        <div className="flex items-center gap-3">
          <div className="rounded-xl border border-rose-200 bg-rose-50/70 px-3 py-2.5 text-center dark:border-rose-900/60 dark:bg-rose-950/30">
            <p className="text-base font-black text-rose-600 dark:text-rose-400">
              {formatInr(dossier.feeSummary.outstandingPaise)}
            </p>
            <p className="text-[10px] font-bold text-rose-700/80 dark:text-rose-300/80">Due Amount</p>
          </div>
          <div className="flex-1 space-y-1.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[#4D5072] dark:text-[#9EA4C8]">Total Fee</span>
              <strong className="text-[#08093B] dark:text-[#F3F5FF]">
                {formatInr(dossier.feeSummary.totalFeePaise)}
              </strong>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#4D5072] dark:text-[#9EA4C8]">Paid Amount</span>
              <strong className="text-emerald-600 dark:text-emerald-400">
                {formatInr(dossier.feeSummary.paidPaise)}
              </strong>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#4D5072] dark:text-[#9EA4C8]">Due Amount</span>
              <strong className="text-rose-600 dark:text-rose-400">
                {formatInr(dossier.feeSummary.outstandingPaise)}
              </strong>
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onSwitchTab?.("fees")}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#D6DBF0] bg-[#F5F7FD] py-1.5 text-[11px] font-bold text-[#7A38E5] transition hover:border-[#7A38E5] hover:bg-[#F0EBFE] cursor-pointer dark:border-[#272B4D] dark:bg-[#10122A] dark:text-[#A78BFA] dark:hover:bg-[#1D183D]"
        >
          <span>View Fee Details</span>
          <ArrowRight className="h-3 w-3" />
        </button>
      </div>

      {/* 5. Examination */}
      <div className={`${STUDENT_CARD_SURFACE} p-4 flex flex-col justify-between space-y-3`}>
        <h4 className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-[#08093B] dark:text-[#F3F5FF]">
          <Award className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#A78BFA]" />
          <span>Examination</span>
        </h4>
        <dl className="space-y-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <dt className="text-[#4D5072] dark:text-[#9EA4C8]">Last Exam</dt>
            <dd className="font-bold text-[#08093B] truncate dark:text-[#F3F5FF]">
              {latestExam ? `${latestExam.term} (${latestExam.subject})` : "No exams published"}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-[#4D5072] dark:text-[#9EA4C8]">Marks</dt>
            <dd className="font-bold text-[#08093B] dark:text-[#F3F5FF]">
              {totalMax > 0 ? `${totalObtained} / ${totalMax}` : "—"}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-[#4D5072] dark:text-[#9EA4C8]">Percentage</dt>
            <dd className="font-bold text-[#08093B] dark:text-[#F3F5FF]">
              {avgExamPct > 0 ? `${avgExamPct}%` : "—"}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-[#4D5072] dark:text-[#9EA4C8]">Grade</dt>
            <dd className="font-bold text-[#08093B] dark:text-[#F3F5FF]">
              {latestExam?.grade || "—"}
            </dd>
          </div>
        </dl>
        <button
          type="button"
          onClick={() => onSwitchTab?.("exams")}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#D6DBF0] bg-[#F5F7FD] py-1.5 text-[11px] font-bold text-[#7A38E5] transition hover:border-[#7A38E5] hover:bg-[#F0EBFE] cursor-pointer dark:border-[#272B4D] dark:bg-[#10122A] dark:text-[#A78BFA] dark:hover:bg-[#1D183D]"
        >
          <span>View All Results</span>
          <ArrowRight className="h-3 w-3" />
        </button>
      </div>

      {/* 6. Class Performance Bars */}
      <div className={`${STUDENT_CARD_SURFACE} p-4 space-y-3`}>
        <h4 className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-[#08093B] dark:text-[#F3F5FF]">
          <BarChart3 className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#A78BFA]" />
          <span>Class Performance</span>
        </h4>
        <div className="space-y-2.5 text-xs">
          {[
            { label: "Academics", value: Math.round(avgExamPct), color: "from-emerald-400 to-emerald-600" },
            { label: "Attendance", value: attendancePct, color: "from-sky-400 to-blue-600" },
            { label: "Assignments", value: assignmentPct, color: "from-indigo-400 to-indigo-600" },
            { label: "Overall", value: overallPerfPct, color: "from-[#7A38E5] to-[#4666E5]" },
          ].map((bar) => (
            <div key={bar.label} className="space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-[#4D5072] dark:text-[#9EA4C8]">{bar.label}</span>
                <span className="font-black text-[#08093B] dark:text-[#F3F5FF]">{bar.value}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[#DFE3F5] dark:bg-[#232746]">
                <div
                  className={`h-full rounded-full bg-gradient-to-r ${bar.color} transition-all duration-500`}
                  style={{ width: `${Math.max(0, Math.min(100, bar.value))}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 7. Parent & Guardian */}
      <div className={`${STUDENT_CARD_SURFACE} p-4 flex flex-col justify-between space-y-3`}>
        <div className="flex items-center justify-between">
          <h4 className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-[#08093B] dark:text-[#F3F5FF]">
            <Users className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#A78BFA]" />
            <span>Parent &amp; Guardian</span>
          </h4>
          {s.userId && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
              <ShieldCheck className="h-3 w-3" />
              <span>Account Linked</span>
            </span>
          )}
        </div>
        <div className="space-y-2.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-[10px] font-bold uppercase text-[#76799C] dark:text-[#7C83AA]">Father</p>
              <p className="font-bold text-[#08093B] dark:text-[#F3F5FF]">{fatherName}</p>
            </div>
            <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-[#4D5072] dark:text-[#9EA4C8]">
              <Phone className="h-3 w-3 text-[#7A38E5]" />
              {fatherPhone}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-[10px] font-bold uppercase text-[#76799C] dark:text-[#7C83AA]">Mother</p>
              <p className="font-bold text-[#08093B] dark:text-[#F3F5FF]">{motherName}</p>
            </div>
            <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-[#4D5072] dark:text-[#9EA4C8]">
              <Phone className="h-3 w-3 text-[#7A38E5]" />
              {motherPhone}
            </span>
          </div>
          {fatherName === "—" && motherName === "—" && (
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-[10px] font-bold uppercase text-[#76799C] dark:text-[#7C83AA]">
                  {s.guardianRelation}
                </p>
                <p className="font-bold text-[#08093B] dark:text-[#F3F5FF]">{s.guardianName}</p>
              </div>
              <span className="font-mono text-[11px] font-semibold text-[#4D5072] dark:text-[#9EA4C8]">
                {s.guardianPhone}
              </span>
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={() => onSwitchTab?.("parent")}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#D6DBF0] bg-[#F5F7FD] py-1.5 text-[11px] font-bold text-[#7A38E5] transition hover:border-[#7A38E5] hover:bg-[#F0EBFE] cursor-pointer dark:border-[#272B4D] dark:bg-[#10122A] dark:text-[#A78BFA] dark:hover:bg-[#1D183D]"
        >
          <span>View Full Details</span>
          <ArrowRight className="h-3 w-3" />
        </button>
      </div>

      {/* 8. Recent Activities */}
      <div className={`${STUDENT_CARD_SURFACE} p-4 space-y-3`}>
        <h4 className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-[#08093B] dark:text-[#F3F5FF]">
          <Activity className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#A78BFA]" />
          <span>Recent Activities</span>
        </h4>
        {recentTimeline.length === 0 ? (
          <p className="text-xs text-[#76799C] dark:text-[#7C83AA]">No recent activities recorded yet.</p>
        ) : (
          <ul className="space-y-2.5 text-xs">
            {recentTimeline.map((act) => (
              <li key={act.id} className="flex items-start justify-between gap-2">
                <span className="flex items-start gap-2 font-medium text-[#1B1D45] dark:text-[#DCE1F9]">
                  <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[#7A38E5]" />
                  <span className="line-clamp-1">{act.summary}</span>
                </span>
                <span className="shrink-0 text-[10px] font-semibold text-[#76799C] dark:text-[#7C83AA]">
                  {formatDateLabel(act.createdAt)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* 9. Quick Links */}
      <div className={`${STUDENT_CARD_SURFACE} p-4 space-y-3`}>
        <h4 className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-[#08093B] dark:text-[#F3F5FF]">
          <Link2 className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#A78BFA]" />
          <span>Quick Links</span>
        </h4>
        <div className="grid grid-cols-2 gap-2">
          {[
            { label: "Subject List", tab: "academic" as StudentProfileTab, icon: <BookOpen className="h-3.5 w-3.5" /> },
            { label: "Previous Results", tab: "exams" as StudentProfileTab, icon: <Award className="h-3.5 w-3.5" /> },
            { label: "Fee Ledger", tab: "fees" as StudentProfileTab, icon: <CreditCard className="h-3.5 w-3.5" /> },
            { label: "Performance", tab: "performance" as StudentProfileTab, icon: <BarChart3 className="h-3.5 w-3.5" /> },
            { label: "Documents", tab: "documents" as StudentProfileTab, icon: <FileText className="h-3.5 w-3.5" /> },
            { label: "All Records", tab: "history" as StudentProfileTab, icon: <Activity className="h-3.5 w-3.5" /> },
          ].map((ql) => (
            <button
              key={ql.label}
              type="button"
              onClick={() => onSwitchTab?.(ql.tab)}
              className="flex items-center gap-1.5 rounded-xl border border-[#D6DBF0] bg-[#F5F7FD] px-2.5 py-2 text-[11px] font-bold text-[#1B1D45] transition hover:border-[#7A38E5] hover:bg-[#F0EBFE] hover:text-[#7A38E5] cursor-pointer dark:border-[#272B4D] dark:bg-[#10122A] dark:text-[#DCE1F9] dark:hover:bg-[#1D183D]"
            >
              <span className="text-[#7A38E5] dark:text-[#A78BFA]">{ql.icon}</span>
              <span className="truncate">{ql.label}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
