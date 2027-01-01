"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import type { Route } from "next";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  Search,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { useWebsiteConfig } from "@/components/marketing/website-config-provider";
import {
  SINGLE_STOP_FEATURES,
  type FeatureDetailItem,
} from "../data/feature-details-data";
import { MarketingHeader } from "./marketing-header";
import { MarketingFooter } from "./marketing-footer";
import { ScrollReveal } from "./scroll-reveal";
import { FinalCtaSection } from "./sections/final-cta-section";

type FilterGroupId =
  | "all"
  | "academics"
  | "admissions"
  | "finance"
  | "branding";

interface FilterGroup {
  id: FilterGroupId;
  label: string;
  slugs?: readonly string[];
}

const FILTER_GROUPS: readonly FilterGroup[] = [
  { id: "all", label: "All Modules" },
  {
    id: "academics",
    label: "Academics & Exams",
    slugs: [
      "examinations",
      "report-cards-certificates",
      "timetable",
      "classes-subjects",
      "homework-materials",
      "question-paper-builder",
    ],
  },
  {
    id: "admissions",
    label: "Admissions & Campus",
    slugs: [
      "admissions",
      "attendance",
      "behavior-skills",
      "id-cards",
      "school-store",
    ],
  },
  {
    id: "finance",
    label: "Finance & Payroll",
    slugs: [
      "fee-management",
      "fee-structures",
      "accounts",
      "staff-payroll",
    ],
  },
  {
    id: "branding",
    label: "Branding & Apps",
    slugs: ["school-branding", "multilingual-themes"],
  },
];

const HERO_PREVIEW_SLUGS = [
  "report-cards-certificates",
  "fee-management",
  "multilingual-themes",
] as const;

export function FeaturesPage() {
  const { showRegisterOnWebsite } = useWebsiteConfig();
  const [activeGroup, setActiveGroup] = useState<FilterGroupId>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const gridRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;
    grid.querySelectorAll<HTMLImageElement>("img").forEach((img) => {
      if (img.complete && img.naturalWidth > 0) {
        img.parentElement?.setAttribute("data-loaded", "true");
      }
    });
  }, [activeGroup, searchQuery]);

  const heroPreviews = useMemo(
    () =>
      HERO_PREVIEW_SLUGS.map((slug) =>
        SINGLE_STOP_FEATURES.find((item) => item.slug === slug),
      ).filter((item): item is FeatureDetailItem => Boolean(item)),
    [],
  );

  const filteredFeatures = useMemo(() => {
    const group = FILTER_GROUPS.find((g) => g.id === activeGroup);
    const allowedSet = group?.slugs ? new Set(group.slugs) : null;
    const q = searchQuery.trim().toLowerCase();

    return SINGLE_STOP_FEATURES.filter((feat) => {
      if (allowedSet && !allowedSet.has(feat.slug)) return false;
      if (!q) return true;
      const hay = `${feat.title} ${feat.category} ${feat.shortDesc} ${feat.keywords.join(" ")}`.toLowerCase();
      return hay.includes(q);
    });
  }, [activeGroup, searchQuery]);

  const handleResetFilters = () => {
    setActiveGroup("all");
    setSearchQuery("");
  };

  return (
    <div className="relative min-h-screen overflow-x-clip bg-white text-[#2f1c6a] transition-colors duration-200 dark:bg-[#07091A] dark:text-[#F8FAFF]">
      <MarketingHeader activePath="/features" />

      <main id="main-content">
        {/* =====================================================================
            1. HOMEPAGE-MATCHED DARK ROYAL HERO SECTION (all 12 themes + motion)
            ===================================================================== */}
        <section
          id="features-hero"
          aria-labelledby="features-hero-heading"
          data-spotlight
          className="ek-hero-bg relative overflow-hidden text-white"
        >
          {/* Ambient radial glow orbs linked to hero parallax */}
          <div
            aria-hidden="true"
            className="snx-parallax-orb pointer-events-none absolute -right-28 top-6"
          >
            <div
              className="ek-hero-glow h-[520px] w-[520px] rounded-full"
              style={{
                background:
                  "radial-gradient(circle, rgba(103,61,230,0.38) 0%, rgba(103,61,230,0.14) 42%, transparent 72%)",
              }}
            />
          </div>
          <div
            aria-hidden="true"
            className="snx-parallax-orb pointer-events-none absolute -bottom-12 -left-24 h-[400px] w-[400px] rounded-full"
            style={{
              background:
                "radial-gradient(circle, rgba(80,37,209,0.28) 0%, rgba(80,37,209,0.08) 46%, transparent 72%)",
            }}
          />

          <div className="relative z-10 mx-auto grid max-w-[1360px] grid-cols-1 items-center gap-10 px-4 py-10 sm:px-6 sm:py-12 lg:min-h-[540px] lg:grid-cols-12 lg:gap-8 lg:px-8 lg:py-10">
            {/* Left Copy Column */}
            <div className="snx-scroll-hero-copy space-y-5 lg:col-span-6">
              <div className="snx-enter-1 flex flex-wrap items-center gap-2.5 text-sm font-medium text-[#E2E8F0]">
                <span className="font-bold tracking-tight text-white">
                  {SINGLE_STOP_FEATURES.length} Connected Modules
                </span>
                <span className="text-[#94A3B8]">·</span>
                <span className="inline-flex items-center gap-1.5 text-[#CBD5E1]">
                  <span>Verified Architecture</span>
                  <BadgeCheck className="h-4 w-4 text-[#3B82F6]" aria-hidden="true" />
                </span>
              </div>

              <div className="snx-enter-1 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/8 px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.09em] text-[#DDD6FE] backdrop-blur-md transition-colors hover:border-white/30 hover:bg-white/12">
                <Sparkles className="h-3.5 w-3.5 text-[#A78BFA]" aria-hidden="true" />
                <span>Single Stop Solution</span>
              </div>

              <h1
                id="features-hero-heading"
                className="snx-enter-2 text-[clamp(2.35rem,4.7vw,4rem)] font-bold leading-[1.06] tracking-[-0.035em] text-white"
              >
                Every School Module.{" "}
                <span className="bg-gradient-to-r from-[#C4B5FD] via-[#A78BFA] to-[#673de6] bg-clip-text text-transparent">
                  All In One Place.
                </span>
              </h1>

              <p className="snx-enter-3 max-w-xl text-base leading-[1.65] text-[#CBD5E1] sm:text-lg">
                Explore every Single Stop Solution module built for modern schools —
                from admissions, attendance, and automated fee receipts to 12-theme
                report cards, question banks, and multilingual mobile apps.
              </p>

              <div className="snx-enter-4 flex flex-wrap items-center gap-4 pt-2">
                <Link
                  href={showRegisterOnWebsite ? "/register?step=1" : "/contact?intent=demo"}
                  className="snx-btn-shine inline-flex h-[52px] items-center justify-center gap-2 rounded-full bg-[#673de6] px-8 text-[15px] font-bold text-white shadow-[0_14px_34px_rgba(103,61,230,0.45)] hover:-translate-y-0.5 hover:bg-[#5025d1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A78BFA] focus-visible:ring-offset-2 focus-visible:ring-offset-[#090612]"
                >
                  <span>
                    {showRegisterOnWebsite ? "Get Started Free Trial" : "Book a Live Demo"}
                  </span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>

                <a
                  href="#all-features"
                  className="snx-tap inline-flex h-[52px] items-center justify-center rounded-full border border-white/25 bg-white/8 px-7 text-sm font-semibold text-white backdrop-blur-md transition-colors hover:border-white/45 hover:bg-white/16 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C4B5FD]"
                >
                  Browse All {SINGLE_STOP_FEATURES.length} Modules
                </a>
              </div>

              <p className="snx-enter-4 inline-flex items-center gap-2 pt-1 text-xs font-medium text-[#A5B0C8]">
                <ShieldCheck className="h-4 w-4 shrink-0 text-[#A78BFA]" aria-hidden="true" />
                <span>4 Portals · 12 Report Card Themes · EN, HI, BN &amp; AR</span>
              </p>
            </div>

            {/* Right Visual Stage: Real Single Stop Solution Artwork Collage */}
            <div className="snx-scroll-hero-stage relative mx-auto w-full max-w-[560px] lg:col-span-6">
              <div className="snx-enter-media relative grid grid-cols-12 items-center gap-3.5 sm:gap-4">
                {/* Primary Featured Card Preview */}
                {heroPreviews[0] && (
                  <Link
                    href={`/features/${heroPreviews[0].slug}` as Route}
                    className="group col-span-7 overflow-hidden rounded-[24px] border border-white/20 bg-white/10 p-2 shadow-[0_28px_60px_rgba(4,2,14,0.5)] backdrop-blur-xl transition-transform duration-300 hover:-translate-y-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C4B5FD]"
                  >
                    <div className="relative aspect-[960/834] w-full overflow-hidden rounded-[18px] bg-[#4C2BB8]">
                      <Image
                        src={heroPreviews[0].image}
                        alt={heroPreviews[0].imageAlt}
                        width={960}
                        height={834}
                        priority
                        fetchPriority="high"
                        sizes="(max-width: 1023px) 54vw, 320px"
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2 px-2 pb-1 pt-2.5">
                      <span className="truncate text-xs font-bold text-white sm:text-sm">
                        {heroPreviews[0].title}
                      </span>
                      <ArrowRight
                        className="h-3.5 w-3.5 shrink-0 text-[#C4B5FD] transition-transform group-hover:translate-x-0.5"
                        aria-hidden="true"
                      />
                    </div>
                  </Link>
                )}

                {/* Secondary Stacked Card Previews */}
                <div className="col-span-5 flex flex-col gap-3.5 sm:gap-4">
                  {heroPreviews.slice(1).map((item) => (
                    <Link
                      key={item.slug}
                      href={`/features/${item.slug}` as Route}
                      className="group overflow-hidden rounded-[20px] border border-white/18 bg-white/10 p-1.5 shadow-[0_20px_44px_rgba(4,2,14,0.42)] backdrop-blur-xl transition-transform duration-300 hover:-translate-y-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C4B5FD]"
                    >
                      <div className="relative aspect-[960/834] w-full overflow-hidden rounded-[14px] bg-[#4C2BB8]">
                        <Image
                          src={item.image}
                          alt={item.imageAlt}
                          width={960}
                          height={834}
                          priority
                          sizes="(max-width: 1023px) 38vw, 220px"
                          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                        />
                      </div>
                      <span className="block truncate px-2 pb-1 pt-2 text-[11px] font-bold text-white sm:text-xs">
                        {item.title}
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* =====================================================================
            2. ALL 17 SINGLE STOP SOLUTION FEATURE CARDS (Filter + Search + Grid)
            ===================================================================== */}
        <section
          id="all-features"
          aria-labelledby="all-features-heading"
          className="bg-white py-14 dark:bg-[#07091A] sm:py-20"
        >
          <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
            {/* Section Header */}
            <ScrollReveal direction="depth" durationMs={780}>
              <div
                className="snx-stagger-cinema mx-auto max-w-2xl text-center"
                style={{ "--snx-stagger-step": "85ms" } as React.CSSProperties}
              >
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EFEAFE] px-4 py-1.5 text-xs font-bold uppercase tracking-[0.09em] text-[#653EE6] dark:bg-[#1D183D] dark:text-[#C4B5FD]">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>All {SINGLE_STOP_FEATURES.length} Modules</span>
                </span>
                <h2
                  id="all-features-heading"
                  className="mt-4 text-[clamp(1.9rem,3.4vw,2.9rem)] font-bold leading-[1.12] tracking-[-0.025em] text-[#2f1c6a] dark:text-[#F8FAFF]"
                >
                  Comprehensive Features for Modern Schools
                </h2>
                <p className="mt-3 text-base leading-relaxed text-[#555555] dark:text-[#A5B0C8]">
                  Click any card below to inspect its complete workflow, daily steps,
                  role benefits, and answers.
                </p>
              </div>
            </ScrollReveal>

            {/* Filter Pills + Live Search Bar */}
            <div className="mt-10 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div
                role="tablist"
                aria-label="Filter feature modules"
                className="no-scrollbar -mx-4 flex items-center gap-2 overflow-x-auto px-4 pb-1 lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0 lg:pb-0"
              >
                {FILTER_GROUPS.map((group) => {
                  const isActive = activeGroup === group.id;
                  const count = group.slugs
                    ? group.slugs.length
                    : SINGLE_STOP_FEATURES.length;
                  return (
                    <button
                      key={group.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setActiveGroup(group.id)}
                      className={`snx-tap inline-flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#673de6] dark:focus-visible:ring-[#A78BFA] sm:text-sm ${
                        isActive
                          ? "bg-[#673de6] text-white shadow-[0_8px_20px_rgba(103,61,230,0.28)]"
                          : "border border-[#E5E7F2] bg-[#F8F9FF] text-[#2f1c6a] hover:border-[#673de6]/50 hover:bg-[#EFEAFE] dark:border-[#29304D] dark:bg-[#11152D] dark:text-[#CBD5E1] dark:hover:border-[#8B5CF6] dark:hover:bg-[#1B2042] dark:hover:text-white"
                      }`}
                    >
                      <span>{group.label}</span>
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                          isActive
                            ? "bg-white/20 text-white"
                            : "bg-[#EFEAFE] text-[#653EE6] dark:bg-[#1D183D] dark:text-[#C4B5FD]"
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Search Input */}
              <div className="relative w-full lg:w-[310px]">
                <Search
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B] dark:text-[#94A3B8]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search modules..."
                  aria-label="Search feature modules"
                  className="h-11 w-full rounded-full border border-[#E5E7F2] bg-[#F8F9FF] pl-10 pr-10 text-sm font-medium text-[#0B1035] placeholder:text-[#64748B] transition-colors focus:border-[#673de6] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#673de6]/20 dark:border-[#29304D] dark:bg-[#11152D] dark:text-[#F8FAFF] dark:placeholder:text-[#94A3B8] dark:focus:border-[#8B5CF6] dark:focus:bg-[#151933]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-[#64748B] hover:bg-[#EFEAFE] hover:text-[#2f1c6a] dark:text-[#94A3B8] dark:hover:bg-[#1D183D] dark:hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            {/* Cards Grid (17 Single Stop Solution Cards, exact artwork + hover arrow) */}
            {filteredFeatures.length > 0 ? (
              <div
                ref={gridRef}
                key={`${activeGroup}-${searchQuery.trim()}`}
                data-features-grid="true"
                className="snx-panel-swap mt-10 grid grid-cols-1 gap-7 sm:grid-cols-2 lg:grid-cols-3"
              >
                {filteredFeatures.map((feat, idx) => (
                  <article
                    key={feat.slug}
                    data-feature-card={feat.slug}
                    className="flex flex-col"
                  >
                    <Link
                      href={`/features/${feat.slug}` as Route}
                      className="group flex h-full flex-col rounded-[24px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#673de6] focus-visible:ring-offset-4 dark:focus-visible:ring-[#A78BFA] dark:focus-visible:ring-offset-[#07091A]"
                    >
                      {/* Optimized Single Stop Solution WebP Illustration Frame */}
                      <div className="snx-img-skeleton relative aspect-[960/834] w-full overflow-hidden rounded-[22px] border border-[#E5E7F2] bg-[#4C2BB8] shadow-[0_14px_34px_rgba(47,28,106,0.12)] transition-all duration-300 group-hover:border-[#673de6]/50 group-hover:shadow-[0_22px_48px_rgba(103,61,230,0.22)] dark:border-[#29304D] dark:group-hover:border-[#8B5CF6]/70">
                        <Image
                          src={feat.image}
                          alt={feat.imageAlt}
                          width={960}
                          height={834}
                          quality={74}
                          loading={idx < 6 ? "eager" : "lazy"}
                          sizes="(max-width: 639px) calc(100vw - 32px), (max-width: 1023px) 46vw, 400px"
                          onLoad={(e) => {
                            e.currentTarget.parentElement?.setAttribute("data-loaded", "true");
                          }}
                          onError={(e) => {
                            e.currentTarget.parentElement?.setAttribute("data-loaded", "true");
                          }}
                          className="relative z-[1] h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.025]"
                        />

                        {/* Hover-reveal round white arrow button matching homepage */}
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute bottom-3.5 right-3.5 z-[2] flex h-11 w-11 items-center justify-center rounded-full bg-white text-[#2f1c6a] opacity-0 shadow-[0_10px_26px_rgba(9,6,24,0.34)] ring-1 ring-white/80 transition-opacity duration-200 ease-out group-hover:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-none dark:bg-[#F8FAFF] dark:text-[#2f1c6a]"
                        >
                          <ArrowRight className="h-5 w-5" strokeWidth={2.25} aria-hidden="true" />
                        </span>
                      </div>

                      {/* Metadata row */}
                      <div className="mt-4 flex items-center justify-between gap-2">
                        <span className="inline-flex rounded-full bg-[#EFEAFE] px-3 py-1 text-[11px] font-bold text-[#653EE6] dark:bg-[#1D183D] dark:text-[#C4B5FD]">
                          {feat.category}
                        </span>
                        <span className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                          {feat.availabilityLabel}
                        </span>
                      </div>

                      {/* Title + Description */}
                      <h3 className="mt-2.5 text-lg font-bold leading-snug text-[#2f1c6a] transition-colors group-hover:text-[#673de6] dark:text-[#F8FAFF] dark:group-hover:text-[#C4B5FD]">
                        {feat.title}
                      </h3>
                      <p className="mt-1.5 flex-1 text-sm leading-relaxed text-[#475569] dark:text-[#A5B0C8]">
                        {feat.shortDesc}
                      </p>

                      {/* Clean directional affordance */}
                      <span className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-[#673de6] dark:text-[#A78BFA]">
                        <span>View module details</span>
                        <ArrowRight
                          className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-1"
                          aria-hidden="true"
                        />
                      </span>
                    </Link>
                  </article>
                ))}
              </div>
            ) : (
              <div className="mt-10 rounded-[24px] border border-[#E5E7F2] bg-[#F8F9FF] p-10 text-center dark:border-[#29304D] dark:bg-[#11152D]">
                <h3 className="text-lg font-bold text-[#2f1c6a] dark:text-[#F8FAFF]">
                  No modules match &ldquo;{searchQuery}&rdquo;
                </h3>
                <p className="mt-2 text-sm text-[#475569] dark:text-[#A5B0C8]">
                  Try another keyword or clear your filters to see all{" "}
                  {SINGLE_STOP_FEATURES.length} modules.
                </p>
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="snx-tap mt-5 inline-flex h-10 items-center justify-center rounded-full bg-[#673de6] px-6 text-sm font-bold text-white hover:bg-[#5025d1]"
                >
                  Reset Filters
                </button>
              </div>
            )}
          </div>
        </section>

        {/* =====================================================================
            3. REUSED HOMEPAGE FINAL CTA SECTION (100% theme & toggle parity)
            ===================================================================== */}
        <ScrollReveal direction="scale" durationMs={820}>
          <FinalCtaSection />
        </ScrollReveal>
      </main>

      <MarketingFooter />
    </div>
  );
}
