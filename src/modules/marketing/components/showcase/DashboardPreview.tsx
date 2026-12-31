"use client";

import React from "react";
import {
  Bell,
  Briefcase,
  CreditCard,
  GraduationCap,
  MessageSquare,
  Search,
  ShoppingCart,
  Wallet,
} from "lucide-react";
import { BrandLogo } from "@/components/ui/brand-logo";
import {
  AnimatedAnalyticsChart,
  AnimatedProgressBar,
  CircularProgressRing,
} from "./AnimatedAnalyticsChart";
import {
  SHOWCASE_ATTENDANCE_RING,
  SHOWCASE_FEE_BAR,
  SHOWCASE_MUTED_KPIS,
} from "./showcase-data";

interface DashboardPreviewProps {
  visible: boolean;
}

const KPI_ICONS = {
  teachers: Briefcase,
  fees: Wallet,
  revenue: CreditCard,
} as const;

export function DashboardPreview({ visible }: DashboardPreviewProps) {
  return (
    <div className="w-full overflow-hidden rounded-[12px] border border-[#E8EAF0] bg-white shadow-[0_12px_36px_rgba(45,33,95,0.06)] dark:border-[#29304D] dark:bg-[#11152D]">
      {/* Clean Miniature Navigation Bar */}
      <div className="flex h-9 items-center justify-between gap-2 border-b border-[#E8EAF0] px-3 dark:border-[#29304D]">
        <div className="flex items-center gap-2">
          <BrandLogo
            variant="full"
            asLink={false}
            priority={false}
            imgClassName="!h-4 !w-auto opacity-90"
          />
          <div className="hidden h-4 w-24 items-center gap-1 rounded bg-[#F8F9FC] px-1.5 text-[#94A3B8] dark:bg-[#181D3A] sm:flex">
            <Search className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
            <span className="h-1 w-10 rounded-full bg-[#CBD5E1]/70 dark:bg-[#334155]" />
          </div>
        </div>
        <div className="flex items-center gap-2 text-[#CBD5E1] dark:text-[#475569]" aria-hidden="true">
          <ShoppingCart className="h-3 w-3" />
          <MessageSquare className="h-3 w-3" />
          <Bell className="h-3 w-3" />
          <span className="h-4 w-4 rounded-full bg-[#E2E8F0] dark:bg-[#334155]" />
        </div>
      </div>

      {/* Dashboard Body */}
      <div className="space-y-3 p-3 sm:p-4">
        {/* 4-Column KPI Row (slot 1 sized cleanly for FloatingStatisticsCard with zero overlap on Teachers) */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-[1.12fr_1fr_1fr_1fr]">
          <div
            aria-hidden="true"
            className="hidden min-h-[60px] rounded-[8px] border border-dashed border-[#E8EAF0] bg-[#FAFBFD] p-2 dark:border-[#29304D] dark:bg-[#151933]/60 sm:block"
          />
          {SHOWCASE_MUTED_KPIS.map((metric) => {
            const Icon = KPI_ICONS[metric.id as keyof typeof KPI_ICONS] ?? Briefcase;
            return (
              <div
                key={metric.id}
                className="rounded-[8px] border border-[#E8EAF0] bg-[#FAFBFD] p-2 dark:border-[#252C49] dark:bg-[#151933]"
              >
                <p className="truncate text-[8px] font-medium text-[#94A3B8]">
                  {metric.label}
                </p>
                <div className="mt-1 flex items-center justify-between gap-1">
                  <Icon className="h-3 w-3 shrink-0 text-[#CBD5E1] dark:text-[#475569]" aria-hidden="true" />
                  <span className="truncate text-[11px] font-bold text-[#64748B] tabular-nums dark:text-[#CBD5E1]">
                    {metric.value}
                  </span>
                </div>
                <div className="mt-1 flex items-center justify-between text-[7px] text-[#94A3B8]">
                  <span className="truncate">{metric.subLabel}</span>
                  <span className="tabular-nums">{metric.subValue}</span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Student Admission Analytics Muted Bar */}
        <div className="flex items-center justify-between gap-3 rounded-[8px] border border-[#E8EAF0] bg-[#F8F9FC] px-3 py-2.5 dark:border-[#252C49] dark:bg-[#151933]">
          <div className="min-w-0 flex-1 space-y-1.5">
            <p className="text-[9px] font-semibold text-[#5142D9] dark:text-[#C4B5FD]">
              Student Admission Analytics
            </p>
            <div className="h-1.5 w-3/4 rounded-full bg-[#E2E8F0] dark:bg-[#29304D]" />
            <div className="h-1.5 w-1/2 rounded-full bg-[#E8EAF0] dark:bg-[#252C49]" />
          </div>
          <div
            aria-hidden="true"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F2EFFF] text-[#5142D9] dark:bg-[#1D183D] dark:text-[#C4B5FD]"
          >
            <GraduationCap className="h-5 w-5" />
          </div>
        </div>

        {/* Lower Split: Monthly Income Chart (left) + Circular Progress & Fee Bar (right) */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
          <div className="rounded-[8px] border border-[#E8EAF0] bg-white p-2.5 dark:border-[#252C49] dark:bg-[#0B0E23]/60 sm:col-span-8">
            <p className="text-[8px] font-semibold uppercase tracking-wide text-[#94A3B8]">
              Monthly Income Chart
            </p>
            <AnimatedAnalyticsChart visible={visible} />
          </div>

          <div className="flex flex-col gap-2.5 sm:col-span-4">
            {/* Circular Progress Chart (Attendance Overview) */}
            <div className="flex flex-1 flex-col items-center justify-center rounded-[8px] border border-[#E8EAF0] bg-white p-2.5 text-center dark:border-[#252C49] dark:bg-[#0B0E23]/60">
              <p className="mb-1.5 text-[8px] font-semibold uppercase tracking-wide text-[#94A3B8]">
                Attendance Overview
              </p>
              <CircularProgressRing
                percent={SHOWCASE_ATTENDANCE_RING.percent}
                visible={visible}
                size={60}
                strokeWidth={5.5}
                label={`${SHOWCASE_ATTENDANCE_RING.percent}%`}
              />
            </div>

            {/* Fee Collection Progress Bar */}
            <div className="rounded-[8px] border border-[#E8EAF0] bg-white p-2.5 dark:border-[#252C49] dark:bg-[#0B0E23]/60">
              <AnimatedProgressBar
                percent={SHOWCASE_FEE_BAR.percent}
                visible={visible}
                label={SHOWCASE_FEE_BAR.label}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
