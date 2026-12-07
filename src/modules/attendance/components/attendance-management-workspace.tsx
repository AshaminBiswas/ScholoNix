"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  History,
  LayoutDashboard,
  Settings,
  Users,
} from "lucide-react";
import { buildSchoolRoute } from "@/modules/school/utils/shell-props";
import {
  StudentKpiCard,
} from "@/modules/students/components/student-charts-and-cards";
import { computeAttendanceAnalytics } from "../calendar-utils";
import type {
  AttendanceAnalytics,
  AttendanceExtendedPolicyConfig,
  AttendanceNavSection,
  AttendancePolicyMode,
  AttendanceSessionMode,
  AttendanceSessionRecord,
  AttendanceSettingRecord,
  AttendanceWorkspaceSnapshot,
  SchoolCalendarEventRecord,
  StudentMarkStatus,
} from "../types";
import { AttendanceCalendarPanel } from "./attendance-calendar-panel";
import { AttendanceMonthlyReportPanel } from "./attendance-monthly-report-panel";
import { AttendanceCorrectionRequestsPanel } from "./attendance-correction-requests-panel";
import { AttendanceDashboardPanel } from "./attendance-dashboard-panel";
import { DailyAttendancePanel } from "./daily-attendance-panel";
import { AttendanceRegisterPanel } from "./attendance-register-panel";
import { AttendanceSettingsPanel } from "./attendance-settings-panel";
import type { EffectiveTenantEntitlements } from "@/modules/platform/feature-engine";

interface AttendanceManagementWorkspaceProps {
  initialSnapshot: AttendanceWorkspaceSnapshot;
  initialAnalytics: AttendanceAnalytics;
  initialSection: AttendanceNavSection;
  initialDate?: string;
  initialClassName?: string;
  initialSectionName?: string;
  entitlements?: EffectiveTenantEntitlements;
  permissions: {
    canWrite: boolean;
    canManageSettings: boolean;
    canManageCalendar: boolean;
    canExport?: boolean;
  };
}

export function AttendanceManagementWorkspace({
  initialSnapshot,
  initialAnalytics,
  initialSection,
  initialDate,
  initialClassName,
  initialSectionName,
  permissions,
}: AttendanceManagementWorkspaceProps) {
  const [snapshot, setSnapshot] = useState<AttendanceWorkspaceSnapshot>(initialSnapshot);
  const [analytics, setAnalytics] = useState<AttendanceAnalytics>(initialAnalytics);
  const [activeSection, setActiveSection] = useState<AttendanceNavSection>(initialSection);

  useEffect(() => {
    setActiveSection(initialSection);
  }, [initialSection]);

  useEffect(() => {
    const onWorkspaceTab = (ev: Event) => {
      const detail = (ev as CustomEvent<{ nav?: string; value?: string }>).detail;
      if (detail?.nav === "attendance" && detail.value) {
        setActiveSection(detail.value as AttendanceNavSection);
      }
    };
    window.addEventListener("scholonix:workspace-tab", onWorkspaceTab);
    return () => window.removeEventListener("scholonix:workspace-tab", onWorkspaceTab);
  }, []);

  const initialMatchedClass = initialClassName
    ? initialSnapshot.availableClasses.find(
        (c) => c.name.trim().toLowerCase() === initialClassName.trim().toLowerCase(),
      )
    : undefined;
  const startingClass = initialMatchedClass ?? initialSnapshot.availableClasses[0];
  const startingSection =
    (initialSectionName
      ? startingClass?.sections.find(
          (sec) => sec.trim().toLowerCase() === initialSectionName.trim().toLowerCase(),
        )
      : undefined) ??
    startingClass?.sections[0] ??
    "A";

  // Marking Controls
  const [selectedDate, setSelectedDate] = useState(initialSnapshot.selectedDate);
  const [sessionMode, setSessionMode] = useState<AttendanceSessionMode>(
    initialSnapshot.setting.attendanceMode === "EVERY_CLASS" ? "EVERY_CLASS" : "DAILY_START",
  );
  const [selectedClass, setSelectedClass] = useState(startingClass?.name ?? "");
  const [selectedSection, setSelectedSection] = useState(startingSection);
  const [selectedSubject, setSelectedSubject] = useState(
    startingClass?.subjects[0] ?? "Mathematics",
  );
  const [periodLabel, setPeriodLabel] = useState("P1");
  const [overrideHoliday, setOverrideHoliday] = useState(false);
  const [correctionReason, setCorrectionReason] = useState("");
  const [sessionNotes, setSessionNotes] = useState("");
  const [marksDraft, setMarksDraft] = useState<
    Record<string, { status: StudentMarkStatus; remarks: string }>
  >({});
  const [savingMarks, setSavingMarks] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Settings Draft
  const [policyMode, setPolicyMode] = useState<AttendancePolicyMode>(
    initialSnapshot.setting.attendanceMode,
  );
  const [timezone, setTimezone] = useState(initialSnapshot.setting.schoolTimezone);
  const [requireReasonOnEdit, setRequireReasonOnEdit] = useState(
    initialSnapshot.setting.requireReasonOnEdit,
  );
  const [allowTeacherAllClasses, setAllowTeacherAllClasses] = useState(
    initialSnapshot.setting.allowTeacherAllClasses,
  );
  const [lockAfterDays, setLockAfterDays] = useState(initialSnapshot.setting.lockAfterDays);
  const [savingSettings, setSavingSettings] = useState(false);

  useEffect(() => {
    setSnapshot(initialSnapshot);
    setAnalytics(initialAnalytics);
    setActiveSection(initialSection);
    setSelectedDate(initialSnapshot.selectedDate);
  }, [initialSnapshot, initialAnalytics, initialSection]);

  // Keep selected mode valid against school policy
  useEffect(() => {
    if (snapshot.setting.attendanceMode === "DAILY_START") {
      setSessionMode("DAILY_START");
    } else if (snapshot.setting.attendanceMode === "EVERY_CLASS") {
      setSessionMode("EVERY_CLASS");
    }
  }, [snapshot.setting.attendanceMode]);

  const activeClassObj = useMemo(
    () => snapshot.availableClasses.find((c) => c.name === selectedClass) ?? snapshot.availableClasses[0],
    [snapshot.availableClasses, selectedClass],
  );

  const activeClassTeacher = useMemo(() => {
    const map = activeClassObj?.classTeacherBySection;
    if (!map) return null;
    if (map[selectedSection]) return map[selectedSection];
    const targetSec = selectedSection.trim().toLowerCase();
    for (const [sec, teacher] of Object.entries(map)) {
      if (sec.trim().toLowerCase() === targetSec) return teacher;
    }
    return null;
  }, [activeClassObj, selectedSection]);

  const isCurrentUserClassTeacher = useMemo(() => {
    const clsName = (activeClassObj?.name ?? selectedClass).trim().toLowerCase();
    const secName = selectedSection.trim().toLowerCase();
    return snapshot.assignedSlots.some(
      (slot) =>
        slot.isClassTeacher &&
        slot.className.trim().toLowerCase() === clsName &&
        slot.sectionName.trim().toLowerCase() === secName,
    );
  }, [snapshot.assignedSlots, activeClassObj, selectedClass, selectedSection]);

  useEffect(() => {
    if (
      initialDate &&
      /^\d{4}-\d{2}-\d{2}$/.test(initialDate) &&
      initialDate !== initialSnapshot.selectedDate
    ) {
      void loadDateFromApi(initialDate);
    }
    // Only apply URL query initialDate on initial mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Students belonging to selected class + section
  const classStudents = useMemo(
    () =>
      snapshot.students.filter(
        (st) =>
          st.currentGrade === (activeClassObj?.name ?? selectedClass) &&
          st.currentSection === selectedSection,
      ),
    [snapshot.students, activeClassObj, selectedClass, selectedSection],
  );

  // Existing submitted session matching current selection
  const existingSession = useMemo(() => {
    const targetSub = sessionMode === "DAILY_START" ? "DAY_START" : selectedSubject;
    const targetPeriod = sessionMode === "DAILY_START" ? "DAY" : periodLabel;
    return (
      snapshot.sessionsOnDate.find(
        (s) =>
          s.attendanceDate === selectedDate &&
          s.mode === sessionMode &&
          s.className === (activeClassObj?.name ?? selectedClass) &&
          s.sectionName === selectedSection &&
          s.subjectName === targetSub &&
          s.periodLabel === targetPeriod,
      ) ?? null
    );
  }, [
    snapshot.sessionsOnDate,
    selectedDate,
    sessionMode,
    activeClassObj,
    selectedClass,
    selectedSection,
    selectedSubject,
    periodLabel,
  ]);

  // Hydrate marksDraft whenever existingSession or classStudents changes
  useEffect(() => {
    const prevMap = new Map((existingSession?.entries ?? []).map((e) => [e.studentId, e]));
    const next: Record<string, { status: StudentMarkStatus; remarks: string }> = {};
    for (const st of classStudents) {
      const prev = prevMap.get(st.id);
      next[st.id] = {
        status: prev?.status ?? "PRESENT",
        remarks: prev?.remarks ?? "",
      };
    }
    setMarksDraft(next);
    setSessionNotes(existingSession ? snapshot.sessionNotes?.[existingSession.id] ?? "" : "");
    setSaveError(null);
  }, [existingSession, classStudents, snapshot.sessionNotes]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3500);
  };

  const recompute = (nextSnap: AttendanceWorkspaceSnapshot) => {
    setSnapshot(nextSnap);
    setAnalytics(computeAttendanceAnalytics(nextSnap));
  };

  const loadDateFromApi = async (dateIso: string) => {
    setSelectedDate(dateIso);
    try {
      const res = await fetch(`/api/school/attendance?date=${encodeURIComponent(dateIso)}`);
      const data = await res.json();
      if (res.ok && data.snapshot) {
        setSnapshot(data.snapshot as AttendanceWorkspaceSnapshot);
        setAnalytics(data.analytics as AttendanceAnalytics);
      }
    } catch {
      // Ignore silent failure
    }
  };

  const switchSection = (sec: AttendanceNavSection) => {
    setActiveSection(sec);
    if (typeof window !== "undefined") {
      const subPath = sec === "mark" ? "attendance" : `attendance/${sec}`;
      const route = buildSchoolRoute(snapshot.schoolSlug, subPath);
      window.history.replaceState(null, "", route);
      window.dispatchEvent(
        new CustomEvent("scholonix:nav-sync", { detail: { path: route, tab: null } }),
      );
    }
  };

  const handleSubmitAttendance = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError(null);
    if (classStudents.length === 0) {
      setSaveError("No students enrolled in the selected class and section.");
      return;
    }

    setSavingMarks(true);
    try {
      const res = await fetch("/api/school/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          academicYear: snapshot.academicYear,
          attendanceDate: selectedDate,
          mode: sessionMode,
          className: activeClassObj?.name ?? selectedClass,
          sectionName: selectedSection,
          subjectName: sessionMode === "DAILY_START" ? "DAY_START" : selectedSubject,
          periodLabel: sessionMode === "DAILY_START" ? "DAY" : periodLabel,
          overrideHoliday,
          correctionReason: correctionReason.trim() || null,
          notes: sessionNotes.trim() || null,
          entries: classStudents.map((st) => ({
            studentId: st.id,
            status: marksDraft[st.id]?.status ?? "PRESENT",
            remarks: marksDraft[st.id]?.remarks || null,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSaveError(data?.error || "Unable to save attendance session.");
        return;
      }

      const saved = data.session as AttendanceSessionRecord;
      const otherSessions = snapshot.sessionsOnDate.filter((s) => s.id !== saved.id);
      const otherRecent = snapshot.recentSessions.filter((s) => s.id !== saved.id);
      const nextSessionNotes = { ...(snapshot.sessionNotes ?? {}) };
      if (typeof data.note === "string" && data.note.trim().length > 0) {
        nextSessionNotes[saved.id] = data.note;
      } else if (sessionNotes.trim().length > 0) {
        nextSessionNotes[saved.id] = sessionNotes.trim();
      } else {
        delete nextSessionNotes[saved.id];
      }

      recompute({
        ...snapshot,
        sessionsOnDate: [saved, ...otherSessions],
        recentSessions: [saved, ...otherRecent],
        sessionNotes: nextSessionNotes,
      });
      setCorrectionReason("");
      showToast(
        existingSession
          ? `Updated attendance (${data.correctionsLogged ?? 0} corrections logged)`
          : `Saved ${sessionMode === "DAILY_START" ? "Day-Start" : selectedSubject} attendance for ${saved.className}-${saved.sectionName}`,
      );
    } catch {
      setSaveError("Network error while saving attendance.");
    } finally {
      setSavingMarks(false);
    }
  };

  const handleSaveSettings = async (
    e: React.FormEvent,
    rotateToken = false,
    extendedPolicy?: AttendanceExtendedPolicyConfig,
  ) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const res = await fetch("/api/school/attendance/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          attendanceMode: policyMode,
          schoolTimezone: timezone,
          requireReasonOnEdit,
          allowTeacherAllClasses,
          lockAfterDays,
          rotateCalendarToken: rotateToken,
          ...(extendedPolicy ? { extendedPolicy } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data?.error || "Failed to update settings.");
        return;
      }
      const nextSetting = data.setting as AttendanceSettingRecord & {
        extendedPolicy?: AttendanceExtendedPolicyConfig;
      };
      recompute({
        ...snapshot,
        setting: nextSetting,
        ...(nextSetting.extendedPolicy ? { extendedPolicy: nextSetting.extendedPolicy } : {}),
      });
      showToast(rotateToken ? "Rotated calendar feed URL token" : "Attendance policy saved");
    } catch {
      showToast("Network error while saving settings.");
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSelectClassSectionFromDashboard = (
    className: string,
    sectionName: string,
    targetSection: "mark" | "sessions",
  ) => {
    setSelectedClass(className);
    setSelectedSection(sectionName);
    switchSection(targetSection);
  };

  const tabs: Array<{ id: AttendanceNavSection; label: string; icon: React.ReactNode }> = [
    { id: "dashboard", label: "Attendance Dashboard", icon: <LayoutDashboard className="h-3.5 w-3.5" /> },
    { id: "mark", label: "Daily Attendance", icon: <ClipboardCheck className="h-3.5 w-3.5" /> },
    { id: "sessions", label: "Attendance Register", icon: <BookOpen className="h-3.5 w-3.5" /> },
    { id: "corrections", label: "Correction Requests", icon: <History className="h-3.5 w-3.5" /> },
    { id: "reports", label: "Attendance Reports", icon: <BarChart3 className="h-3.5 w-3.5" /> },
    {
      id: "calendar",
      label: "Calendar & Google Sync",
      icon: <CalendarDays className="h-3.5 w-3.5" />,
    },
    ...(permissions.canManageSettings
      ? [{ id: "settings" as const, label: "Attendance Settings", icon: <Settings className="h-3.5 w-3.5" /> }]
      : []),
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 rounded-[20px] border border-[#DCE0F4] bg-gradient-to-r from-[#F6F2FF] via-white to-[#EFFAFF] p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between dark:border-[#1E293B] dark:from-[#1A1438] dark:via-[#0F172A] dark:to-[#0A2236]">
        <div className="flex items-center gap-3.5">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] text-white shadow-sm">
            <ClipboardCheck className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#7A38E5] dark:text-[#C4B5FD]">
              Attendance &amp; Academic Calendar &middot; {snapshot.schoolName}
            </p>
            <h1 className="mt-0.5 text-2xl font-extrabold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
              Class &amp; Subject Attendance
            </h1>
            <p className="mt-1 text-xs text-[#475569] dark:text-[#94A3B8]">
              Policy Mode:{" "}
              <strong className="text-[#0F172A] dark:text-[#CBEBFA]">
                {snapshot.setting.attendanceMode === "DAILY_START"
                  ? "Day-Start Roll Call Only"
                  : snapshot.setting.attendanceMode === "EVERY_CLASS"
                    ? "Every Class & Subject"
                    : "Flexible (Day-Start & Every Class)"}
              </strong>
              {snapshot.teacherRestrictedView && (
                <span className="ml-2 rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
                  Scoped to Assigned Classes &amp; Subjects
                </span>
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="date"
            aria-label="Attendance working date"
            value={selectedDate}
            onChange={(e) => loadDateFromApi(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900 dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-[#F8FAFC]"
          />
        </div>
      </div>

      {toast && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300"
        >
          {toast}
        </div>
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StudentKpiCard
          label="Sessions Marked Today"
          value={analytics.totalSessionsOnDate}
          subtitle={`${analytics.dailyStartSessionsCount} Day-Start · ${analytics.subjectSessionsCount} Subject`}
          tone="violet"
          icon={<ClipboardCheck className="h-4 w-4" />}
        />
        <StudentKpiCard
          label="Present Rate"
          value={`${analytics.presentRatePct}%`}
          subtitle={`${analytics.studentsMarkedOnDate} student marks recorded`}
          tone="emerald"
          icon={<CheckCircle2 className="h-4 w-4" />}
        />
        <StudentKpiCard
          label="Absent Alerts"
          value={analytics.absentCount}
          subtitle={`${analytics.correctionsCount} logged corrections`}
          tone="amber"
          icon={<Users className="h-4 w-4" />}
        />
        <StudentKpiCard
          label="Calendar Status"
          value={analytics.isSelectedDateHoliday ? "Holiday" : "Working Day"}
          subtitle={
            analytics.selectedDateHolidayTitle ||
            `${analytics.upcomingHolidaysCount} upcoming holidays`
          }
          tone="sky"
          icon={<CalendarDays className="h-4 w-4" />}
        />
      </div>

      {/* Zero-Reload Tabs */}
      <div
        role="tablist"
        aria-label="Attendance workspace tabs"
        className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-200 bg-slate-50/80 p-1.5 dark:border-[#1E293B] dark:bg-[#070C18]"
      >
        {tabs.map((tab) => {
          const active = activeSection === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => switchSection(tab.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                active
                  ? "bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] text-white shadow-sm"
                  : "text-slate-600 hover:bg-white/70 hover:text-[#7A38E5] dark:text-[#94A3B8] dark:hover:bg-[#0F172A]/60 dark:hover:text-[#F8FAFC]"
              }`}
            >
              {tab.icon}
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 0: ATTENDANCE DASHBOARD */}
      {activeSection === "dashboard" && (
        <AttendanceDashboardPanel
          snapshot={snapshot}
          analytics={analytics}
          onNavigate={switchSection}
          onSelectClassSection={handleSelectClassSectionFromDashboard}
        />
      )}

      {/* TAB 1: MARK ATTENDANCE */}
      {activeSection === "mark" && (
        <DailyAttendancePanel
          snapshot={snapshot}
          analytics={analytics}
          selectedDate={selectedDate}
          onChangeDate={loadDateFromApi}
          sessionMode={sessionMode}
          onChangeSessionMode={setSessionMode}
          selectedClass={activeClassObj?.name ?? selectedClass}
          onChangeClass={setSelectedClass}
          selectedSection={selectedSection}
          onChangeSection={setSelectedSection}
          selectedSubject={selectedSubject}
          onChangeSubject={setSelectedSubject}
          periodLabel={periodLabel}
          onChangePeriodLabel={setPeriodLabel}
          activeClassTeacher={activeClassTeacher}
          isCurrentUserClassTeacher={isCurrentUserClassTeacher}
          classStudents={classStudents}
          marksDraft={marksDraft}
          onChangeMarksDraft={setMarksDraft}
          existingSession={existingSession}
          correctionReason={correctionReason}
          onChangeCorrectionReason={setCorrectionReason}
          sessionNotes={sessionNotes}
          onChangeSessionNotes={setSessionNotes}
          overrideHoliday={overrideHoliday}
          onChangeOverrideHoliday={setOverrideHoliday}
          saveError={saveError}
          savingMarks={savingMarks}
          canWrite={permissions.canWrite}
          onSubmit={handleSubmitAttendance}
        />
      )}

      {/* TAB 2: SESSION REGISTER */}
      {activeSection === "sessions" && (
        <AttendanceRegisterPanel
          snapshot={snapshot}
          initialClassName={activeClassObj?.name ?? selectedClass}
          initialSectionName={selectedSection}
          canExport={permissions.canExport ?? true}
        />
      )}

      {/* TAB 2B: MONTHLY REPORT & CSV EXPORT */}
      {activeSection === "reports" && (
        <AttendanceMonthlyReportPanel
          availableClasses={snapshot.availableClasses}
          canExport={permissions.canExport ?? true}
          snapshot={snapshot}
        />
      )}

      {/* TAB 3: CALENDAR & GOOGLE SYNC */}
      {activeSection === "calendar" && (
        <AttendanceCalendarPanel
          schoolName={snapshot.schoolName}
          schoolSlug={snapshot.schoolSlug}
          calendarFeedToken={snapshot.setting.calendarFeedToken}
          googleOAuthConfigured={snapshot.googleOAuthConfigured}
          selectedDate={selectedDate}
          events={snapshot.calendarEvents}
          recentSessions={snapshot.recentSessions}
          canManageCalendar={permissions.canManageCalendar}
          onSelectDateForAttendance={(iso) => {
            loadDateFromApi(iso);
            switchSection("mark");
          }}
          onEventCreated={(ev: SchoolCalendarEventRecord) => {
            recompute({
              ...snapshot,
              calendarEvents: [...snapshot.calendarEvents, ev].sort((a, b) =>
                a.startDate.localeCompare(b.startDate),
              ),
            });
            showToast(`Added '${ev.title}' to school calendar`);
          }}
          onEventDeleted={(id) => {
            recompute({
              ...snapshot,
              calendarEvents: snapshot.calendarEvents.filter((e) => e.id !== id),
            });
            showToast("Removed calendar event");
          }}
        />
      )}

      {/* TAB 4: CORRECTIONS REQUEST QUEUE & AUDIT */}
      {activeSection === "corrections" && (
        <AttendanceCorrectionRequestsPanel
          sessions={snapshot.recentSessions}
          auditTrail={snapshot.corrections}
          canSubmitRequest={permissions.canWrite}
          canApproveRequests={permissions.canManageSettings}
          onCorrectionApplied={() => void loadDateFromApi(selectedDate)}
        />
      )}

      {/* TAB 5: ATTENDANCE POLICY SETTINGS */}
      {activeSection === "settings" && permissions.canManageSettings && (
        <AttendanceSettingsPanel
          policyMode={policyMode}
          onChangePolicyMode={setPolicyMode}
          timezone={timezone}
          onChangeTimezone={setTimezone}
          lockAfterDays={lockAfterDays}
          onChangeLockAfterDays={setLockAfterDays}
          requireReasonOnEdit={requireReasonOnEdit}
          onChangeRequireReasonOnEdit={setRequireReasonOnEdit}
          allowTeacherAllClasses={allowTeacherAllClasses}
          onChangeAllowTeacherAllClasses={setAllowTeacherAllClasses}
          extendedPolicy={snapshot.extendedPolicy}
          savingSettings={savingSettings}
          onSubmit={(e, ext) => handleSaveSettings(e, false, ext)}
          onRotateToken={(e) => handleSaveSettings(e, true)}
          onViewAuditLog={() => switchSection("corrections")}
        />
      )}
    </div>
  );
}
