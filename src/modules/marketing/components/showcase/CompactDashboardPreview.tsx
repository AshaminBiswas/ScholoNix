"use client";

import React from "react";
import { Bell, MessageSquare, ShoppingCart } from "lucide-react";
import { BrandLogo } from "@/components/ui/brand-logo";
import { CircularProgressRing } from "./AnimatedAnalyticsChart";
import { SHOWCASE_COMPACT_RINGS } from "./showcase-data";

interface CompactDashboardPreviewProps {
  visible: boolean;
}

export function CompactDashboardPreview({ visible }: CompactDashboardPreviewProps) {
  return (
    <div className="flex w-full flex-col overflow-hidden rounded-[12px] border border-[#E8EAF0] bg-white shadow-[0_12px_36px_rgba(45,33,95,0.06)] dark:border-[#29304D] dark:bg-[#11152D]">
      {/* Mini Header */}
      <div className="flex h-9 items-center justify-between border-b border-[#E8EAF0] px-2.5 dark:border-[#29304D]">
        <BrandLogo
          variant="icon"
          asLink={false}
          priority={false}
          imgClassName="!h-4 !w-4 object-contain"
        />
        <div className="flex items-center gap-1.5 text-[#CBD5E1] dark:text-[#475569]" aria-hidden="true">
          <ShoppingCart className="h-2.5 w-2.5" />
          <MessageSquare className="h-2.5 w-2.5" />
          <Bell className="h-2.5 w-2.5" />
          <span className="h-3.5 w-3.5 rounded-full bg-[#E2E8F0] dark:bg-[#334155]" />
        </div>
      </div>

      {/* Compact Content */}
      <div className="flex flex-1 flex-col justify-between gap-2.5 p-2.5">
        {/* School Overview Banner */}
        <div className="flex items-center justify-between gap-2 rounded-[8px] border border-[#E8EAF0] bg-[#FAFBFD] px-2 py-2 dark:border-[#252C49] dark:bg-[#151933]">
          <div className="space-y-1">
            <div className="h-1.5 w-14 rounded-full bg-[#5142D9]/80" />
            <div className="h-1 w-10 rounded-full bg-[#CBD5E1] dark:bg-[#334155]" />
          </div>
          <span className="inline-flex h-6 items-center justify-center rounded-full bg-[#F2EFFF] px-1.5 text-[7px] font-bold text-[#5142D9] dark:bg-[#1D183D] dark:text-[#C4B5FD]">
            SCHOOL
          </span>
        </div>

        {/* Profile Info Strip */}
        <div className="flex items-center gap-2 rounded-[6px] bg-[#F8F9FC] px-2 py-1.5 dark:bg-[#151933]">
          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#5142D9] to-[#7664F6] text-[8px] font-bold text-white">
            SN
          </span>
          <div className="flex-1 space-y-1">
            <div className="h-1 w-3/4 rounded-full bg-[#CBD5E1] dark:bg-[#334155]" />
            <div className="h-1 w-1/2 rounded-full bg-[#E2E8F0] dark:bg-[#252C49]" />
          </div>
        </div>

        {/* Pie Chart + Two Circular Progress Charts */}
        <div className="grid grid-cols-3 items-center gap-1.5 rounded-[8px] border border-[#E8EAF0] bg-white p-2 dark:border-[#252C49] dark:bg-[#0B0E23]/60">
          {/* Lightweight SVG Pie Chart */}
          <div className="flex items-center justify-center" aria-hidden="true">
            <svg viewBox="0 0 40 40" className="h-9 w-9">
              <circle cx="20" cy="20" r="16" fill="#F2EFFF" className="dark:fill-[#1D183D]" />
              <path
                d="M20 20 L20 4 A16 16 0 0 1 36 20 Z"
                fill="#5142D9"
              />
              <path
                d="M20 20 L36 20 A16 16 0 0 1 20 36 Z"
                fill="#7664F6"
                fillOpacity="0.65"
              />
            </svg>
          </div>

          {SHOWCASE_COMPACT_RINGS.map((ring) => (
            <div key={ring.id} className="flex flex-col items-center">
              <CircularProgressRing
                percent={ring.percent}
                visible={visible}
                size={36}
                strokeWidth={3.5}
                label={`${ring.percent}%`}
              />
            </div>
          ))}
        </div>

        {/* 3 Miniature Tile Placeholders */}
        <div className="grid grid-cols-3 gap-1.5" aria-hidden="true">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="h-6 rounded-[6px] border border-[#E8EAF0] bg-[#FAFBFD] dark:border-[#252C49] dark:bg-[#151933]"
            />
          ))}
        </div>

        {/* Bottom Miniature Analytics Rows + Arcs */}
        <div className="flex items-center justify-between gap-2 rounded-[8px] border border-[#E8EAF0] bg-white p-2 dark:border-[#252C49] dark:bg-[#0B0E23]/60">
          <div className="flex-1 space-y-2.5" aria-hidden="true">
            <div className="h-1.5 w-full rounded-full bg-[#5142D9]/80" />
            <div className="h-1.5 w-4/5 rounded-full bg-[#7664F6]/70" />
            <div className="h-1.5 w-3/5 rounded-full bg-[#94A3B8]/60" />
          </div>
          <div className="flex flex-col items-center gap-1">
            {[68, 54, 42].map((pct) => (
              <CircularProgressRing
                key={pct}
                percent={pct}
                visible={visible}
                size={22}
                strokeWidth={2.5}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
