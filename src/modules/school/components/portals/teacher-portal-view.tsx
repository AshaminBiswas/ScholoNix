"use client";

import React from "react";
import Link from "next/link";
import type { Route } from "next";
import {
  BookOpen,
  Calendar,
  Clock,
  GraduationCap,
  Phone,
  Users,
} from "lucide-react";
import type { TeacherPortalPayload } from "@/modules/school/portals";

const CARD =
  "rounded-2xl border border-[#E5E8F5] bg-white/95 p-5 shadow-xs dark:border-[#272B4D] dark:bg-[#141731]/95";

export function TeacherPortalView({
  schoolSlug,
  data,
}: {
  schoolSlug: string;
  data: TeacherPortalPayload;
}) {
  if (!data.linked || !data.teacher) {
    return (
      <div className={`${CARD} text-center py-12`}>
        <BookOpen className="mx-auto h-10 w-10 text-[#663CF6] dark:text-[#A78BFA]" />
        <h2 className="mt-3 text-lg font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
          No Teacher Profile Linked Yet
        </h2>
        <p className="mx-auto mt-1.5 max-w-md text-xs text-[#4D5072] dark:text-[#9EA4C8]">
          {data.isPreviewMode
            ? "Add a teacher via Staff -> Add Teacher to preview the dedicated Teacher Portal."
            : "Your login account is not yet linked to a faculty profile. Contact your school administrator."}
        </p>
      </div>
    );
  }

  const t = data.teacher;

  return (
    <div className="space-y-6">
      {data.isPreviewMode && data.teacherOptions && data.teacherOptions.length > 1 && (
        <div className={`${CARD} flex flex-wrap items-center justify-between gap-3 py-3`}>
          <span className="text-xs font-bold text-[#4D5072] dark:text-[#9EA4C8]">
            Admin Preview · Viewing Teacher:
          </span>
          <div className="flex flex-wrap gap-1.5">
            {data.teacherOptions.slice(0, 6).map((opt) => (
              <Link
                key={opt.id}
                href={`/${schoolSlug}/teacher?teacherId=${encodeURIComponent(opt.id)}` as Route}
                className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                  opt.id === t.id
                    ? "bg-[#663CF6] text-white"
                    : "border border-[#CAD0EB] bg-white text-[#1B1D45] dark:border-[#343B6B] dark:bg-[#10142C] dark:text-[#DCE1F9]"
                }`}
              >
                {opt.fullName} ({opt.department})
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className={CARD}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#4D5072] dark:text-[#9EA4C8]">Faculty Profile</span>
            <BookOpen className="h-4 w-4 text-[#663CF6] dark:text-[#A78BFA]" />
          </div>
          <p className="mt-2 text-lg font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
            {t.fullName}
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-[#5E638B] dark:text-[#98A0CA]">
            {t.employeeCode} · {t.designation}
          </p>
        </div>

        <div className={CARD}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#4D5072] dark:text-[#9EA4C8]">Class Assignments</span>
            <Clock className="h-4 w-4 text-[#0284C7] dark:text-[#56C2FF]" />
          </div>
          <p className="mt-2 text-lg font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
            {data.classAssignments.length || t.assignedClasses.length} Classes
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-[#5E638B] dark:text-[#98A0CA]">
            Weekly target load: {t.weeklyLoadPeriods} periods
          </p>
        </div>

        <div className={CARD}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#4D5072] dark:text-[#9EA4C8]">Assigned Students</span>
            <GraduationCap className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="mt-2 text-lg font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
            {data.linkedStudents.length} Students
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-[#5E638B] dark:text-[#98A0CA]">
            Mentoring &amp; subject roster
          </p>
        </div>

        <div className={CARD}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#4D5072] dark:text-[#9EA4C8]">Parent Contacts</span>
            <Users className="h-4 w-4 text-amber-600 dark:text-amber-400" />
          </div>
          <p className="mt-2 text-lg font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
            {data.linkedGuardians.length} Guardians
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-[#5E638B] dark:text-[#98A0CA]">
            Verified family connections
          </p>
        </div>
      </div>

      {/* Main Content */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className={CARD}>
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
            <BookOpen className="h-4 w-4 text-[#663CF6] dark:text-[#A78BFA]" />
            Assigned Classes &amp; Subjects
          </h2>
          {data.classAssignments.length === 0 ? (
            <div className="mt-4 flex flex-wrap gap-2">
              {t.subjects.length > 0 ? (
                t.subjects.map((subj) => (
                  <span
                    key={subj}
                    className="rounded-full bg-[#EDE7FF] px-3 py-1 text-xs font-bold text-[#5B21B6] dark:bg-[#251D4A] dark:text-[#C4B5FD]"
                  >
                    {subj}
                  </span>
                ))
              ) : (
                <p className="text-xs text-[#4D5072] dark:text-[#9EA4C8]">
                  No subject allocations assigned yet.
                </p>
              )}
            </div>
          ) : (
            <div className="mt-4 space-y-2">
              {data.classAssignments.map((a) => (
                <div
                  key={a.id}
                  className="flex items-center justify-between rounded-xl border border-[#E5E8F5] bg-[#F9FAFE] px-3.5 py-2.5 text-xs dark:border-[#272B4D] dark:bg-[#10132C]"
                >
                  <div>
                    <p className="font-bold text-[#08093B] dark:text-[#F3F5FF]">
                      {a.className} · {a.subjectName}
                    </p>
                    <p className="text-[11px] text-[#4D5072] dark:text-[#9EA4C8]">{a.academicYear}</p>
                  </div>
                  <span className="font-bold text-[#663CF6] dark:text-[#C4B5FD]">
                    {a.weeklyPeriods} periods/wk
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className={CARD}>
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
            <GraduationCap className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            Student Roster ({data.linkedStudents.length})
          </h2>
          {data.linkedStudents.length === 0 ? (
            <p className="mt-4 text-xs text-[#4D5072] dark:text-[#9EA4C8]">
              No linked students assigned yet.
            </p>
          ) : (
            <div className="mt-4 space-y-2 max-h-72 overflow-y-auto pr-1">
              {data.linkedStudents.map((st) => (
                <div
                  key={st.id}
                  className="flex items-center justify-between rounded-xl border border-[#E5E8F5] bg-[#F9FAFE] px-3.5 py-2.5 text-xs dark:border-[#272B4D] dark:bg-[#10132C]"
                >
                  <div>
                    <p className="font-bold text-[#08093B] dark:text-[#F3F5FF]">{st.studentName}</p>
                    <p className="text-[11px] text-[#4D5072] dark:text-[#9EA4C8]">
                      {st.className} - {st.sectionName}
                      {st.subjectName ? ` · ${st.subjectName}` : ""}
                    </p>
                  </div>
                  {st.isClassTeacher && (
                    <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                      Class Teacher
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        <section className={CARD}>
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
            <Phone className="h-4 w-4 text-[#0284C7] dark:text-[#56C2FF]" />
            Guardian Contacts
          </h2>
          {data.linkedGuardians.length === 0 ? (
            <p className="mt-4 text-xs text-[#4D5072] dark:text-[#9EA4C8]">
              No guardian contacts linked directly.
            </p>
          ) : (
            <div className="mt-4 space-y-2">
              {data.linkedGuardians.slice(0, 8).map((g) => (
                <div
                  key={g.id}
                  className="flex items-center justify-between rounded-xl border border-[#E5E8F5] bg-[#F9FAFE] px-3.5 py-2 text-xs dark:border-[#272B4D] dark:bg-[#10132C]"
                >
                  <div>
                    <p className="font-bold text-[#08093B] dark:text-[#F3F5FF]">{g.guardianName}</p>
                    <p className="text-[11px] text-[#4D5072] dark:text-[#9EA4C8]">{g.phone}</p>
                  </div>
                  <span className="text-[11px] font-semibold text-[#5E638B] dark:text-[#98A0CA]">
                    {g.relationType}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className={CARD}>
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
            <Calendar className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            Upcoming School Calendar
          </h2>
          {data.upcomingEvents.length === 0 ? (
            <p className="mt-4 text-xs text-[#4D5072] dark:text-[#9EA4C8]">
              No upcoming academic calendar events.
            </p>
          ) : (
            <div className="mt-4 space-y-2">
              {data.upcomingEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="flex items-center justify-between rounded-xl border border-[#E5E8F5] bg-[#F9FAFE] px-3.5 py-2 text-xs dark:border-[#272B4D] dark:bg-[#10132C]"
                >
                  <span className="font-bold text-[#08093B] dark:text-[#F3F5FF]">{ev.title}</span>
                  <span className="text-[11px] font-semibold text-[#5E638B] dark:text-[#98A0CA]">
                    {new Date(ev.startDate).toLocaleDateString("en-IN")} · {ev.eventType}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
