"use client";

import React from "react";
import Link from "next/link";
import { UserCheck, Layers, ArrowRight } from "lucide-react";
import type { AttendanceStats, ClassStrengthItem } from "@/modules/school/types";
import { buildSchoolRoute } from "../school-workspace-shell";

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
  const rate = Math.max(0, Math.min(100, attendanceToday.rate));
  const totalTracked =
    attendanceToday.present + attendanceToday.absent + attendanceToday.notMarked;

  const radius = 40;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (rate / 100) * circumference;

  const topClasses = classStrength.slice(0, 5);
  const maxClassCount = Math.max(1, ...topClasses.map((c) => c.count));
  const totalClassCount = topClasses.reduce((sum, c) => sum + c.count, 0);

  return (
    <section
      aria-label="Today's attendance and class strength"
      className="grid grid-cols-1 lg:grid-cols-2 gap-2.5 sm:gap-3"
    >
      {/* Left Card: Today's Attendance with SVG Donut Ring */}
      <div className="rounded-[14px] border border-[#E3E6F4] bg-white/95 p-3 sm:p-3.5 shadow-[0_4px_16px_rgba(15, 23, 42,0.04)] dark:border-[#1E293B] dark:bg-[#0F172A]/95 dark:shadow-[0_6px_22px_rgba(2, 6, 23,0.45)] flex flex-col justify-between">
        <div className="flex items-center justify-between gap-2 pb-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
              <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            <h2 className="truncate text-xs sm:text-[13px] font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Today&apos;s Attendance
            </h2>
          </div>
          <Link
            href={buildSchoolRoute(schoolSlug, "attendance")}
            className="inline-flex shrink-0 items-center gap-1 text-[11px] font-bold text-[#7A38E5] hover:text-[#4666E5] dark:text-[#29D8F5] dark:hover:text-[#C4B5FD]"
          >
            <span>View Details</span>
            <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </Link>
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-3 sm:gap-4 pt-1">
          {/* Circular Gradient Progress Ring */}
          <div className="relative flex h-[108px] w-[108px] shrink-0 items-center justify-center">
            <svg
              className="h-full w-full -rotate-90"
              viewBox="0 0 100 100"
              role="img"
              aria-label={`Today's attendance rate ${rate.toFixed(1)} percent`}
            >
              <defs>
                <linearGradient id="attendanceRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#7A38E5" />
                  <stop offset="55%" stopColor="#7A38E5" />
                  <stop offset="100%" stopColor="#1FA2FF" />
                </linearGradient>
              </defs>
              <circle
                cx="50"
                cy="50"
                r={radius}
                fill="none"
                strokeWidth="10"
                className="stroke-[#EBE8F9] dark:stroke-[#1E293B]"
              />
              <circle
                cx="50"
                cy="50"
                r={radius}
                fill="none"
                strokeWidth="10"
                stroke="url(#attendanceRingGrad)"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                className="transition-[stroke-dashoffset] duration-700 ease-out"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-[17px] font-extrabold leading-none text-[#0F172A] tabular-nums dark:text-[#F8FAFC]">
                {rate.toFixed(1)}%
              </span>
              <span className="mt-0.5 text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                Present
              </span>
            </div>
          </div>

          {/* Breakdown Legend */}
          <div className="w-full flex-1 space-y-1.5 text-[11.5px]">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                <span className="h-2 w-2 rounded-full bg-[#22C55E]" aria-hidden="true" />
                <span>Present</span>
              </span>
              <span className="font-extrabold text-[#0F172A] tabular-nums dark:text-[#F8FAFC]">
                {attendanceToday.present.toLocaleString("en-IN")}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                <span className="h-2 w-2 rounded-full bg-[#EF4444]" aria-hidden="true" />
                <span>Absent</span>
              </span>
              <span className="font-extrabold text-[#0F172A] tabular-nums dark:text-[#F8FAFC]">
                {attendanceToday.absent.toLocaleString("en-IN")}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 font-semibold text-[#1E293B] dark:text-[#E2E8F0]">
                <span className="h-2 w-2 rounded-full bg-[#F59E0B]" aria-hidden="true" />
                <span>Unmarked</span>
              </span>
              <span className="font-extrabold text-[#0F172A] tabular-nums dark:text-[#F8FAFC]">
                {attendanceToday.notMarked.toLocaleString("en-IN")}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-[#ECEFFB] pt-1.5 dark:border-[#1E293B]">
              <span className="flex items-center gap-2 font-semibold text-[#475569] dark:text-[#94A3B8]">
                <span className="h-2 w-2 rounded-full bg-[#94A3B8]" aria-hidden="true" />
                <span>Total Students</span>
              </span>
              <span className="font-extrabold text-[#0F172A] tabular-nums dark:text-[#F8FAFC]">
                {totalTracked.toLocaleString("en-IN")}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Right Card: Class Strength (Top Classes) */}
      <div className="rounded-[14px] border border-[#E3E6F4] bg-white/95 p-3 sm:p-3.5 shadow-[0_4px_16px_rgba(15, 23, 42,0.04)] dark:border-[#1E293B] dark:bg-[#0F172A]/95 dark:shadow-[0_6px_22px_rgba(2, 6, 23,0.45)] flex flex-col justify-between">
        <div className="flex items-center justify-between gap-2 pb-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            <h2 className="truncate text-xs sm:text-[13px] font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Class Strength{" "}
              <span className="font-semibold text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                (Top Classes)
              </span>
            </h2>
          </div>
          <Link
            href={buildSchoolRoute(schoolSlug, "academics")}
            className="inline-flex shrink-0 items-center gap-1 text-[11px] font-bold text-[#7A38E5] hover:text-[#4666E5] dark:text-[#29D8F5] dark:hover:text-[#C4B5FD]"
          >
            <span>View All Classes</span>
            <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </Link>
        </div>

        {topClasses.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[#E2E8F0] p-4 text-center text-[11.5px] text-[#64748B] dark:border-[#334155] dark:text-[#94A3B8]">
            No active class cohorts mapped yet.
          </p>
        ) : (
          <div className="overflow-x-auto no-scrollbar">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#ECEFFB] text-[10.5px] font-bold text-[#64748B] dark:border-[#1E293B] dark:text-[#94A3B8]">
                  <th className="py-1 pr-2 font-bold">Class</th>
                  <th className="py-1 px-2 text-right font-bold">Strength</th>
                  <th className="py-1 pl-2 font-bold">Capacity Share</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F5FC] text-[11.5px] dark:divide-[#1F2447]">
                {topClasses.map((item) => {
                  const barPct = Math.max(8, Math.round((item.count / maxClassCount) * 100));
                  const sharePct =
                    totalClassCount > 0
                      ? ((item.count / totalClassCount) * 100).toFixed(1)
                      : "0.0";
                  return (
                    <tr key={item.range} className="hover:bg-[#F6F2FF]/70 dark:hover:bg-[#162036]/60">
                      <td className="py-1.5 pr-2 font-bold text-[#0F172A] whitespace-nowrap dark:text-[#F8FAFC]">
                        {item.range}
                      </td>
                      <td className="py-1.5 px-2 text-right font-bold text-[#1E293B] tabular-nums dark:text-[#E2E8F0]">
                        {item.count.toLocaleString("en-IN")}
                      </td>
                      <td className="py-1.5 pl-2">
                        <div className="flex items-center gap-2">
                          <div className="h-2 flex-1 min-w-[56px] rounded-full bg-[#ECEFFB] overflow-hidden dark:bg-[#1E2346]">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-[#22C55E] to-[#16A34A]"
                              style={{ width: `${barPct}%` }}
                            />
                          </div>
                          <span className="w-10 text-right text-[11px] font-extrabold text-[#15803D] tabular-nums dark:text-emerald-400">
                            {sharePct}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
