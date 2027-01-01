"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Bell,
  CheckCircle2,
  Globe,
  Layers,
  ShieldCheck,
  Smartphone,
  Users,
} from "lucide-react";
import { useWebsiteConfig } from "@/components/marketing/website-config-provider";
import { MarketingHeader } from "./marketing-header";
import { MarketingFooter } from "./marketing-footer";
import { ScrollReveal } from "./scroll-reveal";
import { FinalCtaSection } from "./sections/final-cta-section";
import {
  AppShowcasePhone,
  HeroPhoneFan,
  PREVIEW_LOCALES,
  type AppPreviewLocale,
  type AppShowcaseTabId,
} from "./mobile-app-mockups";

interface ShowcaseTabSpec {
  id: AppShowcaseTabId;
  tabLabel: string;
  heading: string;
  description: string;
  bullets: string[];
}

const SHOWCASE_TABS: readonly ShowcaseTabSpec[] = [
  {
    id: "family",
    tabLabel: "Parent & student",
    heading: "Everything families need, in one calm view.",
    description:
      "Parents and students check attendance, homework, exam results, fee status, and school circulars without switching between scattered messaging apps.",
    bullets: [
      "Attendance donut and weekly progress right on Home",
      "Homework attachments, YouTube links & live notices",
      "Persistent sign-in with zero sudden auto-logouts",
    ],
  },
  {
    id: "teacher",
    tabLabel: "Teacher desk",
    heading: "A faster daily workspace for teachers.",
    description:
      "Mark roll call in one tap, enter exam marks, assemble question bank sets, and start P2P or group calls with Bluetooth audio support.",
    bullets: [
      "1-tap attendance marking & class-strength snapshot",
      "Question bank, lesson plans & marks entry screens",
      "Voice/video calling with clean Bluetooth routing",
    ],
  },
  {
    id: "results",
    tabLabel: "Results & fees",
    heading: "Report cards and receipts ready to read.",
    description:
      "Review subject-wise grades alongside term fee status and download branded PDF receipts and 12-theme report cards straight to the phone.",
    bullets: [
      "Subject-level progress bars & grade summaries",
      "12 customizable report card PDF themes included",
      "Clear fee balances & verified payment receipts",
    ],
  },
  {
    id: "driver",
    tabLabel: "Driver & bus route",
    heading: "Focused route safety for transport teams.",
    description:
      "The dedicated Driver Route App keeps active trips simple: checkpoint progress bars, boarding manifests, stop check-ins, and an instant SOS button.",
    bullets: [
      "High-contrast trip view built for quick glances",
      "Offline-resilient boarding manifest & checkpoint bar",
      "Live route alerts mirrored to school & parent screens",
    ],
  },
];

const BENEFIT_CARDS = [
  {
    title: "Updates that reach the right people",
    desc: "School circulars, attendance alerts, and fee reminders stay organized in English, Hindi, Bengali, and Arabic (RTL).",
    icon: Bell,
  },
  {
    title: "Academic information on demand",
    desc: "Check timetables, homework, curated study links, marks, and 12-theme report cards anytime from your pocket.",
    icon: BarChart3,
  },
  {
    title: "Experiences shaped for every role",
    desc: "Purpose-built screens across the Campus App (Parent, Student, Teacher) and the dedicated Driver Route App.",
    icon: Layers,
  },
  {
    title: "Persistent sessions & faster attendance",
    desc: "Long-lived sliding sessions keep users signed in securely while teachers complete class roll call in seconds.",
    icon: ShieldCheck,
  },
];

export function MobileAppsPage() {
  const { showLoginOnWebsite, showRegisterOnWebsite } = useWebsiteConfig();
  const [activeTab, setActiveTab] = useState<AppShowcaseTabId>("family");
  const [previewLocale, setPreviewLocale] = useState<AppPreviewLocale>("en");

  const currentTab =
    SHOWCASE_TABS.find((item) => item.id === activeTab) ?? SHOWCASE_TABS[0]!;

  return (
    <div className="relative min-h-screen overflow-x-clip bg-white text-[#2f1c6a] transition-colors duration-200 dark:bg-[#07091A] dark:text-[#F8FAFF]">
      <MarketingHeader activePath="/features/mobile" />

      <main id="main-content">
        {/* =====================================================================
            1. DARK HERO SECTION (50/50 split + 3-phone layered mockup fan)
            ===================================================================== */}
        <section
          id="mobile-hero"
          aria-labelledby="mobile-hero-heading"
          data-spotlight
          className="ek-hero-bg relative overflow-hidden text-white"
        >
          {/* Ambient radial purple glows synced with scroll parallax */}
          <div
            aria-hidden="true"
            className="snx-parallax-orb pointer-events-none absolute -right-28 top-6"
          >
            <div
              className="ek-hero-glow h-[560px] w-[560px] rounded-full"
              style={{
                background:
                  "radial-gradient(circle, rgba(103,61,230,0.4) 0%, rgba(103,61,230,0.14) 45%, transparent 72%)",
              }}
            />
          </div>
          <div
            aria-hidden="true"
            className="snx-parallax-orb pointer-events-none absolute -bottom-16 -left-24 h-[420px] w-[420px] rounded-full"
            style={{
              background:
                "radial-gradient(circle, rgba(80,37,209,0.3) 0%, rgba(80,37,209,0.08) 48%, transparent 72%)",
            }}
          />

          <div className="relative z-10 mx-auto grid max-w-[1320px] grid-cols-1 items-center gap-12 px-4 py-12 sm:px-6 lg:min-h-[640px] lg:grid-cols-12 lg:gap-14 lg:px-8 lg:py-14">
            {/* Left Copy Column */}
            <div className="snx-scroll-hero-copy space-y-6 lg:col-span-6">
              <div className="snx-enter-1 inline-flex items-center gap-2 rounded-full border border-[#A78BFA]/40 bg-[#673de6]/18 px-4 py-1.5 text-[13px] font-semibold text-[#EEE8FF] backdrop-blur-md">
                <Smartphone className="h-3.5 w-3.5 text-[#C4B5FD]" aria-hidden="true" />
                <span>Android &amp; iOS · Campus &amp; Driver Apps</span>
              </div>

              <h1
                id="mobile-hero-heading"
                className="snx-enter-2 text-[clamp(2.65rem,5vw,4.35rem)] font-bold leading-[1.06] tracking-[-0.04em] text-white"
              >
                Your school, wherever the day takes you.
              </h1>

              <p className="snx-enter-3 max-w-[540px] text-[17px] leading-[1.6] text-[#CBD5E1] sm:text-lg">
                Attendance, results, fee receipts, live calls, bus route tracking, and
                circulars inside two fast, multilingual mobile apps — built in English,
                Hindi, Bengali, and Arabic (RTL).
              </p>

              {/* Store-style honest CTAs (no fake Play Store / App Store links) */}
              <div className="snx-enter-4 flex flex-wrap items-center gap-3 pt-1">
                <Link
                  href={showRegisterOnWebsite ? "/register?step=1" : "/contact?intent=demo"}
                  className="snx-btn-shine inline-flex min-h-[54px] min-w-[186px] items-center justify-center gap-2.5 rounded-[16px] bg-[#5025d1] px-6 py-3 text-left text-white shadow-[0_14px_34px_rgba(80,37,209,0.42)] hover:-translate-y-0.5 hover:bg-[#673de6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C4B5FD]"
                >
                  <Smartphone className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span>
                    <span className="block text-[10px] font-medium uppercase tracking-wider text-[#DDD6FE]">
                      {showRegisterOnWebsite ? "Start Free Trial" : "School Rollout"}
                    </span>
                    <span className="block text-[15px] font-bold leading-tight">
                      {showRegisterOnWebsite ? "Get App Access" : "Request Live Demo"}
                    </span>
                  </span>
                </Link>

                <a
                  href="#inside-the-app"
                  className="snx-tap inline-flex min-h-[54px] min-w-[178px] items-center justify-center gap-2 rounded-[16px] bg-white px-6 py-3 text-sm font-bold text-[#24184d] shadow-md transition-colors hover:bg-[#eaeaff] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C4B5FD]"
                >
                  <span>Explore Screens</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </a>
              </div>

              {/* Supporting Meta Row */}
              <div className="snx-enter-4 flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-[13.5px] font-medium text-[#CBD5E1]">
                <span className="inline-flex items-center gap-1.5">
                  <Users className="h-4 w-4 text-[#A78BFA]" aria-hidden="true" />
                  <span>For teachers, parents, students &amp; drivers</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Globe className="h-4 w-4 text-[#A78BFA]" aria-hidden="true" />
                  <span>4 languages + Light &amp; Dark mode</span>
                </span>
              </div>
            </div>

            {/* Right Column: Layered 3-Phone Mockup Fan */}
            <div className="snx-scroll-hero-stage lg:col-span-6">
              <div className="snx-enter-media">
                <HeroPhoneFan />
              </div>
            </div>
          </div>
        </section>

        {/* =====================================================================
            2. "INSIDE THE APP" INTERACTIVE ROLE + LANGUAGE SHOWCASE (Tinted #f4f5ff)
            ===================================================================== */}
        <section
          id="inside-the-app"
          aria-labelledby="inside-app-heading"
          className="bg-[#f4f5ff] py-16 dark:bg-[#0B0E23] sm:py-24"
        >
          <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
            {/* Asymmetric 2-col Section Header */}
            <ScrollReveal direction="depth" durationMs={780}>
              <div className="grid grid-cols-1 items-end gap-6 lg:grid-cols-12 lg:gap-12">
                <div className="space-y-4 lg:col-span-7">
                  <span className="inline-flex rounded-full bg-[#eaeaff] px-3.5 py-1.5 text-xs font-bold text-[#5025d1] dark:bg-[#1D183D] dark:text-[#C4B5FD]">
                    Inside the app
                  </span>
                  <h2
                    id="inside-app-heading"
                    className="text-[clamp(2.1rem,3.9vw,3.35rem)] font-bold leading-[1.08] tracking-[-0.035em] text-[#24184d] dark:text-[#F8FAFF]"
                  >
                    A clearer view of every school day.
                  </h2>
                </div>
                <p className="max-w-md text-[16px] leading-relaxed text-[#475569] dark:text-[#A5B0C8] lg:col-span-5 lg:justify-self-end">
                  Purpose-built screens turn everyday school information into simple,
                  thumb-friendly actions each person can act on right away.
                </p>
              </div>
            </ScrollReveal>

            {/* Controls Row: Role Switcher Pills + Interactive 4-Language Preview Toggle */}
            <div className="mt-10 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div
                role="tablist"
                aria-label="Mobile app screen preview"
                className="flex flex-wrap items-center gap-2"
              >
                {SHOWCASE_TABS.map((tab) => {
                  const isActive = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      id={`app-tab-${tab.id}`}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setActiveTab(tab.id)}
                      className={`snx-tap min-h-[44px] rounded-full px-5 text-sm font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#673de6] dark:focus-visible:ring-[#A78BFA] ${
                        isActive
                          ? "bg-[#5025d1] text-white shadow-[0_8px_22px_rgba(80,37,209,0.28)]"
                          : "border border-[#e2e0ef] bg-white text-[#24184d] hover:border-[#673de6]/50 hover:bg-[#EFEAFE] dark:border-[#29304D] dark:bg-[#11152D] dark:text-[#CBD5E1] dark:hover:border-[#8B5CF6] dark:hover:bg-[#1B2042] dark:hover:text-white"
                      }`}
                    >
                      {tab.tabLabel}
                    </button>
                  );
                })}
              </div>

              {/* Live 4-Language Preview Switcher */}
              <div
                role="group"
                aria-label="Preview app language"
                className="inline-flex w-fit items-center gap-1 rounded-full border border-[#e2e0ef] bg-white p-1 dark:border-[#29304D] dark:bg-[#11152D]"
              >
                <Globe className="ml-2 mr-1 h-3.5 w-3.5 text-[#673de6] dark:text-[#A78BFA]" aria-hidden="true" />
                {(Object.keys(PREVIEW_LOCALES) as AppPreviewLocale[]).map((code) => {
                  const active = previewLocale === code;
                  return (
                    <button
                      key={code}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setPreviewLocale(code)}
                      className={`snx-tap rounded-full px-3 py-1.5 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#673de6] ${
                        active
                          ? "bg-[#673de6] text-white"
                          : "text-[#475569] hover:bg-[#EFEAFE] hover:text-[#24184d] dark:text-[#A5B0C8] dark:hover:bg-[#1D183D] dark:hover:text-white"
                      }`}
                    >
                      {PREVIEW_LOCALES[code].label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Active Tab Showcase Stage (Left white card w/ upright phone, Right copy + 3 bullets) */}
            <div
              role="tabpanel"
              aria-labelledby={`app-tab-${currentTab.id}`}
              className="mt-10 grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-14"
            >
              <div className="lg:col-span-5">
                <div className="snx-scroll-media flex items-center justify-center rounded-[28px] border border-[#e2e0ef] bg-white px-6 py-8 shadow-[0_24px_60px_rgba(47,28,106,0.09)] dark:border-[#29304D] dark:bg-[#11152D] sm:py-10">
                  <div key={`${currentTab.id}-${previewLocale}`} className="snx-panel-swap">
                    <AppShowcasePhone tab={currentTab.id} locale={previewLocale} />
                  </div>
                </div>
              </div>

              <div
                key={`copy-${currentTab.id}`}
                className="snx-panel-swap space-y-6 lg:col-span-7"
              >
                <h3 className="text-[clamp(1.9rem,3.3vw,2.9rem)] font-bold leading-[1.1] tracking-[-0.03em] text-[#24184d] dark:text-[#F8FAFF]">
                  {currentTab.heading}
                </h3>

                <p className="max-w-xl text-[16.5px] leading-[1.68] text-[#475569] dark:text-[#CBD5E1]">
                  {currentTab.description}
                </p>

                <ul className="space-y-3 pt-1">
                  {currentTab.bullets.map((bullet) => (
                    <li
                      key={bullet}
                      className="snx-micro-row flex items-start gap-3 text-[15.5px] font-medium text-[#24184d] dark:text-[#E2E8F0]"
                    >
                      <CheckCircle2
                        className="mt-0.5 h-5 w-5 shrink-0 text-[#673de6] dark:text-[#A78BFA]"
                        aria-hidden="true"
                      />
                      <span>{bullet}</span>
                    </li>
                  ))}
                </ul>

                <p className="pt-2 text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
                  Interactive sample preview · Switch language pills above to test Bengali,
                  Hindi &amp; Arabic RTL layout live.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* =====================================================================
            3. "MADE FOR EVERYDAY SCHOOL LIFE" (2×2 Feature Benefits Grid, White)
            ===================================================================== */}
        <section
          id="mobile-benefits"
          aria-labelledby="mobile-benefits-heading"
          className="bg-white py-16 dark:bg-[#07091A] sm:py-24"
        >
          <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
            <ScrollReveal direction="depth" durationMs={780}>
              <div className="grid grid-cols-1 items-end gap-6 lg:grid-cols-12 lg:gap-12">
                <div className="space-y-4 lg:col-span-7">
                  <span className="inline-flex rounded-full bg-[#eaeaff] px-3.5 py-1.5 text-xs font-bold text-[#5025d1] dark:bg-[#1D183D] dark:text-[#C4B5FD]">
                    Made for everyday school life
                  </span>
                  <h2
                    id="mobile-benefits-heading"
                    className="text-[clamp(2.1rem,3.9vw,3.35rem)] font-bold leading-[1.08] tracking-[-0.035em] text-[#24184d] dark:text-[#F8FAFF]"
                  >
                    Less chasing information. More staying connected.
                  </h2>
                </div>
                <p className="max-w-md text-[16px] leading-relaxed text-[#475569] dark:text-[#A5B0C8] lg:col-span-5 lg:justify-self-end">
                  The mobile experience keeps essential tasks and updates accessible
                  without adding another complicated system for staff or parents to learn.
                </p>
              </div>
            </ScrollReveal>

            <ScrollReveal direction="up" durationMs={760}>
              <div
                className="snx-stagger-cinema mt-12 grid grid-cols-1 gap-6 md:grid-cols-2"
                style={{ "--snx-stagger-step": "90ms" } as React.CSSProperties}
              >
                {BENEFIT_CARDS.map((card) => {
                  const Icon = card.icon;
                  return (
                    <article
                      key={card.title}
                      className="snx-card-interactive group flex items-start gap-5 rounded-[24px] border border-[#e2e0ef] bg-white p-7 shadow-[0_6px_22px_rgba(47,28,106,0.04)] hover:border-[#673de6]/50 hover:shadow-[0_18px_40px_rgba(103,61,230,0.1)] dark:border-[#29304D] dark:bg-[#11152D] dark:hover:border-[#8B5CF6]/70"
                    >
                      <span className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-[16px] bg-[#eaeaff] text-[#5025d1] transition-transform duration-200 group-hover:scale-105 dark:bg-[#1D183D] dark:text-[#C4B5FD]">
                        <Icon className="h-6 w-6" aria-hidden="true" />
                      </span>
                      <div>
                        <h3 className="text-[20px] font-bold leading-snug tracking-[-0.015em] text-[#24184d] dark:text-[#F8FAFF]">
                          {card.title}
                        </h3>
                        <p className="mt-2 text-[15px] leading-relaxed text-[#475569] dark:text-[#A5B0C8]">
                          {card.desc}
                        </p>
                      </div>
                    </article>
                  );
                })}
              </div>
            </ScrollReveal>
          </div>
        </section>

        {/* =====================================================================
            4. DARK ROUNDED APP ACCESS BANNER ("Take ScholoNix with you.")
            ===================================================================== */}
        <section
          aria-labelledby="take-app-heading"
          className="bg-white pb-16 pt-4 dark:bg-[#07091A] sm:pb-24"
        >
          <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
            <ScrollReveal direction="scale" durationMs={820}>
              <div
                data-spotlight
                className="snx-scroll-chapter-card ek-hero-bg relative overflow-clip rounded-[28px] border border-white/15 px-6 py-10 text-white shadow-[0_28px_72px_rgba(10,6,34,0.3)] sm:px-12 sm:py-14"
              >
                <div className="relative z-10 flex flex-col items-start justify-between gap-8 lg:flex-row lg:items-center">
                  <div className="max-w-xl space-y-3">
                    <h2
                      id="take-app-heading"
                      className="text-[clamp(2rem,3.4vw,2.9rem)] font-bold leading-[1.1] tracking-[-0.03em] text-white"
                    >
                      Take ScholoNix with you.
                    </h2>
                    <p className="text-base leading-relaxed text-[#CBD5E1]">
                      Campus App and Driver Route App builds are provisioned cleanly for
                      each onboarded school with tenant-scoped security and role access.
                    </p>
                    {showLoginOnWebsite && (
                      <Link
                        href="/login"
                        className="snx-link-underline inline-block pt-1 text-sm font-semibold text-[#DDD6FE] hover:text-white"
                      >
                        Already using ScholoNix? Access your web portal
                      </Link>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <Link
                      href="/contact?intent=demo"
                      className="snx-btn-shine inline-flex min-h-[52px] items-center justify-center gap-2 rounded-[16px] bg-[#5025d1] px-7 text-sm font-bold text-white shadow-[0_12px_28px_rgba(80,37,209,0.42)] hover:-translate-y-0.5 hover:bg-[#673de6]"
                    >
                      <span>Request App Rollout</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                    <Link
                      href="/features"
                      className="snx-tap inline-flex min-h-[52px] items-center justify-center rounded-[16px] bg-white px-7 text-sm font-bold text-[#24184d] transition-colors hover:bg-[#eaeaff]"
                    >
                      View All 17 Features
                    </Link>
                  </div>
                </div>
              </div>
            </ScrollReveal>
          </div>
        </section>

        {/* =====================================================================
            5. REUSED DEEP PURPLE PRE-FOOTER CTA BAND
            ===================================================================== */}
        <ScrollReveal direction="scale" durationMs={820}>
          <FinalCtaSection />
        </ScrollReveal>
      </main>

      <MarketingFooter />
    </div>
  );
}
