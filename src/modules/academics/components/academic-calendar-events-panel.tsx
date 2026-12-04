"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AcademicCalendarHub } from "./academic-calendar-hub";
import type { AcademicWorkspaceSnapshot } from "@/modules/academics/types";
import type {
  CalendarEventType,
  SchoolCalendarEventRecord,
} from "@/modules/attendance/types";
import { SchoolEventsWorkspace } from "@/modules/school-events/components/school-events-workspace";

export function AcademicCalendarEventsPanel({
  snapshot,
  canManageSettings,
  canWrite,
  busy,
  onMutateStructure,
  sharedEvents,
  sharedLoadingEvents,
  onSharedEventsChange,
  defaultEventType = "ACADEMIC",
  focusMode = "calendar",
}: {
  snapshot: AcademicWorkspaceSnapshot;
  canManageSettings: boolean;
  canWrite: boolean;
  busy: boolean;
  onMutateStructure: (payload: Record<string, unknown>, message: string) => Promise<void>;
  sharedEvents?: SchoolCalendarEventRecord[];
  sharedLoadingEvents?: boolean;
  onSharedEventsChange?: React.Dispatch<React.SetStateAction<SchoolCalendarEventRecord[]>>;
  defaultEventType?: CalendarEventType;
  focusMode?: "calendar" | "events";
}) {
  const [internalEvents, setInternalEvents] = useState<SchoolCalendarEventRecord[]>([]);
  const [internalLoadingEvents, setInternalLoadingEvents] = useState(sharedEvents === undefined);
  const events = sharedEvents ?? internalEvents;
  const loadingEvents = sharedLoadingEvents ?? internalLoadingEvents;
  const setEvents = onSharedEventsChange ?? setInternalEvents;

  const refreshCalendarEvents = useCallback(async () => {
    try {
      const res = await fetch("/api/school/attendance/calendar", { cache: "no-store" });
      const data = await res.json();
      if (res.ok && Array.isArray(data.events)) {
        setEvents(data.events as SchoolCalendarEventRecord[]);
      }
    } catch {
      // Silent fallback on network error
    } finally {
      if (sharedEvents === undefined) {
        setInternalLoadingEvents(false);
      }
    }
  }, [setEvents, sharedEvents]);

  useEffect(() => {
    if (sharedEvents !== undefined) return;
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/school/attendance/calendar");
        const data = await res.json();
        if (active && res.ok && Array.isArray(data.events)) {
          setInternalEvents(data.events as SchoolCalendarEventRecord[]);
        }
      } catch {
        // Silent fetch failure fallback
      } finally {
        if (active) setInternalLoadingEvents(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [sharedEvents]);

  if (focusMode === "calendar") {
    return (
      <AcademicCalendarHub
        snapshot={snapshot}
        canManageSettings={canManageSettings}
        canWrite={canWrite}
        busy={busy}
        events={events}
        loadingEvents={loadingEvents}
        onEventsChange={setEvents}
        onMutateStructure={onMutateStructure}
        defaultEventType={defaultEventType}
      />
    );
  }

  return (
    <SchoolEventsWorkspace
      academicSnapshot={snapshot}
      calendarEvents={events}
      canWrite={canWrite}
      canManageSettings={canManageSettings}
      onSyncCalendarEvents={refreshCalendarEvents}
    />
  );
}
