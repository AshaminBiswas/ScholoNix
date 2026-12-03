"use client";

import React from "react";
import {
  BookOpen,
  Calendar,
  CalendarRange,
  Clock,
  FolderTree,
  Layers,
  ShieldCheck,
} from "lucide-react";
import {
  resolveEffectiveTenantEntitlements,
  type EffectiveTenantEntitlements,
} from "@/modules/platform/feature-engine";
import type {
  AcademicNavSection,
  AcademicWorkspaceSnapshot,
} from "@/modules/academics/types";

interface AcademicPlanMicroStripProps {
  snapshot: AcademicWorkspaceSnapshot;
  activeSection: AcademicNavSection;
  entitlements?: EffectiveTenantEntitlements;
  onSelectSection: (section: AcademicNavSection) => void;
}

export function AcademicPlanMicroStrip({
  snapshot,
  activeSection,
  entitlements,
  onSelectSection,
}: AcademicPlanMicroStripProps) {
  const effective =
    entitlements ??
    resolveEffectiveTenantEntitlements({
      planTier: "ESSENTIAL",
      planCode: "essential",
      planName: "Essential",
    });

  const activeTerm =
    snapshot.terms?.find((t) => t.isCurrent) ??
    snapshot.terms?.find((t) => t.status === "ACTIVE") ??
    snapshot.terms?.[0];

  const timetableState = snapshot.timetable?.status ?? "DRAFT";
  const timetableCount = snapshot.timetable?.slots.length ?? 0;
  const workingDaysCount = snapshot.workingDaysConfig?.workingWeekdays.length ?? 6;

  const tabs: Array<{
    key: AcademicNavSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { key: "explorer", label: "Explorer", icon: FolderTree },
    { key: "classes", label: "Classes & Subject Groups", icon: BookOpen },
    { key: "sections", label: "Sections & Teachers", icon: Layers },
    { key: "years", label: "Sessions & Terms", icon: CalendarRange },
    { key: "timetable", label: "Timetable", icon: Clock },
    { key: "calendar", label: "Calendar & Events", icon: Calendar },
  ];

  return (
    <section
      aria-label="Starter Plan Academic Structure and Calendar"
      className="rounded-2xl border border-[#E2E8F0]/90 bg-white/90 p-3.5 shadow-xs backdrop-blur-md dark:border-[#1E293B] dark:bg-[#0F172A]/90"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F6F2FF] px-2.5 py-1 text-[11px] font-extrabold text-[#4666E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>{effective.planName} Plan · Academic Structure</span>
          </span>
          <span className="rounded-full border border-[#F7F9FC] bg-[#F6F2FF] px-2.5 py-1 text-[11px] font-bold text-[#475569] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#94A3B8]">
            AY: {snapshot.activeAcademicYear}
            {activeTerm ? ` · ${activeTerm.name}` : ""}
          </span>
          <span
            className={`rounded-full px-2.5 py-1 text-[11px] font-extrabold ${
              timetableState === "PUBLISHED"
                ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                : "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
            }`}
          >
            Timetable: {timetableState === "PUBLISHED" ? `Published v${snapshot.timetable?.version ?? 1}` : "Draft"} ({timetableCount} slots)
          </span>
          <span className="rounded-full border border-[#F7F9FC] bg-[#F6F2FF] px-2.5 py-1 text-[11px] font-semibold text-[#475569] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#94A3B8]">
            {workingDaysCount}-Day Week
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeSection === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => onSelectSection(tab.key)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                  active
                    ? "border-[#7A38E5] bg-[#F6F2FF] text-[#4666E5] dark:border-[#7A38E5] dark:bg-[#1D1538] dark:text-[#E5DCFF]"
                    : "border-[#E2E8F0] bg-white text-[#475569] hover:border-[#7A38E5] hover:text-[#7A38E5] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
                }`}
              >
                <Icon className="h-3 w-3" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
