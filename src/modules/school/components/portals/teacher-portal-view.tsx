"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import type { Route } from "next";
import {
  Award,
  Bell,
  BookOpen,
  Calendar,
  ClipboardCheck,
  Clock,
  GraduationCap,
  LayoutGrid,
  Phone,
  Search,
  ShieldCheck,
  Users,
} from "lucide-react";
import type { TeacherPortalPayload } from "@/modules/school/portals";
import {
  TeacherContactVerificationModal,
  type WebContactVerificationState,
} from "./teacher-contact-verification-modal";
import {
  PortalTimetableWidget,
  PortalUpcomingEventsWidget,
} from "./portal-events-timetable-widgets";
import { PortalSchoolInfoBanner } from "./portal-core-widgets";
import {
  TeacherAttendanceMarkingPanel,
  TeacherExamMarksPanel,
  TeacherLeaveAndNoticesPanel,
} from "./teacher-portal-interactive-panels";

const CARD =
  "rounded-2xl border border-[#F7F9FC] bg-white/95 p-4 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]/95";
const SUBTLE =
  "rounded-xl border border-[#F7F9FC] bg-[#F9FAFE] px-3.5 py-2.5 text-xs dark:border-[#1E293B] dark:bg-[#0B1222]";
const INPUT =
  "w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] placeholder:text-[#64748B] focus:border-[#7A38E5] focus:outline-none focus:ring-2 focus:ring-[#7A38E5]/20 dark:border-[#334155] dark:bg-[#0D1025] dark:text-[#F8FAFC] dark:placeholder:text-[#7E87B5]";

type TeacherPortalTab = "overview" | "timetable" | "attendance" | "marks" | "notices";

const TABS: Array<{
  id: TeacherPortalTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "overview", label: "Overview & Roster", icon: LayoutGrid },
  { id: "timetable", label: "My Timetable", icon: Calendar },
  { id: "attendance", label: "Mark Attendance", icon: ClipboardCheck },
  { id: "marks", label: "Marks Entry", icon: Award },
  { id: "notices", label: "Notices, Calendar & Leave", icon: Bell },
];

export function TeacherPortalView({
  schoolSlug,
  data,
}: {
  schoolSlug: string;
  data: TeacherPortalPayload;
}) {
  const [activeTab, setActiveTab] = useState<TeacherPortalTab>("overview");
  const [rosterFilterClass, setRosterFilterClass] = useState<string>("ALL");
  const [rosterSearch, setRosterSearch] = useState<string>("");
  const [contactVerif, setContactVerif] = useState<WebContactVerificationState | null>(
    data.contactVerification ?? null,
  );
  const [verifyModalOpen, setVerifyModalOpen] = useState<boolean>(
    Boolean(!data.isPreviewMode && data.contactVerification?.requiresVerification),
  );

  const roster = useMemo(() => {
    if (data.rosterStudents && data.rosterStudents.length > 0) {
      return data.rosterStudents;
    }
    return data.linkedStudents.map((st) => ({
      id: st.id,
      studentId: st.studentId,
      admissionNumber: "LINKED",
      studentName: st.studentName,
      className: st.className || "General",
      sectionName: st.sectionName || "A",
      rollNumber: null,
      guardianName: null,
      guardianPhone: null,
      subjectName: st.subjectName,
      isClassTeacher: st.isClassTeacher,
    }));
  }, [data.rosterStudents, data.linkedStudents]);

  const classFilterOptions = useMemo(() => {
    const set = new Set<string>();
    for (const r of roster) set.add(r.className);
    return Array.from(set).sort();
  }, [roster]);

  const filteredRoster = useMemo(() => {
    const query = rosterSearch.trim().toLowerCase();
    return roster.filter((st) => {
      if (rosterFilterClass !== "ALL" && st.className !== rosterFilterClass) return false;
      if (!query) return true;
      return (
        st.studentName.toLowerCase().includes(query) ||
        st.admissionNumber.toLowerCase().includes(query) ||
        st.className.toLowerCase().includes(query)
      );
    });
  }, [roster, rosterFilterClass, rosterSearch]);

  if (!data.linked || !data.teacher) {
    return (
      <div className="space-y-4">
        <PortalSchoolInfoBanner schoolInfo={data.schoolInfo} />
        <div className={`${CARD} text-center py-4`}>
          <BookOpen className="mx-auto h-10 w-10 text-[#7A38E5] dark:text-[#29D8F5]" />
          <h2 className="mt-3 text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            No Teacher Profile Linked Yet
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-xs text-[#475569] dark:text-[#94A3B8]">
            {data.isPreviewMode
              ? "Add a teacher via Staff Directory -> Add Teacher to preview the dedicated Teacher Portal."
              : "Your login account is not yet linked to a faculty profile. Contact your school administrator."}
          </p>
        </div>
      </div>
    );
  }

  const t = data.teacher;
  const defaultDate = data.attendanceDate ?? new Date().toISOString().slice(0, 10);
  const pendingLeavesCount = (data.leaveRequests ?? []).filter((l) => l.status === "PENDING").length;

  return (
    <div className="space-y-4">
      <PortalSchoolInfoBanner schoolInfo={data.schoolInfo} />

      {!data.isPreviewMode && contactVerif?.requiresVerification && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs dark:border-amber-700/70 dark:bg-amber-950/40">
          <div className="flex items-center gap-2 font-bold text-amber-900 dark:text-amber-200">
            <ShieldCheck className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>
              Verify your email ({contactVerif.emailVerified ? "Verified" : "Pending"}) &amp;
              mobile number ({contactVerif.phoneVerified ? "Verified" : "Pending"}) to complete
              your Teacher account setup.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setVerifyModalOpen(true)}
            className="rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-3.5 py-1.5 text-xs font-extrabold text-white shadow-xs hover:opacity-95"
          >
            Verify Now
          </button>
        </div>
      )}

      {data.isPreviewMode && data.teacherOptions && data.teacherOptions.length > 1 && (
        <div className={`${CARD} flex flex-wrap items-center justify-between gap-3 py-3`}>
          <span className="text-xs font-bold text-[#475569] dark:text-[#94A3B8]">
            Admin Preview · Viewing Teacher:
          </span>
          <div className="flex flex-wrap gap-1.5">
            {data.teacherOptions.slice(0, 6).map((opt) => (
              <Link
                key={opt.id}
                href={`/${schoolSlug}/teacher?teacherId=${encodeURIComponent(opt.id)}` as Route}
                className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                  opt.id === t.id
                    ? "bg-[#7A38E5] text-white"
                    : "border border-[#CBD5E1] bg-white text-[#1E293B] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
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
            <span className="text-xs font-bold text-[#475569] dark:text-[#94A3B8]">
              Faculty Profile
            </span>
            <BookOpen className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
          </div>
          <p className="mt-2 text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            {t.fullName}
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
            {t.employeeCode} · {t.designation}
          </p>
        </div>

        <div className={CARD}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#475569] dark:text-[#94A3B8]">
              Assigned Classes
            </span>
            <Clock className="h-4 w-4 text-[#1FA2FF] dark:text-[#29D8F5]" />
          </div>
          <p className="mt-2 text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            {data.classAssignments.length || t.assignedClasses.length} Assignments
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
            Weekly target load: {t.weeklyLoadPeriods} periods
          </p>
        </div>

        <div className={CARD}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#475569] dark:text-[#94A3B8]">
              Assigned Roster
            </span>
            <Users className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="mt-2 text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            {roster.length} Students
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
            {(data.todayAttendanceSessions ?? []).length} session(s) marked today
          </p>
        </div>

        <div className={CARD}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#475569] dark:text-[#94A3B8]">
              Exams &amp; Leave
            </span>
            <Calendar className="h-4 w-4 text-amber-600 dark:text-amber-400" />
          </div>
          <p className="mt-2 text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            {(data.assignedExamPapers ?? []).length} Exam Papers
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
            {pendingLeavesCount} pending leave · {t.department}
          </p>
        </div>
      </div>

      {/* Micro-structure Sub-Navigation */}
      <nav
        aria-label="Teacher Portal Sections"
        role="tablist"
        className="flex flex-wrap gap-2 rounded-2xl border border-[#F7F9FC] bg-white/90 p-2 dark:border-[#1E293B] dark:bg-[#0F172A]/90"
      >
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const selected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                selected
                  ? "bg-[#7A38E5] text-white shadow-xs"
                  : "text-[#475569] hover:bg-[#F3F5FC] hover:text-[#0F172A] dark:text-[#B5BCEA] dark:hover:bg-[#1C2043] dark:hover:text-[#F8FAFC]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Active Micro-View */}
      {activeTab === "overview" && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <section className={CARD}>
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              <BookOpen className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
              Class &amp; Subject Allocations
            </h2>
            {data.classAssignments.length === 0 ? (
              <p className="mt-4 text-xs text-[#475569] dark:text-[#94A3B8]">
                Assigned subjects: {t.subjects.join(", ") || "None yet"}
              </p>
            ) : (
              <div className="mt-4 space-y-2">
                {data.classAssignments.map((a) => (
                  <div key={a.id} className={`${SUBTLE} flex items-center justify-between gap-2`}>
                    <div>
                      <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        {a.className}
                        {a.sectionName ? ` - ${a.sectionName}` : ""} · {a.subjectName}
                      </p>
                      <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                        {a.academicYear}
                        {a.isClassTeacher ? " · Class Teacher" : ""}
                      </p>
                    </div>
                    <span className="font-bold text-[#7A38E5] dark:text-[#C4B5FD]">
                      {a.weeklyPeriods} periods/wk
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className={CARD}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                <GraduationCap className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                Assigned Class Student Roster ({filteredRoster.length})
              </h2>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#64748B] dark:text-[#94A3B8]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  aria-label="Search roster students"
                  placeholder="Search name or admission no..."
                  value={rosterSearch}
                  onChange={(e) => setRosterSearch(e.target.value)}
                  className={`${INPUT} pl-10`}
                />
              </div>
              <select
                aria-label="Filter roster by class"
                className={INPUT}
                value={rosterFilterClass}
                onChange={(e) => setRosterFilterClass(e.target.value)}
              >
                <option value="ALL">All Assigned Classes ({roster.length})</option>
                {classFilterOptions.map((cls) => (
                  <option key={cls} value={cls}>
                    {cls}
                  </option>
                ))}
              </select>
            </div>

            {filteredRoster.length === 0 ? (
              <p className="mt-4 text-xs text-[#475569] dark:text-[#94A3B8]">
                No students matched your current roster filter.
              </p>
            ) : (
              <div className="mt-3 space-y-2 max-h-72 overflow-y-auto pr-1">
                {filteredRoster.map((st) => (
                  <div
                    key={st.studentId}
                    className={`${SUBTLE} flex items-center justify-between gap-2`}
                  >
                    <div>
                      <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        {st.studentName}
                      </p>
                      <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                        {st.className} - {st.sectionName} · Adm {st.admissionNumber}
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
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              <Phone className="h-4 w-4 text-[#1FA2FF] dark:text-[#29D8F5]" />
              Guardian Contacts
            </h2>
            {data.linkedGuardians.length === 0 ? (
              <p className="mt-4 text-xs text-[#475569] dark:text-[#94A3B8]">
                Guardian contacts appear here once students and guardians are linked in the directory.
              </p>
            ) : (
              <div className="mt-4 space-y-2">
                {data.linkedGuardians.slice(0, 8).map((g) => (
                  <div key={g.id} className={`${SUBTLE} flex items-center justify-between`}>
                    <div>
                      <p className="font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        {g.guardianName}
                      </p>
                      <p className="text-[11px] text-[#475569] dark:text-[#94A3B8]">{g.phone}</p>
                    </div>
                    <span className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                      {g.relationType}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <PortalUpcomingEventsWidget
            title="Upcoming School Calendar"
            events={data.upcomingEvents}
          />
        </div>
      )}

      {activeTab === "timetable" && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <PortalTimetableWidget
            title="My Personal Teaching Timetable"
            slots={data.timetableSlots ?? []}
            classSpanTwo
          />
        </div>
      )}

      {activeTab === "attendance" && (
        <TeacherAttendanceMarkingPanel
          defaultDate={defaultDate}
          classAssignments={data.classAssignments}
          rosterStudents={roster}
          initialSessions={data.todayAttendanceSessions ?? []}
        />
      )}

      {activeTab === "marks" && (
        <TeacherExamMarksPanel
          assignedExamPapers={data.assignedExamPapers ?? []}
          existingExamMarks={data.existingExamMarks ?? []}
          rosterStudents={roster}
        />
      )}

      {activeTab === "notices" && (
        <div className="space-y-4">
          <TeacherLeaveAndNoticesPanel
            teacherId={t.id}
            defaultDate={defaultDate}
            initialLeaveRequests={data.leaveRequests ?? []}
            initialStudentLeaveRequests={data.studentLeaveRequests ?? []}
            initialNotifications={data.notifications ?? []}
            notices={data.notices ?? []}
          />
          <PortalUpcomingEventsWidget
            title="School Academic Calendar & Events"
            events={data.upcomingEvents}
          />
        </div>
      )}

      {!data.isPreviewMode && contactVerif && (
        <TeacherContactVerificationModal
          open={verifyModalOpen}
          initialState={contactVerif}
          onClose={() => setVerifyModalOpen(false)}
          onUpdated={(next) => setContactVerif(next)}
        />
      )}
    </div>
  );
}
