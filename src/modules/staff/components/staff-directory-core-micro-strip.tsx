"use client";

import React from "react";
import Link from "next/link";
import {
  Award,
  Building2,
  CalendarClock,
  FileCheck2,
  UserCheck,
  Users,
} from "lucide-react";
import { buildSchoolRoute } from "@/modules/school/utils/shell-props";

interface StaffDirectoryCoreMicroStripProps {
  schoolSlug: string;
  planTier?: string;
  mode: "staff" | "teachers";
  totalStaffCount: number;
  teachersCount: number;
  activeAccountsCount: number;
  departmentsCount: number;
}

export function StaffDirectoryCoreMicroStrip({
  schoolSlug,
  planTier = "Starter",
  mode,
  totalStaffCount,
  teachersCount,
  activeAccountsCount,
  departmentsCount,
}: StaffDirectoryCoreMicroStripProps) {
  const pills = [
    {
      icon: Users,
      title: "Staff & Employee IDs",
      meta: `${totalStaffCount} staff · Unified directory`,
      href: buildSchoolRoute(schoolSlug, "staff"),
      active: mode === "staff",
    },
    {
      icon: Award,
      title: "Faculty & Qualifications",
      meta: `${teachersCount} teachers · Profiles`,
      href: buildSchoolRoute(schoolSlug, "teachers"),
      active: mode === "teachers",
    },
    {
      icon: CalendarClock,
      title: "Class & Timetable Load",
      meta: "Subject & period mapping",
      href: buildSchoolRoute(schoolSlug, "teachers/assignments"),
      active: false,
    },
    {
      icon: Building2,
      title: "Departments & Roles",
      meta: `${departmentsCount} departments · Designations`,
      href: buildSchoolRoute(schoolSlug, "staff/departments"),
      active: false,
    },
    {
      icon: UserCheck,
      title: "Accounts & Documents",
      meta: `${activeAccountsCount} active logins · Vault`,
      href: buildSchoolRoute(schoolSlug, mode === "teachers" ? "teachers/new" : "staff"),
      active: false,
    },
  ];

  return (
    <section
      aria-label="Starter Plan Teacher & Staff Directory Core Capabilities"
      className="rounded-[20px] border border-[#DCE0F4] bg-gradient-to-r from-white via-[#FAF8FF] to-[#F3F6FF] p-4 shadow-xs dark:border-[#272B4D] dark:from-[#141731] dark:via-[#171A38] dark:to-[#121631]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E5E8F5] dark:border-[#242848]">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-xl bg-[#EDE7FF] text-[#663CF6] dark:bg-[#251D4A] dark:text-[#C4B5FD]">
            <FileCheck2 className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-xs font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
              Teacher &amp; Staff Directory &ndash; Core
            </p>
            <p className="text-[11px] font-medium text-[#4D5072] dark:text-[#9DA6CC]">
              {planTier} Plan Module &middot; Profiles, Qualifications, Documents, Class/Timetable Allocation &amp; Account Lifecycle
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href={buildSchoolRoute(schoolSlug, mode === "staff" ? "teachers/new" : "staff")}
            className="inline-flex items-center rounded-full border border-[#D4DAF0] bg-white px-2.5 py-1 text-[10px] font-extrabold text-[#4F27E8] hover:bg-[#FAF8FE] dark:border-[#2F355E] dark:bg-[#10132C] dark:text-[#C4B5FD]"
          >
            {mode === "staff" ? "+ Add Teacher Wizard" : "Open Staff HR Directory"}
          </Link>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
        {pills.map((p) => {
          const Icon = p.icon;
          return (
            <Link
              key={p.title}
              href={p.href}
              className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#663CF6] ${
                p.active
                  ? "border-[#663CF6]/60 bg-[#F4EEFE]/70 dark:border-[#8B5CF6]/70 dark:bg-[#211C49]"
                  : "border-[#E5E8F5] bg-white/90 hover:border-[#663CF6]/50 hover:bg-[#FAF8FE] dark:border-[#272B4D] dark:bg-[#10132C] dark:hover:border-[#8B5CF6]/60 dark:hover:bg-[#1A1D3D]"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0 text-[#663CF6] dark:text-[#A78BFA]" aria-hidden="true" />
              <div className="min-w-0">
                <p className="truncate text-[11px] font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                  {p.title}
                </p>
                <p className="truncate text-[10px] font-medium text-[#5E638B] dark:text-[#98A0CA]">
                  {p.meta}
                </p>
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
