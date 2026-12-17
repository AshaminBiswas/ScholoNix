"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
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
import { StudentLeaveRequestsPanel } from "./student-leave-requests-panel";
import type { StudentLeaveApplicationItem } from "@/modules/school/portals";
import type { EffectiveTenantEntitlements } from "@/modules/platform/feature-engine";

interface AttendanceManagementWorkspaceProps {
  initialSnapshot: AttendanceWorkspaceSnapshot;
  initialAnalytics: AttendanceAnalytics;
  initialStudentLeaves?: StudentLeaveApplicationItem[];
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
  initialStudentLeaves = [],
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

  return (
    <div className="space-y-4">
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

      {/* TAB 4B: PARENT & STUDENT LEAVE APPLICATIONS */}
      {activeSection === "leaves" && (
        <StudentLeaveRequestsPanel
          initialRequests={initialStudentLeaves}
          canApproveRequests={permissions.canWrite}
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
