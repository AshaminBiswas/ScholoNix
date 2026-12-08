"use client";

import React from "react";
import Link from "next/link";
import type { Route } from "next";
import {
  Award,
  CreditCard,
  GraduationCap,
  MessageSquare,
  Receipt,
  UserCheck,
  Users,
} from "lucide-react";
import type { ParentPortalPayload } from "@/modules/school/portals";
import {
  PortalTimetableWidget,
  PortalUpcomingEventsWidget,
} from "./portal-events-timetable-widgets";
import {
  PortalDocumentsAndCertificatesCard,
  PortalExamScheduleCard,
  PortalLibraryBooksCard,
  PortalNotificationsAndHelpdeskPanel,
  PortalSchoolInfoBanner,
  PortalStudyResourcesCard,
  PortalTransportCard,
} from "./portal-core-widgets";
import { ParentLiveBusMap } from "@/modules/transport/components/parent-live-bus-map";

const CARD =
  "rounded-2xl border border-[#F7F9FC] bg-white/95 p-5 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]/95";

function formatInr(paise: number): string {
  return `₹${Math.round(paise / 100).toLocaleString("en-IN")}`;
}

export function ParentPortalView({
  schoolSlug,
  data,
}: {
  schoolSlug: string;
  data: ParentPortalPayload;
}) {
  if (!data.linked || !data.guardian) {
    return (
      <div className={`${CARD} text-center py-12`}>
        <Users className="mx-auto h-10 w-10 text-[#7A38E5] dark:text-[#29D8F5]" />
        <h2 className="mt-3 text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
          No Parent / Guardian Profile Linked Yet
        </h2>
        <p className="mx-auto mt-1.5 max-w-md text-xs text-[#475569] dark:text-[#94A3B8]">
          {data.isPreviewMode
            ? "Add an active guardian with a linked student in Parents & Guardians to preview the Parent Portal."
            : "Your account does not have an active guardian-student link yet. Please contact your school office."}
        </p>
      </div>
    );
  }

  const child = data.selectedChild;

  return (
    <div className="space-y-6">
      <PortalSchoolInfoBanner schoolInfo={data.schoolInfo} />
      <section className={`${CARD} overflow-hidden border-violet-200 bg-gradient-to-br from-white via-violet-50 to-indigo-50 dark:border-violet-900/70 dark:from-slate-950 dark:via-violet-950/40 dark:to-indigo-950/30`} aria-labelledby="parent-portal-title">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-violet-600 text-white shadow-sm dark:bg-violet-500">
              <Users className="h-6 w-6" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-violet-700 dark:text-violet-300">Parent &amp; Guardian Portal</p>
              <h1 id="parent-portal-title" className="mt-0.5 text-2xl font-black tracking-tight text-slate-950 dark:text-white">Stay connected with your child’s school</h1>
              <p className="mt-1 max-w-2xl text-sm text-slate-700 dark:text-slate-300">View each linked child’s progress, attendance, timetable, results, fees, and school messages.</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2" aria-label="Parent portal sections">
            {["Children", "Profile", "Attendance", "Timetable", "Results", "Fees", "Messages"].map((item) => (
              <span key={item} className="rounded-full border border-violet-200 bg-white/80 px-3 py-1 text-xs font-semibold text-slate-700 dark:border-violet-800 dark:bg-slate-900/80 dark:text-slate-200">{item}</span>
            ))}
          </div>
        </div>
      </section>
      {/* Linked Children Switcher */}
      <div className={`${CARD} flex flex-wrap items-center justify-between gap-3 py-3.5`}>
        <div>
          <p className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
            Guardian: {data.guardian.fullName}
          </p>
          <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
            {data.children.length} linked student{data.children.length === 1 ? "" : "s"}
          </p>
        </div>

        {data.children.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {data.children.map((ch) => {
              const active = child?.id === ch.studentId;
              return (
                <Link
                  key={ch.studentId}
                  href={`/${schoolSlug}/parent?studentId=${encodeURIComponent(ch.studentId)}` as Route}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                    active
                      ? "bg-gradient-to-r from-[#7A38E5] to-[#4666E5] text-white shadow-xs"
                      : "border border-[#CBD5E1] bg-white text-[#1E293B] hover:bg-[#F7F9FC] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
                  }`}
                >
                  <GraduationCap className="h-3.5 w-3.5" />
                  <span>
                    {ch.studentName} ({ch.grade}-{ch.section})
                  </span>
                </Link>
              );
            })}
          </div>
        )}
      </div>

      {child ? (
        <>
          {/* Selected Ward 360° Identity Strip */}
          <div className="rounded-[20px] border border-[#D6DBF0] bg-white p-5 shadow-xs dark:border-[#272B4D] dark:bg-[#141731]">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#7A38E5] to-[#4666E5] text-sm font-black text-white shadow-sm">
                  {child.studentName
                    .split(" ")
                    .slice(0, 2)
                    .map((p) => p[0] || "")
                    .join("")
                    .toUpperCase()}
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-black text-[#08093B] dark:text-[#F3F5FF]">
                      {child.studentName}
                    </h2>
                    <span className="inline-flex rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/60 dark:text-emerald-300">
                      {child.status}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs font-semibold text-[#4D5072] dark:text-[#9EA4C8]">
                    Admission No. <strong className="font-mono text-[#08093B] dark:text-[#F3F5FF]">{child.admissionNumber}</strong>
                    {" · "}Class <strong>{child.currentGrade}</strong> · Section <strong>{child.currentSection}</strong>
                  </p>
                </div>
              </div>
              <a
                href={`/api/school/students/${encodeURIComponent(child.id)}/dossier/pdf`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#D6DBF0] bg-[#F5F7FD] px-3 py-1.5 text-xs font-bold text-[#7A38E5] hover:border-[#7A38E5] dark:border-[#272B4D] dark:bg-[#10122A] dark:text-[#A78BFA]"
              >
                <span>Download Ward 360° PDF</span>
              </a>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className={CARD}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#475569] dark:text-[#94A3B8]">Selected Ward</span>
                <GraduationCap className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
              </div>
              <p className="mt-2 text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {child.studentName}
              </p>
              <p className="mt-0.5 text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                {child.currentGrade} - {child.currentSection} · {child.admissionNumber}
              </p>
            </div>

            <div className={CARD}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#475569] dark:text-[#94A3B8]">Ward Attendance</span>
                <UserCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              </div>
              <p className="mt-2 text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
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
                <span className="text-xs font-bold text-[#475569] dark:text-[#94A3B8]">Outstanding Fees</span>
                <CreditCard className="h-4 w-4 text-amber-600 dark:text-amber-400" />
              </div>
              <p className="mt-2 text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {formatInr(data.feeSummary.outstandingPaise)}
              </p>
              <p className="mt-0.5 text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                Total Paid: {formatInr(data.feeSummary.paidPaise)}
              </p>
            </div>

            <div className={CARD}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#475569] dark:text-[#94A3B8]">Assigned Teachers</span>
                <Users className="h-4 w-4 text-[#1FA2FF] dark:text-[#29D8F5]" />
              </div>
              <p className="mt-2 text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                {data.teachers.length} Faculty
              </p>
              <p className="mt-0.5 text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                Direct guardian communication channel
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section className={CARD}>
              <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                <Receipt className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
                Fee Receipts &amp; Payments
              </h2>
              {data.feeSummary.recentReceipts.length === 0 ? (
                <p className="mt-4 text-xs text-[#475569] dark:text-[#94A3B8]">
                  No fee receipts recorded for {child.studentName}.
                </p>
              ) : (
                <div className="mt-4 space-y-2">
                  {data.feeSummary.recentReceipts.map((r) => (
                    <div
                      key={r.id}
                      className="flex items-center justify-between rounded-xl border border-[#F7F9FC] bg-[#F9FAFE] px-3.5 py-2.5 text-xs dark:border-[#1E293B] dark:bg-[#0B1222]"
                    >
                      <div>
                        <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          {r.receiptNumber} · {r.feeHead}
                        </p>
                        <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                          {new Date(r.paymentDate).toLocaleDateString("en-IN")} · {r.paymentMode}
                        </p>
                      </div>
                      <div className="text-right">
                        <span className="block font-extrabold text-emerald-600 dark:text-emerald-400">
                          {formatInr(r.amountPaise)}
                        </span>
                        <a
                          href={`/api/school/fees/receipt/pdf?receiptNumber=${encodeURIComponent(r.receiptNumber)}`}
                          className="text-[10px] font-bold text-[#4666E5] hover:underline dark:text-[#C4B5FD]"
                        >
                          Receipt PDF
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className={CARD}>
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  <Award className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  Academic Marks &amp; Grades
                </h2>
                {data.examResults.length > 0 && (
                  <a
                    href={`/api/school/exams/report-card/pdf?studentId=${encodeURIComponent(child.id)}&term=${encodeURIComponent(data.examResults[0]!.term)}`}
                    className="text-[11px] font-extrabold text-[#4666E5] hover:underline dark:text-[#C4B5FD]"
                  >
                    Download Report Card PDF
                  </a>
                )}
              </div>
              {data.examResults.length === 0 ? (
                <p className="mt-4 text-xs text-[#475569] dark:text-[#94A3B8]">
                  No exam results available yet.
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
                      <span className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                        {res.marksObtained}/{res.maxMarks} ({res.grade})
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className={`${CARD} lg:col-span-2`}>
              <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                <MessageSquare className="h-4 w-4 text-[#1FA2FF] dark:text-[#29D8F5]" />
                School &amp; Teacher Communications
              </h2>
              {data.communications.length === 0 ? (
                <p className="mt-4 text-xs text-[#475569] dark:text-[#94A3B8]">
                  No guardian communications sent yet.
                </p>
              ) : (
                <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
                  {data.communications.slice(0, 6).map((comm) => (
                    <div
                      key={comm.id}
                      className="rounded-xl border border-[#F7F9FC] bg-[#F9FAFE] p-3.5 text-xs dark:border-[#1E293B] dark:bg-[#0B1222]"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          {comm.subject || "School Update"}
                        </span>
                        <span className="text-[10px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                          {new Date(comm.createdAt).toLocaleDateString("en-IN")}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-[#475569] dark:text-[#94A3B8]">
                        {comm.body}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <PortalUpcomingEventsWidget
              title="Upcoming School Events (Parent & Ward)"
              events={data.upcomingEvents ?? []}
            />

            <PortalTimetableWidget
              title="Ward's Published Timetable"
              slots={data.timetableSlots ?? []}
            />

            <PortalExamScheduleCard schedules={data.publishedExamSchedules ?? []} />

            <PortalStudyResourcesCard resources={data.studyResources ?? []} />

            <PortalDocumentsAndCertificatesCard
              certificates={data.issuedCertificates ?? []}
              documents={data.studentDocuments ?? []}
            />

            <PortalLibraryBooksCard books={data.libraryBooks ?? []} />

            <PortalTransportCard transport={data.transportAssignment} />

            {data.transportAssignment && (
              <ParentLiveBusMap
                routeName={data.transportAssignment.routeName}
                stopName={data.transportAssignment.stopName}
                studentName={child.studentName}
              />
            )}

            <section className={`${CARD} lg:col-span-2`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  <UserCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  <span>Published Daily Attendance Register ({child.studentName})</span>
                </h2>
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                  {data.attendanceSummary.attendancePct}% Overall Attendance
                </span>
              </div>
              {data.attendanceSummary.recent.length === 0 ? (
                <p className="mt-4 text-xs text-[#475569] dark:text-[#94A3B8]">
                  No published daily attendance entries recorded yet for {child.studentName}.
                </p>
              ) : (
                <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {data.attendanceSummary.recent.map((att) => (
                    <div
                      key={att.id}
                      className="flex items-center justify-between rounded-xl border border-[#F7F9FC] bg-[#F9FAFE] px-3.5 py-2.5 text-xs dark:border-[#1E293B] dark:bg-[#0B1222]"
                    >
                      <div>
                        <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          {new Date(att.date).toLocaleDateString("en-IN")}
                        </p>
                        {att.remarks && (
                          <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                            {att.remarks}
                          </p>
                        )}
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                          att.status === "PRESENT"
                            ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                            : att.status === "ABSENT"
                              ? "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                              : att.status === "LATE"
                                ? "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                                : "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
                        }`}
                      >
                        {att.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          <PortalNotificationsAndHelpdeskPanel
            portalType="parent"
            studentId={child.id}
            initialNotifications={data.notifications ?? []}
            initialRequests={data.helpdeskRequests ?? []}
          />
        </>
      ) : (
        <div className={`${CARD} text-center py-8 text-xs text-[#475569] dark:text-[#94A3B8]`}>
          No student record is currently linked to this guardian account.
        </div>
      )}
    </div>
  );
}
