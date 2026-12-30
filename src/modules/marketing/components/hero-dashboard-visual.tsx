"use client";

import React, { useRef, useState } from "react";
import Image from "next/image";
import {
  BarChart3,
  BookOpen,
  ClipboardCheck,
  CreditCard,
  FileText,
  LayoutDashboard,
  Megaphone,
  PlaySquare,
  Search,
  UserPlus,
} from "lucide-react";
import { resolveStaticAssetUrl, STATIC_MEDIA_ASSETS } from "@/lib/media/static-assets";

type HeroTabId = "overview" | "attendance" | "fees" | "materials" | "communication";

const HERO_TABS: Array<{ id: HeroTabId; label: string }> = [
  { id: "overview", label: "Overview" },
  { id: "attendance", label: "Attendance" },
  { id: "fees", label: "Fees" },
  { id: "materials", label: "Study Materials" },
  { id: "communication", label: "Communication" },
];

const SIDEBAR_ITEMS: Array<{
  id: HeroTabId | "reports";
  label: string;
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
}> = [
  { id: "overview", label: "Dashboard", icon: LayoutDashboard },
  { id: "attendance", label: "Attendance", icon: ClipboardCheck },
  { id: "fees", label: "Fees & Payments", icon: CreditCard },
  { id: "materials", label: "Study Materials", icon: BookOpen },
  { id: "communication", label: "Communication", icon: Megaphone },
  { id: "reports", label: "Reports", icon: BarChart3 },
];

const BAR_DATA = [
  { month: "Apr", h: 45, fill: "#5933FF" },
  { month: "Jun", h: 58, fill: "#635BFF" },
  { month: "Aug", h: 50, fill: "#7200FF" },
  { month: "Oct", h: 68, fill: "#8B5CF6" },
  { month: "Dec", h: 72, fill: "#A78BFA" },
  { month: "Feb", h: 82, fill: "#22D3EE" },
];

export function HeroDashboardVisual() {
  const [activeTab, setActiveTab] = useState<HeroTabId>("overview");
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const handleTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    const nextIndex =
      event.key === "ArrowRight"
        ? (index + 1) % HERO_TABS.length
        : (index - 1 + HERO_TABS.length) % HERO_TABS.length;
    const next = HERO_TABS[nextIndex];
    if (!next) return;
    setActiveTab(next.id);
    tabRefs.current[nextIndex]?.focus();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse") return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / Math.max(1, rect.width) - 0.5;
    const py = (e.clientY - rect.top) / Math.max(1, rect.height) - 0.5;
    setTilt({ rx: -(py * 2.2), ry: px * 2.2 });
  };

  const handlePointerLeave = () => {
    setTilt({ rx: 0, ry: 0 });
  };

  return (
    <div className="w-full">
      {/* Interactive Dashboard Switcher Pills */}
      <div
        role="tablist"
        aria-label="Hero Dashboard Views"
        className="mb-7 inline-flex max-w-full flex-wrap items-center justify-center gap-1 rounded-[16px] border border-[#E5E7F2] bg-[#F8F9FF] p-1.5 dark:border-[#29304D] dark:bg-[#0B0E23]"
      >
        {HERO_TABS.map((tab, index) => {
          const isSelected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              ref={(el) => {
                tabRefs.current[index] = el;
              }}
              id={`hero-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={isSelected}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => setActiveTab(tab.id)}
              onKeyDown={(e) => handleTabKeyDown(e, index)}
              className={`rounded-[10px] px-4 py-2 text-[13px] font-semibold transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B3DFF] dark:focus-visible:ring-[#B6A1FF] ${
                isSelected
                  ? "bg-white text-[#0B1035] shadow-sm dark:bg-[#151933] dark:text-[#F8FAFF]"
                  : "text-[#475569] hover:text-[#0B1035] dark:text-[#A5B0C8] dark:hover:text-[#F8FAFF]"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Browser-Framed Product Showcase + Floating Metric Cards */}
      <div
        className="relative mx-auto w-full max-w-6xl"
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        style={{ perspective: "1400px" }}
      >
        {/* Ambient radial glow behind browser frame */}
        <div
          aria-hidden="true"
          className="animate-aura-breath pointer-events-none absolute -inset-4 -z-10 rounded-[32px] bg-gradient-to-tr from-[#7200FF]/18 via-[#2400FF]/12 to-[#06B6D4]/15 blur-3xl dark:from-[#7200FF]/30 dark:via-[#2400FF]/20 dark:to-[#06B6D4]/20"
        />

        {/* Floating Card 1: Today's Attendance (Desktop Only) */}
        <div className="animate-float-chip-1 sx-card-shadow absolute top-24 -left-7 z-20 hidden items-center gap-3.5 rounded-[16px] border border-[#E5E7F2] bg-white/95 p-3.5 text-left backdrop-blur-md dark:border-[#252C49] dark:bg-[#11152D]/95 xl:flex">
          <div className="relative flex h-12 w-12 shrink-0 items-center justify-center">
            <svg className="h-12 w-12 -rotate-90" viewBox="0 0 48 48" aria-hidden="true">
              <circle cx="24" cy="24" r="20" className="stroke-[#E5E7F2] dark:stroke-[#29304D]" strokeWidth="5" fill="none" />
              <circle
                cx="24"
                cy="24"
                r="20"
                className="stroke-[#0891B2] dark:stroke-[#22D3EE]"
                strokeWidth="5"
                fill="none"
                strokeDasharray="125.6"
                strokeDashoffset="4.5"
                strokeLinecap="round"
              />
            </svg>
            <span className="absolute text-[11px] font-bold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">
              96%
            </span>
          </div>
          <div>
            <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#A5B0C8]">
              Today&apos;s Attendance
            </p>
            <p className="text-base font-extrabold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">
              96.4%{" "}
              <span className="text-[11px] font-bold text-[#15803D] dark:text-[#4ADE80]">
                Present
              </span>
            </p>
          </div>
        </div>

        {/* Floating Card 2: Fee Collection (Desktop Only) */}
        <div className="animate-float-chip-2 sx-card-shadow absolute top-14 -right-7 z-20 hidden w-52 flex-col gap-2 rounded-[16px] border border-[#E5E7F2] bg-white/95 p-4 text-left backdrop-blur-md dark:border-[#252C49] dark:bg-[#11152D]/95 xl:flex">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-[#64748B] dark:text-[#A5B0C8]">
              Fee Collection
            </span>
            <span className="rounded-full bg-[#DCFCE7] px-2 py-0.5 text-[10px] font-bold text-[#15803D] dark:bg-[#0D2B24] dark:text-[#4ADE80]">
              Demo
            </span>
          </div>
          <p className="text-xl font-extrabold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">
            ₹4,85,000
          </p>
          <svg viewBox="0 0 160 32" className="h-7 w-full" fill="none" aria-hidden="true">
            <path
              d="M2 26 C25 22, 42 14, 65 18 C88 22, 108 8, 132 10 C145 11, 152 4, 158 3"
              className="stroke-[#0891B2] dark:stroke-[#22D3EE]"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <path
              d="M2 26 C25 22, 42 14, 65 18 C88 22, 108 8, 132 10 C145 11, 152 4, 158 3 L158 32 L2 32 Z"
              className="fill-[#2400FF] dark:fill-[#635BFF]"
              opacity="0.16"
            />
          </svg>
        </div>

        {/* Floating Card 3: New Admissions (Desktop Only) */}
        <div className="animate-float-chip-3 sx-card-shadow absolute -right-5 bottom-12 z-20 hidden items-center gap-3 rounded-[16px] border border-[#E5E7F2] bg-white/95 p-3.5 text-left backdrop-blur-md dark:border-[#252C49] dark:bg-[#11152D]/95 xl:flex">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-[#F0EDFF] text-[#4F46E5] dark:bg-[#151933] dark:text-[#B5A3FF]">
            <UserPlus className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#A5B0C8]">
              New Admissions
            </p>
            <p className="text-base font-extrabold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">
              37 Applications
            </p>
          </div>
        </div>

        {/* Browser Mockup Frame */}
        <div
          className="sx-product-shadow overflow-hidden rounded-[22px] border border-[#E5E7F2] bg-white text-left transition-transform duration-300 ease-out dark:border-[#252C49] dark:bg-[#11152D]"
          style={{
            transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
          }}
        >
          {/* Browser Chrome */}
          <div className="flex items-center justify-between gap-4 border-b border-[#E5E7F2] bg-[#F8F9FF] px-4 py-3 dark:border-[#29304D] dark:bg-[#0B0E23]">
            <div className="flex items-center gap-2" aria-hidden="true">
              <span className="h-3 w-3 rounded-full bg-rose-400/70" />
              <span className="h-3 w-3 rounded-full bg-amber-400/70" />
              <span className="h-3 w-3 rounded-full bg-emerald-400/70" />
            </div>
            <span className="rounded-full bg-[#F0EDFF] px-2.5 py-0.5 text-[11px] font-bold text-[#4F46E5] dark:bg-[#151933] dark:text-[#B5A3FF]">
              Illustrative Demo
            </span>
          </div>

          {/* App Shell */}
          <div className="grid min-h-[480px] grid-cols-1 bg-[#F8F9FF] dark:bg-[#0B0E23] lg:grid-cols-12">
            {/* Sidebar */}
            <aside className="hidden flex-col justify-between border-r border-[#E5E7F2] bg-white p-4 dark:border-[#29304D] dark:bg-[#11152D] lg:col-span-3 lg:flex">
              <div>
                <div className="mb-4 flex items-center gap-2.5 border-b border-[#E5E7F2] px-2 pb-4 dark:border-[#29304D]">
                  <Image
                    src={resolveStaticAssetUrl(STATIC_MEDIA_ASSETS.logoIcon)}
                    alt="ScholoNix"
                    width={30}
                    height={30}
                    className="h-7.5 w-7.5 shrink-0 rounded-lg object-contain"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-extrabold leading-tight text-[#0B1035] dark:text-[#F8FAFF]">
                      ScholoNix
                    </p>
                    <p className="truncate text-[11px] font-semibold text-[#64748B] dark:text-[#929DB8]">
                      Sample Campus
                    </p>
                  </div>
                </div>
                <div className="flex flex-col gap-1">
                  {SIDEBAR_ITEMS.map((item) => {
                    const Icon = item.icon;
                    const isCurrent = item.id === activeTab;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          if (item.id !== "reports") setActiveTab(item.id);
                        }}
                        className={`flex w-full items-center gap-2.5 rounded-[10px] px-3 py-2 text-left text-[13px] font-semibold transition-colors ${
                          isCurrent
                            ? "bg-[#F0EDFF] text-[#4F46E5] dark:bg-[#151933] dark:text-[#B5A3FF]"
                            : "text-[#475569] hover:bg-[#F8F9FF] dark:text-[#A5B0C8] dark:hover:bg-[#181D3A]"
                        }`}
                      >
                        <Icon
                          className={`h-4 w-4 ${
                            isCurrent
                              ? "text-[#4F46E5] dark:text-[#B5A3FF]"
                              : "text-[#4F46E5]/80 dark:text-[#A5B0C8]"
                          }`}
                          aria-hidden={true}
                        />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-[12px] border border-[#DDD6FE] bg-[#F5F3FF] p-3 dark:border-[#252C49] dark:bg-[#151933]">
                <p className="text-[11px] font-bold text-[#0B1035] dark:text-[#F8FAFF]">
                  Session 2026–27
                </p>
                <p className="text-[11px] text-[#475569] dark:text-[#A5B0C8]">
                  Academic Term Active
                </p>
              </div>
            </aside>

            {/* Main Panel Area */}
            <div className="flex flex-col gap-5 p-5 sm:p-6 lg:col-span-9">
              {/* Top App Bar */}
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E5E7F2] pb-4 dark:border-[#29304D]">
                <div>
                  <h2 className="text-lg font-bold text-[#0B1035] dark:text-[#F8FAFF]">
                    Good Morning, Principal
                  </h2>
                  <p className="text-xs text-[#64748B] dark:text-[#929DB8]">
                    Sample School Workspace • Academic Year 2026–27
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <div className="hidden items-center gap-2 rounded-[10px] border border-[#E5E7F2] bg-white px-3 py-1.5 text-xs text-[#64748B] dark:border-[#29304D] dark:bg-[#11152D] dark:text-[#A5B0C8] sm:flex">
                    <Search className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Search students, staff...</span>
                  </div>
                  <div className="flex h-9 w-9 items-center justify-center rounded-full border border-[#DDD6FE] bg-[#F5F3FF] text-xs font-extrabold text-[#1700BC] dark:border-[#51458A] dark:bg-[#151933] dark:text-[#B5A3FF]">
                    PR
                  </div>
                </div>
              </div>

              {/* Panel: Overview */}
              {activeTab === "overview" && (
                <div role="tabpanel" aria-labelledby="hero-tab-overview" className="flex flex-col gap-5">
                  <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4">
                    {[
                      { label: "Total Students", value: "1,248", sub: "+4.2% this term", cls: "text-[#16A34A] dark:text-[#4ADE80]" },
                      { label: "Total Staff", value: "86", sub: "All departments", cls: "text-[#475569] dark:text-[#A5B0C8]" },
                      { label: "Pending Admissions", value: "37", sub: "12 under review", cls: "text-[#7200FF] dark:text-[#B5A3FF]" },
                      { label: "Fee Dues", value: "₹5,48,000", sub: "Term 2 reminders", cls: "text-[#0B1035] dark:text-[#CBD5E1]" },
                    ].map((kpi) => (
                      <div
                        key={kpi.label}
                        className="rounded-[14px] border border-[#E5E7F2] bg-white p-4 dark:border-[#252C49] dark:bg-[#11152D]"
                      >
                        <p className="text-[11px] font-semibold text-[#64748B] dark:text-[#929DB8]">
                          {kpi.label}
                        </p>
                        <p className="mt-1 text-xl font-extrabold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">
                          {kpi.value}
                        </p>
                        <span className={`mt-1 inline-block text-[11px] font-semibold ${kpi.cls}`}>
                          {kpi.sub}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
                    <div className="rounded-[14px] border border-[#E5E7F2] bg-white p-4 dark:border-[#252C49] dark:bg-[#11152D] md:col-span-7">
                      <div className="mb-3 flex items-center justify-between">
                        <p className="text-sm font-bold text-[#0B1035] dark:text-[#F8FAFF]">
                          Fee Collection Trend (Monthly)
                        </p>
                        <span className="rounded-full bg-[#F5F3FF] px-2.5 py-0.5 text-[11px] font-bold text-[#1700BC] dark:bg-[#151933] dark:text-[#B5A3FF]">
                          FY 2026–27
                        </span>
                      </div>
                      <svg viewBox="0 0 360 112" className="h-28 w-full" fill="none" aria-hidden="true">
                        <line x1="0" y1="25" x2="360" y2="25" stroke="currentColor" className="text-[#EEF0F7] dark:text-[#252C49]" strokeDasharray="4 4" />
                        <line x1="0" y1="55" x2="360" y2="55" stroke="currentColor" className="text-[#EEF0F7] dark:text-[#252C49]" strokeDasharray="4 4" />
                        <line x1="0" y1="85" x2="360" y2="85" stroke="currentColor" className="text-[#EEF0F7] dark:text-[#252C49]" strokeDasharray="4 4" />
                        {BAR_DATA.map((b, i) => (
                          <g key={b.month}>
                            <rect
                              x={20 + i * 54}
                              y={92 - b.h}
                              width="30"
                              height={b.h}
                              rx="6"
                              fill={b.fill}
                            />
                            <text
                              x={25 + i * 54}
                              y="108"
                              className="fill-[#64748B] dark:fill-[#929DB8]"
                              fontSize="10"
                              fontWeight="600"
                            >
                              {b.month}
                            </text>
                          </g>
                        ))}
                      </svg>
                    </div>

                    <div className="flex flex-col justify-between rounded-[14px] border border-[#E5E7F2] bg-white p-4 dark:border-[#252C49] dark:bg-[#11152D] md:col-span-5">
                      <p className="mb-2 text-sm font-bold text-[#0B1035] dark:text-[#F8FAFF]">
                        Recent Admissions
                      </p>
                      <div className="flex flex-col divide-y divide-[#EEF0F7] dark:divide-[#29304D]">
                        {[
                          { name: "Ananya Verma", meta: "Class 6 • Science", badge: "Approved", cls: "bg-[#ECFDF3] text-[#15803D] dark:bg-[#0D2B24] dark:text-[#4ADE80]" },
                          { name: "Rohan Kulkarni", meta: "Class 9 • CBSE", badge: "Review", cls: "bg-[#EFF6FF] text-[#2563EB] dark:bg-[#102344] dark:text-[#60A5FA]" },
                          { name: "Meera Nair", meta: "Class 4 • Primary", badge: "Docs Pending", cls: "bg-[#FFFBEB] text-[#B45309] dark:bg-[#302414] dark:text-[#FBBF24]" },
                        ].map((row) => (
                          <div key={row.name} className="flex items-center justify-between py-2.5">
                            <div>
                              <p className="text-[13px] font-bold text-[#0B1035] dark:text-[#F8FAFF]">
                                {row.name}
                              </p>
                              <p className="text-[11px] text-[#64748B] dark:text-[#929DB8]">
                                {row.meta}
                              </p>
                            </div>
                            <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${row.cls}`}>
                              {row.badge}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Panel: Attendance */}
              {activeTab === "attendance" && (
                <div role="tabpanel" aria-labelledby="hero-tab-attendance" className="rounded-[14px] border border-[#E5E7F2] bg-white p-5 dark:border-[#252C49] dark:bg-[#11152D]">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-base font-bold text-[#0B1035] dark:text-[#F8FAFF]">
                        Daily Class-Wise Attendance
                      </p>
                      <p className="text-xs text-[#64748B] dark:text-[#929DB8]">
                        Morning Roll Call • 1,203 of 1,248 Students Present
                      </p>
                    </div>
                    <span className="rounded-full bg-[#ECFDF3] px-3 py-1 text-xs font-bold tabular-nums text-[#15803D] dark:bg-[#0D2B24] dark:text-[#4ADE80]">
                      96.4% Overall
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    {[
                      { cls: "Class 10-A", count: "39 / 40", time: "Marked at 08:30 AM" },
                      { cls: "Class 8-B", count: "36 / 38", time: "Marked at 08:35 AM" },
                      { cls: "Class 5-C", count: "34 / 35", time: "Marked at 08:40 AM" },
                    ].map((c) => (
                      <div
                        key={c.cls}
                        className="rounded-[12px] border border-[#E5E7F2] bg-[#F8F9FF] p-4 dark:border-[#252C49] dark:bg-[#0B0E23]"
                      >
                        <p className="text-xs font-bold text-[#0B1035] dark:text-[#F8FAFF]">{c.cls}</p>
                        <p className="mt-1 text-xl font-extrabold tabular-nums text-[#7200FF] dark:text-[#B5A3FF]">
                          {c.count}
                        </p>
                        <p className="mt-1 text-[11px] font-medium text-[#16A34A] dark:text-[#4ADE80]">
                          {c.time}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Panel: Fees */}
              {activeTab === "fees" && (
                <div role="tabpanel" aria-labelledby="hero-tab-fees" className="rounded-[14px] border border-[#E5E7F2] bg-white p-5 dark:border-[#252C49] dark:bg-[#11152D]">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-base font-bold text-[#0B1035] dark:text-[#F8FAFF]">
                        Fees &amp; Online Payment Ledger
                      </p>
                      <p className="text-xs text-[#64748B] dark:text-[#929DB8]">
                        Instant digital PDF receipts and automated due reminders
                      </p>
                    </div>
                    <span className="rounded-full bg-[#F5F3FF] px-3 py-1 text-xs font-bold tabular-nums text-[#1700BC] dark:bg-[#151933] dark:text-[#B5A3FF]">
                      ₹4,85,000 Collected
                    </span>
                  </div>
                  <div className="flex flex-col gap-2.5">
                    {[
                      { label: "Term 2 Tuition • Aarav Sharma (8-A)", val: "₹18,500 Paid", cls: "text-[#16A34A] dark:text-[#4ADE80]" },
                      { label: "Transport Fee • Diya Patel (5-B)", val: "₹6,200 Paid", cls: "text-[#16A34A] dark:text-[#4ADE80]" },
                      { label: "Annual Lab Fee • Kabir Singh (11-A)", val: "₹4,500 Due", cls: "text-[#D97706] dark:text-[#FBBF24]" },
                    ].map((item) => (
                      <div
                        key={item.label}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[#E5E7F2] bg-[#F8F9FF] p-3.5 text-xs dark:border-[#252C49] dark:bg-[#0B0E23]"
                      >
                        <span className="font-bold text-[#0B1035] dark:text-[#F8FAFF]">{item.label}</span>
                        <span className={`font-bold tabular-nums ${item.cls}`}>{item.val}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Panel: Study Materials */}
              {activeTab === "materials" && (
                <div role="tabpanel" aria-labelledby="hero-tab-materials" className="rounded-[14px] border border-[#E5E7F2] bg-white p-5 dark:border-[#252C49] dark:bg-[#11152D]">
                  <div className="mb-4">
                    <p className="text-base font-bold text-[#0B1035] dark:text-[#F8FAFF]">
                      Class-Wise Study Materials &amp; Video Resources
                    </p>
                    <p className="text-xs text-[#64748B] dark:text-[#929DB8]">
                      Share PDFs, worksheets, presentations, and curated YouTube lessons
                    </p>
                  </div>
                  <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                    <div className="flex items-start gap-3 rounded-[12px] border border-[#DDD6FE] bg-[#F5F3FF]/70 p-4 dark:border-[#252C49] dark:bg-[#151933]">
                      <FileText className="mt-0.5 h-5 w-5 shrink-0 text-[#7200FF] dark:text-[#A78BFA]" aria-hidden="true" />
                      <div>
                        <p className="text-xs font-bold text-[#0B1035] dark:text-[#F8FAFF]">
                          Quadratic Equations Worksheet.pdf
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#64748B] dark:text-[#929DB8]">
                          Class 10 Mathematics • Uploaded by R. Iyer
                        </p>
                      </div>
                    </div>
                    <div className="flex items-start gap-3 rounded-[12px] border border-[#E5E7F2] bg-[#F2F6FF] p-4 dark:border-[#252C49] dark:bg-[#0B0E23]">
                      <PlaySquare className="mt-0.5 h-5 w-5 shrink-0 text-[#2400FF] dark:text-[#60A5FA]" aria-hidden="true" />
                      <div>
                        <p className="text-xs font-bold text-[#0B1035] dark:text-[#F8FAFF]">
                          Photosynthesis Lab Walkthrough
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#64748B] dark:text-[#929DB8]">
                          Class 8 Biology • YouTube Learning Resource
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Panel: Communication */}
              {activeTab === "communication" && (
                <div role="tabpanel" aria-labelledby="hero-tab-communication" className="rounded-[14px] border border-[#E5E7F2] bg-white p-5 dark:border-[#252C49] dark:bg-[#11152D]">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-base font-bold text-[#0B1035] dark:text-[#F8FAFF]">
                        Notices &amp; Acknowledgement Tracking
                      </p>
                      <p className="text-xs text-[#64748B] dark:text-[#929DB8]">
                        Ensure every parent receives and acknowledges important school updates
                      </p>
                    </div>
                    <span className="rounded-full bg-[#EFF6FF] px-3 py-1 text-xs font-bold text-[#2563EB] dark:bg-[#102344] dark:text-[#60A5FA]">
                      92% Read
                    </span>
                  </div>
                  <div className="rounded-[12px] border border-[#E5E7F2] bg-[#F8F9FF] p-4 dark:border-[#252C49] dark:bg-[#0B0E23]">
                    <p className="text-xs font-bold text-[#0B1035] dark:text-[#F8FAFF]">
                      Annual Parent-Teacher Meeting Schedule
                    </p>
                    <p className="mt-1 text-xs text-[#475569] dark:text-[#CBD5E1]">
                      Sent to Classes 1–12 • 1,148 / 1,248 Parents Acknowledged
                    </p>
                    <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#E2E0F7] dark:bg-[#252C49]">
                      <div className="h-full w-[92%] rounded-full bg-gradient-to-r from-[#2400FF] to-[#8B3DFF] dark:from-[#635BFF] dark:to-[#22D3EE]" />
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
