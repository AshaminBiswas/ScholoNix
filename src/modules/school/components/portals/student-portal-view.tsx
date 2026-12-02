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
  "rounded-2xl border border-[#E5E8F5] bg-white/95 p-5 shadow-xs dark:border-[#272B4D] dark:bg-[#141731]/95";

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
        <GraduationCap className="mx-auto h-10 w-10 text-[#663CF6] dark:text-[#A78BFA]" />
        <h2 className="mt-3 text-lg font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
          No Student Profile Linked Yet
        </h2>
        <p className="mx-auto mt-1.5 max-w-md text-xs text-[#4D5072] dark:text-[#9EA4C8]">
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
      {data.isPreviewMode && data.studentOptions && data.studentOptions.length > 1 && (
        <div className={`${CARD} flex flex-wrap items-center justify-between gap-3 py-3`}>
          <span className="text-xs font-bold text-[#4D5072] dark:text-[#9EA4C8]">
            Admin Preview · Viewing Student:
          </span>
          <div className="flex flex-wrap gap-1.5">
            {data.studentOptions.slice(0, 6).map((opt) => (
              <Link
                key={opt.id}
                href={`/${schoolSlug}/student?studentId=${encodeURIComponent(opt.id)}` as Route}
                className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                  opt.id === st.id
                    ? "bg-[#663CF6] text-white"
                    : "border border-[#CAD0EB] bg-white text-[#1B1D45] dark:border-[#343B6B] dark:bg-[#10142C] dark:text-[#DCE1F9]"
                }`}
              >
                {opt.studentName} ({opt.grade})
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className={CARD}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#4D5072] dark:text-[#9EA4C8]">Class &amp; Roll</span>
            <GraduationCap className="h-4 w-4 text-[#663CF6] dark:text-[#A78BFA]" />
          </div>
          <p className="mt-2 text-xl font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
            {st.currentGrade} - {st.currentSection}
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-[#5E638B] dark:text-[#98A0CA]">
            Adm: {st.admissionNumber} {st.currentRollNumber ? `· Roll ${st.currentRollNumber}` : ""}
          </p>
        </div>

        <div className={CARD}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#4D5072] dark:text-[#9EA4C8]">Attendance Rate</span>
            <UserCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="mt-2 text-xl font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
            {data.attendanceSummary.attendancePct}%
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-[#5E638B] dark:text-[#98A0CA]">
            {data.attendanceSummary.presentDays} present ·{" "}
            {data.attendanceSummary.lateDays ?? 0} late ·{" "}
            {data.attendanceSummary.leaveDays} leave ·{" "}
            {data.attendanceSummary.absentDays} absent
          </p>
        </div>

        <div className={CARD}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#4D5072] dark:text-[#9EA4C8]">Subjects &amp; Homework</span>
            <BookOpen className="h-4 w-4 text-[#0284C7] dark:text-[#56C2FF]" />
          </div>
          <p className="mt-2 text-xl font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
            {data.subjects.length} Subjects
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-[#5E638B] dark:text-[#98A0CA]">
            {data.homework.filter((h) => h.status !== "SUBMITTED").length} pending homework items
          </p>
        </div>

        <div className={CARD}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#4D5072] dark:text-[#9EA4C8]">Fee Balance</span>
            <CreditCard className="h-4 w-4 text-amber-600 dark:text-amber-400" />
          </div>
          <p className="mt-2 text-xl font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
            {formatInr(data.feeSummary.outstandingPaise)}
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-[#5E638B] dark:text-[#98A0CA]">
            Paid: {formatInr(data.feeSummary.paidPaise)}
          </p>
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Curriculum Subjects */}
        <section className={CARD}>
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
            <BookOpen className="h-4 w-4 text-[#663CF6] dark:text-[#A78BFA]" />
            Enrolled Subjects ({st.currentAcademicYear})
          </h2>
          {data.subjects.length === 0 ? (
            <p className="mt-4 text-xs text-[#4D5072] dark:text-[#9EA4C8]">
              No subjects mapped to {st.currentGrade} yet.
            </p>
          ) : (
            <div className="mt-4 space-y-2">
              {data.subjects.map((sub) => (
                <div
                  key={sub.id}
                  className="flex items-center justify-between rounded-xl border border-[#E5E8F5] bg-[#F9FAFE] px-3.5 py-2.5 text-xs dark:border-[#272B4D] dark:bg-[#10132C]"
                >
                  <div>
                    <p className="font-bold text-[#08093B] dark:text-[#F3F5FF]">
                      {sub.name}{" "}
                      <span className="text-[11px] font-semibold text-[#663CF6] dark:text-[#C4B5FD]">
                        ({sub.code})
                      </span>
                    </p>
                    <p className="text-[11px] text-[#4D5072] dark:text-[#9EA4C8]">
                      Faculty: {sub.teacherName || "Assigned by school"} · {sub.weeklyPeriods} periods/wk
                    </p>
                  </div>
                  <span className="rounded-full bg-[#EDE7FF] px-2.5 py-0.5 text-[10px] font-bold text-[#5B21B6] dark:bg-[#251D4A] dark:text-[#C4B5FD]">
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
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
              <Award className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              Recent Exam Results
            </h2>
            {data.examResults.length > 0 && (
              <a
                href={`/api/school/exams/report-card/pdf?studentId=${encodeURIComponent(st.id)}&term=${encodeURIComponent(data.examResults[0]!.term)}`}
                className="text-[11px] font-extrabold text-[#4F27E8] hover:underline dark:text-[#C4B5FD]"
              >
                Download Report Card PDF
              </a>
            )}
          </div>
          {data.examResults.length === 0 ? (
            <p className="mt-4 text-xs text-[#4D5072] dark:text-[#9EA4C8]">
              No published exam marks recorded yet.
            </p>
          ) : (
            <div className="mt-4 space-y-2">
              {data.examResults.slice(0, 6).map((res) => (
                <div
                  key={res.id}
                  className="flex items-center justify-between rounded-xl border border-[#E5E8F5] bg-[#F9FAFE] px-3.5 py-2.5 text-xs dark:border-[#272B4D] dark:bg-[#10132C]"
                >
                  <div>
                    <p className="font-bold text-[#08093B] dark:text-[#F3F5FF]">{res.subject}</p>
                    <p className="text-[11px] text-[#4D5072] dark:text-[#9EA4C8]">{res.term}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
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
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
            <ClipboardList className="h-4 w-4 text-[#0284C7] dark:text-[#56C2FF]" />
            Homework &amp; Assignments
          </h2>
          {data.homework.length === 0 ? (
            <p className="mt-4 text-xs text-[#4D5072] dark:text-[#9EA4C8]">
              No homework items assigned currently.
            </p>
          ) : (
            <div className="mt-4 space-y-2">
              {data.homework.slice(0, 6).map((hw) => (
                <div
                  key={hw.id}
                  className="flex items-center justify-between rounded-xl border border-[#E5E8F5] bg-[#F9FAFE] px-3.5 py-2.5 text-xs dark:border-[#272B4D] dark:bg-[#10132C]"
                >
                  <div>
                    <p className="font-bold text-[#08093B] dark:text-[#F3F5FF]">{hw.title}</p>
                    <p className="text-[11px] text-[#4D5072] dark:text-[#9EA4C8]">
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
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
            <Megaphone className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            School Notices &amp; Events
          </h2>
          {data.notices.length === 0 ? (
            <p className="mt-4 text-xs text-[#4D5072] dark:text-[#9EA4C8]">
              No recent announcements or events.
            </p>
          ) : (
            <div className="mt-4 space-y-2">
              {data.notices.slice(0, 6).map((n) => (
                <div
                  key={n.id}
                  className="rounded-xl border border-[#E5E8F5] bg-[#F9FAFE] px-3.5 py-2.5 text-xs dark:border-[#272B4D] dark:bg-[#10132C]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-bold text-[#08093B] dark:text-[#F3F5FF]">{n.title}</p>
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#5E638B] dark:text-[#98A0CA]">
                      <Calendar className="h-3 w-3" />
                      {new Date(n.date).toLocaleDateString("en-IN")}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-[#4D5072] dark:text-[#9EA4C8] line-clamp-2">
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
