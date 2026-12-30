"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  CreditCard,
  LayoutDashboard,
  Maximize2,
  Megaphone,
  UserPlus,
  X,
} from "lucide-react";
import { PRODUCT_TOUR_MODULES, type ProductTourModuleId } from "../../data/landing-data";

const TOUR_ICONS: Record<
  ProductTourModuleId,
  React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>
> = {
  dashboard: LayoutDashboard,
  admissions: UserPlus,
  attendance: ClipboardCheck,
  fees: CreditCard,
  materials: BookOpen,
  communication: Megaphone,
};

const TONE_BADGE_MAP = {
  success: "bg-[#ECFDF3] text-[#15803D] dark:bg-[#0D2B24] dark:text-[#4ADE80]",
  info: "bg-[#EFF6FF] text-[#2563EB] dark:bg-[#102344] dark:text-[#60A5FA]",
  warning: "bg-[#FFFBEB] text-[#B45309] dark:bg-[#302414] dark:text-[#FBBF24]",
  purple: "bg-[#F5F3FF] text-[#7200FF] dark:bg-[#151933] dark:text-[#B5A3FF]",
} as const;

export function ProductTourSection() {
  const [activeId, setActiveId] = useState<ProductTourModuleId>("dashboard");
  const [expanded, setExpanded] = useState(false);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const activeIndex = Math.max(
    0,
    PRODUCT_TOUR_MODULES.findIndex((m) => m.id === activeId),
  );
  const activeModule = PRODUCT_TOUR_MODULES[activeIndex] ?? PRODUCT_TOUR_MODULES[0]!;

  useEffect(() => {
    if (!expanded) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setExpanded(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [expanded]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp" && e.key !== "ArrowRight" && e.key !== "ArrowLeft") {
      return;
    }
    e.preventDefault();
    const step = e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : -1;
    const nextIdx = (index + step + PRODUCT_TOUR_MODULES.length) % PRODUCT_TOUR_MODULES.length;
    const next = PRODUCT_TOUR_MODULES[nextIdx];
    if (!next) return;
    setActiveId(next.id);
    tabRefs.current[nextIdx]?.focus();
  };

  const handleMobileStep = (delta: number) => {
    const nextIdx = (activeIndex + delta + PRODUCT_TOUR_MODULES.length) % PRODUCT_TOUR_MODULES.length;
    const next = PRODUCT_TOUR_MODULES[nextIdx];
    if (next) setActiveId(next.id);
  };

  return (
    <section
      id="product-tour"
      className="border-y border-[#DDD6FE] bg-[#F5F3FF] py-16 dark:border-[#29304D] dark:bg-[#0B0E23] sm:py-20 lg:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mb-10 flex flex-col justify-between gap-4 sm:flex-row sm:items-end lg:mb-12">
          <div className="max-w-2xl">
            <h2 className="text-3xl font-extrabold tracking-[-0.025em] text-[#0B1035] dark:text-[#F8FAFF] sm:text-4xl lg:text-[48px] lg:leading-[1.12]">
              See ScholoNix in Action
            </h2>
            <p className="mt-3 text-base leading-relaxed text-[#475569] dark:text-[#A5B0C8] sm:text-lg">
              Explore how your school can manage everyday operations from a single workspace.
            </p>
          </div>

          <div className="flex items-center gap-2 lg:hidden">
            <button
              type="button"
              onClick={() => handleMobileStep(-1)}
              aria-label="Previous module"
              className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] border border-[#DDD6FE] bg-white text-[#0B1035] dark:border-[#29304D] dark:bg-[#11152D] dark:text-[#F8FAFF]"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => handleMobileStep(1)}
              aria-label="Next module"
              className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] border border-[#DDD6FE] bg-white text-[#0B1035] dark:border-[#29304D] dark:bg-[#11152D] dark:text-[#F8FAFF]"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 items-start gap-7 lg:grid-cols-12 lg:gap-8">
          {/* Left 35%: Vertical Module Tabs */}
          <div
            role="tablist"
            aria-label="Product Tour Modules"
            aria-orientation="vertical"
            className="flex flex-col gap-2.5 lg:col-span-4"
          >
            {PRODUCT_TOUR_MODULES.map((mod, idx) => {
              const Icon = TOUR_ICONS[mod.id];
              const isSelected = mod.id === activeId;
              return (
                <button
                  key={mod.id}
                  ref={(el) => {
                    tabRefs.current[idx] = el;
                  }}
                  id={`tour-tab-${mod.id}`}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  tabIndex={isSelected ? 0 : -1}
                  onClick={() => setActiveId(mod.id)}
                  onKeyDown={(e) => handleKeyDown(e, idx)}
                  className={`rounded-[16px] border p-4 text-left transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B3DFF] dark:focus-visible:ring-[#B6A1FF] ${
                    isSelected
                      ? "border-[#7952FF] bg-white shadow-md dark:border-[#635BFF] dark:bg-[#11152D]"
                      : "border-[#E5E7F2] bg-white/65 hover:bg-white dark:border-[#252C49] dark:bg-[#11152D]/60 dark:hover:border-[#51458A] dark:hover:bg-[#181D3A]"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Icon
                      className={`h-5 w-5 shrink-0 ${
                        isSelected
                          ? "text-[#7200FF] dark:text-[#B5A3FF]"
                          : "text-[#475569] dark:text-[#929DB8]"
                      }`}
                      aria-hidden={true}
                    />
                    <span className="text-[17px] font-bold text-[#0B1035] dark:text-[#F8FAFF]">
                      {mod.label}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#475569] dark:text-[#A5B0C8] sm:text-[13px]">
                    {mod.shortDesc}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Right 65%: Live Interactive Preview */}
          <div
            role="tabpanel"
            aria-labelledby={`tour-tab-${activeModule.id}`}
            className="sx-product-shadow rounded-[24px] border border-[#DDD6FE] bg-white p-6 dark:border-[#252C49] dark:bg-[#11152D] md:p-8 lg:col-span-8"
          >
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7F2] pb-4 dark:border-[#29304D]">
              <div>
                <h3 className="text-xl font-bold text-[#0B1035] dark:text-[#F8FAFF] sm:text-2xl">
                  {activeModule.title}
                </h3>
                <p className="mt-0.5 text-xs text-[#64748B] dark:text-[#929DB8] sm:text-sm">
                  {activeModule.subtitle}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-[#F5F3FF] px-3 py-1 text-xs font-bold text-[#1700BC] dark:bg-[#151933] dark:text-[#B5A3FF]">
                  Interactive Preview
                </span>
                <button
                  type="button"
                  onClick={() => setExpanded(true)}
                  aria-label="Expand preview"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-[10px] border border-[#DDD6FE] bg-[#F5F3FF] text-[#1700BC] transition-colors hover:bg-[#EAE4FF] dark:border-[#29304D] dark:bg-[#151933] dark:text-[#B5A3FF] dark:hover:border-[#51458A] dark:hover:bg-[#181D3A]"
                >
                  <Maximize2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              <div className="rounded-[16px] border border-[#E5E7F2] bg-[#F8F9FF] p-5 dark:border-[#252C49] dark:bg-[#0B0E23]">
                <p className="mb-3 text-xs font-bold uppercase tracking-wider text-[#7200FF] dark:text-[#A78BFA]">
                  Key Benefits
                </p>
                <ul className="space-y-3">
                  {activeModule.benefits.map((b) => (
                    <li
                      key={b}
                      className="flex items-start gap-2.5 text-sm text-[#475569] dark:text-[#CBD5E1]"
                    >
                      <CheckCircle2
                        className="mt-0.5 h-4 w-4 shrink-0 text-[#16A34A] dark:text-[#4ADE80]"
                        aria-hidden="true"
                      />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex flex-col justify-between rounded-[16px] border border-[#DDD6FE] bg-[#F5F3FF]/70 p-5 dark:border-[#252C49] dark:bg-[#151933]">
                <p className="text-xs font-semibold text-[#64748B] dark:text-[#929DB8]">
                  Illustrative Campus Snapshot
                </p>
                <div className="my-4">
                  <p className="text-3xl font-extrabold tabular-nums text-[#0B1035] dark:text-[#F8FAFF] sm:text-4xl">
                    {activeModule.metric}
                  </p>
                  <p className="mt-1 text-xs text-[#475569] dark:text-[#A5B0C8] sm:text-sm">
                    {activeModule.metricDesc}
                  </p>
                </div>
                <Link
                  href="/register?step=1"
                  className="inline-flex items-center gap-1.5 text-sm font-bold text-[#1700BC] hover:text-[#7200FF] dark:text-[#B5A3FF] dark:hover:text-[#DDD6FE]"
                >
                  <span>Try this module</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </div>

            <div className="mt-5 space-y-2.5 rounded-[16px] border border-[#E5E7F2] bg-[#F8F9FF] p-4 dark:border-[#252C49] dark:bg-[#0B0E23]">
              {activeModule.rows.map((row) => (
                <div
                  key={row.label}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[#E5E7F2] bg-white px-4 py-2.5 text-xs dark:border-[#252C49] dark:bg-[#11152D] sm:text-sm"
                >
                  <span className="font-semibold text-[#0B1035] dark:text-[#F8FAFF]">{row.label}</span>
                  <div className="flex items-center gap-3">
                    <span className="font-bold tabular-nums text-[#475569] dark:text-[#CBD5E1]">
                      {row.value}
                    </span>
                    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${TONE_BADGE_MAP[row.tone]}`}>
                      {row.badge}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Expanded Preview Modal */}
      {expanded && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${activeModule.title} full preview`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#07091A]/80 p-4 backdrop-blur-sm"
          onClick={() => setExpanded(false)}
        >
          <div
            className="w-full max-w-3xl rounded-[24px] border border-[#DDD6FE] bg-white p-6 shadow-2xl dark:border-[#252C49] dark:bg-[#11152D] sm:p-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-5 flex items-center justify-between gap-3 border-b border-[#E5E7F2] pb-4 dark:border-[#29304D]">
              <div>
                <h3 className="text-xl font-extrabold text-[#0B1035] dark:text-[#F8FAFF]">
                  {activeModule.title}
                </h3>
                <p className="text-xs text-[#64748B] dark:text-[#929DB8]">
                  {activeModule.subtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                aria-label="Close full preview"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E5E7F2] text-[#0B1035] hover:bg-[#F5F3FF] dark:border-[#29304D] dark:text-[#F8FAFF] dark:hover:bg-[#181D3A]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3">
              {activeModule.rows.map((row) => (
                <div
                  key={row.label}
                  className="flex items-center justify-between rounded-[12px] border border-[#E5E7F2] bg-[#F8F9FF] px-4 py-3 text-sm dark:border-[#252C49] dark:bg-[#0B0E23]"
                >
                  <span className="font-bold text-[#0B1035] dark:text-[#F8FAFF]">{row.label}</span>
                  <div className="flex items-center gap-3">
                    <span className="font-semibold tabular-nums text-[#475569] dark:text-[#CBD5E1]">
                      {row.value}
                    </span>
                    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${TONE_BADGE_MAP[row.tone]}`}>
                      {row.badge}
                    </span>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-6 flex justify-end gap-3">
              <Link
                href="/register?step=1"
                className="sx-btn-gradient inline-flex items-center gap-2 rounded-[10px] px-5 py-2.5 text-sm font-bold text-white"
              >
                <span>Get Started</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
