"use client";

import React from "react";
import {
  BarChart3,
  BookOpen,
  CalendarDays,
  ClipboardCheck,
  History,
  LayoutDashboard,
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
    { key: "dashboard", label: "Dashboard", icon: LayoutDashboard },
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
      className="rounded-2xl border border-[#E2E8F0]/90 bg-white/90 p-3.5 shadow-xs backdrop-blur-md dark:border-[#1E293B] dark:bg-[#0F172A]/90"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F6F2FF] px-2.5 py-1 text-[11px] font-extrabold text-[#4666E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>{effective.planName} Plan · Attendance</span>
          </span>
          <span className="rounded-full border border-[#F7F9FC] bg-[#F6F2FF] px-2.5 py-1 text-[11px] font-bold text-[#475569] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#94A3B8]">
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
                    ? "border-[#7A38E5] bg-[#F6F2FF] text-[#4666E5] dark:border-[#7A38E5] dark:bg-[#1D1538] dark:text-[#E5DCFF]"
                    : "border-[#E2E8F0] bg-white text-[#475569] hover:border-[#7A38E5] hover:text-[#7A38E5] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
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
