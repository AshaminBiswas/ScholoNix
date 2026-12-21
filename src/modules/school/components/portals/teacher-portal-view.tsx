"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import type { Route } from "next";
import {
  Award,
  BarChart3,
  Bell,
  BookMarked,
  BookOpen,
  Calendar,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Clock,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  Layers,
  Phone,
  ShieldCheck,
  Users,
} from "lucide-react";
import type { EffectiveTenantEntitlements } from "@/modules/platform/feature-engine";
import type {
  TeacherPortalPayload,
  TeacherQuestionBankItem,
} from "@/modules/school/portals";
import {
  TeacherContactVerificationModal,
  type WebContactVerificationState,
} from "./teacher-contact-verification-modal";
import { PortalUpcomingEventsWidget } from "./portal-events-timetable-widgets";
import {
  TeacherAttendanceMarkingPanel,
  TeacherExamMarksPanel,
  TeacherLeaveAndNoticesPanel,
} from "./teacher-portal-interactive-panels";
import {
  TeacherClassesRosterPanel,
  TeacherDailyClassesPanel,
  TeacherHomeworkPanel,
  TeacherWeeklyClassesPanel,
} from "./teacher-classes-panels";
import {
  TeacherMockExamsPanel,
  TeacherQuestionPaperBuilderPanel,
} from "./teacher-assessments-panels";
import {
  TeacherExamSchedulePanel,
  TeacherQuestionBankPanel,
} from "./teacher-question-bank-schedule-panels";
import { TeacherSubmissionsPanel } from "./teacher-submissions-panel";
import { TeacherEvaluationPanel } from "./teacher-evaluation-panel";
import {
  TeacherWorkspaceShell,
  type TeacherWorkspaceSection,
} from "./teacher-workspace-shell";
import { TEACHER_CARD, TEACHER_SUBTLE } from "./teacher-portal-styles";

function resolveTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good Morning";
  if (hour < 17) return "Good Afternoon";
  return "Good Evening";
}

function getTodayWeekdayKey(): string {
  const idx = new Date().getDay();
  const map: Record<number, string> = {
    1: "MONDAY",
    2: "TUESDAY",
    3: "WEDNESDAY",
    4: "THURSDAY",
    5: "FRIDAY",
    6: "SATURDAY",
  };
  return map[idx] ?? "MONDAY";
}

export interface TeacherPortalShellContextProps {
  school?: {
    id: string;
    name: string;
    slug: string;
    uniqueId?: string | null;
    code?: string | null;
    affiliationBoard?: string | null;
  };
  user?: {
    id: string;
    name: string;
    role: string;
    email?: string | null;
    phone?: string | null;
  };
  planName?: string;
  entitlements?: EffectiveTenantEntitlements;
}

export function TeacherPortalView({
  schoolSlug,
  data,
  school: shellSchool,
  user: shellUser,
  planName = "Starter",
  entitlements,
}: {
  schoolSlug: string;
  data: TeacherPortalPayload;
} & TeacherPortalShellContextProps) {
  const [activeSection, setActiveSection] = useState<TeacherWorkspaceSection>("overview");
  const [rosterSearchSeed, setRosterSearchSeed] = useState<string>("");
  const [contactVerif, setContactVerif] = useState<WebContactVerificationState | null>(
    data.contactVerification ?? null,
  );
  const [verifyModalOpen, setVerifyModalOpen] = useState<boolean>(
    Boolean(!data.isPreviewMode && data.contactVerification?.requiresVerification),
  );
  const [notifications, setNotifications] = useState(data.notifications ?? []);
  const [questionBankItems, setQuestionBankItems] = useState<TeacherQuestionBankItem[]>(
    data.questionBankItems ?? [],
  );
  const [seedSetQuestions, setSeedSetQuestions] = useState<TeacherQuestionBankItem[] | null>(null);

  const resolvedSchool = useMemo(
    () =>
      shellSchool ?? {
        id: schoolSlug,
        name: data.schoolInfo?.name ?? "School Workspace",
        slug: schoolSlug,
        uniqueId: null,
        code: data.schoolInfo?.code ?? null,
        affiliationBoard: data.schoolInfo?.affiliationBoard ?? null,
      },
    [data.schoolInfo, schoolSlug, shellSchool],
  );

  const resolvedUser = useMemo(
    () =>
      shellUser ?? {
        id: data.teacher?.id ?? "teacher-user",
        name: data.teacher?.fullName ?? "Teacher",
        role: data.isPreviewMode ? "SCHOOL_ADMIN" : "TEACHER",
        email: data.teacher?.email ?? null,
        phone: data.teacher?.phone ?? null,
      },
    [data.isPreviewMode, data.teacher, shellUser],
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

  const pendingTeacherLeavesCount = (data.leaveRequests ?? []).filter(
    (l) => l.status === "PENDING",
  ).length;
  const pendingStudentLeavesCount = (data.studentLeaveRequests ?? []).filter(
    (l) => l.status === "PENDING",
  ).length;

  const handleMarkNotificationsRead = async () => {
    try {
      const res = await fetch("/api/school/portals/teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "MARK_NOTIFICATION_READ", notificationId: "ALL" }),
      });
      if (res.ok) {
        setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      }
    } catch {
      // Ignore transient network failure
    }
  };

  if (!data.linked || !data.teacher) {
    return (
      <TeacherWorkspaceShell
        school={resolvedSchool}
        user={resolvedUser}
        planName={planName}
        entitlements={entitlements}
        activeSection="overview"
        onSelectSection={setActiveSection}
        notifications={notifications}
        onMarkNotificationsRead={() => void handleMarkNotificationsRead()}
      >
        <div className={`${TEACHER_CARD} py-10 text-center`}>
          <BookOpen className="mx-auto h-10 w-10 text-[#6D28D9] dark:text-[#A78BFA]" />
          <h2 className="mt-3 text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            No Teacher Profile Linked Yet
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-xs text-[#64748B] dark:text-[#94A3B8]">
            {data.isPreviewMode
              ? "Add a teacher via Staff Directory -> Add Teacher to preview the Teacher Panel."
              : "Your login account is not yet linked to a faculty profile. Contact your school administrator."}
          </p>
        </div>
      </TeacherWorkspaceShell>
    );
  }

  const t = data.teacher;
  const defaultDate = data.attendanceDate ?? new Date().toISOString().slice(0, 10);
  const todayKey = getTodayWeekdayKey();
  const timetableSlots = data.timetableSlots ?? [];
  const todaySlots = timetableSlots
    .filter((s) => s.dayOfWeek.trim().toUpperCase().startsWith(todayKey.slice(0, 3)))
    .sort((a, b) => a.periodNumber - b.periodNumber);

  const sessionsToday = data.todayAttendanceSessions ?? [];
  const totalMarkedToday = sessionsToday.reduce((sum, s) => sum + s.totalStudents, 0);
  const presentToday = sessionsToday.reduce((sum, s) => sum + s.presentCount, 0);
  const attendancePctToday =
    totalMarkedToday > 0 ? Math.round((presentToday / totalMarkedToday) * 100) : 0;

  const mockExams = data.mockExams ?? [];
  const questionPapers = data.questionPapers ?? [];
  const dailyClassLogs = data.dailyClassLogs ?? [];
  const homeworkList = data.homeworkAssignments ?? [];

  const maxWeeklyPeriods = Math.max(
    1,
    ...data.classAssignments.map((a) => a.weeklyPeriods || 0),
  );

  return (
    <TeacherWorkspaceShell
      school={resolvedSchool}
      user={resolvedUser}
      teacherName={t.fullName}
      teacherDesignation={`${t.department} · ${t.designation}`}
      teacherCode={t.employeeCode}
      academicSessionLabel={data.classAssignments[0]?.academicYear ?? "2026 – 2027"}
      planName={planName}
      entitlements={entitlements}
      activeSection={activeSection}
      onSelectSection={setActiveSection}
      notifications={notifications}
      onMarkNotificationsRead={() => void handleMarkNotificationsRead()}
      pendingStudentLeavesCount={pendingStudentLeavesCount}
      requiresVerification={Boolean(!data.isPreviewMode && contactVerif?.requiresVerification)}
      onOpenVerification={
        !data.isPreviewMode && contactVerif ? () => setVerifyModalOpen(true) : undefined
      }
      rosterStudents={roster}
      onSelectStudentFromSearch={(name) => setRosterSearchSeed(name)}
    >
      {/* Contact Verification Alert Banner */}
      {!data.isPreviewMode && contactVerif?.requiresVerification && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs dark:border-amber-700/70 dark:bg-amber-950/40">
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
            className="rounded-xl bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] px-3.5 py-1.5 text-xs font-extrabold text-white shadow-xs hover:opacity-95"
          >
            Verify Now
          </button>
        </div>
      )}

      {/* Admin Preview Teacher Switcher */}
      {data.isPreviewMode && data.teacherOptions && data.teacherOptions.length > 1 && (
        <div className={`${TEACHER_CARD} flex flex-wrap items-center justify-between gap-3 py-3`}>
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
                    ? "bg-[#6D28D9] text-white"
                    : "border border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A] dark:border-[#2E2A69] dark:bg-[#1E1B4B] dark:text-[#E2E8F0]"
                }`}
              >
                {opt.fullName} ({opt.department})
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* =========================================================================
          OVERVIEW / DASHBOARD (School-Panel Parity)
         ========================================================================= */}
      {activeSection === "overview" && (
        <div className="space-y-4">
          {/* Hero Greeting Banner */}
          <section className="relative overflow-hidden rounded-2xl border border-[#7C3AED]/30 bg-gradient-to-r from-[#4C1D95] via-[#3B2F9B] to-[#0EA5E9] p-5 sm:p-6 text-white shadow-sm dark:shadow-[0_14px_34px_rgba(76,29,149,0.28)]">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-white/10 blur-2xl"
            />
            <div className="relative flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div className="min-w-0">
                <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-white">
                  {resolveTimeGreeting()}, {t.fullName} <span aria-hidden="true">&#128075;</span>
                </h1>
                <p className="mt-1 text-xs sm:text-sm font-medium text-white/85">
                  <span className="font-bold text-white">
                    {resolvedSchool.name}
                    {resolvedSchool.affiliationBoard ? ` · ${resolvedSchool.affiliationBoard}` : ""}
                  </span>{" "}
                  · {t.employeeCode} · {t.designation}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0 text-xs">
                <div className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/15 px-3 py-1.5 font-semibold text-white backdrop-blur-xs">
                  <Calendar className="h-3.5 w-3.5 text-[#BAE6FD]" aria-hidden="true" />
                  <span>Weekly Load:</span>
                  <strong>{t.weeklyLoadPeriods} periods</strong>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveSection("attendance")}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-1.5 text-xs font-extrabold text-[#4C1D95] shadow-xs transition hover:bg-white/90 cursor-pointer"
                >
                  <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Mark Today&apos;s Attendance</span>
                </button>
              </div>
            </div>
          </section>

          {/* Row 1: 4 Tinted Gradient KPI Cards */}
          <section
            aria-label="Key teacher metrics"
            className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
          >
            <button
              type="button"
              onClick={() => setActiveSection("weekly-classes")}
              className="group text-left rounded-xl border border-[#8B5CF6]/30 bg-gradient-to-br from-[#8B5CF6]/12 via-white to-white p-4 shadow-xs transition hover:-translate-y-0.5 hover:border-[#8B5CF6]/60 cursor-pointer dark:border-[#8B5CF6]/35 dark:from-[#8B5CF6]/20 dark:via-[#1E1B4B] dark:to-[#111827]"
            >
              <div className="flex items-center justify-between">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#8B5CF6]/15 text-[#6D28D9] dark:bg-[#8B5CF6]/25 dark:text-[#A78BFA]">
                  <CalendarDays className="h-4.5 w-4.5" aria-hidden="true" />
                </span>
                <span className="text-[11px] font-semibold text-[#6D28D9] dark:text-[#A78BFA]">
                  {todaySlots.length} today
                </span>
              </div>
              <p className="mt-3 text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
                Assigned Classes
              </p>
              <p className="mt-0.5 text-2xl font-extrabold tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
                {data.classAssignments.length || t.assignedClasses.length}
              </p>
              <p className="mt-1 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                {t.weeklyLoadPeriods} target periods/wk
              </p>
            </button>

            <button
              type="button"
              onClick={() => setActiveSection("classes")}
              className="group text-left rounded-xl border border-[#0EA5E9]/30 bg-gradient-to-br from-[#0EA5E9]/12 via-white to-white p-4 shadow-xs transition hover:-translate-y-0.5 hover:border-[#0EA5E9]/60 cursor-pointer dark:border-[#0EA5E9]/35 dark:from-[#0EA5E9]/20 dark:via-[#1E1B4B] dark:to-[#111827]"
            >
              <div className="flex items-center justify-between">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0EA5E9]/15 text-[#0284C7] dark:bg-[#0EA5E9]/25 dark:text-[#38BDF8]">
                  <Users className="h-4.5 w-4.5" aria-hidden="true" />
                </span>
                <span className="text-[11px] font-semibold text-[#0284C7] dark:text-[#38BDF8]">
                  {homeworkList.length} homework
                </span>
              </div>
              <p className="mt-3 text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
                Assigned Roster
              </p>
              <p className="mt-0.5 text-2xl font-extrabold tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
                {roster.length} Students
              </p>
              <p className="mt-1 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                {t.subjects.slice(0, 2).join(", ") || "All subjects"}
              </p>
            </button>

            <button
              type="button"
              onClick={() => setActiveSection("attendance")}
              className="group text-left rounded-xl border border-[#10B981]/30 bg-gradient-to-br from-[#10B981]/12 via-white to-white p-4 shadow-xs transition hover:-translate-y-0.5 hover:border-[#10B981]/60 cursor-pointer dark:border-[#10B981]/35 dark:from-[#10B981]/20 dark:via-[#1E1B4B] dark:to-[#111827]"
            >
              <div className="flex items-center justify-between">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#10B981]/15 text-[#059669] dark:bg-[#10B981]/25 dark:text-[#34D399]">
                  <CheckCircle2 className="h-4.5 w-4.5" aria-hidden="true" />
                </span>
                <span className="text-[11px] font-semibold text-[#059669] dark:text-[#34D399]">
                  {sessionsToday.length} session(s)
                </span>
              </div>
              <p className="mt-3 text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
                Today&apos;s Attendance
              </p>
              <p className="mt-0.5 text-2xl font-extrabold tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
                {totalMarkedToday > 0 ? `${attendancePctToday}%` : "Pending"}
              </p>
              <p className="mt-1 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                {presentToday} present today · {dailyClassLogs.length} class logs
              </p>
            </button>

            <button
              type="button"
              onClick={() => setActiveSection("mock-exams")}
              className="group text-left rounded-xl border border-[#F59E0B]/30 bg-gradient-to-br from-[#F59E0B]/12 via-white to-white p-4 shadow-xs transition hover:-translate-y-0.5 hover:border-[#F59E0B]/60 cursor-pointer dark:border-[#F59E0B]/35 dark:from-[#F59E0B]/20 dark:via-[#1E1B4B] dark:to-[#111827]"
            >
              <div className="flex items-center justify-between">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#F59E0B]/15 text-[#D97706] dark:bg-[#F59E0B]/25 dark:text-[#FBBF24]">
                  <Award className="h-4.5 w-4.5" aria-hidden="true" />
                </span>
                <span className="text-[11px] font-semibold text-[#D97706] dark:text-[#FBBF24]">
                  {pendingTeacherLeavesCount + pendingStudentLeavesCount} leaves
                </span>
              </div>
              <p className="mt-3 text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
                Exams &amp; Papers
              </p>
              <p className="mt-0.5 text-2xl font-extrabold tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
                {(data.assignedExamPapers ?? []).length + mockExams.length}
              </p>
              <p className="mt-1 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                {mockExams.length} mock · {questionPapers.length} question papers
              </p>
            </button>
          </section>

          {/* Row 2: Period Load Analytics, Today's Schedule & Progress, Quick Actions (12-col) */}
          <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Period Distribution Bar Chart (5 cols) */}
            <div className={`${TEACHER_CARD} lg:col-span-5`}>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    Weekly Period Load
                  </h2>
                  <p className="mt-0.5 text-2xl font-extrabold tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
                    {t.weeklyLoadPeriods} Periods
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveSection("weekly-classes")}
                  className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-[11px] font-semibold text-[#6D28D9] dark:border-[#2E2A69] dark:bg-[#1E1B4B] dark:text-[#A78BFA]"
                >
                  Weekly Grid
                </button>
              </div>

              {data.classAssignments.length === 0 ? (
                <div className="mt-6 flex h-36 flex-col items-center justify-center rounded-xl border border-dashed border-[#E2E8F0] bg-[#F8FAFC] text-center dark:border-[#2E2A69] dark:bg-[#0B0F24]/60">
                  <BarChart3 className="h-6 w-6 text-[#94A3B8]" aria-hidden="true" />
                  <p className="mt-2 text-xs text-[#64748B] dark:text-[#94A3B8]">
                    No class allocations assigned yet.
                  </p>
                </div>
              ) : (
                <div className="mt-5 grid grid-cols-4 sm:grid-cols-6 gap-2.5 items-end h-36 pt-3">
                  {data.classAssignments.slice(0, 6).map((item) => {
                    const heightPct = Math.max(
                      18,
                      Math.round(((item.weeklyPeriods || 1) / maxWeeklyPeriods) * 100),
                    );
                    return (
                      <div
                        key={item.id}
                        className="flex flex-col items-center gap-1.5 h-full justify-end"
                      >
                        <span className="text-[10px] font-bold tabular-nums text-[#475569] dark:text-[#CBD5E1]">
                          {item.weeklyPeriods}p
                        </span>
                        <div className="w-full max-w-[34px] flex-1 flex items-end rounded-lg bg-[#F1F5F9] p-0.5 dark:bg-[#1E1B4B]/70">
                          <div
                            className="w-full rounded-md bg-gradient-to-t from-[#6D28D9] via-[#8B5CF6] to-[#0EA5E9] transition-all"
                            style={{ height: `${heightPct}%` }}
                          />
                        </div>
                        <span className="w-full truncate text-center text-[10px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                          {item.className}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Today's Classes & Readiness (4 cols) */}
            <div className={`${TEACHER_CARD} lg:col-span-4`}>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    Today&apos;s Classes
                  </h2>
                  <p className="mt-0.5 text-2xl font-extrabold tabular-nums text-[#10B981]">
                    {todaySlots.length > 0
                      ? `${todaySlots.length} Periods`
                      : `${data.classAssignments.length} Classes`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveSection("daily-classes")}
                  className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-[11px] font-semibold text-[#059669] dark:border-[#2E2A69] dark:bg-[#1E1B4B] dark:text-[#34D399]"
                >
                  Open Daily
                </button>
              </div>

              <div className="mt-4 space-y-2">
                {todaySlots.length > 0 ? (
                  todaySlots.slice(0, 3).map((slot) => (
                    <div
                      key={slot.id}
                      className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs dark:border-[#2E2A69] dark:bg-[#1E1B4B]/60"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          P{slot.periodNumber} · {slot.className} - {slot.sectionName}
                        </p>
                        <p className="truncate text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                          {slot.subjectName}
                          {slot.roomNumber ? ` · ${slot.roomNumber}` : ""}
                        </p>
                      </div>
                      <span className="shrink-0 font-mono text-[10px] font-bold text-[#6D28D9] dark:text-[#A78BFA]">
                        {slot.startTime}
                      </span>
                    </div>
                  ))
                ) : (
                  <p className="rounded-xl border border-dashed border-[#E2E8F0] p-4 text-center text-xs text-[#64748B] dark:border-[#2E2A69] dark:text-[#94A3B8]">
                    Use Daily Classes to log sessions for {t.subjects.join(", ") || "your subjects"}.
                  </p>
                )}
              </div>
            </div>

            {/* Quick Actions (3 cols) */}
            <div className={`${TEACHER_CARD} lg:col-span-3`}>
              <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                Quick Actions
              </h2>
              <div className="mt-3 space-y-2">
                {[
                  {
                    label: "Daily Classes",
                    section: "daily-classes" as const,
                    icon: Clock,
                    iconCls:
                      "bg-[#8B5CF6]/15 text-[#6D28D9] dark:bg-[#8B5CF6]/25 dark:text-[#A78BFA]",
                  },
                  {
                    label: "Conduct Mock Exam",
                    section: "mock-exams" as const,
                    icon: FileSpreadsheet,
                    iconCls:
                      "bg-[#0EA5E9]/15 text-[#0284C7] dark:bg-[#0EA5E9]/25 dark:text-[#38BDF8]",
                  },
                  {
                    label: "Exam Schedule",
                    section: "exam-schedule" as const,
                    icon: Calendar,
                    iconCls:
                      "bg-[#6D28D9]/15 text-[#6D28D9] dark:bg-[#6D28D9]/25 dark:text-[#C4B5FD]",
                  },
                  {
                    label: "Question Bank",
                    section: "question-bank" as const,
                    icon: Layers,
                    iconCls:
                      "bg-[#0EA5E9]/15 text-[#0284C7] dark:bg-[#0EA5E9]/25 dark:text-[#38BDF8]",
                  },
                  {
                    label: "Create Question Paper",
                    section: "question-papers" as const,
                    icon: FileText,
                    iconCls:
                      "bg-[#10B981]/15 text-[#059669] dark:bg-[#10B981]/25 dark:text-[#34D399]",
                  },
                  {
                    label: "Enter Exam Marks",
                    section: "marks" as const,
                    icon: Award,
                    iconCls:
                      "bg-[#F59E0B]/15 text-[#D97706] dark:bg-[#F59E0B]/25 dark:text-[#FBBF24]",
                  },
                  {
                    label: "Assign Homework",
                    section: "homework" as const,
                    icon: BookMarked,
                    iconCls:
                      "bg-[#EC4899]/15 text-[#DB2777] dark:bg-[#EC4899]/25 dark:text-[#F472B6]",
                  },
                ].map((action) => {
                  const Icon = action.icon;
                  return (
                    <button
                      key={action.label}
                      type="button"
                      onClick={() => setActiveSection(action.section)}
                      className="flex w-full items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs font-semibold text-[#0F172A] transition hover:border-[#8B5CF6] hover:bg-[#F5F3FF] cursor-pointer dark:border-[#2E2A69] dark:bg-[#1E1B4B]/60 dark:text-[#F8FAFC] dark:hover:bg-[#1E1B4B]"
                    >
                      <span className="flex items-center gap-2.5">
                        <span
                          className={`flex h-7 w-7 items-center justify-center rounded-lg ${action.iconCls}`}
                        >
                          <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                        </span>
                        <span>{action.label}</span>
                      </span>
                      <ChevronRight className="h-4 w-4 text-[#94A3B8]" aria-hidden="true" />
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Row 3: Quick Class Roster Preview, Upcoming School Calendar, Guardian Contacts */}
          <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {/* Roster Preview */}
            <div className={TEACHER_CARD}>
              <div className="mb-3 flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  <GraduationCap className="h-4 w-4 text-[#10B981]" />
                  <span>Class Roster ({roster.length})</span>
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveSection("classes")}
                  className="text-xs font-semibold text-[#6D28D9] hover:underline dark:text-[#A78BFA]"
                >
                  Open Roster
                </button>
              </div>
              {roster.length === 0 ? (
                <p className="py-6 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
                  No students assigned yet.
                </p>
              ) : (
                <div className="divide-y divide-[#E2E8F0] dark:divide-[#2E2A69]">
                  {roster.slice(0, 5).map((st) => (
                    <div
                      key={st.studentId}
                      className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          {st.studentName}
                        </p>
                        <p className="truncate text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                          {st.className} - {st.sectionName} · Adm {st.admissionNumber}
                        </p>
                      </div>
                      {st.isClassTeacher && (
                        <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                          Class Teacher
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Upcoming Events */}
            <PortalUpcomingEventsWidget
              title="Upcoming School Calendar"
              events={data.upcomingEvents}
            />

            {/* Guardian Contacts & Latest Notices */}
            <div className={TEACHER_CARD}>
              <div className="mb-3 flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  <Phone className="h-4 w-4 text-[#0EA5E9]" />
                  <span>Guardian Contacts</span>
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveSection("notices")}
                  className="text-xs font-semibold text-[#6D28D9] hover:underline dark:text-[#A78BFA]"
                >
                  Notices ({(data.notices ?? []).length})
                </button>
              </div>
              {data.linkedGuardians.length === 0 ? (
                <p className="py-6 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
                  Guardian contacts appear here once students and guardians are linked.
                </p>
              ) : (
                <div className="space-y-2">
                  {data.linkedGuardians.slice(0, 5).map((g) => (
                    <div
                      key={g.id}
                      className={`${TEACHER_SUBTLE} flex items-center justify-between py-2`}
                    >
                      <div>
                        <p className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          {g.guardianName}
                        </p>
                        <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">{g.phone}</p>
                      </div>
                      <span className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                        {g.relationType}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      {activeSection === "daily-classes" && (
        <TeacherDailyClassesPanel
          defaultDate={defaultDate}
          classAssignments={data.classAssignments}
          subjects={t.subjects}
          timetableSlots={timetableSlots}
          initialLogs={dailyClassLogs}
          onNavigateAttendance={() => setActiveSection("attendance")}
          onNavigateHomework={() => setActiveSection("homework")}
        />
      )}

      {activeSection === "weekly-classes" && (
        <TeacherWeeklyClassesPanel
          classAssignments={data.classAssignments}
          timetableSlots={timetableSlots}
        />
      )}

      {activeSection === "classes" && (
        <TeacherClassesRosterPanel
          classAssignments={data.classAssignments}
          subjects={t.subjects}
          roster={roster}
          initialSearch={rosterSearchSeed}
        />
      )}

      {activeSection === "homework" && (
        <TeacherHomeworkPanel
          defaultDate={defaultDate}
          classAssignments={data.classAssignments}
          subjects={t.subjects}
          rosterStudents={roster}
          initialHomework={homeworkList}
          initialDrafts={data.homeworkDrafts ?? []}
          initialSettings={data.homeworkSettings}
        />
      )}

      {activeSection === "attendance" && (
        <TeacherAttendanceMarkingPanel
          defaultDate={defaultDate}
          classAssignments={data.classAssignments}
          rosterStudents={roster}
          initialSessions={sessionsToday}
          isPreviewMode={data.isPreviewMode}
        />
      )}

      {activeSection === "exam-schedule" && (
        <TeacherExamSchedulePanel
          defaultDate={defaultDate}
          classAssignments={data.classAssignments}
          subjects={t.subjects}
          rosterStudents={roster}
          initialPapers={data.assignedExamPapers ?? []}
        />
      )}

      {activeSection === "mock-exams" && (
        <TeacherMockExamsPanel
          defaultDate={defaultDate}
          classAssignments={data.classAssignments}
          subjects={t.subjects}
          rosterStudents={roster}
          studentLeaveRequests={data.studentLeaveRequests ?? []}
          questionBankItems={questionBankItems}
          questionPapers={questionPapers}
          initialMockExams={mockExams}
        />
      )}

      {activeSection === "question-bank" && (
        <TeacherQuestionBankPanel
          classAssignments={data.classAssignments}
          subjects={t.subjects}
          rosterStudents={roster}
          items={questionBankItems}
          onChangeItems={setQuestionBankItems}
          onCreateSetFromSelected={(selected) => {
            setSeedSetQuestions(selected);
            setActiveSection("question-papers");
          }}
        />
      )}

      {activeSection === "question-papers" && (
        <TeacherQuestionPaperBuilderPanel
          schoolName={resolvedSchool.name}
          classAssignments={data.classAssignments}
          subjects={t.subjects}
          assignedExamPapers={data.assignedExamPapers ?? []}
          questionBankItems={questionBankItems}
          seedBankItems={seedSetQuestions}
          onClearSeed={() => setSeedSetQuestions(null)}
          initialQuestionPapers={questionPapers}
        />
      )}

      {activeSection === "submissions" && (
        <TeacherSubmissionsPanel
          onBackToExams={() => setActiveSection("mock-exams")}
          onEvaluateExam={() => setActiveSection("evaluation")}
        />
      )}

      {activeSection === "evaluation" && (
        <TeacherEvaluationPanel onBackToExams={() => setActiveSection("mock-exams")} />
      )}

      {activeSection === "marks" && (
        <TeacherExamMarksPanel
          assignedExamPapers={data.assignedExamPapers ?? []}
          existingExamMarks={data.existingExamMarks ?? []}
          rosterStudents={roster}
        />
      )}

      {activeSection === "leave" && (
        <TeacherLeaveAndNoticesPanel
          teacherId={t.id}
          defaultDate={defaultDate}
          initialLeaveRequests={data.leaveRequests ?? []}
          initialStudentLeaveRequests={data.studentLeaveRequests ?? []}
          initialNotifications={notifications}
          notices={data.notices ?? []}
          mode="leave"
        />
      )}

      {activeSection === "notices" && (
        <div className="space-y-4">
          <TeacherLeaveAndNoticesPanel
            teacherId={t.id}
            defaultDate={defaultDate}
            initialLeaveRequests={data.leaveRequests ?? []}
            initialStudentLeaveRequests={data.studentLeaveRequests ?? []}
            initialNotifications={notifications}
            notices={data.notices ?? []}
            mode="notices"
          />
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <PortalUpcomingEventsWidget
              title="School Academic Calendar & Events"
              events={data.upcomingEvents}
            />
            <section className={TEACHER_CARD}>
              <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                <Bell className="h-4 w-4 text-[#0EA5E9]" />
                <span>Guardian Contact Directory ({data.linkedGuardians.length})</span>
              </h2>
              {data.linkedGuardians.length === 0 ? (
                <p className="mt-4 text-xs text-[#64748B] dark:text-[#94A3B8]">
                  Guardian contacts appear here once students and guardians are linked.
                </p>
              ) : (
                <div className="mt-3 space-y-2 max-h-72 overflow-y-auto pr-1">
                  {data.linkedGuardians.map((g) => (
                    <div
                      key={g.id}
                      className={`${TEACHER_SUBTLE} flex items-center justify-between py-2`}
                    >
                      <div>
                        <p className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          {g.guardianName}
                        </p>
                        <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">{g.phone}</p>
                      </div>
                      <span className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                        {g.relationType}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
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
    </TeacherWorkspaceShell>
  );
}
