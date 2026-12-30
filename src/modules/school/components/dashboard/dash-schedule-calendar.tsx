"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Calendar, ChevronLeft, ChevronRight, Clock, Plus } from "lucide-react";
import type {
  CurrentMonthCalendarData,
  SchoolEvent,
  TodayScheduleItem,
} from "@/modules/school/types";
import { buildSchoolRoute } from "../school-workspace-shell";

interface DashScheduleCalendarProps {
  schoolSlug: string;
  currentDateLabel: string;
  todaySchedule?: TodayScheduleItem[];
  upcomingEvents: SchoolEvent[];
  calendarData?: CurrentMonthCalendarData;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

const EVENT_DOT_CLASS: Record<string, string> = {
  ACADEMIC: "bg-[#7200FF] dark:bg-[#A78BFA]",
  PTM: "bg-[#2563EB] dark:bg-[#60A5FA]",
  ACTIVITY: "bg-[#15803D] dark:bg-[#4ADE80]",
  HOLIDAY: "bg-[#DC2626] dark:bg-[#FB7185]",
  EXAM: "bg-[#A16207] dark:bg-[#FBBF24]",
};

function getInitialMonth(): { year: number; monthIndex: number; todayDay: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "Asia/Kolkata",
  }).formatToParts(new Date());
  return {
    year: Number(parts.find((p) => p.type === "year")?.value || 2026),
    monthIndex: Number(parts.find((p) => p.type === "month")?.value || 1) - 1,
    todayDay: Number(parts.find((p) => p.type === "day")?.value || 1),
  };
}

export function DashScheduleCalendar({
  schoolSlug,
  currentDateLabel,
  todaySchedule,
  upcomingEvents,
  calendarData,
}: DashScheduleCalendarProps) {
  const fallbackMonth = useMemo(() => getInitialMonth(), []);
  const baseYear = calendarData?.year ?? fallbackMonth.year;
  const baseMonth = calendarData?.monthIndex ?? fallbackMonth.monthIndex;
  const todayDay = calendarData?.todayDay ?? fallbackMonth.todayDay;

  const [viewOffset, setViewOffset] = useState(0);

  const viewDate = useMemo(
    () => new Date(Date.UTC(baseYear, baseMonth + viewOffset, 1)),
    [baseYear, baseMonth, viewOffset],
  );
  const viewYear = viewDate.getUTCFullYear();
  const viewMonth = viewDate.getUTCMonth();
  const monthLabel = viewDate.toLocaleString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  const daysInMonth = new Date(Date.UTC(viewYear, viewMonth + 1, 0)).getUTCDate();
  const firstDayWeekday = new Date(Date.UTC(viewYear, viewMonth, 1)).getUTCDay();

  const markersByDay = useMemo(() => {
    const map = new Map<number, string>();
    if (viewOffset === 0 && calendarData?.markers) {
      for (const m of calendarData.markers) {
        if (!map.has(m.day)) map.set(m.day, m.eventType.toUpperCase());
      }
    }
    return map;
  }, [viewOffset, calendarData]);

  const calendarCells = useMemo(() => {
    const cells: Array<{ day: number; inMonth: boolean }> = [];
    const prevMonthDays = new Date(Date.UTC(viewYear, viewMonth, 0)).getUTCDate();
    for (let i = firstDayWeekday - 1; i >= 0; i -= 1) {
      cells.push({ day: prevMonthDays - i, inMonth: false });
    }
    for (let d = 1; d <= daysInMonth; d += 1) {
      cells.push({ day: d, inMonth: true });
    }
    const trailing = (7 - (cells.length % 7)) % 7;
    for (let d = 1; d <= trailing; d += 1) {
      cells.push({ day: d, inMonth: false });
    }
    return cells;
  }, [viewYear, viewMonth, daysInMonth, firstDayWeekday]);

  const scheduleItems: TodayScheduleItem[] =
    todaySchedule && todaySchedule.length > 0
      ? todaySchedule
      : upcomingEvents.slice(0, 4).map((ev) => ({
          id: ev.id,
          timeLabel: `${ev.day} ${ev.month} · ${ev.time}`,
          title: ev.title,
          locationLabel: ev.category,
          status: "Upcoming",
        }));

  const isCurrentMonth = viewYear === baseYear && viewMonth === baseMonth;

  return (
    <section
      aria-label="Schedule and Calendar"
      className="grid grid-cols-1 gap-4 lg:grid-cols-12 items-stretch"
    >
      {/* Left 6 cols: Today's Schedule */}
      <article className="lg:col-span-6 sx-dash-card-shadow flex flex-col justify-between rounded-[16px] border border-[#E5E7F2] bg-white p-5 sm:p-6 dark:border-[#29304D] dark:bg-[#11152D]">
        <div>
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-[18px] leading-[24px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                Today&apos;s Schedule
              </h2>
              <p className="mt-0.5 text-xs text-[#64748B] dark:text-[#929DB8]">
                {currentDateLabel}
              </p>
            </div>
            <Link
              href={buildSchoolRoute(schoolSlug, "academics/calendar")}
              className="inline-flex h-8 items-center gap-1.5 rounded-[10px] bg-[#F3F0FF] px-3 text-xs font-semibold text-[#7200FF] hover:bg-[#EEEAFF] dark:bg-[#151933] dark:text-[#B5A3FF] dark:hover:bg-[#181D3A]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add Event</span>
            </Link>
          </div>

          {scheduleItems.length === 0 ? (
            <div className="flex h-48 flex-col items-center justify-center rounded-[14px] border border-dashed border-[#E5E7F2] bg-[#F8F9FF] p-5 text-center dark:border-[#29304D] dark:bg-[#0B0E23]">
              <Clock className="h-7 w-7 text-[#929DB8]" aria-hidden="true" />
              <p className="mt-2 text-sm font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                No events scheduled for today
              </p>
              <p className="mt-1 text-xs text-[#64748B] dark:text-[#929DB8]">
                Add assemblies, exams, or meetings from the Academic Calendar.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {scheduleItems.map((item) => {
                const isOngoing = item.status === "Ongoing";
                const isCompleted = item.status === "Completed";
                return (
                  <div
                    key={item.id}
                    className={`flex flex-wrap items-center justify-between gap-3 rounded-[10px] border p-3.5 ${
                      isOngoing
                        ? "border-[#7952FF] bg-[#F3F0FF] dark:border-[#635BFF] dark:bg-[#151933]"
                        : "border-[#EEF0F7] bg-[#F8F9FF] dark:border-[#29304D] dark:bg-[#0B0E23]"
                    }`}
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <span
                        className={`shrink-0 text-xs font-semibold tabular-nums ${
                          isOngoing
                            ? "text-[#7200FF] dark:text-[#B5A3FF]"
                            : "text-[#64748B] dark:text-[#A5B0C8]"
                        }`}
                      >
                        {item.timeLabel}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-[#0B1035] dark:text-[#F8FAFF]">
                          {item.title}
                        </p>
                        <p className="truncate text-xs text-[#64748B] dark:text-[#929DB8]">
                          {item.locationLabel}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        isOngoing
                          ? "bg-[#7200FF] text-white dark:bg-[#635BFF]"
                          : isCompleted
                            ? "bg-[#ECFDF3] text-[#15803D] dark:bg-[#0D2B24] dark:text-[#4ADE80]"
                            : "bg-[#EFF6FF] text-[#2563EB] dark:bg-[#102344] dark:text-[#60A5FA]"
                      }`}
                    >
                      {item.status}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="mt-5 pt-4 border-t border-[#EEF0F7] flex justify-end dark:border-[#29304D]">
          <Link
            href={buildSchoolRoute(schoolSlug, "academics/calendar")}
            className="text-xs font-semibold text-[#7200FF] hover:underline dark:text-[#B5A3FF]"
          >
            View Full Schedule →
          </Link>
        </div>
      </article>

      {/* Right 6 cols: School Calendar */}
      <article className="lg:col-span-6 sx-dash-card-shadow flex flex-col justify-between rounded-[16px] border border-[#E5E7F2] bg-white p-5 sm:p-6 dark:border-[#29304D] dark:bg-[#11152D]">
        <div>
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-[18px] leading-[24px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                School Calendar
              </h2>
              <p className="mt-0.5 text-xs text-[#64748B] dark:text-[#929DB8]">{monthLabel}</p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Previous month"
                onClick={() => setViewOffset((o) => o - 1)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-[10px] border border-[#E5E7F2] text-[#475569] hover:bg-[#F7F5FF] hover:text-[#7200FF] dark:border-[#29304D] dark:text-[#CBD5E1] dark:hover:bg-[#181D3A]"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Next month"
                onClick={() => setViewOffset((o) => o + 1)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-[10px] border border-[#E5E7F2] text-[#475569] hover:bg-[#F7F5FF] hover:text-[#7200FF] dark:border-[#29304D] dark:text-[#CBD5E1] dark:hover:bg-[#181D3A]"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center mb-4">
            {WEEKDAYS.map((day) => (
              <span
                key={day}
                className="py-1 text-xs font-semibold text-[#64748B] dark:text-[#929DB8]"
              >
                {day}
              </span>
            ))}
            {calendarCells.map((cell, idx) => {
              const isToday = cell.inMonth && isCurrentMonth && cell.day === todayDay;
              const markerType = cell.inMonth ? markersByDay.get(cell.day) : undefined;
              const dotCls = markerType
                ? (EVENT_DOT_CLASS[markerType] ?? "bg-[#7200FF] dark:bg-[#A78BFA]")
                : null;
              return (
                <div
                  key={`${idx}-${cell.day}`}
                  className={`relative flex h-9 items-center justify-center rounded-[8px] text-xs font-medium tabular-nums ${
                    isToday
                      ? "sx-dash-btn-gradient font-semibold text-white"
                      : cell.inMonth
                        ? "text-[#0B1035] dark:text-[#F8FAFF]"
                        : "text-[#94A3B8] dark:text-[#667394]"
                  }`}
                >
                  <span>{cell.day}</span>
                  {dotCls && !isToday && (
                    <span
                      className={`absolute bottom-1 h-1.5 w-1.5 rounded-full ${dotCls}`}
                      aria-hidden="true"
                    />
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-[#EEF0F7] text-xs text-[#475569] dark:border-[#29304D] dark:text-[#A5B0C8]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#7200FF] dark:bg-[#A78BFA]" aria-hidden="true" />
              Academic
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#2563EB] dark:bg-[#60A5FA]" aria-hidden="true" />
              Meeting
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#15803D] dark:bg-[#4ADE80]" aria-hidden="true" />
              Activity
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#DC2626] dark:bg-[#FB7185]" aria-hidden="true" />
              Holiday
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#A16207] dark:bg-[#FBBF24]" aria-hidden="true" />
              Exam
            </span>
          </div>
        </div>

        <div className="mt-4 pt-4 border-t border-[#EEF0F7] flex items-center justify-between gap-2 dark:border-[#29304D]">
          <span className="inline-flex items-center gap-1.5 truncate text-xs text-[#64748B] dark:text-[#929DB8]">
            <Calendar className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">
              {upcomingEvents[0]
                ? `Next: ${upcomingEvents[0].title} (${upcomingEvents[0].day} ${upcomingEvents[0].month})`
                : "No upcoming events"}
            </span>
          </span>
          <Link
            href={buildSchoolRoute(schoolSlug, "academics/calendar")}
            className="shrink-0 text-xs font-semibold text-[#7200FF] hover:underline dark:text-[#B5A3FF]"
          >
            View Calendar →
          </Link>
        </div>
      </article>
    </section>
  );
}
