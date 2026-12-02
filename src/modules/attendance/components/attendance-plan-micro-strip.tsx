"use client";

import React from "react";
import {
  BarChart3,
  BookOpen,
  CalendarDays,
  ClipboardCheck,
  History,
  Settings,
  ShieldCheck,
} from "lucide-react";
import {
  resolveEffectiveTenantEntitlements,
  type EffectiveTenantEntitlements,
} from "@/modules/platform/feature-engine";
import type {
  AttendanceAnalytics,
  AttendanceNavSection,
} from "@/modules/attendance/types";

interface AttendancePlanMicroStripProps {
  activeSection: AttendanceNavSection;
  analytics: AttendanceAnalytics;
  entitlements?: EffectiveTenantEntitlements;
  canManageSettings: boolean;
  onSelectSection: (section: AttendanceNavSection) => void;
}

export function AttendancePlanMicroStrip({
  activeSection,
  analytics,
  entitlements,
  canManageSettings,
  onSelectSection,
}: AttendancePlanMicroStripProps) {
  const effective =
    entitlements ??
    resolveEffectiveTenantEntitlements({
      planTier: "ESSENTIAL",
      planCode: "essential",
      planName: "Essential",
    });

  const pills: Array<{
    key: AttendanceNavSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { key: "mark", label: "Daily Register", icon: ClipboardCheck },
    { key: "sessions", label: "Session Register", icon: BookOpen },
    { key: "reports", label: "Monthly Report & %", icon: BarChart3 },
    { key: "corrections", label: "Correction Requests", icon: History },
    { key: "calendar", label: "Calendar", icon: CalendarDays },
    ...(canManageSettings
      ? [{ key: "settings" as const, label: "Policy", icon: Settings }]
      : []),
  ];

  return (
    <section
      aria-label="Starter Plan Attendance Micro-Structure"
      className="rounded-2xl border border-[#D6DBF0]/90 bg-white/90 p-3.5 shadow-xs backdrop-blur-md dark:border-[#272B4D] dark:bg-[#141731]/90"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EDE7FF] px-2.5 py-1 text-[11px] font-extrabold text-[#5B35F5] dark:bg-[#251D4A] dark:text-[#CBB8FF]">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>{effective.planName} Plan · Attendance</span>
          </span>
          <span className="rounded-full border border-[#E5E9F8] bg-[#FAF8FE] px-2.5 py-1 text-[11px] font-bold text-[#4D5072] dark:border-[#272B4D] dark:bg-[#10142C] dark:text-[#B4BDD9]">
            Today: {analytics.presentRatePct}% Present ({analytics.studentsMarkedOnDate} marked)
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {pills.map((pill) => {
            const Icon = pill.icon;
            const active = activeSection === pill.key;
            return (
              <button
                key={pill.key}
                type="button"
                onClick={() => onSelectSection(pill.key)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                  active
                    ? "border-[#663CF6] bg-[#EDE7FF] text-[#5B35F5] dark:border-[#7C5CFC] dark:bg-[#251D4A] dark:text-[#E5DCFF]"
                    : "border-[#D6DBF0] bg-white text-[#4D5072] hover:border-[#663CF6] hover:text-[#663CF6] dark:border-[#2E345B] dark:bg-[#10142C] dark:text-[#C5CCF0]"
                }`}
              >
                <Icon className="h-3 w-3" />
                <span>{pill.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
