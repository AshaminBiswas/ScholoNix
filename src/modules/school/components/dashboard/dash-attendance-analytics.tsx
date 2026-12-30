"use client";

import React, { useState } from "react";
import Link from "next/link";
import { BarChart3 } from "lucide-react";
import type { AttendanceStats, ClassStrengthItem, StaffBreakdown } from "@/modules/school/types";
import { buildSchoolRoute } from "../school-workspace-shell";

interface DashAttendanceAnalyticsProps {
  schoolSlug: string;
  attendanceToday: AttendanceStats;
  staffOverview: StaffBreakdown;
  classStrength: ClassStrengthItem[];
  totalStudents: number;
}

export function DashAttendanceAnalytics({
  schoolSlug,
  attendanceToday,
  staffOverview,
  classStrength,
  totalStudents,
}: DashAttendanceAnalyticsProps) {
  const [audience, setAudience] = useState<"students" | "staff">("students");

  const attTotal = Math.max(
    1,
    attendanceToday.present + attendanceToday.absent + attendanceToday.notMarked,
  );
  const presentPct = Math.round((attendanceToday.present / attTotal) * 100);
  const absentPct = Math.round((attendanceToday.absent / attTotal) * 100);
  const unmarkedPct = Math.max(0, 100 - presentPct - absentPct);
  const maxClassCount = Math.max(1, ...classStrength.map((c) => c.count));

  const segments =
    audience === "students"
      ? [
          {
            label: "Present",
            count: attendanceToday.present,
            pct: presentPct,
            barCls: "bg-[#15803D] dark:bg-[#4ADE80]",
            dotCls: "bg-[#15803D] dark:bg-[#4ADE80]",
            textCls: "text-[#15803D] dark:text-[#4ADE80]",
          },
          {
            label: "Absent / Leave",
            count: attendanceToday.absent,
            pct: absentPct,
            barCls: "bg-[#DC2626] dark:bg-[#FB7185]",
            dotCls: "bg-[#DC2626] dark:bg-[#FB7185]",
            textCls: "text-[#DC2626] dark:text-[#FB7185]",
          },
          {
            label: "Not Marked",
            count: attendanceToday.notMarked,
            pct: unmarkedPct,
            barCls: "bg-[#A16207] dark:bg-[#FBBF24]",
            dotCls: "bg-[#A16207] dark:bg-[#FBBF24]",
            textCls: "text-[#A16207] dark:text-[#FBBF24]",
          },
        ]
      : [
          {
            label: "Teaching Faculty",
            count: staffOverview.teaching,
            pct: staffOverview.teachingPercentage,
            barCls: "bg-[#7200FF] dark:bg-[#8B5CF6]",
            dotCls: "bg-[#7200FF] dark:bg-[#8B5CF6]",
            textCls: "text-[#7200FF] dark:text-[#B5A3FF]",
          },
          {
            label: "Non-Teaching Staff",
            count: staffOverview.nonTeaching,
            pct: staffOverview.nonTeachingPercentage,
            barCls: "bg-[#2563EB] dark:bg-[#60A5FA]",
            dotCls: "bg-[#2563EB] dark:bg-[#60A5FA]",
            textCls: "text-[#2563EB] dark:text-[#60A5FA]",
          },
        ];

  return (
    <section
      aria-label="Attendance and Student Strength Analytics"
      className="grid grid-cols-1 gap-4 lg:grid-cols-12 items-stretch"
    >
      {/* Left 7 cols: Attendance Overview */}
      <article className="lg:col-span-7 sx-dash-card-shadow flex flex-col justify-between rounded-[16px] border border-[#E5E7F2] bg-white p-5 sm:p-6 dark:border-[#29304D] dark:bg-[#11152D]">
        <div>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-[18px] leading-[24px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                Attendance Overview
              </h2>
              <p className="mt-0.5 text-xs text-[#64748B] tabular-nums dark:text-[#929DB8]">
                {audience === "students"
                  ? `Today · Present (${attendanceToday.present}) · Absent (${attendanceToday.absent}) · Rate ${attendanceToday.rate}%`
                  : `Total staff composition · ${staffOverview.total} personnel`}
              </p>
            </div>
            <div
              role="group"
              aria-label="Attendance audience"
              className="inline-flex rounded-[10px] border border-[#E5E7F2] bg-[#F8F9FF] p-1 dark:border-[#29304D] dark:bg-[#0B0E23]"
            >
              <button
                type="button"
                aria-pressed={audience === "students"}
                onClick={() => setAudience("students")}
                className={`rounded-[7px] px-3 py-1 text-xs font-semibold transition-colors ${
                  audience === "students"
                    ? "border border-[#DDD6FE] bg-white text-[#7200FF] dark:border-[#51458A] dark:bg-[#151933] dark:text-[#B5A3FF]"
                    : "border border-transparent text-[#64748B] hover:text-[#0B1035] dark:text-[#A5B0C8] dark:hover:text-[#F8FAFF]"
                }`}
              >
                Students
              </button>
              <button
                type="button"
                aria-pressed={audience === "staff"}
                onClick={() => setAudience("staff")}
                className={`rounded-[7px] px-3 py-1 text-xs font-semibold transition-colors ${
                  audience === "staff"
                    ? "border border-[#DDD6FE] bg-white text-[#7200FF] dark:border-[#51458A] dark:bg-[#151933] dark:text-[#B5A3FF]"
                    : "border border-transparent text-[#64748B] hover:text-[#0B1035] dark:text-[#A5B0C8] dark:hover:text-[#F8FAFF]"
                }`}
              >
                Staff Mix
              </button>
            </div>
          </div>

          <div className="mb-5 flex items-center gap-4">
            {segments.map((seg) => (
              <span
                key={seg.label}
                className="inline-flex items-center gap-1.5 text-xs text-[#475569] dark:text-[#A5B0C8]"
              >
                <span className={`h-2.5 w-2.5 rounded-[3px] ${seg.dotCls}`} aria-hidden="true" />
                <span>{seg.label}</span>
              </span>
            ))}
          </div>

          {/* Stacked proportional summary bar */}
          <div className="mb-6 flex h-4 w-full overflow-hidden rounded-full bg-[#EEF0F7] dark:bg-[#1B2140]">
            {segments.map((seg) =>
              seg.pct > 0 ? (
                <div
                  key={seg.label}
                  className={`${seg.barCls} h-full transition-all duration-300`}
                  style={{ width: `${seg.pct}%` }}
                  title={`${seg.label}: ${seg.count} (${seg.pct}%)`}
                />
              ) : null,
            )}
          </div>

          {/* Detailed breakdown rows */}
          <div className="space-y-4">
            {segments.map((seg) => (
              <div key={seg.label} className="space-y-1.5">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium text-[#1E293B] dark:text-[#CBD5E1]">
                    {seg.label}
                  </span>
                  <span className={`font-semibold tabular-nums ${seg.textCls}`}>
                    {seg.count.toLocaleString("en-IN")} ({seg.pct}%)
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#EEF0F7] dark:bg-[#1B2140]">
                  <div
                    className={`h-full rounded-full ${seg.barCls} transition-all duration-300`}
                    style={{ width: `${seg.pct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-5 pt-4 border-t border-[#EEF0F7] flex items-center justify-between dark:border-[#29304D]">
          <span className="text-xs text-[#64748B] dark:text-[#929DB8]">
            {audience === "students" ? "Live roll-call status" : "Directory composition"}
          </span>
          <Link
            href={buildSchoolRoute(schoolSlug, audience === "students" ? "attendance/reports" : "staff")}
            className="text-xs font-semibold text-[#7200FF] hover:underline dark:text-[#B5A3FF]"
          >
            {audience === "students" ? "View Report →" : "Manage Staff →"}
          </Link>
        </div>
      </article>

      {/* Right 5 cols: Student Strength / Class-wise */}
      <article className="lg:col-span-5 sx-dash-card-shadow flex flex-col justify-between rounded-[16px] border border-[#E5E7F2] bg-white p-5 sm:p-6 dark:border-[#29304D] dark:bg-[#11152D]">
        <div>
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-[18px] leading-[24px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                Student Strength
              </h2>
              <p className="mt-0.5 text-xs text-[#64748B] tabular-nums dark:text-[#929DB8]">
                {totalStudents.toLocaleString("en-IN")} active enrolled across classes
              </p>
            </div>
            <Link
              href={buildSchoolRoute(schoolSlug, "academics/classes")}
              className="rounded-[10px] border border-[#E5E7F2] px-3 py-1.5 text-xs font-semibold text-[#191D46] hover:bg-[#F7F5FF] dark:border-[#29304D] dark:text-[#CBD5E1] dark:hover:bg-[#181D3A]"
            >
              All Classes
            </Link>
          </div>

          {classStrength.length === 0 ? (
            <div className="flex h-44 flex-col items-center justify-center rounded-[14px] border border-dashed border-[#E5E7F2] bg-[#F8F9FF] p-5 text-center dark:border-[#29304D] dark:bg-[#0B0E23]">
              <BarChart3 className="h-7 w-7 text-[#929DB8]" aria-hidden="true" />
              <p className="mt-2 text-sm font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                No class strength records yet
              </p>
              <p className="mt-1 text-xs text-[#64748B] dark:text-[#929DB8]">
                Add students and assign grades to see class-wise distribution.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {classStrength.slice(0, 8).map((item, idx) => {
                const pct = Math.max(6, Math.round((item.count / maxClassCount) * 100));
                const tone =
                  idx % 3 === 0
                    ? "bg-[#7200FF] dark:bg-[#8B5CF6]"
                    : idx % 3 === 1
                      ? "bg-[#2563EB] dark:bg-[#60A5FA]"
                      : "bg-[#15803D] dark:bg-[#4ADE80]";
                return (
                  <div key={item.range} className="space-y-1">
                    <div className="flex items-center justify-between text-xs sm:text-sm">
                      <span className="truncate font-medium text-[#0B1035] dark:text-[#F8FAFF]">
                        {item.range}
                      </span>
                      <span className="font-semibold text-[#475569] tabular-nums dark:text-[#A5B0C8]">
                        {item.count.toLocaleString("en-IN")} students
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#EEF0F7] dark:bg-[#1B2140]">
                      <div
                        className={`h-full rounded-full ${tone} transition-all duration-300`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="mt-5 pt-4 border-t border-[#EEF0F7] flex items-center justify-between dark:border-[#29304D]">
          <span className="text-xs text-[#64748B] dark:text-[#929DB8]">
            {classStrength.length > 0
              ? `Showing ${Math.min(8, classStrength.length)} of ${classStrength.length} grades`
              : "Class roster ready"}
          </span>
          <Link
            href={buildSchoolRoute(schoolSlug, "students")}
            className="text-xs font-semibold text-[#7200FF] hover:underline dark:text-[#B5A3FF]"
          >
            Student Directory →
          </Link>
        </div>
      </article>
    </section>
  );
}
