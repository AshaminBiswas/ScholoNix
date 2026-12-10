"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowRight,
  Award,
  Calendar,
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  Flag,
  Layers,
  MapPin,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  Trophy,
  Users,
  Wallet,
  Zap,
} from "lucide-react";
import { STUDENT_CARD_SURFACE } from "@/modules/students/components/student-charts-and-cards";
import type {
  SchoolEventRecord,
  SchoolEventsSubTab,
  SchoolEventsWorkspaceSnapshot,
} from "@/modules/school-events/types";
import type { SchoolCalendarEventRecord } from "@/modules/attendance/types";
import { formatAcademicDateDisplay } from "@/modules/academics/calendar-utils";
import { CATEGORY_COLOR_BADGE, EVENT_STATUS_BADGE } from "./school-events-primitives";

const MINI_WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
const MONTH_LABELS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

function shiftMonthIso(ym: string, delta: number): string {
  const [yStr, mStr] = ym.split("-");
  const y = Number(yStr) || new Date().getFullYear();
  const m = (Number(mStr) || 1) - 1;
  const dt = new Date(Date.UTC(y, m + delta, 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function SchoolEventsOverviewTab({
  snapshot,
  calendarEvents,
  canWrite,
  onNavigateTab,
  onViewEvent,
  onEditEvent,
  onDeleteEvent,
}: {
  snapshot: SchoolEventsWorkspaceSnapshot;
  calendarEvents: SchoolCalendarEventRecord[];
  canWrite: boolean;
  onNavigateTab: (tab: SchoolEventsSubTab) => void;
  onViewEvent: (ev: SchoolEventRecord) => void;
  onEditEvent: (ev: SchoolEventRecord) => void;
  onDeleteEvent: (eventId: string) => Promise<void>;
}) {
  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const [spotlightIdx, setSpotlightIdx] = useState(0);
  const [calendarYm, setCalendarYm] = useState(() => {
    const firstEv = snapshot.events[0]?.startDate;
    return (firstEv ?? todayIso).slice(0, 7);
  });

  const featuredPool = useMemo(() => {
    const featured = snapshot.events.filter((e) => e.isFeatured);
    if (featured.length > 0) return featured;
    const active = snapshot.events.filter((e) => e.status !== "CANCELLED");
    return active.slice(0, 3);
  }, [snapshot.events]);

  const safeSpotlightIdx =
    featuredPool.length > 0 ? spotlightIdx % featuredPool.length : 0;
  const currentSpotlight = featuredPool[safeSpotlightIdx] ?? null;

  const upcomingList = useMemo(
    () =>
      snapshot.events
        .filter((e) => e.status === "UPCOMING" || e.status === "ONGOING" || e.status === "PLANNED")
        .slice(0, 4),
    [snapshot.events],
  );

  const categoryColorMap = useMemo(
    () => new Map(snapshot.categories.map((c) => [c.name.toLowerCase(), c.color])),
    [snapshot.categories],
  );

  // Build Monday-first 35/42 mini-calendar cells
  const miniCalendarCells = useMemo(() => {
    const [yStr, mStr] = calendarYm.split("-");
    const year = Number(yStr) || new Date().getFullYear();
    const monthIdx = Math.min(11, Math.max(0, (Number(mStr) || 1) - 1));
    const firstDay = new Date(Date.UTC(year, monthIdx, 1));
    const mondayOffset = (firstDay.getUTCDay() + 6) % 7;
    const startMs = firstDay.getTime() - mondayOffset * 86_400_000;

    const eventDayTypeMap = new Map<string, "EVENT" | "EXAM" | "HOLIDAY" | "OTHER">();
    for (const cal of calendarEvents) {
      const iso = cal.startDate.slice(0, 10);
      if (cal.eventType === "HOLIDAY") eventDayTypeMap.set(iso, "HOLIDAY");
      else if (cal.eventType === "EXAM") eventDayTypeMap.set(iso, "EXAM");
      else if (cal.eventType === "ACTIVITY" || cal.eventType === "ACADEMIC") {
        if (!eventDayTypeMap.has(iso)) eventDayTypeMap.set(iso, "EVENT");
      } else if (!eventDayTypeMap.has(iso)) {
        eventDayTypeMap.set(iso, "OTHER");
      }
    }
    for (const ev of snapshot.events) {
      eventDayTypeMap.set(ev.startDate.slice(0, 10), "EVENT");
    }

    return Array.from({ length: 35 }, (_, i) => {
      const dt = new Date(startMs + i * 86_400_000);
      const iso = dt.toISOString().slice(0, 10);
      return {
        iso,
        day: dt.getUTCDate(),
        inMonth: dt.getUTCMonth() === monthIdx,
        highlightType: eventDayTypeMap.get(iso) ?? null,
      };
    });
  }, [calendarYm, calendarEvents, snapshot.events]);

  const [calYearStr, calMonthStr] = calendarYm.split("-");
  const calTitle = `${MONTH_LABELS[(Number(calMonthStr) || 1) - 1] ?? "Month"} ${calYearStr}`;

  return (
    <div className="space-y-4">
      {/* 5 Bespoke School Events KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="flex items-center gap-3 rounded-2xl border border-violet-200/80 bg-gradient-to-br from-[#F4EEFF] via-white to-[#EEF2FF] p-3.5 shadow-2xs dark:border-violet-800/60 dark:from-[#1D133B] dark:via-[#0F172A] dark:to-[#131C3A]">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#6D28D9] to-[#4F46E5] text-white shadow-sm">
            <Calendar className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-xl font-black leading-none text-[#0F172A] dark:text-[#F8FAFC]">
              {snapshot.kpis.totalEvents}
            </p>
            <p className="mt-1 text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
              Total Events
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-2xl border border-emerald-200/80 bg-gradient-to-br from-emerald-50 via-white to-teal-50/80 p-3.5 shadow-2xs dark:border-emerald-800/60 dark:from-emerald-950/60 dark:via-[#0F172A] dark:to-teal-950/40">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-sm">
            <Flag className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-xl font-black leading-none text-[#0F172A] dark:text-[#F8FAFC]">
              {snapshot.kpis.upcomingEvents}
            </p>
            <p className="mt-1 text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
              Upcoming Events
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-2xl border border-indigo-200/80 bg-gradient-to-br from-indigo-50 via-white to-sky-50/70 p-3.5 shadow-2xs dark:border-indigo-800/60 dark:from-indigo-950/50 dark:via-[#0F172A] dark:to-sky-950/40">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-blue-600 text-white shadow-sm">
            <CalendarCheck className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-xl font-black leading-none text-[#0F172A] dark:text-[#F8FAFC]">
              {snapshot.kpis.completedEvents}
            </p>
            <p className="mt-1 text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
              Completed Events
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-2xl border border-fuchsia-200/80 bg-gradient-to-br from-fuchsia-50 via-white to-violet-50 p-3.5 shadow-2xs dark:border-fuchsia-800/60 dark:from-fuchsia-950/45 dark:via-[#0F172A] dark:to-violet-950/40">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-purple-600 to-fuchsia-600 text-white shadow-sm">
            <Users className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-xl font-black leading-none text-[#0F172A] dark:text-[#F8FAFC]">
              {snapshot.kpis.totalParticipants.toLocaleString("en-US")}
            </p>
            <p className="mt-1 text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
              Total Participants
            </p>
          </div>
        </div>

        <div className="col-span-2 sm:col-span-1 flex items-center gap-3 rounded-2xl border border-amber-200/80 bg-gradient-to-br from-amber-50 via-white to-orange-50/80 p-3.5 shadow-2xs dark:border-amber-800/60 dark:from-amber-950/50 dark:via-[#0F172A] dark:to-orange-950/40">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-500 to-orange-500 text-white shadow-sm">
            <Trophy className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-xl font-black leading-none text-[#0F172A] dark:text-[#F8FAFC]">
              {snapshot.kpis.competitionsCount}
            </p>
            <p className="mt-1 text-[11px] font-bold text-[#475569] dark:text-[#94A3B8]">
              Competitions
            </p>
          </div>
        </div>
      </div>

      {/* Middle 3-Column Feature Row: Spotlight + Upcoming Events + Event Calendar */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
        {/* Featured Event Spotlight Carousel */}
        <section
          aria-label="Featured Event Spotlight"
          className={`${STUDENT_CARD_SURFACE} xl:col-span-5 p-4 flex flex-col justify-between gap-3`}
        >
          {currentSpotlight ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
                {/* Vibrant Spotlight Illustration Card */}
                <div className="sm:col-span-5 relative h-40 rounded-2xl overflow-hidden bg-gradient-to-br from-[#5B35F5] via-[#7C3AED] to-[#0EA5E9] p-3 flex flex-col justify-between text-white shadow-md">
                  <div className="flex items-center justify-between">
                    <span className="rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-extrabold backdrop-blur-xs">
                      {currentSpotlight.categoryName}
                    </span>
                    <Sparkles className="h-4 w-4 text-amber-300" aria-hidden="true" />
                  </div>
                  <div className="flex items-center justify-center py-2">
                    <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/20 backdrop-blur-xs shadow-inner">
                      <Trophy className="h-8 w-8 text-amber-200" aria-hidden="true" />
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      aria-label="Previous featured event"
                      onClick={() =>
                        setSpotlightIdx((prev) =>
                          featuredPool.length > 0
                            ? (prev - 1 + featuredPool.length) % featuredPool.length
                            : 0,
                        )
                      }
                      className="flex h-6 w-6 items-center justify-center rounded-full bg-white/25 hover:bg-white/40 cursor-pointer"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-label="Next featured event"
                      onClick={() =>
                        setSpotlightIdx((prev) =>
                          featuredPool.length > 0 ? (prev + 1) % featuredPool.length : 0,
                        )
                      }
                      className="flex h-6 w-6 items-center justify-center rounded-full bg-white/25 hover:bg-white/40 cursor-pointer"
                    >
                      <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {/* Metadata + CTA */}
                <div className="sm:col-span-7 space-y-2">
                  <span
                    className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                      (
                        EVENT_STATUS_BADGE[currentSpotlight.status] ??
                        EVENT_STATUS_BADGE.UPCOMING
                      ).cls
                    }`}
                  >
                    {
                      (
                        EVENT_STATUS_BADGE[currentSpotlight.status] ??
                        EVENT_STATUS_BADGE.UPCOMING
                      ).label
                    }
                  </span>
                  <h2 className="text-base font-black leading-snug text-[#0F172A] dark:text-[#F8FAFC]">
                    {currentSpotlight.title}
                  </h2>
                  <div className="space-y-1 text-[11px] font-medium text-[#475569] dark:text-[#CBD5E1]">
                    <p className="flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 text-[#5B35F5] dark:text-[#C4B5FD]" aria-hidden="true" />
                      <span>{formatAcademicDateDisplay(currentSpotlight.startDate)}</span>
                    </p>
                    <p className="flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5 text-sky-600 dark:text-sky-300" aria-hidden="true" />
                      <span>
                        {currentSpotlight.isAllDay
                          ? "All Day"
                          : currentSpotlight.startTime && currentSpotlight.endTime
                            ? `${currentSpotlight.startTime} – ${currentSpotlight.endTime}`
                            : "Full Campus Schedule"}
                      </span>
                    </p>
                    <p className="flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-300" aria-hidden="true" />
                      <span>{currentSpotlight.venueName || "School Ground"}</span>
                    </p>
                    <p className="flex items-center gap-1.5">
                      <Users className="h-3.5 w-3.5 text-amber-600 dark:text-amber-300" aria-hidden="true" />
                      <span>{currentSpotlight.classScope || "All Classes"}</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onViewEvent(currentSpotlight)}
                    className="mt-1 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#5B35F5] to-[#2B66F6] px-4 py-2 text-xs font-extrabold text-white shadow-sm hover:opacity-95 cursor-pointer"
                  >
                    <span>View Details</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {featuredPool.length > 1 && (
                <div className="flex items-center justify-center gap-1.5">
                  {featuredPool.map((item, idx) => (
                    <button
                      key={item.id}
                      type="button"
                      aria-label={`Show featured slide ${idx + 1}`}
                      onClick={() => setSpotlightIdx(idx)}
                      className={`h-2 rounded-full transition cursor-pointer ${
                        idx === safeSpotlightIdx
                          ? "w-4 bg-[#5B35F5]"
                          : "w-2 bg-[#CBD5E1] dark:bg-[#334155]"
                      }`}
                    />
                  ))}
                </div>
              )}
            </>
          ) : (
            <div className="flex flex-col items-center justify-center py-4 text-center">
              <Sparkles className="h-7 w-7 text-[#5B35F5] dark:text-[#C4B5FD]" aria-hidden="true" />
              <p className="mt-2 text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
                No Featured Events Yet
              </p>
              <p className="mt-1 text-xs text-[#475569] dark:text-[#94A3B8]">
                Create a school event to spotlight it here for staff and students.
              </p>
              {canWrite && (
                <button
                  type="button"
                  onClick={() => onNavigateTab("create")}
                  className="mt-3 inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-[#5B35F5] to-[#2B66F6] px-4 py-2 text-xs font-extrabold text-white cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Create First Event</span>
                </button>
              )}
            </div>
          )}
        </section>

        {/* Middle: Upcoming Events List */}
        <section
          aria-label="Upcoming School Events"
          className={`${STUDENT_CARD_SURFACE} xl:col-span-4 p-4 space-y-3`}
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#EFEAFF] text-[#5B21B6] dark:bg-[#23194B] dark:text-[#C4B5FD]">
                <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <span>Upcoming Events</span>
            </h2>
            <button
              type="button"
              onClick={() => onNavigateTab("all")}
              className="inline-flex items-center gap-1 text-xs font-extrabold text-[#5B35F5] hover:underline cursor-pointer dark:text-[#29D8F5]"
            >
              <span>View All</span>
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>

          {upcomingList.length === 0 ? (
            <p className="py-4 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
              No upcoming events scheduled yet.
            </p>
          ) : (
            <div className="space-y-2.5">
              {upcomingList.map((ev) => {
                const catColor =
                  categoryColorMap.get(ev.categoryName.toLowerCase()) ?? "violet";
                const catCls =
                  CATEGORY_COLOR_BADGE[catColor] ?? CATEGORY_COLOR_BADGE.violet;
                return (
                  <div
                    key={ev.id}
                    onClick={() => onViewEvent(ev)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onViewEvent(ev);
                      }
                    }}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-[#FAF9FE] p-2.5 transition hover:border-[#7A38E5]/50 cursor-pointer dark:border-[#1E293B] dark:bg-[#0B1222]"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${catCls}`}
                      >
                        <Award className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                          {ev.title}
                        </p>
                        <p className="text-[11px] font-medium text-[#475569] dark:text-[#94A3B8]">
                          {formatAcademicDateDisplay(ev.startDate)}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${catCls}`}
                    >
                      {ev.categoryName}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Right: Event Mini Calendar */}
        <section
          aria-label="Event Mini Calendar"
          className={`${STUDENT_CARD_SURFACE} xl:col-span-3 p-4 space-y-3`}
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-black text-[#0F172A] dark:text-[#F8FAFC]">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#EFEAFF] text-[#5B21B6] dark:bg-[#23194B] dark:text-[#C4B5FD]">
                <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <span>Event Calendar</span>
            </h2>
          </div>

          <div className="flex items-center justify-between">
            <button
              type="button"
              aria-label="Previous calendar month"
              onClick={() => setCalendarYm((p) => shiftMonthIso(p, -1))}
              className="flex h-6 w-6 items-center justify-center rounded-lg border border-[#E2E8F0] text-[#475569] hover:border-[#7A38E5]/50 cursor-pointer dark:border-[#334155] dark:text-[#CBD5E1]"
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <span className="text-xs font-black text-[#0F172A] dark:text-[#F8FAFC]">
              {calTitle}
            </span>
            <button
              type="button"
              aria-label="Next calendar month"
              onClick={() => setCalendarYm((p) => shiftMonthIso(p, 1))}
              className="flex h-6 w-6 items-center justify-center rounded-lg border border-[#E2E8F0] text-[#475569] hover:border-[#7A38E5]/50 cursor-pointer dark:border-[#334155] dark:text-[#CBD5E1]"
            >
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[10px]">
            {MINI_WEEKDAYS.map((w) => (
              <div key={w} className="py-1 font-extrabold text-[#64748B] dark:text-[#94A3B8]">
                {w}
              </div>
            ))}
            {miniCalendarCells.map((c) => {
              const highlightCls =
                c.highlightType === "EVENT"
                  ? "bg-[#5B35F5] text-white font-black shadow-xs"
                  : c.highlightType === "EXAM"
                    ? "bg-sky-500 text-white font-black"
                    : c.highlightType === "HOLIDAY"
                      ? "bg-rose-500 text-white font-black"
                      : c.highlightType === "OTHER"
                        ? "bg-slate-400 text-white font-bold"
                        : c.inMonth
                          ? "text-[#0F172A] dark:text-[#E2E8F0] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B]"
                          : "text-[#CBD5E1] dark:text-[#475569]";
              return (
                <div
                  key={c.iso}
                  className={`mx-auto flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-semibold ${highlightCls}`}
                >
                  {c.day}
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#F1F5F9] pt-2 text-[10px] font-bold text-[#475569] dark:border-[#1E293B] dark:text-[#94A3B8]">
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-[#5B35F5]" /> Event
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-sky-500" /> Exam
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-rose-500" /> Holiday
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-slate-400" /> Other
            </span>
          </div>
        </section>
      </div>

      {/* Bottom Split: Recent Events Table + Quick Actions 2x3 Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
        <section
          aria-label="Recent Events"
          className={`${STUDENT_CARD_SURFACE} xl:col-span-8 p-4 sm:p-4 space-y-3`}
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm sm:text-base font-black text-[#0F172A] dark:text-[#F8FAFC]">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#EFEAFF] text-[#5B21B6] dark:bg-[#23194B] dark:text-[#C4B5FD]">
                <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <span>Recent Events</span>
            </h2>
            <button
              type="button"
              onClick={() => onNavigateTab("all")}
              className="inline-flex items-center gap-1 text-xs font-extrabold text-[#5B35F5] hover:underline cursor-pointer dark:text-[#29D8F5]"
            >
              <span>View All</span>
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B]">
            <table className="min-w-full divide-y divide-[#E2E8F0] text-left text-xs dark:divide-[#1E293B]">
              <thead className="bg-[#F8FAFC] dark:bg-[#0B1222]">
                <tr>
                  <th className="px-2.5 py-2.5 font-extrabold text-[#475569] dark:text-[#94A3B8]">
                    #
                  </th>
                  <th className="px-2.5 py-2.5 font-extrabold text-[#475569] dark:text-[#94A3B8]">
                    Event Name
                  </th>
                  <th className="px-2.5 py-2.5 font-extrabold text-[#475569] dark:text-[#94A3B8]">
                    Category
                  </th>
                  <th className="px-2.5 py-2.5 font-extrabold text-[#475569] dark:text-[#94A3B8]">
                    Date
                  </th>
                  <th className="px-2.5 py-2.5 font-extrabold text-[#475569] dark:text-[#94A3B8]">
                    Participants
                  </th>
                  <th className="px-2.5 py-2.5 font-extrabold text-[#475569] dark:text-[#94A3B8]">
                    Status
                  </th>
                  <th className="px-2.5 py-2.5 text-right font-extrabold text-[#475569] dark:text-[#94A3B8]">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] bg-white dark:divide-[#1E293B] dark:bg-[#0F172A]">
                {snapshot.events.slice(0, 5).map((ev, idx) => {
                  const catColor =
                    categoryColorMap.get(ev.categoryName.toLowerCase()) ?? "violet";
                  const catCls =
                    CATEGORY_COLOR_BADGE[catColor] ?? CATEGORY_COLOR_BADGE.violet;
                  const st = EVENT_STATUS_BADGE[ev.status] ?? EVENT_STATUS_BADGE.UPCOMING;
                  const pCount = Math.max(
                    ev.registeredParticipantsCount ?? 0,
                    ev.expectedParticipants,
                  );
                  return (
                    <tr
                      key={ev.id}
                      className="hover:bg-[#FAF8FF] dark:hover:bg-[#171B36]"
                    >
                      <td className="px-2.5 py-2.5 font-bold text-[#64748B] dark:text-[#94A3B8]">
                        {idx + 1}
                      </td>
                      <td className="px-2.5 py-2.5 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        {ev.title}
                      </td>
                      <td className="px-2.5 py-2.5">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${catCls}`}
                        >
                          {ev.categoryName}
                        </span>
                      </td>
                      <td className="px-2.5 py-2.5 font-medium text-[#334155] dark:text-[#CBD5E1] whitespace-nowrap">
                        {formatAcademicDateDisplay(ev.startDate)}
                      </td>
                      <td className="px-2.5 py-2.5 font-semibold text-[#334155] dark:text-[#CBD5E1]">
                        <span className="inline-flex items-center gap-1">
                          <Users className="h-3.5 w-3.5 text-[#5B35F5] dark:text-[#C4B5FD]" aria-hidden="true" />
                          <span>{pCount > 0 ? pCount.toLocaleString("en-US") : "—"}</span>
                        </span>
                      </td>
                      <td className="px-2.5 py-2.5">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${st.cls}`}
                        >
                          {st.label}
                        </span>
                      </td>
                      <td className="px-2.5 py-2.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            aria-label={`View event ${ev.title}`}
                            onClick={() => onViewEvent(ev)}
                            className="rounded-lg p-1.5 text-violet-600 hover:bg-violet-50 cursor-pointer dark:text-violet-300 dark:hover:bg-violet-950/50"
                          >
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          {canWrite && (
                            <>
                              <button
                                type="button"
                                aria-label={`Edit event ${ev.title}`}
                                onClick={() => onEditEvent(ev)}
                                className="rounded-lg p-1.5 text-[#5B35F5] hover:bg-[#EFEAFF] cursor-pointer dark:text-[#C4B5FD] dark:hover:bg-[#23194B]"
                              >
                                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                aria-label={`Delete event ${ev.title}`}
                                onClick={() => void onDeleteEvent(ev.id)}
                                className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 cursor-pointer dark:text-rose-400 dark:hover:bg-rose-950/40"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {snapshot.events.length === 0 && (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-3 py-4 text-center text-xs font-medium text-[#64748B] dark:text-[#94A3B8]"
                    >
                      No school events recorded yet. Click &ldquo;Create Event&rdquo; in Quick Actions to add your first event.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Quick Actions 2x3 Grid */}
        <section
          aria-label="Quick Actions"
          className={`${STUDENT_CARD_SURFACE} xl:col-span-4 p-4 sm:p-4 space-y-3`}
        >
          <h2 className="flex items-center gap-2 text-sm sm:text-base font-black text-[#0F172A] dark:text-[#F8FAFC]">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#EFEAFF] text-[#5B21B6] dark:bg-[#23194B] dark:text-[#C4B5FD]">
              <Zap className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            <span>Quick Actions</span>
          </h2>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {[
              { label: "Create Event", tab: "create" as const, Icon: Plus },
              { label: "Add Category", tab: "categories" as const, Icon: Layers },
              { label: "Manage Venue", tab: "venues" as const, Icon: MapPin },
              { label: "Add Participants", tab: "participants" as const, Icon: Users },
              { label: "Create Competition", tab: "competitions" as const, Icon: Trophy },
              { label: "Add Budget", tab: "budget" as const, Icon: Wallet },
            ].map(({ label, tab, Icon }) => (
              <button
                key={label}
                type="button"
                onClick={() => onNavigateTab(tab)}
                className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-[#E2E8F0] bg-[#FAF9FE] p-3.5 text-center transition hover:border-[#7A38E5]/60 hover:bg-[#F4EEFF] cursor-pointer dark:border-[#1E293B] dark:bg-[#0B1222] dark:hover:border-[#7A38E5]/60 dark:hover:bg-[#1E1638]/70"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-[#5B21B6] shadow-2xs dark:bg-[#1E1638] dark:text-[#C4B5FD]">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="text-[11px] font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {label}
                </span>
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
