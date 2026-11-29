"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  History,
  Settings,
  ShieldCheck,
  UserCheck,
  Users,
} from "lucide-react";
import { buildSchoolRoute } from "@/modules/school/utils/shell-props";
import {
  STUDENT_CARD_SURFACE,
  StudentKpiCard,
} from "@/modules/students/components/student-charts-and-cards";
import { computeAttendanceAnalytics } from "../calendar-utils";
import type {
  AttendanceAnalytics,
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

interface AttendanceManagementWorkspaceProps {
  initialSnapshot: AttendanceWorkspaceSnapshot;
  initialAnalytics: AttendanceAnalytics;
  initialSection: AttendanceNavSection;
  initialDate?: string;
  initialClassName?: string;
  initialSectionName?: string;
  permissions: {
    canWrite: boolean;
    canManageSettings: boolean;
    canManageCalendar: boolean;
  };
}

const MARK_OPTIONS: Array<{
  value: StudentMarkStatus;
  short: string;
  label: string;
  activeClass: string;
}> = [
  {
    value: "PRESENT",
    short: "P",
    label: "Present",
    activeClass: "bg-emerald-600 text-white border-emerald-600",
  },
  {
    value: "ABSENT",
    short: "A",
    label: "Absent",
    activeClass: "bg-rose-600 text-white border-rose-600",
  },
  {
    value: "LATE",
    short: "L",
    label: "Late",
    activeClass: "bg-amber-500 text-white border-amber-500",
  },
  {
    value: "HALF_DAY",
    short: "HD",
    label: "Half Day",
    activeClass: "bg-sky-600 text-white border-sky-600",
  },
  {
    value: "LEAVE",
    short: "LV",
    label: "Leave",
    activeClass: "bg-indigo-600 text-white border-indigo-600",
  },
  {
    value: "EXCUSED",
    short: "EX",
    label: "Excused",
    activeClass: "bg-slate-600 text-white border-slate-600",
  },
];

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
    setSaveError(null);
  }, [existingSession, classStudents]);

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
      window.history.replaceState(null, "", buildSchoolRoute(snapshot.schoolSlug, subPath));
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

      recompute({
        ...snapshot,
        sessionsOnDate: [saved, ...otherSessions],
        recentSessions: [saved, ...otherRecent],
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

  const handleSaveSettings = async (e: React.FormEvent, rotateToken = false) => {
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
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data?.error || "Failed to update settings.");
        return;
      }
      const nextSetting = data.setting as AttendanceSettingRecord;
      recompute({ ...snapshot, setting: nextSetting });
      showToast(rotateToken ? "Rotated calendar feed URL token" : "Attendance policy saved");
    } catch {
      showToast("Network error while saving settings.");
    } finally {
      setSavingSettings(false);
    }
  };

  const tabs: Array<{ id: AttendanceNavSection; label: string; icon: React.ReactNode }> = [
    { id: "mark", label: "Mark Attendance", icon: <ClipboardCheck className="h-3.5 w-3.5" /> },
    { id: "sessions", label: "Session Register", icon: <BookOpen className="h-3.5 w-3.5" /> },
    {
      id: "calendar",
      label: "Calendar & Google Sync",
      icon: <CalendarDays className="h-3.5 w-3.5" />,
    },
    { id: "corrections", label: "Corrections Audit", icon: <History className="h-3.5 w-3.5" /> },
    ...(permissions.canManageSettings
      ? [{ id: "settings" as const, label: "Attendance Policy", icon: <Settings className="h-3.5 w-3.5" /> }]
      : []),
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-indigo-600 dark:text-indigo-400">
            Attendance &amp; Academic Calendar &middot; {snapshot.schoolName}
          </p>
          <h1 className="mt-0.5 text-2xl font-bold tracking-tight text-slate-900 dark:text-[#F3F5FF]">
            Class &amp; Subject Attendance
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-[#9CA5C7]">
            Policy Mode:{" "}
            <strong className="text-slate-700 dark:text-[#D5DBFA]">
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

        <div className="flex items-center gap-2">
          <input
            type="date"
            aria-label="Attendance working date"
            value={selectedDate}
            onChange={(e) => loadDateFromApi(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900 dark:border-[#272B4D] dark:bg-[#141731] dark:text-[#F3F5FF]"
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
        className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-200 bg-slate-50/80 p-1.5 dark:border-[#272B4D] dark:bg-[#0D0F24]"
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
              className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                active
                  ? "bg-white text-indigo-700 shadow-xs dark:bg-[#141731] dark:text-indigo-300"
                  : "text-slate-600 hover:bg-white/60 hover:text-slate-900 dark:text-[#9CA5C7] dark:hover:bg-[#141731]/60 dark:hover:text-[#F3F5FF]"
              }`}
            >
              {tab.icon}
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: MARK ATTENDANCE */}
      {activeSection === "mark" && (
        <form onSubmit={handleSubmitAttendance} className={`${STUDENT_CARD_SURFACE} space-y-5 p-5`}>
          {/* Mode + Class + Section + Subject Toolbar */}
          <div className="flex flex-col gap-4 border-b border-slate-100 pb-4 dark:border-[#272B4D]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              {snapshot.setting.attendanceMode === "BOTH" ? (
                <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-[#272B4D] dark:bg-[#0D0F24]">
                  <button
                    type="button"
                    onClick={() => setSessionMode("DAILY_START")}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      sessionMode === "DAILY_START"
                        ? "bg-gradient-to-r from-[#663CF6] to-[#4F27E8] text-white shadow-xs"
                        : "text-slate-600 dark:text-[#9CA5C7]"
                    }`}
                  >
                    Day-Start Class Only
                  </button>
                  <button
                    type="button"
                    onClick={() => setSessionMode("EVERY_CLASS")}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      sessionMode === "EVERY_CLASS"
                        ? "bg-gradient-to-r from-[#663CF6] to-[#4F27E8] text-white shadow-xs"
                        : "text-slate-600 dark:text-[#9CA5C7]"
                    }`}
                  >
                    Every Class &amp; Subject
                  </button>
                </div>
              ) : (
                <div className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-700 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-300">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  School Policy:{" "}
                  {snapshot.setting.attendanceMode === "DAILY_START"
                    ? "Day-Start Roll Call Only"
                    : "Every Class & Subject Period"}
                </div>
              )}

              {permissions.canWrite && classStudents.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setMarksDraft((prev) => {
                      const next = { ...prev };
                      for (const st of classStudents) {
                        next[st.id] = {
                          status: "PRESENT",
                          remarks: next[st.id]?.remarks ?? "",
                        };
                      }
                      return next;
                    })
                  }
                  className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-[#272B4D] dark:bg-[#0D0F24] dark:text-[#D5DBFA]"
                >
                  Mark All Present
                </button>
              )}
            </div>

            {snapshot.availableClasses.length === 0 ? (
              <div className="rounded-xl border border-dashed border-amber-300 bg-amber-50/70 p-4 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                No classes or subjects are currently assigned to your teacher profile. Ask your
                Principal or Admin to assign your classes under{" "}
                <strong>Academics &rarr; Teachers</strong>.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-[#9CA5C7]">
                    Class / Grade
                  </label>
                  <select
                    aria-label="Select class"
                    value={activeClassObj?.name ?? selectedClass}
                    onChange={(e) => {
                      const nextCls = snapshot.availableClasses.find(
                        (c) => c.name === e.target.value,
                      );
                      setSelectedClass(e.target.value);
                      if (nextCls?.sections[0]) setSelectedSection(nextCls.sections[0]);
                      if (nextCls?.subjects[0]) setSelectedSubject(nextCls.subjects[0]);
                    }}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-[#272B4D] dark:bg-[#0D0F24] dark:text-[#F3F5FF]"
                  >
                    {snapshot.availableClasses.map((cls) => (
                      <option key={cls.name} value={cls.name}>
                        {cls.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-[#9CA5C7]">
                    Section
                  </label>
                  <select
                    aria-label="Select section"
                    value={selectedSection}
                    onChange={(e) => setSelectedSection(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-[#272B4D] dark:bg-[#0D0F24] dark:text-[#F3F5FF]"
                  >
                    {(activeClassObj?.sections ?? ["A"]).map((sec) => (
                      <option key={sec} value={sec}>
                        Section {sec}
                      </option>
                    ))}
                  </select>
                </div>

                {sessionMode === "EVERY_CLASS" && (
                  <>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-[#9CA5C7]">
                        Subject
                      </label>
                      <select
                        aria-label="Select subject"
                        value={selectedSubject}
                        onChange={(e) => setSelectedSubject(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-[#272B4D] dark:bg-[#0D0F24] dark:text-[#F3F5FF]"
                      >
                        {(activeClassObj?.subjects.length
                          ? activeClassObj.subjects
                          : ["General"]
                        ).map((sub) => (
                          <option key={sub} value={sub}>
                            {sub}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-[#9CA5C7]">
                        Period / Slot
                      </label>
                      <select
                        aria-label="Select period"
                        value={periodLabel}
                        onChange={(e) => setPeriodLabel(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-[#272B4D] dark:bg-[#0D0F24] dark:text-[#F3F5FF]"
                      >
                        {["P1", "P2", "P3", "P4", "P5", "P6", "P7", "P8"].map((p) => (
                          <option key={p} value={p}>
                            Period {p.slice(1)}
                          </option>
                        ))}
                      </select>
                    </div>
                  </>
                )}
              </div>
            )}

            {activeClassObj && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#D8DEFA]/80 bg-[#FAF8FE]/80 px-3 py-2 text-xs dark:border-[#2C3159] dark:bg-[#10142C]/80">
                <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-[#DCE1F9]">
                  <UserCheck
                    className="h-3.5 w-3.5 shrink-0 text-[#663CF6] dark:text-[#C4B5FD]"
                    aria-hidden="true"
                  />
                  <span className="font-semibold text-slate-500 dark:text-[#9CA5C7]">
                    Class Teacher:
                  </span>
                  <strong className="font-black text-slate-900 dark:text-[#F3F5FF]">
                    {activeClassTeacher || "Unassigned"}
                  </strong>
                </span>
                {isCurrentUserClassTeacher && (
                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
                    Your Assigned Class Section
                  </span>
                )}
              </div>
            )}
          </div>

          {analytics.isSelectedDateHoliday && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
              <span className="flex items-center gap-2 font-semibold">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                {selectedDate} is marked as a Holiday ({analytics.selectedDateHolidayTitle}).
              </span>
              <label className="inline-flex cursor-pointer items-center gap-1.5 font-bold">
                <input
                  type="checkbox"
                  checked={overrideHoliday}
                  onChange={(e) => setOverrideHoliday(e.target.checked)}
                />
                Override Holiday &amp; Mark Anyway
              </label>
            </div>
          )}

          {saveError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
              {saveError}
            </div>
          )}

          {/* Student Roster Grid */}
          {classStudents.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 p-10 text-center text-xs text-slate-500 dark:border-[#272B4D] dark:text-[#8E96BC]">
              No active students found in {activeClassObj?.name ?? selectedClass} Section{" "}
              {selectedSection}.
            </div>
          ) : (
            <div
              tabIndex={0}
              role="region"
              aria-label="Class attendance student roster"
              className="overflow-x-auto max-h-[34rem] rounded-xl"
            >
              <table className="w-full border-separate border-spacing-0 text-left text-xs">
                <thead className="sticky top-0 z-10 bg-white/95 backdrop-blur-sm dark:bg-[#141731]/95">
                  <tr className="border-b border-slate-100 text-[11px] font-semibold uppercase text-slate-500 dark:border-[#272B4D] dark:text-[#8E96BC]">
                    <th scope="col" className="py-2.5 pr-4">Roll / Adm No</th>
                    <th scope="col" className="py-2.5 pr-4">Student Name</th>
                    <th scope="col" className="py-2.5 pr-4">Status</th>
                    <th scope="col" className="py-2.5">Remarks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#272B4D]">
                  {classStudents.map((st) => {
                    const current = marksDraft[st.id] ?? { status: "PRESENT", remarks: "" };
                    return (
                      <tr key={st.id}>
                        <td className="py-2.5 pr-4 font-mono text-[11px] text-slate-600 dark:text-[#B4BCE0]">
                          {st.rollNumber || st.admissionNumber}
                        </td>
                        <th scope="row" className="py-2.5 pr-4 font-semibold text-slate-900 dark:text-[#F3F5FF]">
                          <Link
                            href={buildSchoolRoute(
                              snapshot.schoolSlug,
                              `students/profile/${encodeURIComponent(st.id)}?tab=attendance`,
                            )}
                            className="inline-flex items-center gap-1 text-slate-900 underline-offset-4 transition hover:text-[#663CF6] hover:underline dark:text-[#F3F5FF] dark:hover:text-[#C4B5FD]"
                          >
                            <span>{st.studentName}</span>
                            <ArrowUpRight className="h-3 w-3 shrink-0 opacity-60" aria-hidden="true" />
                          </Link>
                        </th>
                        <td className="py-2.5 pr-4">
                          <div className="flex flex-wrap gap-1">
                            {MARK_OPTIONS.map((opt) => {
                              const isSelected = current.status === opt.value;
                              return (
                                <button
                                  key={opt.value}
                                  type="button"
                                  disabled={!permissions.canWrite}
                                  title={opt.label}
                                  onClick={() =>
                                    setMarksDraft((prev) => ({
                                      ...prev,
                                      [st.id]: { ...current, status: opt.value },
                                    }))
                                  }
                                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                                    isSelected
                                      ? opt.activeClass
                                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-[#272B4D] dark:bg-[#0D0F24] dark:text-[#B4BCE0]"
                                  }`}
                                >
                                  {opt.short}
                                </button>
                              );
                            })}
                          </div>
                        </td>
                        <td className="py-2.5">
                          <input
                            type="text"
                            disabled={!permissions.canWrite}
                            value={current.remarks}
                            onChange={(e) =>
                              setMarksDraft((prev) => ({
                                ...prev,
                                [st.id]: { ...current, remarks: e.target.value },
                              }))
                            }
                            placeholder="Optional note..."
                            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs dark:border-[#272B4D] dark:bg-[#0D0F24] dark:text-[#F3F5FF]"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {permissions.canWrite && classStudents.length > 0 && (
            <div className="flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between dark:border-[#272B4D]">
              {existingSession ? (
                <input
                  type="text"
                  value={correctionReason}
                  onChange={(e) => setCorrectionReason(e.target.value)}
                  placeholder={
                    snapshot.setting.requireReasonOnEdit
                      ? "Correction reason required if changing any student status..."
                      : "Optional correction note..."
                  }
                  className="flex-1 rounded-xl border border-amber-200 bg-amber-50/40 px-3 py-2 text-xs text-slate-900 dark:border-amber-500/30 dark:bg-[#0D0F24] dark:text-[#F3F5FF]"
                />
              ) : (
                <p className="text-xs text-slate-500 dark:text-[#9CA5C7]">
                  Ready to submit {classStudents.length} student attendance records for{" "}
                  {selectedDate}.
                </p>
              )}

              <button
                type="submit"
                disabled={savingMarks}
                className="rounded-xl bg-gradient-to-r from-[#663CF6] to-[#4F27E8] px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:opacity-95 disabled:opacity-60 cursor-pointer"
              >
                {savingMarks
                  ? "Saving..."
                  : existingSession
                    ? "Update Submitted Session"
                    : "Submit Attendance"}
              </button>
            </div>
          )}
        </form>
      )}

      {/* TAB 2: SESSION REGISTER */}
      {activeSection === "sessions" && (
        <div className={`${STUDENT_CARD_SURFACE} p-5`}>
          <h2 className="mb-1 text-sm font-bold text-slate-900 dark:text-[#F3F5FF]">
            Recent Attendance Sessions
          </h2>
          <p className="mb-4 text-xs text-slate-500 dark:text-[#9CA5C7]">
            Every Day-Start and Class/Subject attendance register marked across the school.
          </p>
          {snapshot.recentSessions.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-[#8E96BC]">
              No attendance sessions recorded yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-[11px] font-semibold uppercase text-slate-500 dark:border-[#272B4D] dark:text-[#8E96BC]">
                    <th className="py-2 pr-4">Date</th>
                    <th className="py-2 pr-4">Mode</th>
                    <th className="py-2 pr-4">Class &amp; Subject</th>
                    <th className="py-2 pr-4">Marked By</th>
                    <th className="py-2 text-right">P / A / L / LV</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#272B4D]">
                  {snapshot.recentSessions.map((sess) => (
                    <tr key={sess.id}>
                      <td className="py-2.5 pr-4 font-mono text-slate-700 dark:text-[#D5DBFA]">
                        {sess.attendanceDate}
                      </td>
                      <td className="py-2.5 pr-4">
                        <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
                          {sess.mode === "DAILY_START" ? "Day-Start" : `Class (${sess.periodLabel})`}
                        </span>
                      </td>
                      <td className="py-2.5 pr-4 font-semibold text-slate-900 dark:text-[#F3F5FF]">
                        {sess.className}-{sess.sectionName}{" "}
                        <span className="font-normal text-slate-500 dark:text-[#9CA5C7]">
                          &middot; {sess.subjectName}
                        </span>
                      </td>
                      <td className="py-2.5 pr-4 text-slate-600 dark:text-[#B4BCE0]">
                        {sess.markedByName}
                      </td>
                      <td className="py-2.5 text-right font-mono font-semibold text-slate-800 dark:text-[#F3F5FF]">
                        {sess.presentCount} / {sess.absentCount} / {sess.lateCount} /{" "}
                        {sess.leaveCount}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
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

      {/* TAB 4: CORRECTIONS AUDIT */}
      {activeSection === "corrections" && (
        <div className={`${STUDENT_CARD_SURFACE} p-5`}>
          <h2 className="mb-1 text-sm font-bold text-slate-900 dark:text-[#F3F5FF]">
            Attendance Correction Audit Trail
          </h2>
          <p className="mb-4 text-xs text-slate-500 dark:text-[#9CA5C7]">
            Tamper-resistant log of every attendance status edit with actor, timestamp, and reason.
          </p>
          {snapshot.corrections.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-[#8E96BC]">
              No post-submission edits recorded yet.
            </p>
          ) : (
            <div className="space-y-2">
              {snapshot.corrections.map((c) => (
                <div
                  key={c.id}
                  className="flex flex-col gap-1 rounded-xl border border-slate-100 bg-slate-50/70 p-3 text-xs sm:flex-row sm:items-center sm:justify-between dark:border-[#272B4D] dark:bg-[#0D0F24]"
                >
                  <div>
                    <span className="font-bold text-slate-900 dark:text-[#F3F5FF]">
                      {c.studentName}
                    </span>{" "}
                    <span className="font-mono text-[11px] text-slate-500">
                      ({c.attendanceDate})
                    </span>
                    <p className="mt-0.5 text-[11px] text-slate-600 dark:text-[#B4BCE0]">
                      Changed <strong>{c.previousStatus}</strong> &rarr;{" "}
                      <strong>{c.newStatus}</strong> &middot; Reason: {c.reason}
                    </p>
                  </div>
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-[#8E96BC]">
                    By {c.correctedByName}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: ATTENDANCE POLICY SETTINGS */}
      {activeSection === "settings" && permissions.canManageSettings && (
        <form
          onSubmit={(e) => handleSaveSettings(e, false)}
          className={`${STUDENT_CARD_SURFACE} space-y-5 p-5`}
        >
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-[#F3F5FF]">
              School Attendance Mode &amp; Policy
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-[#9CA5C7]">
              Configure whether teachers mark attendance for every class/subject, only Day-Start roll call, or both.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {(
              [
                {
                  id: "DAILY_START",
                  title: "Only Day-Start Class",
                  desc: "Single morning roll call per class & section. Syncs directly to Student 360° daily attendance.",
                },
                {
                  id: "EVERY_CLASS",
                  title: "Every Class & Subject",
                  desc: "Period-by-period attendance for every scheduled class and assigned subject.",
                },
                {
                  id: "BOTH",
                  title: "Allow Both Modes",
                  desc: "Class teachers take Day-Start roll call while subject teachers mark period attendance.",
                },
              ] as Array<{ id: AttendancePolicyMode; title: string; desc: string }>
            ).map((opt) => {
              const selected = policyMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPolicyMode(opt.id)}
                  className={`rounded-2xl border p-4 text-left transition ${
                    selected
                      ? "border-indigo-500 bg-indigo-50/70 ring-2 ring-indigo-500/20 dark:border-indigo-400 dark:bg-indigo-500/15"
                      : "border-slate-200 bg-white hover:border-indigo-300 dark:border-[#272B4D] dark:bg-[#0D0F24]"
                  }`}
                >
                  <p className="text-xs font-bold text-slate-900 dark:text-[#F3F5FF]">{opt.title}</p>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-600 dark:text-[#B4BCE0]">
                    {opt.desc}
                  </p>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-[#D5DBFA]">
                School Timezone
              </label>
              <input
                type="text"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-[#272B4D] dark:bg-[#0D0F24] dark:text-[#F3F5FF]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-[#D5DBFA]">
                Lock Window (Days)
              </label>
              <input
                type="number"
                min={0}
                max={90}
                value={lockAfterDays}
                onChange={(e) => setLockAfterDays(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-[#272B4D] dark:bg-[#0D0F24] dark:text-[#F3F5FF]"
              />
            </div>
          </div>

          <div className="space-y-2.5 text-xs">
            <label className="flex items-center gap-2 text-slate-700 dark:text-[#D5DBFA]">
              <input
                type="checkbox"
                checked={requireReasonOnEdit}
                onChange={(e) => setRequireReasonOnEdit(e.target.checked)}
              />
              Require correction reason when modifying already submitted attendance
            </label>
            <label className="flex items-center gap-2 text-slate-700 dark:text-[#D5DBFA]">
              <input
                type="checkbox"
                checked={allowTeacherAllClasses}
                onChange={(e) => setAllowTeacherAllClasses(e.target.checked)}
              />
              Allow teachers to mark substitute/all classes (when unchecked, teachers only mark their assigned classes &amp; subjects)
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4 dark:border-[#272B4D]">
            <button
              type="button"
              onClick={(e) => handleSaveSettings(e, true)}
              className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-[#272B4D] dark:bg-[#0D0F24] dark:text-[#D5DBFA]"
            >
              Rotate Google Calendar Feed Token
            </button>
            <button
              type="submit"
              disabled={savingSettings}
              className="rounded-xl bg-indigo-600 px-5 py-2 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {savingSettings ? "Saving..." : "Save Attendance Policy"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
