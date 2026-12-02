"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Clock, Users, XCircle } from "lucide-react";
import { buildSchoolRoute } from "@/modules/school/utils/shell-props";
import type { AttendanceStats, ClassStrengthItem } from "@/modules/school/types";

interface WidgetAttendanceClassStrengthProps {
  schoolSlug: string;
  attendanceToday: AttendanceStats;
  classStrength: ClassStrengthItem[];
}

export function WidgetAttendanceClassStrength({
  schoolSlug,
  attendanceToday,
  classStrength,
}: WidgetAttendanceClassStrengthProps) {
  const maxClassCount = Math.max(1, ...classStrength.map((c) => c.count));

  return (
    <section
      aria-label="Today's student attendance and class strength"
      className="rounded-[20px] border border-[#D6DBF0]/90 bg-gradient-to-br from-white/95 via-[#FAF8FF]/90 to-[#F1F5FF]/85 backdrop-blur-md p-5 shadow-[0_8px_24px_rgba(24,18,77,0.06)] dark:border-[#2C3159]/90 dark:from-[#141731]/95 dark:via-[#171A38]/90 dark:to-[#121734]/85 dark:shadow-[0_10px_28px_rgba(3,5,18,0.45)]"
    >
      <div className="flex items-center justify-between gap-2 mb-4">
        <div className="flex items-center gap-2">
          <Clock className="h-4 w-4 text-[#0284C7] dark:text-sky-400" />
          <h3 className="text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
            Today&apos;s Attendance &amp; Class Strength
          </h3>
        </div>
        <Link
          href={buildSchoolRoute(schoolSlug, "attendance")}
          className="inline-flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-bold text-[#4F27E8] border border-[#D6DBF0] hover:border-[#663CF6] dark:border-[#343B6B] dark:bg-[#10142C] dark:text-[#C4B5FD]"
        >
          <span>Mark Attendance</span>
          <ArrowRight className="h-3 w-3" />
        </Link>
      </div>

      {/* Attendance Summary Pills */}
      <div className="flex items-baseline justify-between border-b border-[#DFE3F5] pb-3.5 dark:border-[#232746]">
        <div>
          <span className="text-3xl font-black text-[#08093B] dark:text-[#F3F5FF]">
            {attendanceToday.rate}%
          </span>
          <span className="ml-2 text-xs font-semibold text-[#4D5072] dark:text-[#9DA6CC]">
            Today&apos;s Rate
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
          <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5" />
            {attendanceToday.present} Present
          </span>
          <span className="inline-flex items-center gap-1 text-rose-700 dark:text-rose-300">
            <XCircle className="h-3.5 w-3.5" />
            {attendanceToday.absent} Absent
          </span>
          <span className="inline-flex items-center gap-1 text-[#4D5072] dark:text-[#9DA6CC]">
            <Users className="h-3.5 w-3.5" />
            {attendanceToday.notMarked} Unmarked
          </span>
        </div>
      </div>

      {/* Class Strength Distribution */}
      <div className="mt-4">
        <p className="mb-2.5 text-[11px] font-extrabold uppercase tracking-wider text-[#76799C] dark:text-[#9DA6CC]">
          Class-wise Student Strength
        </p>
        {classStrength.length === 0 ? (
          <p className="py-4 text-center text-xs text-[#4D5072] dark:text-[#9DA6CC]">
            No active student class enrolments recorded yet.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {classStrength.map((cls) => {
              const pct = Math.max(8, Math.round((cls.count / maxClassCount) * 100));
              return (
                <div key={cls.range} className="space-y-1">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-[#1B1D45] dark:text-[#DCE1F9]">{cls.range}</span>
                    <span className="text-[#4F27E8] dark:text-[#C4B5FD]">
                      {cls.count} students
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#ECEFFB] dark:bg-[#232746]">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#663CF6] to-[#38BDF8]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
