"use client";

import React from "react";
import Link from "next/link";
import type { Route } from "next";
import {
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  GraduationCap,
  Megaphone,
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
  PortalSchoolInfoBanner,
  PortalStudyResourcesCard,
  PortalTransportCard,
} from "./portal-core-widgets";

const CARD =
  "rounded-2xl border border-[#F7F9FC] bg-white/95 p-5 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]/95";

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
      <div className={`${CARD} text-center py-12`}>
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

  return (
    <div className="space-y-6">
      <PortalSchoolInfoBanner schoolInfo={data.schoolInfo} />
      <section className={`${CARD} overflow-hidden border-violet-200 bg-gradient-to-br from-white via-violet-50 to-indigo-50 dark:border-violet-900/70 dark:from-slate-950 dark:via-violet-950/40 dark:to-indigo-950/30`} aria-labelledby="student-portal-title">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-violet-600 text-white shadow-sm dark:bg-violet-500">
              <GraduationCap className="h-6 w-6" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-violet-700 dark:text-violet-300">Student Portal</p>
              <h1 id="student-portal-title" className="mt-0.5 text-2xl font-black tracking-tight text-slate-950 dark:text-white">Your school, all in one place</h1>
              <p className="mt-1 max-w-2xl text-sm text-slate-700 dark:text-slate-300">Check your learning progress, attendance, schedule, fees, and school updates.</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2" aria-label="Student portal sections">
            {["Profile", "Attendance", "Timetable", "Results", "Fees", "Homework", "Notices"].map((item) => (
              <span key={item} className="rounded-full border border-violet-200 bg-white/80 px-3 py-1 text-xs font-semibold text-slate-700 dark:border-violet-800 dark:bg-slate-900/80 dark:text-slate-200">{item}</span>
            ))}
          </div>
        </div>
      </section>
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

      {/* 360° Student Identity & Quick Overview */}
      <div className="rounded-[20px] border border-[#D6DBF0] bg-white p-5 shadow-xs dark:border-[#272B4D] dark:bg-[#141731]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#7A38E5] to-[#4666E5] text-base font-black text-white shadow-sm">
              {st.studentName
                .split(" ")
                .slice(0, 2)
                .map((p) => p[0] || "")
                .join("")
                .toUpperCase()}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-black text-[#08093B] dark:text-[#F3F5FF]">
                  {st.studentName}
                </h2>
                <span className="inline-flex rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/60 dark:text-emerald-300">
                  {st.status}
                </span>
              </div>
              <p className="mt-0.5 text-xs font-semibold text-[#4D5072] dark:text-[#9EA4C8]">
                Admission No. <strong className="font-mono text-[#08093B] dark:text-[#F3F5FF]">{st.admissionNumber}</strong>
                {" · "}Class <strong>{st.currentGrade}</strong> · Section <strong>{st.currentSection}</strong>
                {st.currentRollNumber ? ` · Roll ${st.currentRollNumber}` : ""}
              </p>
            </div>
          </div>
          <a
            href={`/api/school/students/${encodeURIComponent(st.id)}/dossier/pdf`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#D6DBF0] bg-[#F5F7FD] px-3 py-1.5 text-xs font-bold text-[#7A38E5] hover:border-[#7A38E5] dark:border-[#272B4D] dark:bg-[#10122A] dark:text-[#A78BFA]"
          >
            <span>Download 360° Profile PDF</span>
          </a>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className={CARD}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#475569] dark:text-[#94A3B8]">Class &amp; Roll</span>
            <GraduationCap className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
          </div>
          <p className="mt-2 text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            {st.currentGrade} - {st.currentSection}
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
            Adm: {st.admissionNumber} {st.currentRollNumber ? `· Roll ${st.currentRollNumber}` : ""}
          </p>
        </div>

        <div className={CARD}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#475569] dark:text-[#94A3B8]">Attendance Rate</span>
            <UserCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="mt-2 text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            {data.attendanceSummary.attendancePct}%
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
            {data.attendanceSummary.presentDays} present ·{" "}
            {data.attendanceSummary.lateDays ?? 0} late ·{" "}
            {data.attendanceSummary.leaveDays} leave ·{" "}
            {data.attendanceSummary.absentDays} absent
          </p>
        </div>

        <div className={CARD}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#475569] dark:text-[#94A3B8]">Subjects &amp; Homework</span>
            <BookOpen className="h-4 w-4 text-[#1FA2FF] dark:text-[#29D8F5]" />
          </div>
          <p className="mt-2 text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            {data.subjects.length} Subjects
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
            {data.homework.filter((h) => h.status !== "SUBMITTED").length} pending homework items
          </p>
        </div>

        <div className={CARD}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#475569] dark:text-[#94A3B8]">Fee Balance</span>
            <CreditCard className="h-4 w-4 text-amber-600 dark:text-amber-400" />
          </div>
          <p className="mt-2 text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            {formatInr(data.feeSummary.outstandingPaise)}
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
            Paid: {formatInr(data.feeSummary.paidPaise)}
          </p>
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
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
            <div className="mt-4 space-y-2">
              {data.subjects.map((sub) => (
                <div
                  key={sub.id}
                  className="flex items-center justify-between rounded-xl border border-[#F7F9FC] bg-[#F9FAFE] px-3.5 py-2.5 text-xs dark:border-[#1E293B] dark:bg-[#0B1222]"
                >
                  <div>
                    <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      {sub.name}{" "}
                      <span className="text-[11px] font-semibold text-[#7A38E5] dark:text-[#C4B5FD]">
                        ({sub.code})
                      </span>
                    </p>
                    <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                      Faculty: {sub.teacherName || "Assigned by school"} · {sub.weeklyPeriods} periods/wk
                    </p>
                  </div>
                  <span className="rounded-full bg-[#F6F2FF] px-2.5 py-0.5 text-[10px] font-bold text-[#5B21B6] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
                    {sub.category}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Exam Results & Homework */}
        <section className={CARD}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              <Award className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              Recent Exam Results
            </h2>
            {data.examResults.length > 0 && (
              <a
                href={`/api/school/exams/report-card/pdf?studentId=${encodeURIComponent(st.id)}&term=${encodeURIComponent(data.examResults[0]!.term)}`}
                className="text-[11px] font-extrabold text-[#4666E5] hover:underline dark:text-[#C4B5FD]"
              >
                Download Report Card PDF
              </a>
            )}
          </div>
          {data.examResults.length === 0 ? (
            <p className="mt-4 text-xs text-[#475569] dark:text-[#94A3B8]">
              No published exam marks recorded yet.
            </p>
          ) : (
            <div className="mt-4 space-y-2">
              {data.examResults.slice(0, 6).map((res) => (
                <div
                  key={res.id}
                  className="flex items-center justify-between rounded-xl border border-[#F7F9FC] bg-[#F9FAFE] px-3.5 py-2.5 text-xs dark:border-[#1E293B] dark:bg-[#0B1222]"
                >
                  <div>
                    <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">{res.subject}</p>
                    <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">{res.term}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      {res.marksObtained} / {res.maxMarks}
                    </p>
                    <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                      Grade {res.grade}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Homework & Assignments */}
        <section className={CARD}>
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            <ClipboardList className="h-4 w-4 text-[#1FA2FF] dark:text-[#29D8F5]" />
            Homework &amp; Assignments
          </h2>
          {data.homework.length === 0 ? (
            <p className="mt-4 text-xs text-[#475569] dark:text-[#94A3B8]">
              No homework items assigned currently.
            </p>
          ) : (
            <div className="mt-4 space-y-2">
              {data.homework.slice(0, 6).map((hw) => (
                <div
                  key={hw.id}
                  className="flex items-center justify-between rounded-xl border border-[#F7F9FC] bg-[#F9FAFE] px-3.5 py-2.5 text-xs dark:border-[#1E293B] dark:bg-[#0B1222]"
                >
                  <div>
                    <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">{hw.title}</p>
                    <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                      {hw.subject} · Due {new Date(hw.dueDate).toLocaleDateString("en-IN")}
                    </p>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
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

        {/* Notices & Upcoming Calendar */}
        <section className={CARD}>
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
                  className="rounded-xl border border-[#F7F9FC] bg-[#F9FAFE] px-3.5 py-2.5 text-xs dark:border-[#1E293B] dark:bg-[#0B1222]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">{n.title}</p>
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                      <Calendar className="h-3 w-3" />
                      {new Date(n.date).toLocaleDateString("en-IN")}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-[#475569] dark:text-[#94A3B8] line-clamp-2">
                    {n.body}
                    {n.venue ? ` · Venue: ${n.venue}` : ""}
                    {n.startTime ? ` (${n.startTime}${n.endTime ? `–${n.endTime}` : ""})` : ""}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>

        <PortalTimetableWidget
          title="My Published Timetable"
          slots={data.timetableSlots ?? []}
          classSpanTwo
        />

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
