"use client";

import React from "react";
import Link from "next/link";
import { BookOpen, Briefcase, GraduationCap, Users } from "lucide-react";
import type { EffectiveTenantEntitlements } from "@/modules/platform/feature-engine";
import { buildSchoolRoute } from "@/modules/school/utils/shell-props";
import type { StrengthSummariesData } from "@/modules/school/types";

interface WidgetStrengthSummariesProps {
  schoolSlug: string;
  studentsCount: number;
  parentsCount: number;
  teachersCount: number;
  staffCount: number;
  strengthSummaries?: StrengthSummariesData;
  entitlements?: EffectiveTenantEntitlements;
}

export function WidgetStrengthSummaries({
  schoolSlug,
  studentsCount,
  parentsCount,
  teachersCount,
  staffCount,
  strengthSummaries,
  entitlements,
}: WidgetStrengthSummariesProps) {
  const sCount = strengthSummaries?.students ?? studentsCount;
  const pCount = strengthSummaries?.parents ?? parentsCount;
  const tCount = strengthSummaries?.teachers ?? teachersCount;
  const stCount = strengthSummaries?.staff ?? staffCount;

  const cards = [
    {
      id: "students",
      label: "Total Students",
      value: sCount,
      sub: entitlements
        ? `Quota: ${entitlements.limits.maxStudents.toLocaleString("en-IN")}`
        : "Active enrolled",
      href: buildSchoolRoute(schoolSlug, "students"),
      icon: GraduationCap,
      boxCls:
        "border-[#DDD6FE]/90 bg-gradient-to-br from-white/95 via-[#F6F2FF]/90 to-[#EDE7FF]/75 dark:border-[#372D6B] dark:from-[#161936]/95 dark:via-[#1B183E]/90 dark:to-[#221A4A]/80",
      iconWrapCls:
        "bg-[#EDE7FF] text-[#663CF6] ring-[#DDD6FE] dark:bg-[#2A2056] dark:text-[#CBB8FF] dark:ring-[#4A3B8F]",
    },
    {
      id: "parents",
      label: "Parents & Guardians",
      value: pCount,
      sub: "Linked family accounts",
      href: buildSchoolRoute(schoolSlug, "parents"),
      icon: Users,
      boxCls:
        "border-emerald-200/90 bg-gradient-to-br from-white/95 via-emerald-50/70 to-teal-50/60 dark:border-emerald-900/60 dark:from-[#141A2E]/95 dark:via-[#112426]/90 dark:to-[#11292A]/80",
      iconWrapCls:
        "bg-emerald-100 text-emerald-700 ring-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-800/70",
    },
    {
      id: "teachers",
      label: "Active Teachers",
      value: tCount,
      sub: entitlements
        ? `Quota: ${entitlements.limits.maxTeachers.toLocaleString("en-IN")}`
        : "Teaching faculty",
      href: buildSchoolRoute(schoolSlug, "teachers"),
      icon: BookOpen,
      boxCls:
        "border-[#BAE6FD]/90 bg-gradient-to-br from-white/95 via-[#F0F8FF]/90 to-[#E0F2FE]/70 dark:border-[#1E476E] dark:from-[#131934]/95 dark:via-[#11223E]/90 dark:to-[#122949]/80",
      iconWrapCls:
        "bg-[#E0F2FE] text-[#0284C7] ring-[#BAE6FD] dark:bg-[#133252] dark:text-[#7DD3FC] dark:ring-[#1E547A]",
    },
    {
      id: "staff",
      label: "Total Staff",
      value: stCount,
      sub: entitlements
        ? `Quota: ${entitlements.limits.maxStaff.toLocaleString("en-IN")}`
        : "Teaching & non-teaching",
      href: buildSchoolRoute(schoolSlug, "staff"),
      icon: Briefcase,
      boxCls:
        "border-[#FDE68A]/90 bg-gradient-to-br from-white/95 via-[#FFFBEB]/90 to-[#FEF3C7]/70 dark:border-amber-900/60 dark:from-[#16172E]/95 dark:via-[#241E14]/90 dark:to-[#2B2316]/80",
      iconWrapCls:
        "bg-amber-100 text-amber-700 ring-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-800/70",
    },
  ];

  return (
    <section
      aria-label="Student, parent, teacher and staff strength summaries"
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
    >
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <Link
            key={card.id}
            href={card.href}
            className={`group relative overflow-hidden rounded-[20px] border p-5 backdrop-blur-md shadow-[0_8px_24px_rgba(24,18,77,0.06)] transition hover:-translate-y-0.5 hover:shadow-[0_14px_32px_rgba(102,60,246,0.12)] ${card.boxCls}`}
          >
            <div className="flex items-center justify-between">
              <div
                className={`flex h-11 w-11 items-center justify-center rounded-[12px] ring-1 ${card.iconWrapCls}`}
              >
                <Icon className="h-5 w-5" />
              </div>
              <span className="rounded-full bg-white/80 px-2.5 py-0.5 text-[10px] font-bold text-[#4D5072] dark:bg-[#10142C]/80 dark:text-[#A8B0D9]">
                Live
              </span>
            </div>
            <p className="mt-3 text-xs font-bold uppercase tracking-wider text-[#76799C] dark:text-[#9DA6CC]">
              {card.label}
            </p>
            <h3 className="mt-1 text-2xl font-black text-[#08093B] dark:text-[#F3F5FF]">
              {card.value.toLocaleString("en-IN")}
            </h3>
            <p className="mt-1 text-[11px] font-medium text-[#5E638B] dark:text-[#9DA6CC]">
              {card.sub}
            </p>
          </Link>
        );
      })}
    </section>
  );
}
