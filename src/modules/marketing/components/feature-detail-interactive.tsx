"use client";

import React, { useState } from "react";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

interface FeatureCapability {
  title: string;
  detail: string;
}

interface FeatureCapabilitiesShowcaseProps {
  category: string;
  featureTitle: string;
  availabilityLabel: string;
  capabilities: FeatureCapability[];
  capabilityTags: [string, string, string, string];
  capabilitySnapshots: [string, string, string, string];
}

export function FeatureCapabilitiesShowcase({
  category,
  featureTitle,
  availabilityLabel,
  capabilities,
  capabilityTags,
  capabilitySnapshots,
}: FeatureCapabilitiesShowcaseProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const safeIndex = Math.min(activeIndex, Math.max(0, capabilities.length - 1));
  const active = capabilities[safeIndex] ?? capabilities[0];
  const activeTag = capabilityTags[safeIndex] ?? category;
  const activeSnapshot = capabilitySnapshots[safeIndex] ?? "";
  const progressRatio =
    capabilities.length > 0 ? (safeIndex + 1) / capabilities.length : 1;

  if (!active) return null;

  return (
    <div className="overflow-hidden rounded-[28px] border border-[#E4E1F3] bg-gradient-to-br from-[#F6F3FF] via-[#FAF9FF] to-[#EEF4FF] p-4 shadow-[0_22px_54px_rgba(47,28,106,0.08)] dark:border-[#2C2456] dark:from-[#14102E] dark:via-[#11152D] dark:to-[#0E1833] sm:rounded-[38px] sm:p-8 lg:p-10">
      <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12 lg:gap-10">
        {/* Left: 4 Interactive Selector Cards (desktop + smooth mobile tap) */}
        <div
          role="tablist"
          aria-label={`${featureTitle} highlights`}
          className="snx-stagger-grid space-y-2.5 sm:space-y-3 lg:col-span-5"
        >
          {capabilities.map((item, idx) => {
            const selected = idx === safeIndex;
            const tag = capabilityTags[idx] ?? `0${idx + 1}`;
            return (
              <button
                key={item.title}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveIndex(idx)}
                className={`snx-tap snx-card-interactive group flex w-full items-center gap-3.5 rounded-[18px] px-4 py-3.5 text-left transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#653EE6] dark:focus-visible:ring-[#A78BFA] sm:py-4 ${
                  selected
                    ? "border-2 border-[#653EE6] bg-white text-[#271F50] shadow-[0_14px_32px_rgba(101,62,230,0.16)] dark:border-[#8B5CF6] dark:bg-[#1E1842] dark:text-[#F8FAFF]"
                    : "border border-[#E4E1F3]/90 bg-white/80 text-[#4F4D66] hover:border-[#7952FF]/55 hover:bg-white dark:border-[#252C49] dark:bg-[#151933]/85 dark:text-[#CBD5E1] dark:hover:border-[#8B5CF6] dark:hover:bg-[#1C2142] dark:hover:text-white"
                }`}
              >
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] text-xs font-extrabold tabular-nums transition-colors ${
                    selected
                      ? "bg-[#653EE6] text-white shadow-[0_6px_14px_rgba(101,62,230,0.34)] dark:bg-[#7C3AED]"
                      : "bg-[#EFEAFE] text-[#653EE6] group-hover:bg-[#653EE6] group-hover:text-white dark:bg-[#231B4B] dark:text-[#C4B5FD] dark:group-hover:bg-[#7C3AED] dark:group-hover:text-white"
                  }`}
                >
                  0{idx + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[14px] font-bold leading-snug sm:text-[15px]">
                    {item.title}
                  </span>
                  <span className="mt-0.5 block text-[11px] font-semibold text-[#653EE6]/80 dark:text-[#A78BFA]">
                    {tag}
                  </span>
                </span>
                <ArrowRight
                  className={`h-4 w-4 shrink-0 transition-transform duration-200 ${
                    selected
                      ? "translate-x-0.5 text-[#653EE6] dark:text-[#C4B5FD]"
                      : "text-[#94A3B8] group-hover:translate-x-0.5 group-hover:text-[#653EE6] dark:group-hover:text-[#C4B5FD]"
                  }`}
                  aria-hidden="true"
                />
              </button>
            );
          })}
        </div>

        {/* Right: Elevated Spotlight Detail Panel (zero blur filters = silky mobile FPS) */}
        <div
          role="tabpanel"
          className="relative overflow-hidden rounded-[24px] border border-[#E4E1F3] bg-white p-5 shadow-[0_26px_64px_rgba(39,31,80,0.12)] dark:border-[#343C66] dark:bg-[#11152D] sm:rounded-[26px] sm:p-8 lg:col-span-7"
        >
          {/* Decorative zero-cost radial gradient glow */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-14 -top-14 h-56 w-56 rounded-full"
            style={{
              background:
                "radial-gradient(circle, rgba(101,62,230,0.16) 0%, transparent 68%)",
            }}
          />

          <div key={safeIndex} className="snx-panel-swap relative">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <span className="snx-badge-shimmer inline-flex items-center gap-1.5 rounded-full bg-[#EFEAFE] px-3.5 py-1 text-xs font-bold text-[#653EE6] dark:bg-[#231B4B] dark:text-[#C4B5FD]">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {category} · {activeTag}
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ECFDF3] px-3 py-1 text-xs font-bold text-[#0F766E] dark:bg-[#0D2B24] dark:text-[#4ADE80]">
                <Check className="h-3.5 w-3.5" strokeWidth={2.8} aria-hidden="true" />
                <span>{availabilityLabel}</span>
              </span>
            </div>

            <h3 className="mt-5 text-[clamp(1.38rem,2.4vw,2rem)] font-bold leading-[1.18] tracking-[-0.025em] text-[#271F50] dark:text-[#F8FAFF]">
              {active.title}
            </h3>

            <p className="mt-3 text-sm leading-[1.72] text-[#4F4D66] dark:text-[#CBD5E1] sm:text-base">
              {active.detail}
            </p>

            {/* Unique per-capability snapshot (no duplicated checklist!) */}
            {activeSnapshot && (
              <div className="mt-6 rounded-[18px] border border-[#E4E1F3] bg-[#FAF9FF] p-4 dark:border-[#2A3154] dark:bg-[#161A36] sm:p-5">
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[#09AD91]/15 text-[#09AD91] dark:bg-[#09AD91]/25 dark:text-[#4ADE80]">
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-[0.09em] text-[#653EE6] dark:text-[#C4B5FD]">
                      How this looks in daily use
                    </p>
                    <p className="mt-1 text-xs font-semibold leading-relaxed text-[#271F50] dark:text-[#E2E8F0] sm:text-sm">
                      {activeSnapshot}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Animated Highlight Progress Bar */}
            <div className="mt-6 flex items-center justify-between gap-4 border-t border-[#EFEAFE] pt-5 dark:border-[#252C49]">
              <div className="flex items-center gap-2 text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
                <ShieldCheck className="h-4 w-4 shrink-0 text-[#653EE6] dark:text-[#A78BFA]" aria-hidden="true" />
                <span>
                  {featureTitle} · Tenant-isolated in ScholoNix
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span className="text-[11px] font-bold tabular-nums text-[#653EE6] dark:text-[#C4B5FD]">
                  0{safeIndex + 1}/0{capabilities.length}
                </span>
                <div
                  aria-hidden="true"
                  className="h-1.5 w-16 overflow-hidden rounded-full bg-[#EFEAFE] dark:bg-[#231B4B]"
                >
                  <div
                    className="h-full w-full origin-left rounded-full bg-gradient-to-r from-[#653EE6] to-[#38bdf8] transition-transform duration-300 ease-out"
                    style={{ transform: `scaleX(${progressRatio})` }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
