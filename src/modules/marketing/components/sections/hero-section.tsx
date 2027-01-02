"use client";

import React, { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  BadgeCheck,
  Briefcase,
  Play,
  Plus,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Users,
} from "lucide-react";
import { useWebsiteConfig } from "@/components/marketing/website-config-provider";
import type { WebsiteHeroLayout } from "@/config/website-themes";
import heroCardStyles from "./hero-cards.module.css";

interface HeroSectionProps {
  defaultTrialDays?: number;
  allowTrialWithoutCard?: boolean;
  layoutVariant?: WebsiteHeroLayout;
}

type RevenueWindow = "daily" | "weekly" | "monthly";

const HERO_REVENUE_SAMPLES: Record<
  RevenueWindow,
  { amount: string; subtitle: string; sparkPath: string; peakY: number }
> = {
  daily: {
    amount: "₹48,500",
    subtitle: "Sample daily fee receipts",
    sparkPath: "M4 28 C12 18, 18 32, 26 20 C34 10, 42 26, 50 15 C58 8, 66 22, 74 12",
    peakY: 12,
  },
  weekly: {
    amount: "₹3,12,400",
    subtitle: "Sample weekly fee ledger",
    sparkPath: "M4 30 C14 24, 20 12, 30 18 C40 24, 46 8, 56 14 C64 18, 70 10, 74 8",
    peakY: 8,
  },
  monthly: {
    amount: "₹12,85,000",
    subtitle: "Sample monthly collection",
    sparkPath: "M4 26 C12 22, 20 26, 28 16 C36 8, 44 18, 52 10 C60 6, 68 14, 74 9",
    peakY: 9,
  },
};

export function HeroSection({
  defaultTrialDays = 14,
  allowTrialWithoutCard = true,
  layoutVariant = "classic-split",
}: HeroSectionProps) {
  const { showRegisterOnWebsite } = useWebsiteConfig();
  const [windowMode, setWindowMode] = useState<RevenueWindow>("daily");
  const activeRevenue = HERO_REVENUE_SAMPLES[windowMode];

  const isCentered = layoutVariant === "centered-editorial";
  const isReverse = layoutVariant === "reverse-split";
  const isCompact = layoutVariant === "executive-compact";
  const isBento = layoutVariant === "bento-showcase";

  const feeControls = (
    <div
      role="tablist"
      aria-label="Sample fee collection window"
      className="relative mt-2.5 flex items-center gap-1.5 border-t border-white/18 pt-2 text-[11px] font-bold"
    >
      {(["daily", "weekly", "monthly"] as RevenueWindow[]).map((mode) => {
        const active = windowMode === mode;
        return (
          <button
            key={mode}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => setWindowMode(mode)}
            className={`snx-tap rounded-full px-2.5 py-0.5 capitalize transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C4B5FD] ${
              active
                ? "border border-white/30 bg-white/22 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.45)]"
                : "border border-transparent text-[#CBD5E1] hover:bg-white/10 hover:text-white"
            }`}
          >
            {mode}
          </button>
        );
      })}
    </div>
  );

  const revenueCard = (
    <div className={`${heroCardStyles.floatFee} relative overflow-hidden rounded-[22px] border border-white/30 bg-gradient-to-br from-[#1B123A]/62 via-white/[0.14] to-[#2B1B5E]/46 p-3.5 text-white shadow-[0_26px_60px_rgba(4,2,14,0.55),inset_0_1px_1.5px_rgba(255,255,255,0.52),inset_0_-1px_1px_rgba(255,255,255,0.12)] backdrop-blur-lg backdrop-saturate-[160%]`}>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/80 to-transparent"
      />
      <div className="relative flex items-center justify-between gap-3">
        <div key={windowMode} className="snx-panel-swap min-w-0">
          <p className="text-[9.5px] font-bold uppercase tracking-[0.14em] text-[#DDD6FE]">
            Fee Collection
          </p>
          <p
            className="mt-0.5 text-2xl font-extrabold tabular-nums text-white drop-shadow-[0_1px_6px_rgba(0,0,0,0.35)]"
            data-testid="hero-revenue-amount"
          >
            {activeRevenue.amount}
          </p>
          <p className="text-[10px] font-medium text-[#E2E8F0]">
            {activeRevenue.subtitle}
          </p>
        </div>
        <div
          aria-hidden="true"
          className="flex h-[60px] w-[60px] shrink-0 items-center justify-center rounded-full border border-white/25 bg-[#090617]/70 p-2 shadow-[inset_0_2px_10px_rgba(0,0,0,0.6),0_4px_14px_rgba(103,61,230,0.3)] backdrop-blur-md"
        >
          <svg viewBox="0 0 78 38" className="h-full w-full overflow-visible">
            <defs>
              <linearGradient id="ekHeroSpark" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#673de6" />
                <stop offset="50%" stopColor="#fb923c" />
                <stop offset="100%" stopColor="#38bdf8" />
              </linearGradient>
            </defs>
            <path
              d={activeRevenue.sparkPath}
              fill="none"
              stroke="url(#ekHeroSpark)"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <circle cx="74" cy={activeRevenue.peakY} r="3" fill="#38bdf8" />
          </svg>
        </div>
      </div>
      {feeControls}
    </div>
  );

  const heroCopyBlock = (
    <div
      className={`snx-scroll-hero-copy space-y-5 ${
        isCentered ? "mx-auto max-w-3xl text-center lg:col-span-12" : "lg:col-span-6"
      } ${isReverse ? "lg:order-2" : ""}`}
    >
      <div
        className={`snx-enter-1 flex flex-wrap items-center gap-2.5 text-sm font-medium text-[#E2E8F0] ${
          isCentered ? "justify-center" : ""
        }`}
      >
        <span className="font-bold tracking-tight text-white">K-12 &amp; Multi-Campus</span>
        <span className="text-[#94A3B8]">·</span>
        <span className="inline-flex items-center gap-1.5 text-[#CBD5E1]">
          <span>Verified Architecture</span>
          <BadgeCheck className="h-4 w-4 text-[#3B82F6]" aria-hidden="true" />
        </span>
      </div>

      <div className="snx-enter-1 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/8 px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.09em] text-[#DDD6FE] backdrop-blur-md transition-colors hover:border-white/30 hover:bg-white/12">
        <Sparkles className="h-3.5 w-3.5 text-[#A78BFA]" aria-hidden="true" />
        <span>Connected Cloud School ERP</span>
      </div>

      <h1
        id="hero-heading"
        className={`snx-enter-2 font-bold leading-[1.04] tracking-[-0.035em] text-white ${
          isCompact
            ? "text-[clamp(2.2rem,4vw,3.45rem)]"
            : "text-[clamp(2.5rem,5vw,4.35rem)]"
        }`}
      >
        Run Your Entire School.{" "}
        <span className="bg-gradient-to-r from-[#C4B5FD] via-[#A78BFA] to-[#673de6] bg-clip-text text-transparent">
          From One Platform.
        </span>
      </h1>

      <p
        className={`snx-enter-3 text-base leading-[1.65] text-[#CBD5E1] sm:text-lg ${
          isCentered ? "mx-auto max-w-2xl" : "max-w-xl"
        }`}
      >
        Manage admissions, attendance, automated fee receipt PDFs, 12-theme report
        cards, encrypted calling, and multilingual mobile apps inside one fast,
        tenant-isolated school operating system.
      </p>

      <div
        className={`snx-enter-4 flex flex-wrap items-center gap-4 pt-2 ${
          isCentered ? "justify-center" : ""
        }`}
      >
        <Link
          href={showRegisterOnWebsite ? "/register?step=1" : "/contact?intent=demo"}
          className="snx-btn-shine inline-flex h-[54px] items-center justify-center rounded-full bg-[#673de6] px-8 text-[15px] font-bold text-white shadow-[0_14px_34px_rgba(103,61,230,0.45)] hover:-translate-y-0.5 hover:bg-[#5025d1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A78BFA] focus-visible:ring-offset-2 focus-visible:ring-offset-[#090612]"
        >
          {showRegisterOnWebsite ? "Get Started Free Trial" : "Book a Live Demo"}
        </Link>

        <a
          href="#automation-studio"
          aria-label="Explore interactive platform walkthrough"
          className="snx-tap group inline-flex h-[52px] w-[52px] items-center justify-center rounded-full border-2 border-[#673de6] bg-[#673de6]/15 text-white transition-all hover:scale-105 hover:bg-[#673de6]"
        >
          <Play className="ml-0.5 h-5 w-5 fill-current transition-transform duration-200 group-hover:scale-110" aria-hidden="true" />
        </a>

        <div className="text-left text-xs leading-snug text-[#CBD5E1]">
          <p className="font-semibold text-white">
            {defaultTrialDays > 0 ? `${defaultTrialDays}-day free trial` : "Guided onboarding"}
            {allowTrialWithoutCard ? " · No card needed" : ""}
          </p>
          <p className="mt-0.5 inline-flex items-center gap-1.5 text-[#A5B0C8]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#A78BFA]" aria-hidden="true" />
            <span>4 Portals · EN, HI, BN &amp; AR</span>
          </p>
        </div>
      </div>

      {isBento && (
        <div className="grid grid-cols-3 gap-2.5 pt-3">
          {[
            { label: "17 Modules", href: "#features-carousel" },
            { label: "Automation", href: "#automation-studio" },
            { label: "DPDP Security", href: "#security" },
          ].map((item) => (
            <a
              key={item.label}
              href={item.href}
              className="snx-tap rounded-xl border border-white/15 bg-white/8 px-3 py-2.5 text-center text-xs font-bold text-white transition-colors hover:bg-white/16"
            >
              {item.label}
            </a>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <section
      id="hero-top"
      aria-labelledby="hero-heading"
      data-spotlight
      data-hero-layout={layoutVariant}
      className="ek-hero-bg relative overflow-hidden text-white"
    >
      {/* Subtle ambient purple radial glows (pure gradient, zero expensive GPU blur filter) */}
      <div
        aria-hidden="true"
        className="snx-parallax-orb pointer-events-none absolute -right-28 top-6"
      >
        <div
          className="ek-hero-glow h-[560px] w-[560px] rounded-full"
          style={{
            background:
              "radial-gradient(circle, rgba(103,61,230,0.38) 0%, rgba(103,61,230,0.14) 42%, transparent 72%)",
          }}
        />
      </div>
      <div
        aria-hidden="true"
        className="snx-parallax-orb pointer-events-none absolute -left-28 -bottom-10 h-[440px] w-[440px] rounded-full"
        style={{
          background:
            "radial-gradient(circle, rgba(80,37,209,0.28) 0%, rgba(80,37,209,0.08) 46%, transparent 72%)",
        }}
      />

      <div
        className={`relative z-10 mx-auto grid max-w-[1360px] grid-cols-1 items-center gap-8 px-4 sm:px-6 lg:grid-cols-12 lg:px-8 ${
          isCompact
            ? "min-h-[450px] py-8 lg:min-h-[480px] lg:gap-10"
            : "min-h-[540px] py-8 sm:py-10 lg:min-h-[580px] lg:gap-8 lg:py-8"
        }`}
      >
        {heroCopyBlock}

        {/* RIGHT/BOTTOM STAGE — adapts cleanly across all 5 structural hero layouts */}
        {isBento ? (
          <div className="snx-scroll-hero-stage mx-auto grid w-full max-w-[560px] grid-cols-2 gap-3 lg:col-span-6">
            <div className="col-span-2 overflow-hidden rounded-[24px] border border-white/18 bg-white/8 p-4 pb-0">
              <div className="flex items-end justify-between gap-4">
                <div className="pb-4">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-[#DDD6FE]">
                    Live Campus Snapshot
                  </p>
                  <p className="mt-1 text-3xl font-extrabold tabular-nums text-white">1,248</p>
                  <p className="text-xs text-[#CBD5E1]">Active Students · 86 Staff</p>
                </div>
                <div className="h-[140px] w-[140px] shrink-0 overflow-hidden sm:h-[175px] sm:w-[175px]">
                  <Image
                    src="/images/hero-students.webp"
                    alt="Three smiling school students wearing purple, blue, and teal graduation gowns and caps"
                    width={840}
                    height={840}
                    priority
                    fetchPriority="high"
                    sizes="175px"
                    className="h-full w-full select-none object-contain object-bottom"
                  />
                </div>
              </div>
            </div>
            <div className="col-span-2">{revenueCard}</div>
          </div>
        ) : isCentered ? (
          <div className="snx-scroll-hero-stage mx-auto grid w-full max-w-[980px] grid-cols-1 items-center gap-6 pt-2 md:grid-cols-12 lg:col-span-12">
            <div className="md:col-span-5">{revenueCard}</div>
            <div className="mx-auto h-[230px] w-[260px] overflow-hidden rounded-b-[110px] md:col-span-4 md:h-[260px]">
              <Image
                src="/images/hero-students.webp"
                alt="Three smiling school students wearing purple, blue, and teal graduation gowns and caps"
                width={840}
                height={840}
                priority
                fetchPriority="high"
                sizes="260px"
                className="h-full w-full select-none object-contain object-bottom"
              />
            </div>
            <div className="grid grid-cols-2 gap-3 md:col-span-3 md:grid-cols-1">
              <div className="rounded-2xl border border-white/18 bg-white/8 p-3.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#DDD6FE]">Students</p>
                <p className="mt-1 text-2xl font-extrabold tabular-nums text-white">1,248</p>
              </div>
              <div className="rounded-2xl border border-white/18 bg-white/8 p-3.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#DDD6FE]">Teachers Active</p>
                <p className="mt-1 text-2xl font-extrabold tabular-nums text-white">64 / 86</p>
              </div>
            </div>
          </div>
        ) : (
        <div
          className={`snx-scroll-hero-stage relative isolate mx-auto flex w-full max-w-[560px] items-center justify-center pt-10 pb-14 lg:col-span-6 lg:pt-6 lg:pb-12 ${
            isReverse ? "lg:order-1" : ""
          }`}
        >
          <div className="relative h-[320px] w-[320px] sm:h-[390px] sm:w-[390px] xl:h-[420px] xl:w-[420px]">
            {/* Floating Top-Left Liquid Glass Card: Total Students (z-10, BEHIND image) */}
            <div className="absolute -left-2 -top-8 z-10 w-[152px] sm:-left-20 sm:-top-4 sm:w-[166px] lg:-left-24 lg:-top-5 xl:-left-32 xl:-top-6 xl:w-[174px]">
              <div className={`${heroCardStyles.floatStudents} relative overflow-hidden rounded-[18px] border border-white/28 bg-gradient-to-br from-white/[0.18] via-white/[0.08] to-white/[0.04] p-2.5 text-white shadow-[0_20px_48px_rgba(4,2,14,0.48),inset_0_1px_1px_rgba(255,255,255,0.48),inset_0_-1px_1px_rgba(255,255,255,0.08)] backdrop-blur-lg backdrop-saturate-[150%] xl:p-3`}>
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/70 to-transparent"
                />
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[8.5px] font-bold uppercase tracking-wider text-[#DDD6FE] sm:text-[9.5px]">
                    Total Students
                  </span>
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-lg border border-white/22 bg-white/14 text-[#DDD6FE] shadow-[inset_0_1px_0_rgba(255,255,255,0.35)]">
                    <Users className="h-3 w-3" aria-hidden="true" />
                  </span>
                </div>
                <p className="mt-1 text-xl font-extrabold tabular-nums text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.28)] xl:text-2xl">
                  1,248
                </p>
                <div className="mt-1 flex items-center justify-between border-t border-white/15 pt-1 text-[9px] font-medium text-[#E2E8F0]">
                  <span>New Admissions</span>
                  <span className="font-bold text-[#C4B5FD] tabular-nums">37</span>
                </div>
              </div>
            </div>

            {/* Liquid Glass Plus Connector Badge (z-10, BEHIND image) */}
            <div
              aria-hidden="true"
              className="absolute left-8 -top-11 z-10 sm:-left-10 sm:-top-7 lg:-left-14 lg:-top-8 xl:-left-16 xl:-top-9"
            >
              <div className={`${heroCardStyles.floatPlus} flex h-7 w-7 items-center justify-center rounded-full border border-white/35 bg-white/16 text-white shadow-[0_8px_22px_rgba(0,0,0,0.4),inset_0_1px_1px_rgba(255,255,255,0.5)] backdrop-blur-xl`}>
                <Plus className="h-3.5 w-3.5" />
              </div>
            </div>

            {/* Floating Top-Right Liquid Glass Card: Total Staff (z-10, BEHIND image) */}
            <div className="absolute -right-2 -top-8 z-10 w-[144px] sm:-right-14 sm:-top-6 sm:w-[162px] lg:-right-14 lg:-top-8 xl:-right-[88px] xl:-top-12 xl:w-[168px]">
              <div className={`${heroCardStyles.floatStaff} relative overflow-hidden rounded-[18px] border border-white/28 bg-gradient-to-br from-white/[0.18] via-white/[0.08] to-white/[0.04] p-2.5 text-white shadow-[0_20px_48px_rgba(4,2,14,0.48),inset_0_1px_1px_rgba(255,255,255,0.48),inset_0_-1px_1px_rgba(255,255,255,0.08)] backdrop-blur-lg backdrop-saturate-[150%] xl:p-3`}>
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/70 to-transparent"
                />
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[8.5px] font-bold uppercase tracking-wider text-[#DDD6FE] sm:text-[9.5px]">
                    Total Staff
                  </span>
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-lg border border-white/22 bg-white/14 text-[#DDD6FE] shadow-[inset_0_1px_0_rgba(255,255,255,0.35)]">
                    <Briefcase className="h-3 w-3" aria-hidden="true" />
                  </span>
                </div>
                <p className="mt-1 text-xl font-extrabold tabular-nums text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.28)] xl:text-2xl">
                  86
                </p>
                <div className="mt-1 flex items-center justify-between border-t border-white/15 pt-1 text-[9px] font-medium text-[#E2E8F0]">
                  <span>Teachers Active</span>
                  <span className="font-bold text-[#6EE7B7] tabular-nums">64</span>
                </div>
              </div>
            </div>

            {/* Liquid Glass Growth Badge (Right Bottom, z-10) */}
            <div
              aria-hidden="true"
              className="absolute -right-12 bottom-10 z-10 hidden sm:flex"
            >
              <div className={`${heroCardStyles.floatGrowth} flex h-14 w-14 items-center justify-center rounded-2xl border border-white/28 bg-gradient-to-br from-white/[0.16] to-white/[0.05] text-white/95 shadow-[0_16px_38px_rgba(4,2,14,0.42),inset_0_1px_1px_rgba(255,255,255,0.45)] backdrop-blur-lg`}>
                <TrendingUp className="h-7 w-7 stroke-[1.6]" />
              </div>
            </div>

            {/* Bottom Liquid Glass Fee Collection Card (z-40 STRICTLY ABOVE students image z-30) */}
            <div className="absolute -bottom-10 left-1/2 z-40 w-[94%] max-w-[304px] -translate-x-1/2 sm:-bottom-8 sm:-left-16 sm:translate-x-0 lg:-left-20 xl:-bottom-8 xl:-left-20">
              <div className={`${heroCardStyles.floatFee} relative overflow-hidden rounded-[22px] border border-white/30 bg-gradient-to-br from-[#1B123A]/62 via-white/[0.14] to-[#2B1B5E]/46 p-3.5 text-white shadow-[0_26px_60px_rgba(4,2,14,0.55),inset_0_1px_1.5px_rgba(255,255,255,0.52),inset_0_-1px_1px_rgba(255,255,255,0.12)] backdrop-blur-lg backdrop-saturate-[160%]`}>
                {/* Liquid glass top specular sheen */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/80 to-transparent"
                />
                {/* Subtle internal liquid refraction highlight (pure gradient, zero blur filter) */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -right-10 -top-10 h-28 w-28 rounded-full"
                  style={{
                    background:
                      "radial-gradient(circle, rgba(167,139,250,0.28) 0%, transparent 70%)",
                  }}
                />

                <div className="relative flex items-center justify-between gap-3">
                  <div key={windowMode} className="snx-panel-swap min-w-0">
                    <p className="text-[9.5px] font-bold uppercase tracking-[0.14em] text-[#DDD6FE]">
                      Fee Collection
                    </p>
                    <p
                      className="mt-0.5 text-2xl font-extrabold tabular-nums text-white drop-shadow-[0_1px_6px_rgba(0,0,0,0.35)]"
                      data-testid="hero-revenue-amount"
                    >
                      {activeRevenue.amount}
                    </p>
                    <p className="text-[10px] font-medium text-[#E2E8F0]">
                      {activeRevenue.subtitle}
                    </p>
                  </div>

                  {/* Circular Refractive Dark Sparkline Lens */}
                  <div
                    aria-hidden="true"
                    className="flex h-[60px] w-[60px] shrink-0 items-center justify-center rounded-full border border-white/25 bg-[#090617]/70 p-2 shadow-[inset_0_2px_10px_rgba(0,0,0,0.6),0_4px_14px_rgba(103,61,230,0.3)] backdrop-blur-md"
                  >
                    <svg viewBox="0 0 78 38" className="h-full w-full overflow-visible">
                      <defs>
                        <linearGradient id="ekHeroSpark" x1="0" y1="0" x2="1" y2="0">
                          <stop offset="0%" stopColor="#673de6" />
                          <stop offset="50%" stopColor="#fb923c" />
                          <stop offset="100%" stopColor="#38bdf8" />
                        </linearGradient>
                      </defs>
                      <path
                        d={activeRevenue.sparkPath}
                        fill="none"
                        stroke="url(#ekHeroSpark)"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                      />
                      <circle cx="74" cy={activeRevenue.peakY} r="3" fill="#38bdf8" />
                    </svg>
                  </div>
                </div>

                {/* Interactive Daily / Weekly / Monthly Switcher */}
                <div
                  role="tablist"
                  aria-label="Sample fee collection window"
                  className="relative mt-2.5 flex items-center gap-1.5 border-t border-white/18 pt-2 text-[11px] font-bold"
                >
                  {(["daily", "weekly", "monthly"] as RevenueWindow[]).map((mode) => {
                    const active = windowMode === mode;
                    return (
                      <button
                        key={mode}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setWindowMode(mode)}
                        className={`snx-tap rounded-full px-2.5 py-0.5 capitalize transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C4B5FD] ${
                          active
                            ? "border border-white/30 bg-white/22 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.45)]"
                            : "border border-transparent text-[#CBD5E1] hover:bg-white/10 hover:text-white"
                        }`}
                      >
                        {mode}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Supplied Transparent 3 Smiling Graduates PNG (z-30, rounded bottom edge, ZERO box shadow / glow / drop-shadow) */}
            <div className="snx-enter-media pointer-events-none relative z-30 flex h-full w-full items-end justify-center overflow-hidden rounded-b-[110px] sm:rounded-b-[150px] lg:-translate-y-4 xl:rounded-b-[170px]">
              <Image
                src="/images/hero-students.webp"
                alt="Three smiling school students wearing purple, blue, and teal graduation gowns and caps"
                width={840}
                height={840}
                priority
                fetchPriority="high"
                sizes="(max-width: 639px) 320px, (max-width: 1279px) 390px, 420px"
                className="h-full w-full select-none object-contain object-bottom"
              />
            </div>
          </div>
        </div>
        )}
      </div>
    </section>
  );
}