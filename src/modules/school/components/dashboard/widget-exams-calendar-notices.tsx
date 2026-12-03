"use client";

import React from "react";
import Link from "next/link";
import { Calendar, CalendarDays, FileText, Megaphone, ArrowRight } from "lucide-react";
import type { EffectiveTenantEntitlements } from "@/modules/platform/feature-engine";
import type { NoticeItem, SchoolEvent, UpcomingExamWidgetItem } from "@/modules/school/types";
import { buildSchoolRoute } from "../school-workspace-shell";

interface WidgetExamsCalendarNoticesProps {
  schoolSlug: string;
  upcomingExaminations: UpcomingExamWidgetItem[];
  upcomingEvents: SchoolEvent[];
  notices: NoticeItem[];
  entitlements?: EffectiveTenantEntitlements;
  currentDateLabel?: string;
}

const EVENT_DOT_COLORS = [
  "bg-[#22C55E]",
  "bg-[#7A38E5]",
  "bg-[#F59E0B]",
];

export function WidgetExamsCalendarNotices({
  schoolSlug,
  upcomingExaminations,
  upcomingEvents,
  notices,
  entitlements,
  currentDateLabel,
}: WidgetExamsCalendarNoticesProps) {
  const examsEnabled = entitlements ? Boolean(entitlements.modules.examsResults) : true;
  const featuredEvent = upcomingEvents[0];

  // Extract fallback calendar day/month from currentDateLabel when no event is scheduled
  const parsedDateParts = currentDateLabel?.replace(/,/g, "").trim().split(/\s+/) ?? [];
  const fallbackWeekday = parsedDateParts[0] || "";
  const fallbackMonth = featuredEvent?.month || parsedDateParts[1] || "Today";
  const fallbackDay = featuredEvent?.day || parsedDateParts[2] || "—";

  return (
    <div className="space-y-2.5 sm:space-y-3">
      {/* Row 4: Upcoming Examinations (Left) + Calendar & Events (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5 sm:gap-3">
        {/* Card: Upcoming Examinations */}
        <section
          aria-label="Upcoming examinations"
          className="rounded-[14px] border border-[#E3E6F4] bg-white/95 p-3 sm:p-3.5 shadow-[0_4px_16px_rgba(15, 23, 42,0.04)] dark:border-[#1E293B] dark:bg-[#0F172A]/95 dark:shadow-[0_6px_22px_rgba(2, 6, 23,0.45)] flex flex-col justify-between"
        >
          <div className="flex items-center justify-between gap-2 pb-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
                <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <h2 className="truncate text-xs sm:text-[13px] font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Upcoming Examinations
              </h2>
            </div>
            {examsEnabled && (
              <Link
                href={buildSchoolRoute(schoolSlug, "exams")}
                className="inline-flex shrink-0 items-center gap-1 text-[11px] font-bold text-[#7A38E5] hover:text-[#4666E5] dark:text-[#29D8F5] dark:hover:text-[#C4B5FD]"
              >
                <span>View All</span>
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </Link>
            )}
          </div>

          {!examsEnabled ? (
            <p className="rounded-xl border border-dashed border-[#E2E8F0] p-3 text-center text-[11.5px] text-[#64748B] dark:border-[#334155] dark:text-[#94A3B8]">
              Examinations module is not active for this school.
            </p>
          ) : upcomingExaminations.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#E2E8F0] p-3 text-center dark:border-[#334155]">
              <p className="text-[11.5px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                No upcoming examination schedules created yet.
              </p>
              <Link
                href={buildSchoolRoute(schoolSlug, "exams")}
                className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-[#7A38E5] dark:text-[#29D8F5]"
              >
                <span>Schedule Examination</span>
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </Link>
            </div>
          ) : (
            <div className="space-y-1.5">
              {upcomingExaminations.slice(0, 3).map((ex) => (
                <Link
                  key={ex.id}
                  href={buildSchoolRoute(schoolSlug, "exams")}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[#ECEFFB] bg-[#FAF9FE] px-2.5 py-2 transition hover:border-[#C4B5FD] dark:border-[#252A4D] dark:bg-[#181B38]/80 dark:hover:border-[#6D55CE]"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
                      <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-[11.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        {ex.title}
                      </p>
                      {ex.classScope && (
                        <p className="truncate text-[10px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                          {ex.classScope}
                        </p>
                      )}
                    </div>
                  </div>
                  <span className="shrink-0 text-[10.5px] font-semibold text-[#475569] tabular-nums dark:text-[#94A3B8]">
                    {ex.date}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* Card: Calendar & Events */}
        <section
          aria-label="Calendar and events"
          className="rounded-[14px] border border-[#E3E6F4] bg-white/95 p-3 sm:p-3.5 shadow-[0_4px_16px_rgba(15, 23, 42,0.04)] dark:border-[#1E293B] dark:bg-[#0F172A]/95 dark:shadow-[0_6px_22px_rgba(2, 6, 23,0.45)] flex flex-col justify-between"
        >
          <div className="flex items-center justify-between gap-2 pb-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
                <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <h2 className="truncate text-xs sm:text-[13px] font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                Calendar &amp; Events
              </h2>
            </div>
            <Link
              href={buildSchoolRoute(schoolSlug, "academics/calendar")}
              className="inline-flex shrink-0 items-center gap-1 text-[11px] font-bold text-[#7A38E5] hover:text-[#4666E5] dark:text-[#29D8F5] dark:hover:text-[#C4B5FD]"
            >
              <span>View Calendar</span>
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </Link>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch gap-2.5 sm:gap-3.5">
            {/* Highlighted Date Card (matches lavender block in reference) */}
            <div className="flex sm:flex-col items-center justify-center gap-2 sm:gap-0.5 rounded-xl border border-[#E4D8FD] bg-[#EFEAFF] px-3.5 py-2 sm:min-w-[74px] text-center dark:border-[#4C2C96] dark:bg-[#221A46]">
              <span className="text-[11px] font-bold text-[#7A38E5] dark:text-[#C4B5FD]">
                {fallbackMonth}
              </span>
              <span className="text-xl sm:text-2xl font-extrabold leading-tight text-[#0F172A] tabular-nums dark:text-[#F8FAFC]">
                {fallbackDay}
              </span>
              <span className="text-[10.5px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                {featuredEvent ? featuredEvent.category : fallbackWeekday || "Campus"}
              </span>
            </div>

            {/* Event Timeline List */}
            {upcomingEvents.length === 0 ? (
              <div className="flex-1 flex items-center justify-center rounded-xl border border-dashed border-[#E2E8F0] p-3 text-center text-[11.5px] text-[#64748B] dark:border-[#334155] dark:text-[#94A3B8]">
                No campus events or holidays scheduled yet.
              </div>
            ) : (
              <div className="relative flex-1 space-y-2 pl-4 before:absolute before:left-[5px] before:top-2 before:bottom-2 before:w-px before:bg-[#E3E6F4] dark:before:bg-[#334155]">
                {upcomingEvents.slice(0, 3).map((ev, index) => (
                  <div key={ev.id} className="relative flex items-start gap-2">
                    <span
                      className={`absolute -left-4 top-1.5 h-2.5 w-2.5 rounded-full ring-2 ring-white dark:ring-[#0F172A] ${
                        EVENT_DOT_COLORS[index % EVENT_DOT_COLORS.length]
                      }`}
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[11.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        {ev.title}
                      </p>
                      <p className="truncate text-[10px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                        {ev.date} · {ev.time}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Row 5: Full-width Notices & Circulars Card */}
      <section
        aria-label="Notices and circulars"
        className="rounded-[14px] border border-[#E3E6F4] bg-white/95 p-3 sm:p-3.5 shadow-[0_4px_16px_rgba(15, 23, 42,0.04)] dark:border-[#1E293B] dark:bg-[#0F172A]/95 dark:shadow-[0_6px_22px_rgba(2, 6, 23,0.45)]"
      >
        <div className="flex items-center justify-between gap-2 pb-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
              <Megaphone className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            <h2 className="truncate text-xs sm:text-[13px] font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Notices &amp; Circulars
            </h2>
          </div>
          <Link
            href={buildSchoolRoute(schoolSlug, "communications")}
            className="inline-flex shrink-0 items-center gap-1 text-[11px] font-bold text-[#7A38E5] hover:text-[#4666E5] dark:text-[#29D8F5] dark:hover:text-[#C4B5FD]"
          >
            <span>View All</span>
            <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </Link>
        </div>

        {notices.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[#E2E8F0] p-3 text-center text-[11.5px] text-[#64748B] dark:border-[#334155] dark:text-[#94A3B8]">
            No active notices or circulars published yet.
          </p>
        ) : (
          <div className="divide-y divide-[#F1F3FC] dark:divide-[#202446]">
            {notices.slice(0, 4).map((notice, index) => (
              <Link
                key={notice.id}
                href={buildSchoolRoute(schoolSlug, "communications")}
                className="flex items-center justify-between gap-2.5 py-2 first:pt-1 last:pb-0.5 hover:bg-[#F6F2FF]/70 rounded-lg px-1.5 -mx-1.5 transition dark:hover:bg-[#162036]/60"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
                    <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-[11.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                      {notice.title}
                    </p>
                    <p className="truncate text-[10px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                      {notice.date}
                      {notice.summary ? ` · ${notice.summary}` : ""}
                    </p>
                  </div>
                </div>
                {index === 0 && (
                  <span className="shrink-0 rounded-full bg-[#F6F2FF] px-2 py-0.5 text-[10px] font-bold text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
                    New
                  </span>
                )}
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
