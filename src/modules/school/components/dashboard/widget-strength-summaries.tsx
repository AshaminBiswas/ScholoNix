"use client";

import React from "react";
import Link from "next/link";
import { Users, UserCheck, GraduationCap, Briefcase } from "lucide-react";
import type { EffectiveTenantEntitlements } from "@/modules/platform/feature-engine";
import type { StrengthSummariesData } from "@/modules/school/types";
import { buildSchoolRoute } from "../school-workspace-shell";

interface WidgetStrengthSummariesProps {
  schoolSlug: string;
  studentsCount: number;
  parentsCount: number;
  teachersCount: number;
  staffCount: number;
  strengthSummaries?: StrengthSummariesData;
  entitlements?: EffectiveTenantEntitlements;
  studentsChangePct?: number;
}

export function WidgetStrengthSummaries({
  schoolSlug,
  studentsCount,
  parentsCount,
  teachersCount,
  staffCount,
  strengthSummaries,
  entitlements,
  studentsChangePct,
}: WidgetStrengthSummariesProps) {
  const students = strengthSummaries?.students ?? studentsCount;
  const parents = strengthSummaries?.parents ?? parentsCount;
  const teachers = strengthSummaries?.teachers ?? teachersCount;
  const staff = strengthSummaries?.staff ?? staffCount;

  const cards = [
    {
      key: "students",
      label: "Students",
      srSubtitle: "Enrolled students",
      count: students,
      href: buildSchoolRoute(schoolSlug, "students"),
      icon: Users,
      cardCls:
        "border-[#E4DDFF] bg-[#F5F2FF] hover:border-[#C4B5FD] dark:border-[#342B6E] dark:bg-[#1B173D]/95 dark:hover:border-[#6D55CE]",
      iconBoxCls:
        "bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#2A205C] dark:text-[#C4B5FD]",
      pillText:
        typeof studentsChangePct === "number" && studentsChangePct !== 0
          ? `${studentsChangePct > 0 ? "↑ +" : "↓ "}${studentsChangePct}%`
          : entitlements
            ? `${entitlements.limits.maxStudents.toLocaleString("en-IN")} cap`
            : null,
      pillCls: "text-[#16A34A] dark:text-emerald-400",
    },
    {
      key: "parents",
      label: "Parents",
      srSubtitle: "Linked family accounts",
      count: parents,
      href: buildSchoolRoute(schoolSlug, "parents"),
      icon: UserCheck,
      cardCls:
        "border-[#D8E8FF] bg-[#EEF6FF] hover:border-[#93C5FD] dark:border-[#1E3B6E] dark:bg-[#10203A]/95 dark:hover:border-[#3B82F6]",
      iconBoxCls:
        "bg-[#E0EEFF] text-[#2563EB] dark:bg-[#17305C] dark:text-[#60A5FA]",
      pillText: "Linked",
      pillCls: "text-[#2563EB] dark:text-sky-400",
    },
    {
      key: "teachers",
      label: "Teachers",
      srSubtitle: "Faculty members",
      count: teachers,
      href: buildSchoolRoute(schoolSlug, "teachers"),
      icon: GraduationCap,
      cardCls:
        "border-[#FFE5C8] bg-[#FFF6EC] hover:border-[#FDBA74] dark:border-[#5C3A1E] dark:bg-[#2B1D12]/95 dark:hover:border-[#D97706]",
      iconBoxCls:
        "bg-[#FFEDD5] text-[#D97706] dark:bg-[#472C16] dark:text-[#FBBF24]",
      pillText: "Faculty",
      pillCls: "text-[#D97706] dark:text-amber-400",
    },
    {
      key: "staff",
      label: "Staff",
      srSubtitle: "Total campus personnel",
      count: staff,
      href: buildSchoolRoute(schoolSlug, "staff"),
      icon: Briefcase,
      cardCls:
        "border-[#D1F5DF] bg-[#EFFCF5] hover:border-[#86EFAC] dark:border-[#1E543A] dark:bg-[#10291D]/95 dark:hover:border-[#16A34A]",
      iconBoxCls:
        "bg-[#DCFCE7] text-[#16A34A] dark:bg-[#183E2B] dark:text-[#4ADE80]",
      pillText: "Campus",
      pillCls: "text-[#16A34A] dark:text-emerald-400",
    },
  ];

  return (
    <section
      aria-label="Campus strength summaries"
      className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-2.5"
    >
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <Link
            key={card.key}
            href={card.href}
            aria-label={`${card.label}: ${card.count.toLocaleString("en-IN")} (${card.srSubtitle})`}
            className={`group flex items-center gap-2.5 rounded-[14px] border p-2.5 sm:p-3 transition-all hover:-translate-y-0.5 hover:shadow-[0_6px_18px_rgba(15, 23, 42,0.06)] dark:hover:shadow-[0_8px_22px_rgba(2, 6, 23,0.45)] ${card.cardCls}`}
          >
            <div
              className={`flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-xl transition-transform group-hover:scale-105 ${card.iconBoxCls}`}
            >
              <Icon className="h-4 w-4 sm:h-[18px] sm:w-[18px]" aria-hidden="true" />
            </div>

            <div className="min-w-0 flex-1">
              <p className="truncate text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                {card.label}
              </p>
              <div className="mt-0.5 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                <p className="text-base sm:text-lg font-extrabold leading-none tracking-tight text-[#0F172A] tabular-nums dark:text-[#F8FAFC]">
                  {card.count.toLocaleString("en-IN")}
                </p>
                {card.pillText && (
                  <span className={`text-[10px] font-bold leading-none ${card.pillCls}`}>
                    {card.pillText}
                  </span>
                )}
              </div>
              <span className="sr-only">{card.srSubtitle}</span>
            </div>
          </Link>
        );
      })}
    </section>
  );
}
