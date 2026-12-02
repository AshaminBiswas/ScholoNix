"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Award, Bell, Calendar, Lock } from "lucide-react";
import type { EffectiveTenantEntitlements } from "@/modules/platform/feature-engine";
import { buildSchoolRoute } from "@/modules/school/utils/shell-props";
import type {
  NoticeItem,
  SchoolEvent,
  UpcomingExamWidgetItem,
} from "@/modules/school/types";

interface WidgetExamsCalendarNoticesProps {
  schoolSlug: string;
  upcomingExaminations: UpcomingExamWidgetItem[];
  upcomingEvents: SchoolEvent[];
  notices: NoticeItem[];
  entitlements?: EffectiveTenantEntitlements;
}

export function WidgetExamsCalendarNotices({
  schoolSlug,
  upcomingExaminations,
  upcomingEvents,
  notices,
  entitlements,
}: WidgetExamsCalendarNoticesProps) {
  const [activeTab, setActiveTab] = useState<"exams" | "calendar" | "notices">("exams");
  const examsEntitled = entitlements ? Boolean(entitlements.modules.examsResults) : true;

  return (
    <section
      aria-label="Upcoming examinations, calendar dates, notices and events"
      className="rounded-[20px] border border-[#D6DBF0]/90 bg-gradient-to-br from-white/95 via-[#FAF8FF]/90 to-[#F1F5FF]/85 backdrop-blur-md p-5 shadow-[0_8px_24px_rgba(24,18,77,0.06)] dark:border-[#2C3159]/90 dark:from-[#141731]/95 dark:via-[#171A38]/90 dark:to-[#121734]/85 dark:shadow-[0_10px_28px_rgba(3,5,18,0.45)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div className="flex items-center gap-2">
          <Calendar className="h-4 w-4 text-[#663CF6] dark:text-[#A78BFA]" />
          <h3 className="text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
            Exams, Calendar &amp; Notices
          </h3>
        </div>
        <div className="flex items-center gap-3">
          {examsEntitled && (
            <Link
              href={buildSchoolRoute(schoolSlug, "exams")}
              className="text-[11px] font-bold text-[#4F27E8] hover:underline dark:text-[#C4B5FD]"
            >
              Exams Desk &rarr;
            </Link>
          )}
          <Link
            href={buildSchoolRoute(schoolSlug, "attendance/calendar")}
            className="text-[11px] font-bold text-[#4F27E8] hover:underline dark:text-[#C4B5FD]"
          >
            School Calendar &rarr;
          </Link>
        </div>
      </div>

      {/* Micro Tabs */}
      <div className="flex items-center gap-1 rounded-xl border border-[#DCE0F4] bg-[#F5F7FD] p-1 dark:border-[#272B4D] dark:bg-[#10132C]">
        {[
          { id: "exams" as const, label: `Exams (${upcomingExaminations.length})`, icon: Award },
          { id: "calendar" as const, label: `Events (${upcomingEvents.length})`, icon: Calendar },
          { id: "notices" as const, label: `Notices (${notices.length})`, icon: Bell },
        ].map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition ${
                active
                  ? "bg-white text-[#4F27E8] shadow-xs dark:bg-[#221D4A] dark:text-[#E2D9FF]"
                  : "text-[#4D5072] hover:text-[#08093B] dark:text-[#9EA4C8] dark:hover:text-[#F3F5FF]"
              }`}
            >
              <Icon className="h-3 w-3" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      <div className="mt-4 space-y-2.5 max-h-56 overflow-y-auto pr-1">
        {activeTab === "exams" && (
          <>
            {!examsEntitled && (
              <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-2 text-[11px] font-semibold text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-300">
                <Lock className="h-3.5 w-3.5 shrink-0" />
                <span>Calendar exam dates visible · Full Gradebook unlocks on Professional+</span>
              </div>
            )}
            {upcomingExaminations.length === 0 ? (
              <p className="py-4 text-center text-xs text-[#4D5072] dark:text-[#9DA6CC]">
                No upcoming examination dates scheduled on the school calendar.
              </p>
            ) : (
              upcomingExaminations.map((ex) => (
                <div
                  key={ex.id}
                  className="flex items-center justify-between rounded-xl border border-[#E5E8F5] bg-white/85 px-3 py-2.5 text-xs dark:border-[#272B4D] dark:bg-[#10132C]"
                >
                  <div>
                    <p className="font-bold text-[#08093B] dark:text-[#F3F5FF]">{ex.title}</p>
                    <p className="text-[11px] text-[#4D5072] dark:text-[#9EA4C8]">{ex.classScope}</p>
                  </div>
                  <span className="rounded-full bg-[#EDE7FF] px-2.5 py-0.5 text-[10px] font-bold text-[#5B21B6] dark:bg-[#251D4A] dark:text-[#C4B5FD]">
                    {ex.date}
                  </span>
                </div>
              ))
            )}
          </>
        )}

        {activeTab === "calendar" &&
          (upcomingEvents.length === 0 ? (
            <p className="py-4 text-center text-xs text-[#4D5072] dark:text-[#9DA6CC]">
              No upcoming events or calendar holidays scheduled.
            </p>
          ) : (
            upcomingEvents.map((ev) => (
              <div
                key={ev.id}
                className="flex items-center justify-between rounded-xl border border-[#E5E8F5] bg-white/85 px-3 py-2.5 text-xs dark:border-[#272B4D] dark:bg-[#10132C]"
              >
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 shrink-0 flex-col items-center justify-center rounded-lg bg-[#EDE7FF] text-[#4F27E8] dark:bg-[#251D4A] dark:text-[#C4B5FD]">
                    <span className="text-xs font-black leading-none">{ev.day}</span>
                    <span className="text-[9px] font-bold uppercase">{ev.month}</span>
                  </div>
                  <div>
                    <p className="font-bold text-[#08093B] dark:text-[#F3F5FF]">{ev.title}</p>
                    <p className="text-[11px] text-[#4D5072] dark:text-[#9EA4C8]">{ev.time}</p>
                  </div>
                </div>
                <span className="rounded-full bg-[#F1F3FC] px-2 py-0.5 text-[10px] font-bold text-[#4D5072] dark:bg-[#1C2144] dark:text-[#A3ABD2]">
                  {ev.category}
                </span>
              </div>
            ))
          ))}

        {activeTab === "notices" &&
          (notices.length === 0 ? (
            <p className="py-4 text-center text-xs text-[#4D5072] dark:text-[#9DA6CC]">
              No school notices published yet.
            </p>
          ) : (
            notices.map((n) => (
              <div
                key={n.id}
                className="rounded-xl border border-[#E5E8F5] bg-white/85 px-3 py-2.5 text-xs dark:border-[#272B4D] dark:bg-[#10132C]"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="font-bold text-[#08093B] dark:text-[#F3F5FF]">{n.title}</p>
                  <span className="text-[10px] font-semibold text-[#5E638B] dark:text-[#98A0CA]">
                    {n.date}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-[#4D5072] dark:text-[#9EA4C8] line-clamp-2">
                  {n.summary}
                </p>
              </div>
            ))
          ))}
      </div>
    </section>
  );
}
