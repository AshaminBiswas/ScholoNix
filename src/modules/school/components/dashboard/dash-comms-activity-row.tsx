"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Bell,
  Calendar,
  FileText,
  IndianRupee,
  Info,
  Megaphone,
  ShieldCheck,
  UserPlus,
} from "lucide-react";
import type { EffectiveTenantEntitlements } from "@/modules/platform/feature-engine";
import type { SchoolDashboardData } from "@/modules/school/types";
import { buildSchoolRoute } from "../school-workspace-shell";

interface DashCommsActivityRowProps {
  data: SchoolDashboardData;
  entitlements?: EffectiveTenantEntitlements;
  canViewAccountOverview: boolean;
}

export function DashCommsActivityRow({
  data,
  entitlements,
  canViewAccountOverview,
}: DashCommsActivityRowProps) {
  const [activityFilter, setActivityFilter] = useState<"all" | "admission" | "payment" | "notice">("all");

  const filteredActivities = useMemo(() => {
    if (activityFilter === "all") return data.recentActivities;
    return data.recentActivities.filter((a) => a.type === activityFilter);
  }, [data.recentActivities, activityFilter]);

  const maxStudents = entitlements?.limits?.maxStudents;
  const maxStaff = entitlements?.limits?.maxStaff;
  const maxStorageGb = entitlements?.limits?.maxStorageMb
    ? Math.round((entitlements.limits.maxStorageMb / 1024) * 10) / 10
    : null;

  return (
    <>
      {/* Row A: Recent Admissions, Upcoming Events, Latest Notices */}
      <section
        aria-label="Admissions, Events and Notices"
        className="grid grid-cols-1 gap-4 lg:grid-cols-3 items-stretch"
      >
        {/* Recent Admissions */}
        <article className="sx-dash-card-shadow flex flex-col justify-between rounded-[16px] border border-[#E5E7F2] bg-white p-5 dark:border-[#29304D] dark:bg-[#11152D]">
          <div>
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-[16px] leading-[24px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                Recent Admissions
              </h2>
              <Link
                href={buildSchoolRoute(data.school.slug, "admissions?tab=admitted")}
                className="text-xs font-semibold text-[#7200FF] hover:underline dark:text-[#B5A3FF]"
              >
                View All
              </Link>
            </div>
            {data.recentAdmissions.length === 0 ? (
              <p className="py-8 text-center text-xs text-[#64748B] dark:text-[#929DB8]">
                No recent admission applications.
              </p>
            ) : (
              <div className="divide-y divide-[#EEF0F7] dark:divide-[#29304D]">
                {data.recentAdmissions.slice(0, 5).map((adm) => (
                  <div key={adm.id} className="flex items-center justify-between gap-2.5 py-2.5 first:pt-0 last:pb-0">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F3F0FF] text-xs font-bold text-[#7200FF] dark:bg-[#151933] dark:text-[#B5A3FF]">
                        {adm.initials}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-[#0B1035] dark:text-[#F8FAFF]">
                          {adm.name}
                        </p>
                        <p className="truncate text-xs text-[#64748B] dark:text-[#929DB8]">
                          {adm.classApplied} · {adm.appliedOn}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 rounded-full bg-[#F3F0FF] px-2.5 py-0.5 text-xs font-semibold text-[#7200FF] dark:bg-[#151933] dark:text-[#B5A3FF]">
                      {adm.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </article>

        {/* Upcoming Events */}
        <article className="sx-dash-card-shadow flex flex-col justify-between rounded-[16px] border border-[#E5E7F2] bg-white p-5 dark:border-[#29304D] dark:bg-[#11152D]">
          <div>
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-[16px] leading-[24px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                Upcoming Events
              </h2>
              <Link
                href={buildSchoolRoute(data.school.slug, "academics/calendar")}
                className="text-xs font-semibold text-[#7200FF] hover:underline dark:text-[#B5A3FF]"
              >
                View Calendar
              </Link>
            </div>
            {data.upcomingEvents.length === 0 ? (
              <p className="py-8 text-center text-xs text-[#64748B] dark:text-[#929DB8]">
                No upcoming events scheduled.
              </p>
            ) : (
              <div className="divide-y divide-[#EEF0F7] dark:divide-[#29304D]">
                {data.upcomingEvents.slice(0, 5).map((ev) => (
                  <div key={ev.id} className="flex items-center justify-between gap-2.5 py-2.5 first:pt-0 last:pb-0">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-[10px] border border-[#E5E7F2] bg-[#F8F9FF] dark:border-[#29304D] dark:bg-[#0B0E23]">
                        <span className="text-xs font-bold leading-none text-[#7200FF] tabular-nums dark:text-[#B5A3FF]">
                          {ev.day}
                        </span>
                        <span className="mt-0.5 text-[11px] font-medium uppercase text-[#64748B] dark:text-[#929DB8]">
                          {ev.month}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-[#0B1035] dark:text-[#F8FAFF]">
                          {ev.title}
                        </p>
                        <p className="truncate text-xs text-[#64748B] dark:text-[#929DB8]">
                          {ev.time}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 rounded-full bg-[#EFF6FF] px-2.5 py-0.5 text-xs font-semibold text-[#2563EB] dark:bg-[#102344] dark:text-[#60A5FA]">
                      {ev.category}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </article>

        {/* Latest Notices */}
        <article className="sx-dash-card-shadow flex flex-col justify-between rounded-[16px] border border-[#E5E7F2] bg-white p-5 dark:border-[#29304D] dark:bg-[#11152D]">
          <div>
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-[16px] leading-[24px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                Latest Notices
              </h2>
              <Link
                href={buildSchoolRoute(data.school.slug, "communications?tab=announcements")}
                className="text-xs font-semibold text-[#7200FF] hover:underline dark:text-[#B5A3FF]"
              >
                View All
              </Link>
            </div>
            {data.notices.length === 0 ? (
              <p className="py-8 text-center text-xs text-[#64748B] dark:text-[#929DB8]">
                No notices published yet.
              </p>
            ) : (
              <div className="divide-y divide-[#EEF0F7] dark:divide-[#29304D]">
                {data.notices.slice(0, 5).map((notice) => {
                  const NoticeIcon =
                    notice.iconType === "calendar"
                      ? Calendar
                      : notice.iconType === "bell"
                        ? Bell
                        : Info;
                  return (
                    <div key={notice.id} className="flex items-start gap-2.5 py-2.5 first:pt-0 last:pb-0">
                      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#F3F0FF] text-[#7200FF] dark:bg-[#151933] dark:text-[#B5A3FF]">
                        <NoticeIcon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-[#0B1035] dark:text-[#F8FAFF]">
                          {notice.title}
                        </p>
                        <p className="line-clamp-1 text-xs text-[#64748B] dark:text-[#929DB8]">
                          {notice.summary}
                        </p>
                        <p className="mt-0.5 text-xs text-[#64748B] dark:text-[#929DB8]">
                          {notice.date}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </article>
      </section>

      {/* Row B: Recent Activity Feed & School Account Overview */}
      <section
        aria-label="Activity Feed and Account Overview"
        className="grid grid-cols-1 gap-4 lg:grid-cols-12 items-stretch"
      >
        <article
          className={`sx-dash-card-shadow flex flex-col justify-between rounded-[16px] border border-[#E5E7F2] bg-white p-5 sm:p-6 dark:border-[#29304D] dark:bg-[#11152D] ${
            canViewAccountOverview ? "lg:col-span-7" : "lg:col-span-12"
          }`}
        >
          <div>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[18px] leading-[24px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                Recent Activity Feed
              </h2>
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: "all", label: "All" },
                    { id: "admission", label: "Admissions" },
                    { id: "payment", label: "Payments" },
                    { id: "notice", label: "Notices" },
                  ] as const
                ).map((chip) => (
                  <button
                    key={chip.id}
                    type="button"
                    aria-pressed={activityFilter === chip.id}
                    onClick={() => setActivityFilter(chip.id)}
                    className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                      activityFilter === chip.id
                        ? "bg-[#F3F0FF] text-[#7200FF] dark:bg-[#151933] dark:text-[#B5A3FF]"
                        : "bg-[#F8F9FF] text-[#64748B] hover:text-[#0B1035] dark:bg-[#0B0E23] dark:text-[#A5B0C8] dark:hover:text-[#F8FAFF]"
                    }`}
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredActivities.length === 0 ? (
              <p className="py-8 text-center text-xs text-[#64748B] dark:text-[#929DB8]">
                No activity logs matching this filter yet.
              </p>
            ) : (
              <div className="divide-y divide-[#EEF0F7] dark:divide-[#29304D]">
                {filteredActivities.slice(0, 6).map((act) => {
                  const Icon =
                    act.type === "payment"
                      ? IndianRupee
                      : act.type === "notice"
                        ? Megaphone
                        : act.type === "exam"
                          ? FileText
                          : UserPlus;
                  return (
                    <div key={act.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#F8F9FF] text-[#7200FF] dark:bg-[#0B0E23] dark:text-[#B5A3FF]">
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-[#0B1035] dark:text-[#F8FAFF]">
                            {act.description}
                          </p>
                          <p className="text-xs text-[#64748B] dark:text-[#929DB8]">
                            {act.timestamp}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </article>

        {canViewAccountOverview && (
          <article className="lg:col-span-5 sx-dash-card-shadow flex flex-col justify-between rounded-[16px] border border-[#E5E7F2] bg-white p-5 sm:p-6 dark:border-[#29304D] dark:bg-[#11152D]">
            <div>
              <div className="mb-4 flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-[18px] leading-[24px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                    School Account Overview
                  </h2>
                  <p className="mt-0.5 text-xs text-[#64748B] dark:text-[#929DB8]">
                    Authorized administrator summary
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF3] px-2.5 py-0.5 text-xs font-semibold text-[#15803D] dark:bg-[#0D2B24] dark:text-[#4ADE80]">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Active</span>
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-[10px] border border-[#EEF0F7] bg-[#F8F9FF] p-3.5 dark:border-[#29304D] dark:bg-[#0B0E23]">
                  <span className="block text-xs text-[#64748B] dark:text-[#929DB8]">
                    Current Plan
                  </span>
                  <span className="mt-0.5 block text-sm font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
                    {entitlements?.planName || "Standard"}
                  </span>
                </div>
                <div className="rounded-[10px] border border-[#EEF0F7] bg-[#F8F9FF] p-3.5 dark:border-[#29304D] dark:bg-[#0B0E23]">
                  <span className="block text-xs text-[#64748B] dark:text-[#929DB8]">
                    School Code
                  </span>
                  <span className="mt-0.5 block truncate text-sm font-semibold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                    {data.school.uniqueId || data.school.code || "—"}
                  </span>
                </div>
                <div className="rounded-[10px] border border-[#EEF0F7] bg-[#F8F9FF] p-3.5 dark:border-[#29304D] dark:bg-[#0B0E23]">
                  <span className="block text-xs text-[#64748B] dark:text-[#929DB8]">
                    Student Capacity
                  </span>
                  <span className="mt-0.5 block text-sm font-semibold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                    {data.kpis.totalStudents.value.toLocaleString("en-IN")}
                    {maxStudents ? ` / ${maxStudents.toLocaleString("en-IN")}` : ""}
                  </span>
                </div>
                <div className="rounded-[10px] border border-[#EEF0F7] bg-[#F8F9FF] p-3.5 dark:border-[#29304D] dark:bg-[#0B0E23]">
                  <span className="block text-xs text-[#64748B] dark:text-[#929DB8]">
                    Staff Quota
                  </span>
                  <span className="mt-0.5 block text-sm font-semibold text-[#0B1035] tabular-nums dark:text-[#F8FAFF]">
                    {data.kpis.totalStaff.value.toLocaleString("en-IN")}
                    {maxStaff ? ` / ${maxStaff.toLocaleString("en-IN")}` : ""}
                  </span>
                </div>
              </div>

              {maxStorageGb !== null && (
                <div className="mt-3 rounded-[10px] border border-[#EEF0F7] bg-[#F8F9FF] p-3.5 dark:border-[#29304D] dark:bg-[#0B0E23]">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#1E293B] dark:text-[#CBD5E1]">
                      Cloud Storage Quota
                    </span>
                    <span className="font-semibold text-[#7200FF] tabular-nums dark:text-[#B5A3FF]">
                      {maxStorageGb} GB allocated
                    </span>
                  </div>
                </div>
              )}
            </div>

            <div className="mt-4 pt-4 border-t border-[#EEF0F7] flex flex-wrap items-center justify-between gap-2 dark:border-[#29304D]">
              <Link
                href={buildSchoolRoute(data.school.slug, "settings")}
                className="inline-flex h-9 items-center rounded-[10px] bg-[#F3F0FF] px-3.5 text-xs font-semibold text-[#7200FF] hover:bg-[#EEEAFF] dark:bg-[#151933] dark:text-[#B5A3FF] dark:hover:bg-[#181D3A]"
              >
                School Settings
              </Link>
              <Link
                href={buildSchoolRoute(data.school.slug, "profile")}
                className="text-xs font-semibold text-[#64748B] hover:text-[#7200FF] dark:text-[#A5B0C8] dark:hover:text-[#B5A3FF]"
              >
                School Profile →
              </Link>
            </div>
          </article>
        )}
      </section>
    </>
  );
}
