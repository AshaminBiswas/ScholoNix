"use client";

import React from "react";
import Link from "next/link";
import type { Route } from "next";
import {
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  CreditCard,
  GraduationCap,
  Megaphone,
  Sparkles,
  User,
  UserCheck,
} from "lucide-react";
import type { StudentPortalPayload } from "@/modules/school/portals";
import { PortalTimetableWidget } from "./portal-events-timetable-widgets";
import {
  PortalDocumentsAndCertificatesCard,
  PortalExamScheduleCard,
  PortalFeeReceiptsCard,
  PortalLeaderboardSummaryCard,
  PortalLibraryBooksCard,
  PortalNotificationsAndHelpdeskPanel,
  PortalStudyResourcesCard,
  PortalTransportCard,
} from "./portal-core-widgets";

const CARD =
  "rounded-2xl border border-[#E2E8F0]/90 bg-white/95 p-5 shadow-xs transition hover:shadow-sm dark:border-[#1E293B] dark:bg-[#0F172A]/95";

function formatInr(paise: number): string {
  return `₹${Math.round(paise / 100).toLocaleString("en-IN")}`;
}

export function StudentPortalView({
  schoolSlug,
  data,
}: {
  schoolSlug: string;
  data: StudentPortalPayload;
}) {
  if (!data.linked || !data.student) {
    return (
      <div className={`${CARD} py-10 text-center`}>
        <GraduationCap className="mx-auto h-10 w-10 text-[#7A38E5] dark:text-[#29D8F5]" />
        <h2 className="mt-3 text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
          No Student Profile Linked Yet
        </h2>
        <p className="mx-auto mt-1.5 max-w-md text-xs text-[#475569] dark:text-[#94A3B8]">
          {data.isPreviewMode
            ? "Enroll or add a student in your School Admin Portal to preview the Student Portal experience."
            : "Your login account is not yet linked to an enrolled student profile. Contact your school administrator."}
        </p>
      </div>
    );
  }

  const st = data.student;
  const firstName = st.studentName.trim().split(/\s+/)[0] || st.studentName;
  const profileHref = `/${schoolSlug}/student/profile${
    data.isPreviewMode ? `?studentId=${encodeURIComponent(st.id)}` : ""
  }`;
  const attPct = Math.max(0, Math.min(100, data.attendanceSummary.attendancePct || 0));
  const pendingHomework = data.homework.filter((h) => h.status !== "SUBMITTED").length;
  const feeDue = data.feeSummary.outstandingPaise;

  return (
    <div className="space-y-5">
      {/* Hero Banner & Quick Navigation */}
      <section
        aria-labelledby="student-portal-title"
        className="relative overflow-hidden rounded-3xl border border-[#7A38E5]/25 bg-gradient-to-br from-[#16103B] via-[#4C1D95] to-[#1D4ED8] p-6 text-white shadow-lg dark:border-[#29D8F5]/25"
      >
        <div className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-[#22D3EE]/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-16 left-1/3 h-40 w-40 rounded-full bg-[#A855F7]/25 blur-3xl" />

        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-bold tracking-wide text-[#E0F2FE] backdrop-blur-xs">
              <Sparkles className="h-3.5 w-3.5 text-[#22D3EE]" aria-hidden="true" />
              <span>
                {st.currentGrade} · Section {st.currentSection}
                {st.currentRollNumber ? ` · Roll ${st.currentRollNumber}` : ""}
              </span>
            </div>
            <h1
              id="student-portal-title"
              className="text-2xl font-black tracking-tight text-white sm:text-3xl"
            >
              Welcome back, {firstName}
            </h1>
            <p className="max-w-xl text-xs leading-relaxed text-white/85 sm:text-sm">
              Track your daily attendance, timetable, assignments, exam scores, fees, and school
              updates in one place.
            </p>
          </div>

          <div className="flex flex-col items-start gap-3 lg:items-end">
            <Link
              href={profileHref as Route}
              className="inline-flex items-center gap-2 rounded-2xl border border-white/25 bg-white/15 px-4 py-2 text-xs font-extrabold text-white backdrop-blur-xs transition hover:bg-white/25"
            >
              <User className="h-4 w-4 text-[#22D3EE]" />
              <span>View Student Profile</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>

            <nav className="flex flex-wrap gap-1.5" aria-label="Student portal sections">
              <Link
                href={profileHref as Route}
                className="rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-semibold text-white transition hover:bg-white/25"
              >
                Profile
              </Link>
              {(
                [
                  { label: "Attendance", href: "#attendance" },
                  { label: "Timetable", href: "#timetable" },
                  { label: "Results", href: "#results" },
                  { label: "Fees", href: "#fees" },
                  { label: "Homework", href: "#homework" },
                  { label: "Notices", href: "#notices" },
                ] as const
              ).map((item) => (
                <a
                  key={item.label}
                  href={item.href}
                  className="rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-semibold text-white transition hover:bg-white/25"
                >
                  {item.label}
                </a>
              ))}
            </nav>
          </div>
        </div>
      </section>

      {/* Admin Preview Student Switcher */}
      {data.isPreviewMode && data.studentOptions && data.studentOptions.length > 1 && (
        <div className={`${CARD} flex flex-wrap items-center justify-between gap-3 py-3`}>
          <span className="text-xs font-bold text-[#475569] dark:text-[#94A3B8]">
            Admin Preview · Viewing Student:
          </span>
          <div className="flex flex-wrap gap-1.5">
            {data.studentOptions.slice(0, 6).map((opt) => (
              <Link
                key={opt.id}
                href={`/${schoolSlug}/student?studentId=${encodeURIComponent(opt.id)}` as Route}
                className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                  opt.id === st.id
                    ? "bg-[#7A38E5] text-white"
                    : "border border-[#CBD5E1] bg-white text-[#1E293B] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
                }`}
              >
                {opt.studentName} ({opt.grade})
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* Class & Roll */}
        <div className={CARD}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#475569] dark:text-[#94A3B8]">
              Academic Class
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-violet-100 text-[#7A38E5] dark:bg-violet-950/70 dark:text-[#C4B5FD]">
              <GraduationCap className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
            {st.currentGrade} – {st.currentSection}
          </p>
          <p className="mt-1 text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
            {st.currentAcademicYear}
            {st.currentRollNumber ? ` · Roll ${st.currentRollNumber}` : ""}
          </p>
        </div>

        {/* Attendance */}
        <div id="attendance" className={CARD}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#475569] dark:text-[#94A3B8]">
              Attendance Rate
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
              <UserCheck className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-2">
            <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">{attPct}%</p>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                attPct >= 75
                  ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                  : attPct >= 50
                    ? "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                    : "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
              }`}
            >
              {attPct >= 75 ? "On Track" : attPct >= 50 ? "Watch" : "Low"}
            </span>
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div
              className={`h-full rounded-full ${
                attPct >= 75
                  ? "bg-emerald-500"
                  : attPct >= 50
                    ? "bg-amber-500"
                    : "bg-rose-500"
              }`}
              style={{ width: `${attPct}%` }}
            />
          </div>
          <p className="mt-1.5 text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
            {data.attendanceSummary.presentDays} present · {data.attendanceSummary.lateDays ?? 0} late ·{" "}
            {data.attendanceSummary.absentDays} absent
          </p>
        </div>

        {/* Subjects & Homework */}
        <div className={CARD}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#475569] dark:text-[#94A3B8]">
              Subjects &amp; Tasks
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-100 text-sky-700 dark:bg-sky-950/70 dark:text-[#29D8F5]">
              <BookOpen className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
            {data.subjects.length} Subjects
          </p>
          <p className="mt-1 text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
            {pendingHomework > 0 ? (
              <span className="text-amber-700 dark:text-amber-300">
                {pendingHomework} pending homework {pendingHomework === 1 ? "item" : "items"}
              </span>
            ) : (
              <span className="text-emerald-700 dark:text-emerald-300">All homework caught up</span>
            )}
          </p>
        </div>

        {/* Fee Balance */}
        <div id="fees" className={CARD}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#475569] dark:text-[#94A3B8]">
              Fee Balance
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300">
              <CreditCard className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-2">
            <p className="text-xl font-black text-[#0F172A] dark:text-[#F8FAFC]">
              {formatInr(feeDue)}
            </p>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                feeDue === 0
                  ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                  : "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
              }`}
            >
              {feeDue === 0 ? "Paid" : "Due"}
            </span>
          </div>
          <p className="mt-1 text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
            Total Paid: {formatInr(data.feeSummary.paidPaise)}
          </p>
        </div>
      </div>

      {/* Primary Academic Workspace */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Homework & Assignments */}
        <section id="homework" className={`${CARD} lg:col-span-7`}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              <ClipboardList className="h-4 w-4 text-[#1FA2FF] dark:text-[#29D8F5]" />
              Homework &amp; Assignments
            </h2>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
              {data.homework.length} Total
            </span>
          </div>
          {data.homework.length === 0 ? (
            <p className="mt-4 text-xs text-[#475569] dark:text-[#94A3B8]">
              No homework items assigned currently.
            </p>
          ) : (
            <div className="mt-4 space-y-2.5">
              {data.homework.slice(0, 6).map((hw) => (
                <div
                  key={hw.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#EEF2FF] bg-[#F8FAFC] px-3.5 py-2.5 text-xs dark:border-[#1E293B] dark:bg-[#0B1222]"
                >
                  <div className="min-w-0">
                    <p className="truncate font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      {hw.title}
                    </p>
                    <p className="mt-0.5 flex items-center gap-1 text-[11px] text-[#475569] dark:text-[#94A3B8]">
                      <Clock className="h-3 w-3 shrink-0" />
                      {hw.subject} · Due {new Date(hw.dueDate).toLocaleDateString("en-IN")}
                    </p>
                  </div>
                  <span
                    className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                      hw.status === "SUBMITTED"
                        ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                        : "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                    }`}
                  >
                    <CheckCircle2 className="h-3 w-3" />
                    {hw.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Recent Exam Results */}
        <section id="results" className={`${CARD} lg:col-span-5`}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              <Award className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              Recent Exam Results
            </h2>
            {data.examResults.length > 0 && (
              <a
                href={`/api/school/exams/report-card/pdf?studentId=${encodeURIComponent(st.id)}&term=${encodeURIComponent(data.examResults[0]!.term)}`}
                className="text-[11px] font-extrabold text-[#7A38E5] hover:underline dark:text-[#C4B5FD]"
              >
                Report Card PDF
              </a>
            )}
          </div>
          {data.examResults.length === 0 ? (
            <p className="mt-4 text-xs text-[#475569] dark:text-[#94A3B8]">
              No published exam marks recorded yet.
            </p>
          ) : (
            <div className="mt-4 space-y-2.5">
              {data.examResults.slice(0, 5).map((res) => {
                const pct =
                  res.maxMarks > 0
                    ? Math.round((res.marksObtained / res.maxMarks) * 100)
                    : 0;
                return (
                  <div
                    key={res.id}
                    className="rounded-xl border border-[#EEF2FF] bg-[#F8FAFC] px-3.5 py-2.5 text-xs dark:border-[#1E293B] dark:bg-[#0B1222]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          {res.subject}
                        </p>
                        <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">{res.term}</p>
                      </div>
                      <div className="text-right">
                        <p className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                          {res.marksObtained} / {res.maxMarks}
                        </p>
                        <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                          Grade {res.grade} ({pct}%)
                        </span>
                      </div>
                    </div>
                    <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#7A38E5] to-[#22D3EE]"
                        style={{ width: `${Math.max(0, Math.min(100, pct))}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Timetable */}
        <div id="timetable" className="lg:col-span-12">
          <PortalTimetableWidget
            title="My Published Timetable"
            slots={data.timetableSlots ?? []}
          />
        </div>
      </div>

      {/* Subjects & School Updates */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Curriculum Subjects */}
        <section className={CARD}>
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            <BookOpen className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
            Enrolled Subjects ({st.currentAcademicYear})
          </h2>
          {data.subjects.length === 0 ? (
            <p className="mt-4 text-xs text-[#475569] dark:text-[#94A3B8]">
              No subjects mapped to {st.currentGrade} yet.
            </p>
          ) : (
            <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {data.subjects.map((sub) => (
                <div
                  key={sub.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[#EEF2FF] bg-[#F8FAFC] px-3 py-2.5 text-xs dark:border-[#1E293B] dark:bg-[#0B1222]"
                >
                  <div className="min-w-0">
                    <p className="truncate font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      {sub.name}
                    </p>
                    <p className="truncate text-[11px] text-[#475569] dark:text-[#94A3B8]">
                      {sub.teacherName || "Faculty"} · {sub.weeklyPeriods}p/wk
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-[#F6F2FF] px-2 py-0.5 text-[10px] font-bold text-[#5B21B6] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
                    {sub.code}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Notices & Upcoming Calendar */}
        <section id="notices" className={CARD}>
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            <Megaphone className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            School Notices &amp; Events
          </h2>
          {data.notices.length === 0 ? (
            <p className="mt-4 text-xs text-[#475569] dark:text-[#94A3B8]">
              No recent announcements or events.
            </p>
          ) : (
            <div className="mt-4 space-y-2">
              {data.notices.slice(0, 6).map((n) => (
                <div
                  key={n.id}
                  className="rounded-xl border border-[#EEF2FF] bg-[#F8FAFC] px-3.5 py-2.5 text-xs dark:border-[#1E293B] dark:bg-[#0B1222]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">{n.title}</p>
                    <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                      <Calendar className="h-3 w-3" />
                      {new Date(n.date).toLocaleDateString("en-IN")}
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-[11px] text-[#475569] dark:text-[#94A3B8]">
                    {n.body}
                    {n.venue ? ` · Venue: ${n.venue}` : ""}
                    {n.startTime ? ` (${n.startTime}${n.endTime ? `–${n.endTime}` : ""})` : ""}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Campus Services & Resources */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <PortalExamScheduleCard schedules={data.publishedExamSchedules ?? []} />
        <PortalFeeReceiptsCard feeSummary={data.feeSummary} />
        <PortalStudyResourcesCard resources={data.studyResources ?? []} />
        <PortalLeaderboardSummaryCard summary={data.leaderboardSummary} />
        <PortalDocumentsAndCertificatesCard
          certificates={data.issuedCertificates ?? []}
          documents={data.studentDocuments ?? []}
        />
        <PortalLibraryBooksCard books={data.libraryBooks ?? []} />
        <PortalTransportCard transport={data.transportAssignment} />
      </div>

      <PortalNotificationsAndHelpdeskPanel
        portalType="student"
        studentId={st.id}
        initialNotifications={data.notifications ?? []}
        initialRequests={data.helpdeskRequests ?? []}
      />
    </div>
  );
}
