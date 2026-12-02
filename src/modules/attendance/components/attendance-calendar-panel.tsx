"use client";

import React, { useMemo, useState } from "react";
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  Plus,
  Trash2,
} from "lucide-react";
import { STUDENT_CARD_SURFACE } from "@/modules/students/components/student-charts-and-cards";
import { CALENDAR_EVENT_TYPES } from "../schemas";
import {
  CALENDAR_AUDIENCE_ROLES,
  type CalendarAudienceRole,
} from "@/modules/academics/calendar-utils";
import type {
  AttendanceSessionRecord,
  CalendarEventType,
  SchoolCalendarEventRecord,
} from "../types";

const EVENT_BADGE: Record<CalendarEventType, string> = {
  HOLIDAY:
    "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30",
  EXAM:
    "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30",
  PTM:
    "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30",
  ACADEMIC:
    "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30",
  ACTIVITY:
    "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30",
};

export function AttendanceCalendarPanel({
  schoolName,
  schoolSlug,
  calendarFeedToken,
  googleOAuthConfigured,
  selectedDate,
  events,
  recentSessions,
  canManageCalendar,
  onSelectDateForAttendance,
  onEventCreated,
  onEventDeleted,
}: {
  schoolName: string;
  schoolSlug: string;
  calendarFeedToken: string;
  googleOAuthConfigured: boolean;
  selectedDate: string;
  events: SchoolCalendarEventRecord[];
  recentSessions: AttendanceSessionRecord[];
  canManageCalendar: boolean;
  onSelectDateForAttendance: (dateIso: string) => void;
  onEventCreated: (event: SchoolCalendarEventRecord) => void;
  onEventDeleted: (eventId: string) => void;
}) {
  const initialYear = Number(selectedDate.slice(0, 4)) || new Date().getUTCFullYear();
  const initialMonth = (Number(selectedDate.slice(5, 7)) || new Date().getUTCMonth() + 1) - 1;

  const [viewYear, setViewYear] = useState(initialYear);
  const [viewMonthIdx, setViewMonthIdx] = useState(initialMonth);
  const [copiedFeed, setCopiedFeed] = useState(false);

  // Add event form
  const [title, setTitle] = useState("");
  const [eventType, setEventType] = useState<CalendarEventType>("HOLIDAY");
  const [startDate, setStartDate] = useState(selectedDate);
  const [endDate, setEndDate] = useState(selectedDate);
  const [isAllDay, setIsAllDay] = useState(true);
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("11:00");
  const [venue, setVenue] = useState("");
  const [classScope, setClassScope] = useState("");
  const [description, setDescription] = useState("");
  const [audienceRoles, setAudienceRoles] = useState<CalendarAudienceRole[]>(["ALL"]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const monthLabel = useMemo(
    () =>
      new Intl.DateTimeFormat("en-US", {
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      }).format(new Date(Date.UTC(viewYear, viewMonthIdx, 1))),
    [viewYear, viewMonthIdx],
  );

  const calendarCells = useMemo(() => {
    const firstWeekday = new Date(Date.UTC(viewYear, viewMonthIdx, 1)).getUTCDay();
    const daysInMonth = new Date(Date.UTC(viewYear, viewMonthIdx + 1, 0)).getUTCDate();
    const cells: Array<{ iso: string; dayNum: number } | null> = [];
    for (let i = 0; i < firstWeekday; i += 1) cells.push(null);
    for (let d = 1; d <= daysInMonth; d += 1) {
      const mm = String(viewMonthIdx + 1).padStart(2, "0");
      const dd = String(d).padStart(2, "0");
      cells.push({ iso: `${viewYear}-${mm}-${dd}`, dayNum: d });
    }
    return cells;
  }, [viewYear, viewMonthIdx]);

  const feedPath = `/api/school/attendance/calendar/ics?schoolSlug=${encodeURIComponent(
    schoolSlug,
  )}&token=${encodeURIComponent(calendarFeedToken)}`;

  const fullFeedUrl =
    typeof window !== "undefined" ? `${window.location.origin}${feedPath}` : feedPath;

  const copyFeedUrl = async () => {
    try {
      await navigator.clipboard.writeText(fullFeedUrl);
      setCopiedFeed(true);
      setTimeout(() => setCopiedFeed(false), 2500);
    } catch {
      // Clipboard blocked in headless test
    }
  };

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!title.trim()) {
      setError("Event title is required.");
      return;
    }
    setSubmitting(true);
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
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message || data?.error || "Unable to create calendar event.");
        return;
      }
      onEventCreated(data.event as SchoolCalendarEventRecord);
      setTitle("");
      setVenue("");
      setClassScope("");
      setDescription("");
    } catch {
      setError("Network error while creating event.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await fetch(`/api/school/attendance/calendar?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (res.ok) onEventDeleted(id);
    } catch {
      // Ignore network error
    }
  };

  return (
    <div className="space-y-5">
      {/* Free Google Calendar Sync Banner */}
      <div className={`${STUDENT_CARD_SURFACE} p-5`}>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-bold text-slate-900 dark:text-[#F3F5FF]">
                Free Google Calendar &amp; iCalendar Sync
              </h2>
              <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                100% Free &middot; Active Now
              </span>
              {googleOAuthConfigured && (
                <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[10px] font-bold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
                  Google OAuth Connected
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-slate-600 dark:text-[#B4BCE0]">
              Google Calendar is free to use. Copy this live `.ics` subscription feed into{" "}
              <strong>Google Calendar &rarr; Other calendars &rarr; From URL</strong> so teachers,
              admins, and parents automatically see school holidays, exams, PTMs, and marked attendance sessions for{" "}
              {schoolName}.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={copyFeedUrl}
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-300"
            >
              <Copy className="h-3.5 w-3.5" />
              {copiedFeed ? "Copied Feed URL" : "Copy Google Calendar URL"}
            </button>
            <button
              type="button"
              onClick={() => window.location.assign(feedPath)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-[#272B4D] dark:bg-[#0D0F24] dark:text-[#D5DBFA]"
            >
              <Download className="h-3.5 w-3.5" />
              Download .ics
            </button>
          </div>
        </div>
      </div>

      {/* Interactive Month Calendar + Event Creator */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className={`${STUDENT_CARD_SURFACE} p-5 xl:col-span-8`}>
          <div className="mb-4 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-[#F3F5FF]">
              <CalendarIcon className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              {monthLabel}
            </h3>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Previous month"
                onClick={() => {
                  if (viewMonthIdx === 0) {
                    setViewYear((y) => y - 1);
                    setViewMonthIdx(11);
                  } else {
                    setViewMonthIdx((m) => m - 1);
                  }
                }}
                className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 dark:border-[#272B4D] dark:text-[#D5DBFA] dark:hover:bg-[#1B1F3F]"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Next month"
                onClick={() => {
                  if (viewMonthIdx === 11) {
                    setViewYear((y) => y + 1);
                    setViewMonthIdx(0);
                  } else {
                    setViewMonthIdx((m) => m + 1);
                  }
                }}
                className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 dark:border-[#272B4D] dark:text-[#D5DBFA] dark:hover:bg-[#1B1F3F]"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-[#8E96BC]">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
              <div key={d} className="py-1">
                {d}
              </div>
            ))}
          </div>

          <div className="mt-1 grid grid-cols-7 gap-1.5">
            {calendarCells.map((cell, idx) => {
              if (!cell) {
                return <div key={`empty-${idx}`} className="h-20 rounded-xl bg-slate-50/40 dark:bg-[#0D0F24]/40" />;
              }
              const dayEvents = events.filter(
                (ev) => ev.startDate <= cell.iso && ev.endDate >= cell.iso,
              );
              const daySessions = recentSessions.filter((s) => s.attendanceDate === cell.iso);
              const isSelected = cell.iso === selectedDate;
              const isHoliday = dayEvents.some((e) => e.eventType === "HOLIDAY");

              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => onSelectDateForAttendance(cell.iso)}
                  className={`flex h-20 flex-col items-start justify-between rounded-xl border p-2 text-left transition ${
                    isSelected
                      ? "border-indigo-500 bg-indigo-50/80 ring-2 ring-indigo-500/30 dark:border-indigo-400 dark:bg-indigo-500/15"
                      : isHoliday
                        ? "border-rose-200 bg-rose-50/50 hover:border-rose-300 dark:border-rose-500/30 dark:bg-rose-500/10"
                        : "border-slate-100 bg-slate-50/60 hover:border-indigo-300 dark:border-[#272B4D] dark:bg-[#0D0F24]"
                  }`}
                >
                  <span className="text-xs font-bold text-slate-900 dark:text-[#F3F5FF]">
                    {cell.dayNum}
                  </span>
                  <div className="w-full space-y-0.5 overflow-hidden">
                    {dayEvents.slice(0, 1).map((ev) => (
                      <div
                        key={ev.id}
                        className="truncate rounded px-1 py-0.5 text-[9px] font-bold bg-white/90 text-slate-800 dark:bg-[#141731] dark:text-[#F3F5FF]"
                      >
                        {ev.title}
                      </div>
                    ))}
                    {daySessions.length > 0 && (
                      <div className="truncate rounded bg-emerald-100 px-1 py-0.5 text-[9px] font-bold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
                        {daySessions.length} marked
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Add Event + Events List */}
        <div className="space-y-4 xl:col-span-4">
          {canManageCalendar && (
            <div className={`${STUDENT_CARD_SURFACE} p-4`}>
              <h3 className="mb-3 text-sm font-bold text-slate-900 dark:text-[#F3F5FF]">
                Add Holiday or School Event
              </h3>
              {error && (
                <p className="mb-2 text-xs text-rose-600 dark:text-rose-300">{error}</p>
              )}
              <form onSubmit={handleCreateEvent} className="space-y-2.5">
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Title (e.g. Winter Break, PTM, Science Fair)"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-[#272B4D] dark:bg-[#0D0F24] dark:text-[#F3F5FF]"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    aria-label="Event type"
                    value={eventType}
                    onChange={(e) => setEventType(e.target.value as CalendarEventType)}
                    className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 dark:border-[#272B4D] dark:bg-[#0D0F24] dark:text-[#F3F5FF]"
                  >
                    {CALENDAR_EVENT_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={classScope}
                    onChange={(e) => setClassScope(e.target.value)}
                    placeholder="Class scope (optional)"
                    className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 dark:border-[#272B4D] dark:bg-[#0D0F24] dark:text-[#F3F5FF]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="date"
                    aria-label="Event start date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 dark:border-[#272B4D] dark:bg-[#0D0F24] dark:text-[#F3F5FF]"
                  />
                  <input
                    type="date"
                    aria-label="Event end date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 dark:border-[#272B4D] dark:bg-[#0D0F24] dark:text-[#F3F5FF]"
                  />
                </div>
                <input
                  type="text"
                  value={venue}
                  onChange={(e) => setVenue(e.target.value)}
                  placeholder="Venue (e.g. School Auditorium, Room 204)"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-[#272B4D] dark:bg-[#0D0F24] dark:text-[#F3F5FF]"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 dark:text-[#C5CCF0]">
                    <input
                      type="checkbox"
                      checked={isAllDay}
                      onChange={(e) => setIsAllDay(e.target.checked)}
                    />
                    <span>All Day</span>
                  </label>
                  {!isAllDay && (
                    <div className="flex flex-1 gap-2">
                      <input
                        type="time"
                        aria-label="Event start time"
                        value={startTime}
                        onChange={(e) => setStartTime(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-900 dark:border-[#272B4D] dark:bg-[#0D0F24] dark:text-[#F3F5FF]"
                      />
                      <input
                        type="time"
                        aria-label="Event end time"
                        value={endTime}
                        onChange={(e) => setEndTime(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-900 dark:border-[#272B4D] dark:bg-[#0D0F24] dark:text-[#F3F5FF]"
                      />
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap gap-1">
                  {CALENDAR_AUDIENCE_ROLES.map((rKey) => {
                    const active = audienceRoles.includes(rKey);
                    return (
                      <button
                        key={rKey}
                        type="button"
                        onClick={() => {
                          if (rKey === "ALL") {
                            setAudienceRoles(["ALL"]);
                          } else {
                            setAudienceRoles((prev) => {
                              const cleaned = prev.filter((x) => x !== "ALL");
                              const next = cleaned.includes(rKey)
                                ? cleaned.filter((x) => x !== rKey)
                                : [...cleaned, rKey];
                              return next.length > 0 ? next : ["ALL"];
                            });
                          }
                        }}
                        className={`rounded-lg border px-2 py-0.5 text-[10px] font-bold cursor-pointer ${
                          active
                            ? "border-indigo-500 bg-indigo-50 text-indigo-700 dark:border-indigo-400 dark:bg-indigo-500/20 dark:text-indigo-200"
                            : "border-slate-200 bg-white text-slate-600 dark:border-[#272B4D] dark:bg-[#0D0F24] dark:text-[#9DA6CC]"
                        }`}
                      >
                        {rKey.replace("_", " ")}
                      </button>
                    );
                  })}
                </div>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Optional description..."
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-[#272B4D] dark:bg-[#0D0F24] dark:text-[#F3F5FF]"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {submitting ? "Adding..." : "Add to Calendar"}
                </button>
              </form>
            </div>
          )}

          <div className={`${STUDENT_CARD_SURFACE} p-4`}>
            <h3 className="mb-3 text-sm font-bold text-slate-900 dark:text-[#F3F5FF]">
              Scheduled Events &amp; Holidays
            </h3>
            {events.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-[#8E96BC]">
                No calendar events added yet.
              </p>
            ) : (
              <div className="space-y-2.5 max-h-80 overflow-y-auto">
                {events.map((ev) => (
                  <div
                    key={ev.id}
                    className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 text-xs dark:border-[#272B4D] dark:bg-[#0D0F24]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span
                          className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-bold ${EVENT_BADGE[ev.eventType]}`}
                        >
                          {ev.eventType}
                        </span>
                        <p className="mt-1 font-bold text-slate-900 dark:text-[#F3F5FF]">
                          {ev.title}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-[#8E96BC]">
                          {ev.startDate}
                          {ev.endDate !== ev.startDate ? ` to ${ev.endDate}` : ""}
                          {!ev.isAllDay && ev.startTime ? ` · ${ev.startTime}${ev.endTime ? `–${ev.endTime}` : ""}` : ""}
                          {ev.venue ? ` · ${ev.venue}` : ""}
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        <a
                          href={ev.googleTemplateUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="Add this event to Google Calendar (Free)"
                          className="rounded-lg p-1.5 text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-500/15"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                        {canManageCalendar && (
                          <button
                            type="button"
                            onClick={() => handleDelete(ev.id)}
                            aria-label={`Delete ${ev.title}`}
                            className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/15"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
