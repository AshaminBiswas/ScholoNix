"use client";

import React, { useEffect, useState } from "react";
import type {
  AcademicNavSection,
  AcademicWorkspaceSnapshot,
} from "@/modules/academics/types";
import type { EffectiveTenantEntitlements } from "@/modules/platform/feature-engine";
import type { CalendarEventType, SchoolCalendarEventRecord } from "@/modules/attendance/types";
import { AcademicYearsUnifiedPanel } from "./academic-years-unified-panel";
import {
  AcademicTimetablePanel,
  type TimetableMenubarTab,
} from "./academic-timetable-panel";
import { AcademicCalendarEventsPanel } from "./academic-calendar-events-panel";
import { AcademicClassesSectionsPanel } from "./academic-classes-sections-panel";
import {
  AcademicsOverviewDashboard,
  type AcademicQuickActionKey,
} from "./academics-overview-dashboard";
import {
  AcademicSubjectsGroupsHub,
  AcademicTeacherAssignmentsPanel,
} from "./academic-subjects-assignments-panels";

export function AcademicsManagementWorkspace({
  mode = "school",
  schoolId,
  initialSnapshot,
  initialSection = "overview",
  permissions,
  onNavigateSection,
}: {
  mode?: "school" | "platform";
  schoolId?: string;
  initialSnapshot: AcademicWorkspaceSnapshot;
  initialSection?: AcademicNavSection;
  permissions: {
    canWrite: boolean;
    canManageSettings: boolean;
  };
  entitlements?: EffectiveTenantEntitlements;
  onNavigateSection?: (sec: AcademicNavSection) => void;
}) {
  const apiBase =
    mode === "platform" && schoolId
      ? `/api/platform/schools/${encodeURIComponent(schoolId)}/academics`
      : "/api/school/academics";
  const [snapshot, setSnapshot] = useState<AcademicWorkspaceSnapshot>(initialSnapshot);
  const [section, setSection] = useState<AcademicNavSection>(initialSection);
  const [calendarEvents, setCalendarEvents] = useState<SchoolCalendarEventRecord[]>([]);
  const [loadingCalendarEvents, setLoadingCalendarEvents] = useState(mode === "school");
  const [calendarDefaultEventType, setCalendarDefaultEventType] =
    useState<CalendarEventType>("ACADEMIC");
  const [quickOpenSubjectAdd, setQuickOpenSubjectAdd] = useState(false);
  const [timetableSubTab, setTimetableSubTab] = useState<TimetableMenubarTab>("overview");

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);

  useEffect(() => {
    if (mode !== "school") {
      setLoadingCalendarEvents(false);
      return;
    }
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/school/attendance/calendar");
        const data = await res.json();
        if (active && res.ok && Array.isArray(data.events)) {
          setCalendarEvents(data.events as SchoolCalendarEventRecord[]);
        }
      } catch {
        // Ignore network error when offline/unit tests stub global fetch
      } finally {
        if (active) setLoadingCalendarEvents(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [mode]);

  // Quick action triggers into Classes & Sections / Years
  const [showAddClassForm, setShowAddClassForm] = useState(false);
  const [showAddSessionForm, setShowAddSessionForm] = useState(false);

  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const notify = (type: "ok" | "err", text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4000);
  };

  const handleSessionChange = async (year: string) => {
    setBusy(true);
    try {
      const res = await fetch(
        `${apiBase}?academicYear=${encodeURIComponent(year)}`,
      );
      const json = await res.json();
      if (res.ok && json?.snapshot) {
        setSnapshot(json.snapshot);
      }
    } finally {
      setBusy(false);
    }
  };

  const runMutationWithSnapshot = async (
    payload: Record<string, unknown>,
    okMsg: string,
  ): Promise<AcademicWorkspaceSnapshot | undefined> => {
    setBusy(true);
    try {
      const res = await fetch(apiBase, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message || "Update failed.");
      }
      setSnapshot(json.snapshot);
      notify("ok", okMsg);
      return json.snapshot as AcademicWorkspaceSnapshot;
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Action failed.");
      return undefined;
    } finally {
      setBusy(false);
    }
  };

  const runMutation = async (payload: Record<string, unknown>, okMsg: string) => {
    await runMutationWithSnapshot(payload, okMsg);
  };

  const switchSection = (next: AcademicNavSection) => {
    if (next !== "classes") {
      setShowAddClassForm(false);
    }
    if (next !== "years") {
      setShowAddSessionForm(false);
    }
    if (next !== "timetable") {
      setTimetableSubTab("overview");
    }
    setSection(next);
    onNavigateSection?.(next);
  };

  const handleQuickAction = (action: AcademicQuickActionKey) => {
    switch (action) {
      case "new-year":
        setShowAddSessionForm(true);
        switchSection("years");
        break;
      case "add-class":
        setShowAddClassForm(true);
        switchSection("classes");
        break;
      case "add-subject":
        setQuickOpenSubjectAdd(true);
        switchSection("subjects");
        break;
      case "assign-teacher":
        switchSection("assignments");
        break;
      case "create-timetable":
        setTimetableSubTab("create");
        switchSection("timetable");
        break;
      case "add-holiday":
        setCalendarDefaultEventType("HOLIDAY");
        switchSection("calendar");
        break;
      case "create-event":
      case "manage-visibility":
        setCalendarDefaultEventType("ACADEMIC");
        switchSection("events");
        break;
    }
  };

  return (
    <div className="space-y-4">
      {toast && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs font-bold ${
            toast.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/60 dark:text-emerald-300"
              : "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/60 dark:text-rose-300"
          }`}
        >
          {toast.text}
        </div>
      )}

      {/* TAB 0: ACADEMICS OVERVIEW DASHBOARD */}
      {section === "overview" && (
        <AcademicsOverviewDashboard
          snapshot={snapshot}
          events={calendarEvents}
          loadingEvents={loadingCalendarEvents}
          onNavigateSection={switchSection}
          onQuickAction={handleQuickAction}
        />
      )}

      {/* TAB 2 & 3: CLASSES & SECTIONS MANAGEMENT */}
      {(section === "classes" || section === "sections" || section === "explorer") && (
        <AcademicClassesSectionsPanel
          key={section === "sections" ? "sections-mode" : "classes-mode"}
          snapshot={snapshot}
          canWrite={permissions.canWrite}
          busy={busy}
          initialViewMode={section === "sections" ? "sections" : "classes"}
          defaultAddClassOpen={showAddClassForm}
          onMutate={runMutationWithSnapshot}
          onNavigateSection={switchSection}
        />
      )}

      {/* TAB 4: ACADEMIC YEARS & TERMS (Unified Single-Page Workspace) */}
      {section === "years" && (
        <AcademicYearsUnifiedPanel
          snapshot={snapshot}
          canManageSettings={permissions.canManageSettings}
          busy={busy}
          defaultAddYearOpen={showAddSessionForm}
          onSelectAcademicYear={handleSessionChange}
          onMutate={runMutation}
        />
      )}

      {/* TAB 5: SUBJECTS & GROUPS */}
      {section === "subjects" && (
        <AcademicSubjectsGroupsHub
          snapshot={snapshot}
          canWrite={permissions.canWrite}
          busy={busy}
          defaultAddOpen={quickOpenSubjectAdd}
          onMutate={runMutationWithSnapshot}
          onNavigateSection={switchSection}
        />
      )}

      {/* TAB 6: TEACHER ASSIGNMENTS */}
      {section === "assignments" && (
        <AcademicTeacherAssignmentsPanel
          snapshot={snapshot}
          canWrite={permissions.canWrite}
          busy={busy}
          onMutate={runMutation}
        />
      )}

      {/* TAB 7: BASIC TIMETABLE CREATION & PUBLICATION */}
      {section === "timetable" && (
        <AcademicTimetablePanel
          snapshot={snapshot}
          canWrite={permissions.canWrite}
          canManageSettings={permissions.canManageSettings}
          busy={busy}
          activeTab={timetableSubTab}
          onTabChange={setTimetableSubTab}
          onMutate={runMutation}
        />
      )}

      {/* TAB 8: ACADEMIC CALENDAR, WORKING DAYS & HOLIDAYS */}
      {section === "calendar" && (
        <AcademicCalendarEventsPanel
          snapshot={snapshot}
          canManageSettings={permissions.canManageSettings}
          canWrite={permissions.canWrite}
          busy={busy}
          sharedEvents={calendarEvents}
          sharedLoadingEvents={loadingCalendarEvents}
          onSharedEventsChange={setCalendarEvents}
          defaultEventType={calendarDefaultEventType}
          focusMode="calendar"
          onMutateStructure={runMutation}
        />
      )}

      {/* TAB 9: SCHOOL EVENTS & AUDIENCE VISIBILITY */}
      {section === "events" && (
        <AcademicCalendarEventsPanel
          snapshot={snapshot}
          canManageSettings={permissions.canManageSettings}
          canWrite={permissions.canWrite}
          busy={busy}
          sharedEvents={calendarEvents}
          sharedLoadingEvents={loadingCalendarEvents}
          onSharedEventsChange={setCalendarEvents}
          defaultEventType={calendarDefaultEventType}
          focusMode="events"
          onMutateStructure={runMutation}
        />
      )}
    </div>
  );
}
