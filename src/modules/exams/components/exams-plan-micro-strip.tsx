"use client";

import React from "react";
import { Award, CalendarClock, CheckCircle2, ClipboardEdit, FileDown, SlidersHorizontal } from "lucide-react";

interface ExamsPlanMicroStripProps {
  planTier: string;
  examsCount: number;
  papersCount: number;
  publishedCount: number;
  onSelectTab: (tab: "timetable" | "marks" | "results" | "grading" | "report-cards") => void;
}

export function ExamsPlanMicroStrip({
  planTier,
  examsCount,
  papersCount,
  publishedCount,
  onSelectTab,
}: ExamsPlanMicroStripProps) {
  const pills = [
    {
      id: "timetable" as const,
      icon: CalendarClock,
      title: "Exam & Timetable",
      meta: `${examsCount} exams · ${papersCount} papers`,
    },
    {
      id: "marks" as const,
      icon: ClipboardEdit,
      title: "Subject Marks Entry",
      meta: "Validation & absent tracking",
    },
    {
      id: "grading" as const,
      icon: SlidersHorizontal,
      title: "Grading Scale",
      meta: "Configurable bands & rounding",
    },
    {
      id: "results" as const,
      icon: CheckCircle2,
      title: "Publish & History",
      meta: `${publishedCount} published`,
    },
    {
      id: "report-cards" as const,
      icon: FileDown,
      title: "Report Card PDF",
      meta: "Generate & download",
    },
  ];

  return (
    <section
      aria-label="Starter Plan Examinations & Results Core Capabilities"
      className="rounded-[20px] border border-[#DCE0F4] bg-gradient-to-r from-white via-[#F6F2FF] to-[#F3F6FF] p-4 shadow-xs dark:border-[#1E293B] dark:from-[#0F172A] dark:via-[#0F172A] dark:to-[#121631]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#F7F9FC] dark:border-[#242848]">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
            <Award className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Examinations &amp; Results &ndash; Core
            </p>
            <p className="text-[11px] font-medium text-[#475569] dark:text-[#94A3B8]">
              {planTier} Plan Module &middot; Exam Scheduling, Marks Validation, Grading Scale &amp; Report Cards
            </p>
          </div>
        </div>
        <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
          Tenant Isolated &amp; Entitled
        </span>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
        {pills.map((p) => {
          const Icon = p.icon;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => onSelectTab(p.id)}
              className="flex items-center gap-2.5 rounded-xl border border-[#F7F9FC] bg-white/90 px-3 py-2 text-left transition hover:border-[#7A38E5]/50 hover:bg-[#F6F2FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A38E5] dark:border-[#1E293B] dark:bg-[#0B1222] dark:hover:border-[#1FA2FF]/60 dark:hover:bg-[#1A1D3D]"
            >
              <Icon className="h-4 w-4 shrink-0 text-[#7A38E5] dark:text-[#29D8F5]" aria-hidden="true" />
              <div className="min-w-0">
                <p className="truncate text-[11px] font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {p.title}
                </p>
                <p className="truncate text-[10px] font-medium text-[#475569] dark:text-[#94A3B8]">
                  {p.meta}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
