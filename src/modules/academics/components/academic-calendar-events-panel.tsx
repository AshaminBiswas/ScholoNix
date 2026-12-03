"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  MapPin,
  Plus,
  Shield,
  Trash2,
} from "lucide-react";
import { STUDENT_CARD_SURFACE } from "@/modules/students/components/student-charts-and-cards";
import {
  CALENDAR_AUDIENCE_ROLES,
  DEFAULT_WORKING_DAYS_CONFIG,
  TIMETABLE_DAYS,
  calculateWorkingDaysSummary,
  type AcademicWeekdayKey,
  type CalendarAudienceRole,
} from "@/modules/academics/calendar-utils";
import type { AcademicWorkspaceSnapshot } from "@/modules/academics/types";
import { CALENDAR_EVENT_TYPES } from "@/modules/attendance/schemas";
import type {
  CalendarEventType,
  SchoolCalendarEventRecord,
} from "@/modules/attendance/types";

const INPUT_CLS =
  "w-full rounded-xl border border-[#CAD0EB] bg-white px-3 py-2 text-xs font-semibold text-[#08093B] focus:border-[#663CF6] focus:outline-none dark:border-[#313761] dark:bg-[#10142C] dark:text-[#F3F5FF]";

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
  const initialCfg = snapshot.workingDaysConfig ?? DEFAULT_WORKING_DAYS_CONFIG;
  const [workingWeekdays, setWorkingWeekdays] = useState<AcademicWeekdayKey[]>(
    initialCfg.workingWeekdays,
  );
  const [alternateSaturdaysOff, setAlternateSaturdaysOff] = useState(
    initialCfg.alternateSaturdaysOff,
  );
  const [periodsPerDay, setPeriodsPerDay] = useState(initialCfg.periodsPerDay);

  const [internalEvents, setInternalEvents] = useState<SchoolCalendarEventRecord[]>([]);
  const [internalLoadingEvents, setInternalLoadingEvents] = useState(sharedEvents === undefined);
  const events = sharedEvents ?? internalEvents;
  const loadingEvents = sharedLoadingEvents ?? internalLoadingEvents;
  const setEvents = onSharedEventsChange ?? setInternalEvents;

  const [eventErr, setEventErr] = useState<string | null>(null);
  const [creatingEvent, setCreatingEvent] = useState(false);

  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const monthStartIso = `${todayIso.slice(0, 7)}-01`;
  const monthEndIso = useMemo(() => {
    const d = new Date(`${monthStartIso}T00:00:00Z`);
    const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0));
    return last.toISOString().slice(0, 10);
  }, [monthStartIso]);

  const [title, setTitle] = useState("");
  const [eventType, setEventType] = useState<CalendarEventType>(defaultEventType);
  const [startDate, setStartDate] = useState(todayIso);
  const [endDate, setEndDate] = useState(todayIso);
  const [isAllDay, setIsAllDay] = useState(false);
  const [startTime, setStartTime] = useState("10:00");
  const [endTime, setEndTime] = useState("12:00");
  const [venue, setVenue] = useState("");
  const [classScope, setClassScope] = useState("");
  const [description, setDescription] = useState("");
  const [audienceRoles, setAudienceRoles] = useState<CalendarAudienceRole[]>(["ALL"]);

  useEffect(() => {
    setEventType(defaultEventType);
  }, [defaultEventType]);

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

  const workingSummary = useMemo(
    () =>
      calculateWorkingDaysSummary({
        startDateIso: monthStartIso,
        endDateIso: monthEndIso,
        config: {
          ...initialCfg,
          workingWeekdays,
          alternateSaturdaysOff,
          periodsPerDay,
        },
        holidayEvents: events,
      }),
    [events, initialCfg, monthStartIso, monthEndIso, workingWeekdays, alternateSaturdaysOff, periodsPerDay],
  );

  const toggleDay = (day: AcademicWeekdayKey) => {
    setWorkingWeekdays((prev) =>
      prev.includes(day)
        ? prev.length > 1
          ? prev.filter((d) => d !== day)
          : prev
        : [...prev, day],
    );
  };

  const toggleAudience = (roleKey: CalendarAudienceRole) => {
    if (roleKey === "ALL") {
      setAudienceRoles(["ALL"]);
      return;
    }
    setAudienceRoles((prev) => {
      const clean = prev.filter((r) => r !== "ALL");
      const next = clean.includes(roleKey)
        ? clean.filter((r) => r !== roleKey)
        : [...clean, roleKey];
      return next.length > 0 ? next : ["ALL"];
    });
  };

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setEventErr(null);
    if (!title.trim()) {
      setEventErr("Event title is required.");
      return;
    }
    setCreatingEvent(true);
    try {
      const res = await fetch("/api/school/attendance/calendar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          eventType,
          startDate,
          endDate,
          isAllDay,
          startTime: isAllDay ? null : startTime,
          endTime: isAllDay ? null : endTime,
          venue: venue.trim() || null,
          classScope: classScope.trim() || null,
          description: description.trim() || null,
          audienceRoles,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setEventErr(json?.error?.message || json?.error || "Unable to create event.");
        return;
      }
      setEvents((prev) =>
        [...prev, json.event as SchoolCalendarEventRecord].sort((a, b) =>
          a.startDate.localeCompare(b.startDate),
        ),
      );
      setTitle("");
      setVenue("");
      setClassScope("");
      setDescription("");
    } catch {
      setEventErr("Network error while creating school event.");
    } finally {
      setCreatingEvent(false);
    }
  };

  const handleDeleteEvent = async (id: string) => {
    const res = await fetch(`/api/school/attendance/calendar?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setEvents((prev) => prev.filter((e) => e.id !== id));
    }
  };

  return (
    <div className="space-y-4">
      {/* Working Days & Monthly Holiday Summary (shown in Academic Calendar view) */}
      {focusMode === "calendar" && (
        <div className={`${STUDENT_CARD_SURFACE} p-4 sm:p-5 space-y-4`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm sm:text-base font-black text-[#08093B] dark:text-[#F3F5FF]">
              Academic Calendar, Working Days &amp; Holidays
            </h2>
            <p className="text-xs text-[#4D5072] dark:text-[#9DA6CC]">
              Configure institutional working weekdays, track holidays, and publish role-scoped school events.
            </p>
          </div>
          <Link
            href={`/${encodeURIComponent(snapshot.schoolSlug)}/attendance/calendar`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#CAD0EB] bg-white px-3 py-1.5 text-xs font-bold text-[#08093B] hover:border-[#663CF6] dark:border-[#313761] dark:bg-[#10142C] dark:text-[#F3F5FF]"
          >
            <span>Open Attendance Calendar (.ics)</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-2xl border border-[#E5E9F8] bg-[#FAF8FE] p-3 dark:border-[#272B4D] dark:bg-[#10142C]">
            <p className="text-[10px] font-bold uppercase text-[#76799C] dark:text-[#9DA6CC]">
              Current Month Working Days
            </p>
            <p className="mt-1 text-xl font-black text-emerald-700 dark:text-emerald-300">
              {workingSummary.workingDays}
            </p>
          </div>
          <div className="rounded-2xl border border-[#E5E9F8] bg-[#FAF8FE] p-3 dark:border-[#272B4D] dark:bg-[#10142C]">
            <p className="text-[10px] font-bold uppercase text-[#76799C] dark:text-[#9DA6CC]">
              Scheduled Holidays
            </p>
            <p className="mt-1 text-xl font-black text-rose-700 dark:text-rose-300">
              {workingSummary.holidayDays}
            </p>
          </div>
          <div className="rounded-2xl border border-[#E5E9F8] bg-[#FAF8FE] p-3 dark:border-[#272B4D] dark:bg-[#10142C]">
            <p className="text-[10px] font-bold uppercase text-[#76799C] dark:text-[#9DA6CC]">
              Weekend Offs
            </p>
            <p className="mt-1 text-xl font-black text-[#08093B] dark:text-[#F3F5FF]">
              {workingSummary.weekendOffDays}
            </p>
          </div>
          <div className="rounded-2xl border border-[#E5E9F8] bg-[#FAF8FE] p-3 dark:border-[#272B4D] dark:bg-[#10142C]">
            <p className="text-[10px] font-bold uppercase text-[#76799C] dark:text-[#9DA6CC]">
              Upcoming Events
            </p>
            <p className="mt-1 text-xl font-black text-[#663CF6] dark:text-[#C4B5FD]">
              {events.filter((ev) => ev.endDate >= todayIso).length}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5E9F8] bg-white p-3 dark:border-[#272B4D] dark:bg-[#10142C]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-[#08093B] dark:text-[#F3F5FF]">
              Working Days:
            </span>
            {TIMETABLE_DAYS.map((day) => {
              const active = workingWeekdays.includes(day);
              return (
                <button
                  key={day}
                  type="button"
                  disabled={!canManageSettings}
                  onClick={() => toggleDay(day)}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                    active
                      ? "border-[#663CF6] bg-[#EDE7FF] text-[#5B35F5] dark:border-[#7C5CFC] dark:bg-[#251D4A] dark:text-[#E5DCFF]"
                      : "border-[#D6DBF0] bg-white text-[#76799C] dark:border-[#313761] dark:bg-[#141731] dark:text-[#8E96BC]"
                  }`}
                >
                  {day}
                </button>
              );
            })}
            <label className="ml-2 inline-flex items-center gap-1.5 text-xs font-semibold text-[#4D5072] dark:text-[#B4BDD9] cursor-pointer">
              <input
                type="checkbox"
                disabled={!canManageSettings}
                checked={alternateSaturdaysOff}
                onChange={(e) => setAlternateSaturdaysOff(e.target.checked)}
              />
              <span>2nd &amp; 4th Saturdays Off</span>
            </label>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-[11px] font-bold text-[#4D5072] dark:text-[#9DA6CC]">
              Periods/Day:
            </label>
            <input
              type="number"
              min={1}
              max={12}
              disabled={!canManageSettings}
              value={periodsPerDay}
              onChange={(e) => setPeriodsPerDay(Number(e.target.value) || 7)}
              className="w-16 rounded-lg border border-[#CAD0EB] bg-white px-2 py-1 text-xs font-bold text-[#08093B] dark:border-[#313761] dark:bg-[#141731] dark:text-[#F3F5FF]"
            />
            {canManageSettings && (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void onMutateStructure(
                    {
                      action: "SAVE_WORKING_DAYS",
                      workingWeekdays,
                      alternateSaturdaysOff,
                      periodsPerDay,
                      periodDurationMinutes: initialCfg.periodDurationMinutes,
                      schoolStartTime: initialCfg.schoolStartTime,
                    },
                    "Working days & schedule policy saved.",
                  )
                }
                className="inline-flex items-center gap-1 rounded-xl bg-[#663CF6] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#4F27E8] cursor-pointer"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Save Policy</span>
              </button>
            )}
          </div>
        </div>
      </div>
      )}

      {/* Create Event + School-Wide Upcoming Dates & Audience Visibility */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {canWrite && (
          <div className={`${STUDENT_CARD_SURFACE} xl:col-span-5 p-4 sm:p-5 space-y-3`}>
            <h3 className="text-sm font-black text-[#08093B] dark:text-[#F3F5FF]">
              Create School Event / Holiday
            </h3>
            {eventErr && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300">
                {eventErr}
              </div>
            )}
            <form onSubmit={handleCreateEvent} className="space-y-2.5">
              <input
                type="text"
                required
                placeholder="Event Title (e.g. Annual Science Exhibition)"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className={INPUT_CLS}
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  aria-label="Academic event type"
                  value={eventType}
                  onChange={(e) => setEventType(e.target.value as CalendarEventType)}
                  className={INPUT_CLS}
                >
                  {CALENDAR_EVENT_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  placeholder="Venue (e.g. Main Auditorium)"
                  value={venue}
                  onChange={(e) => setVenue(e.target.value)}
                  className={INPUT_CLS}
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <input
                  type="date"
                  aria-label="Start date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className={INPUT_CLS}
                />
                <input
                  type="date"
                  aria-label="End date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className={INPUT_CLS}
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4D5072] dark:text-[#B4BDD9] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isAllDay}
                    onChange={(e) => setIsAllDay(e.target.checked)}
                  />
                  <span>All Day</span>
                </label>
                {!isAllDay && (
                  <div className="flex flex-1 items-center gap-2">
                    <input
                      type="time"
                      aria-label="Event start time"
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                      className={INPUT_CLS}
                    />
                    <input
                      type="time"
                      aria-label="Event end time"
                      value={endTime}
                      onChange={(e) => setEndTime(e.target.value)}
                      className={INPUT_CLS}
                    />
                  </div>
                )}
              </div>

              <input
                type="text"
                placeholder="Class Scope (Optional, e.g. Class IX, Class X)"
                value={classScope}
                onChange={(e) => setClassScope(e.target.value)}
                className={INPUT_CLS}
              />

              <div>
                <p className="mb-1 text-[11px] font-bold text-[#4D5072] dark:text-[#9DA6CC]">
                  Audience &amp; Portal Visibility
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {CALENDAR_AUDIENCE_ROLES.map((rKey) => {
                    const active = audienceRoles.includes(rKey);
                    return (
                      <button
                        key={rKey}
                        type="button"
                        onClick={() => toggleAudience(rKey)}
                        className={`rounded-lg border px-2.5 py-1 text-[10px] font-extrabold cursor-pointer ${
                          active
                            ? "border-[#663CF6] bg-[#EDE7FF] text-[#5B35F5] dark:border-[#7C5CFC] dark:bg-[#251D4A] dark:text-[#E5DCFF]"
                            : "border-[#D6DBF0] bg-white text-[#4D5072] dark:border-[#313761] dark:bg-[#10142C] dark:text-[#9DA6CC]"
                        }`}
                      >
                        {rKey.replace("_", " ")}
                      </button>
                    );
                  })}
                </div>
              </div>

              <textarea
                rows={2}
                placeholder="Event description and instructions..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className={INPUT_CLS}
              />

              <button
                type="submit"
                disabled={creatingEvent}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#663CF6] px-4 py-2 text-xs font-bold text-white hover:bg-[#4F27E8] disabled:opacity-50 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{creatingEvent ? "Publishing Event..." : "Publish School Event"}</span>
              </button>
            </form>
          </div>
        )}

        <div
          className={`${STUDENT_CARD_SURFACE} ${
            canWrite ? "xl:col-span-7" : "xl:col-span-12"
          } p-4 sm:p-5 space-y-3`}
        >
          <h3 className="flex items-center gap-2 text-sm font-black text-[#08093B] dark:text-[#F3F5FF]">
            <Calendar className="h-4 w-4 text-[#663CF6] dark:text-[#C4B5FD]" />
            <span>School-Wide Calendar &amp; Upcoming Academic Dates ({events.length})</span>
          </h3>

          {loadingEvents ? (
            <p className="py-6 text-center text-xs text-[#76799C] dark:text-[#9DA6CC]">
              Loading school events...
            </p>
          ) : events.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#76799C] dark:text-[#9DA6CC]">
              No events or holidays created yet.
            </p>
          ) : (
            <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-1">
              {events.map((ev) => (
                <div
                  key={ev.id}
                  className="flex items-start justify-between gap-3 rounded-2xl border border-[#DFE3F5] bg-[#FAF8FE]/80 p-3.5 text-xs dark:border-[#272B4D] dark:bg-[#10142C]"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-[#EDE7FF] px-2 py-0.5 text-[10px] font-extrabold text-[#5B35F5] dark:bg-[#251D4A] dark:text-[#CBB8FF]">
                        {ev.eventType}
                      </span>
                      {(ev.audienceRoles ?? ["ALL"]).map((aud) => (
                        <span
                          key={aud}
                          className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-[#4D5072] border border-[#E5E9F8] dark:bg-[#141731] dark:border-[#272B4D] dark:text-[#9DA6CC]"
                        >
                          <Shield className="h-2.5 w-2.5" />
                          {aud}
                        </span>
                      ))}
                      {ev.classScope && (
                        <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-sky-700 dark:bg-sky-950/60 dark:text-sky-300">
                          {ev.classScope}
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-black text-[#08093B] dark:text-[#F3F5FF]">
                      {ev.title}
                    </p>
                    <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-[#4D5072] dark:text-[#9DA6CC]">
                      <span>
                        {ev.startDate}
                        {ev.endDate !== ev.startDate ? ` to ${ev.endDate}` : ""}
                      </span>
                      {!ev.isAllDay && ev.startTime && (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {ev.startTime}
                          {ev.endTime ? ` – ${ev.endTime}` : ""}
                        </span>
                      )}
                      {ev.venue && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3 w-3" />
                          {ev.venue}
                        </span>
                      )}
                    </div>
                    {ev.description && (
                      <p className="text-[11px] text-[#76799C] dark:text-[#9DA6CC]">
                        {ev.description}
                      </p>
                    )}
                  </div>

                  {canWrite && (
                    <button
                      type="button"
                      aria-label={`Delete event ${ev.title}`}
                      onClick={() => void handleDeleteEvent(ev.id)}
                      className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50 cursor-pointer dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
