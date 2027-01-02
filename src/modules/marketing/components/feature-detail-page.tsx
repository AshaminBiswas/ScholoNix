import React from "react";
import type { Route } from "next";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Banknote,
  BookOpen,
  CalendarClock,
  CalendarRange,
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Clock,
  FileQuestion,
  HeartHandshake,
  IdCard,
  Languages,
  Lock,
  MessageSquare,
  NotebookPen,
  Palette,
  Receipt,
  ScanLine,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Sparkles,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import {
  getRelatedFeatures,
  type FeatureDetailItem,
  type FeatureIconName,
} from "../data/feature-details-data";
import { getFeatureModuleBlueprint } from "../data/feature-module-blueprints";
import { FeatureCapabilitiesShowcase } from "./feature-detail-interactive";
import { FeatureBlueprintShowcase } from "./feature-blueprint-showcase";
import { ScrollReveal } from "./scroll-reveal";
import { MarketingHeader } from "./marketing-header";
import { MarketingFooter } from "./marketing-footer";
import { WebsiteActionLink } from "./website-action-link";
import { SocialShareKit } from "./social-share-kit";
import { getFeatureOgImagePath } from "../seo/social-metadata";

const FEATURE_ICON_MAP: Record<
  FeatureIconName,
  React.ComponentType<{ className?: string }>
> = {
  "user-plus": UserPlus,
  "scan-line": ScanLine,
  "clipboard-check": ClipboardCheck,
  award: Award,
  receipt: Receipt,
  "calendar-range": CalendarRange,
  wallet: Wallet,
  banknote: Banknote,
  "calendar-clock": CalendarClock,
  "book-open": BookOpen,
  "notebook-pen": NotebookPen,
  "heart-handshake": HeartHandshake,
  "id-card": IdCard,
  palette: Palette,
  languages: Languages,
  "shopping-bag": ShoppingBag,
  "file-question": FileQuestion,
};

const ROLE_ICON_CYCLE = [Users, ShieldCheck, Smartphone] as const;

interface FeatureDetailPageProps {
  feature: FeatureDetailItem;
}

export function FeatureDetailPage({ feature }: FeatureDetailPageProps) {
  const Icon = FEATURE_ICON_MAP[feature.icon];
  const related = getRelatedFeatures(feature);
  const blueprint = getFeatureModuleBlueprint(feature.slug);

  return (
    <div className="min-h-screen bg-white text-[#271F50] transition-colors duration-200 dark:bg-[#07091A] dark:text-[#F8FAFF]">
      <MarketingHeader activePath="/features" />

      <main id="main-content" className="overflow-x-clip">
        {/* =================================================================
            1. HERO SECTION (Approved layout + silky mobile radial orb + entrance motion)
            ================================================================= */}
        <section
          aria-labelledby="feature-hero-heading"
          data-spotlight
          className="ek-hero-bg relative overflow-hidden text-white"
        >
          <div
            aria-hidden="true"
            className="snx-parallax-orb pointer-events-none absolute -right-24 -top-10 h-[420px] w-[420px] rounded-full"
            style={{
              background:
                "radial-gradient(circle, rgba(103,61,230,0.42) 0%, rgba(103,61,230,0) 70%)",
            }}
          />

          <div className="relative z-10 mx-auto max-w-[1280px] px-4 pt-6 pb-12 sm:px-6 sm:pt-8 sm:pb-14 lg:px-8 lg:py-14">
            {/* Breadcrumb */}
            <nav
              aria-label="Breadcrumb"
              className="snx-enter-1 mb-6 flex flex-wrap items-center gap-1.5 text-xs font-medium text-[#CFC8EC]"
            >
              <Link href="/" className="snx-link-underline transition-colors hover:text-white">
                Home
              </Link>
              <ChevronRight className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
              <Link href="/features" className="snx-link-underline transition-colors hover:text-white">
                Features
              </Link>
              <ChevronRight className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
              <span className="font-semibold text-white">{feature.title}</span>
            </nav>

            <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-12">
              {/* Left Copy */}
              <div className="space-y-5 lg:col-span-6">
                <div className="snx-enter-1 flex flex-wrap items-center gap-2.5">
                  <span className="snx-badge-shimmer inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3.5 py-1 text-xs font-semibold text-[#EEE8FF]">
                    <Icon className="h-3.5 w-3.5 text-[#C4B5FD]" aria-hidden="true" />
                    <span>{feature.heroEyebrow}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#09AD91]/20 px-3 py-1 text-xs font-semibold text-[#6EE7B7]">
                    <span className="animate-dot-pulse h-1.5 w-1.5 rounded-full bg-[#4ADE80]" />
                    <span>{feature.availabilityLabel}</span>
                  </span>
                </div>

                <h1
                  id="feature-hero-heading"
                  className="snx-enter-2 text-[clamp(2rem,4vw,3.3rem)] font-bold leading-[1.08] tracking-[-0.03em] text-white"
                >
                  {feature.heroHeading}
                </h1>

                <p className="snx-enter-3 max-w-xl text-base leading-[1.68] text-[#D8D1F2] sm:text-lg">
                  {feature.heroSummary}
                </p>

                <div className="snx-enter-4 flex flex-wrap items-center gap-3.5 pt-2">
                  <WebsiteActionLink
                    action="register"
                    href="/register?step=1"
                    fallbackHref="/contact?intent=demo"
                    fallbackLabel="Book a Live Demo"
                    className="snx-btn-shine snx-tap group inline-flex h-[48px] items-center justify-center gap-2 rounded-full bg-[#673de6] px-7 text-sm font-bold text-white shadow-[0_12px_28px_rgba(103,61,230,0.45)] hover:-translate-y-0.5 hover:bg-[#5025d1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C4B5FD]"
                  >
                    <span>Start Free Trial</span>
                    <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
                  </WebsiteActionLink>
                  <Link
                    href="/contact?intent=demo"
                    className="snx-tap inline-flex h-[48px] items-center justify-center rounded-full border border-white/25 bg-white/10 px-6 text-sm font-semibold text-white transition-colors hover:bg-white/18 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C4B5FD]"
                  >
                    Book a Demo
                  </Link>
                </div>

                <div className="pt-2">
                  <SocialShareKit
                    url={`/features/${feature.slug}`}
                    title={feature.seoTitle}
                    description={feature.shortDesc}
                    imagePath={getFeatureOgImagePath(feature.slug)}
                    campaign={`feature_${feature.slug}`}
                    variant="compact"
                    tone="dark"
                    label="Share"
                  />
                </div>

                <Link
                  href="/#features-carousel"
                  className="snx-tap inline-flex items-center gap-1.5 pt-1 text-xs font-semibold text-[#CFC8EC] transition-colors hover:text-white"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Back to Single Stop Solution</span>
                </Link>
              </div>

              {/* Right Optimized Feature Hero Image */}
              <div className="snx-enter-media mx-auto w-full max-w-[520px] lg:col-span-6">
                <div className="snx-float-subtle overflow-hidden rounded-[26px] border border-white/20 bg-[#673de6] shadow-[0_28px_70px_rgba(4,2,14,0.45)]">
                  <Image
                    src={feature.image}
                    alt={feature.imageAlt}
                    width={960}
                    height={834}
                    priority
                    sizes="(max-width: 639px) 92vw, (max-width: 1023px) 520px, 540px"
                    className="h-auto w-full object-cover"
                  />
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* =================================================================
            2. MOBILE-SWIPEABLE QUICK-JUMP & MODULE-SPECIFIC TRUST BAR
            ================================================================= */}
        <div className="border-b border-[#E8E6F3] bg-[#FAF9FF] dark:border-[#1E2440] dark:bg-[#0B0E23]">
          <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6 lg:px-8">
            <nav
              aria-label="Page sections"
              className="no-scrollbar flex w-full snap-x flex-nowrap items-center gap-2 overflow-x-auto pb-0.5 text-xs font-semibold md:w-auto md:flex-wrap md:overflow-visible md:pb-0"
            >
              {[
                { label: "Why it matters", href: "#overview" },
                { label: "Inside SaaS", href: "#module-specs" },
                { label: "Key tools", href: "#capabilities" },
                { label: "Workflow", href: "#workflow" },
                { label: "Who uses it", href: "#roles" },
                { label: "FAQs", href: "#faqs" },
              ].map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  className="snx-tap shrink-0 snap-start whitespace-nowrap rounded-full border border-[#E4E1F3] bg-white px-3.5 py-1.5 text-[#3F3D56] transition-colors hover:border-[#653EE6] hover:text-[#653EE6] dark:border-[#29304D] dark:bg-[#11152D] dark:text-[#CBD5E1] dark:hover:border-[#8B5CF6] dark:hover:text-white"
                >
                  {link.label}
                </a>
              ))}
            </nav>

            <div className="hidden items-center gap-4 text-xs font-semibold text-[#4F4D66] dark:text-[#A5B0C8] lg:flex">
              <span className="inline-flex items-center gap-1.5">
                <Lock className="h-3.5 w-3.5 text-[#653EE6] dark:text-[#A78BFA]" aria-hidden="true" />
                {blueprint.trustPills[0]}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Smartphone className="h-3.5 w-3.5 text-[#653EE6] dark:text-[#A78BFA]" aria-hidden="true" />
                {blueprint.trustPills[1]}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-[#09AD91] dark:text-[#4ADE80]" aria-hidden="true" />
                {blueprint.trustPills[2]}
              </span>
            </div>
          </div>
        </div>

        {/* =================================================================
            3. EDITORIAL PROBLEM VS. SCHOLONIX COMPARISON (100% Unique per module)
            ================================================================= */}
        <section
          id="overview"
          aria-labelledby="overview-heading"
          className="bg-white py-12 dark:bg-[#07091A] sm:py-16 lg:py-20"
        >
          <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-14">
              {/* Left Narrative Story */}
              <ScrollReveal direction="left" className="space-y-5 lg:col-span-6">
                <span className="snx-badge-shimmer inline-flex items-center gap-1.5 rounded-full bg-[#EFEAFE] px-3.5 py-1 text-xs font-bold text-[#653EE6] dark:bg-[#1D183D] dark:text-[#C4B5FD]">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{feature.heroEyebrow}</span>
                </span>

                <h2
                  id="overview-heading"
                  className="text-[clamp(1.75rem,3vw,2.65rem)] font-bold leading-[1.15] tracking-[-0.025em] text-[#271F50] dark:text-[#F8FAFF]"
                >
                  {feature.problemTitle}
                </h2>

                <p className="text-base leading-[1.78] text-[#4F4D66] dark:text-[#CBD5E1] sm:text-[17px]">
                  {feature.problemStory}
                </p>

                <div className="flex flex-wrap gap-2.5 pt-2">
                  <span className="rounded-full bg-[#F4F2FF] px-3.5 py-1.5 text-xs font-bold text-[#5025d1] dark:bg-[#1D183D] dark:text-[#C4B5FD]">
                    {feature.category}
                  </span>
                  <span className="rounded-full bg-[#ECFDF3] px-3.5 py-1.5 text-xs font-bold text-[#0F766E] dark:bg-[#0D2B24] dark:text-[#4ADE80]">
                    {feature.availabilityLabel} in ScholoNix
                  </span>
                </div>
              </ScrollReveal>

              {/* Right Contrast Stack: Module-Specific Old Habit vs. With ScholoNix */}
              <ScrollReveal direction="right" delayMs={80} className="space-y-4 lg:col-span-6">
                <div className="snx-card-interactive rounded-[24px] border border-[#E4E1F3] bg-[#F8F8FC] p-5 dark:border-[#252C49] dark:bg-[#10142A] sm:p-6">
                  <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#64748B] dark:text-[#94A3B8]">
                    {blueprint.oldWayLabel}
                  </p>
                  <p className="mt-2.5 text-sm leading-[1.68] text-[#4F4D66] dark:text-[#A5B0C8]">
                    {blueprint.oldWayStory}
                  </p>
                </div>

                <div className="snx-card-interactive relative overflow-hidden rounded-[26px] border border-[#653EE6]/25 bg-gradient-to-br from-[#2f1c6a] via-[#41249D] to-[#5B33DB] p-5 text-white shadow-[0_24px_56px_rgba(47,28,106,0.22)] sm:p-7">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full"
                    style={{
                      background:
                        "radial-gradient(circle, rgba(255,255,255,0.16) 0%, transparent 70%)",
                    }}
                  />
                  <p className="relative text-xs font-bold uppercase tracking-[0.12em] text-[#DDD6FE]">
                    {blueprint.goodWayLabel}
                  </p>
                  <ul className="relative mt-4 space-y-3">
                    {feature.checklist.map((item) => (
                      <li
                        key={item}
                        className="snx-micro-row flex items-start gap-3 text-sm font-medium text-white"
                      >
                        <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#09AD91] text-white">
                          <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
                        </span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </ScrollReveal>
            </div>
          </div>
        </section>

        {/* =================================================================
            4. REAL SAAS MODULE BLUEPRINT (Unique interactive UI per category!)
            ================================================================= */}
        <section
          id="module-specs"
          aria-labelledby="module-specs-heading"
          className="border-y border-[#ECEAF6] bg-[#FAF9FF] py-12 dark:border-[#1E2440] dark:bg-[#0B0E23] sm:py-16 lg:py-20"
        >
          <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
            <ScrollReveal className="mx-auto mb-9 max-w-2xl text-center">
              <span className="snx-badge-shimmer inline-flex rounded-full bg-[#EFEAFE] px-4 py-1.5 text-xs font-bold text-[#653EE6] dark:bg-[#1D183D] dark:text-[#C4B5FD]">
                {blueprint.moduleEyebrow}
              </span>
              <h2
                id="module-specs-heading"
                className="mt-4 text-[clamp(1.75rem,3vw,2.65rem)] font-bold leading-[1.14] tracking-[-0.025em] text-[#271F50] dark:text-[#F8FAFF]"
              >
                {blueprint.moduleHeading}
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-[#605E77] dark:text-[#A5B0C8] sm:text-base">
                {blueprint.moduleSubtitle}
              </p>
            </ScrollReveal>

            <ScrollReveal direction="scale" delayMs={60}>
              <FeatureBlueprintShowcase blueprint={blueprint} />
            </ScrollReveal>
          </div>
        </section>

        {/* =================================================================
            5. INTERACTIVE CAPABILITIES SPOTLIGHT (Unique snapshots, zero checklist repeat)
            ================================================================= */}
        <section
          id="capabilities"
          aria-labelledby="capabilities-heading"
          className="bg-white py-12 dark:bg-[#07091A] sm:py-16 lg:py-20"
        >
          <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
            <ScrollReveal className="mx-auto mb-9 max-w-2xl text-center">
              <span className="inline-flex rounded-full bg-[#EFEAFE] px-4 py-1.5 text-xs font-bold text-[#653EE6] dark:bg-[#1D183D] dark:text-[#C4B5FD]">
                {blueprint.highlightsEyebrow}
              </span>
              <h2
                id="capabilities-heading"
                className="mt-4 text-[clamp(1.75rem,3vw,2.65rem)] font-bold leading-[1.12] tracking-[-0.025em] text-[#271F50] dark:text-[#F8FAFF]"
              >
                {blueprint.highlightsTitle}
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-[#605E77] dark:text-[#A5B0C8] sm:text-base">
                {blueprint.highlightsSubtitle}
              </p>
            </ScrollReveal>

            <ScrollReveal direction="up" delayMs={60}>
              <FeatureCapabilitiesShowcase
                category={feature.category}
                featureTitle={feature.title}
                availabilityLabel={feature.availabilityLabel}
                capabilities={feature.howItHelps}
                capabilityTags={blueprint.capabilityTags}
                capabilitySnapshots={blueprint.capabilitySnapshots}
              />
            </ScrollReveal>
          </div>
        </section>

        {/* =================================================================
            6. CONNECTED 3-STEP VISUAL JOURNEY (Unique copy per module)
            ================================================================= */}
        <section
          id="workflow"
          aria-labelledby="workflow-heading"
          className="border-y border-[#ECEAF6] bg-[#FAF9FF] py-12 dark:border-[#1E2440] dark:bg-[#0B0E23] sm:py-16 lg:py-20"
        >
          <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
            <ScrollReveal className="flex flex-col items-start justify-between gap-4 md:flex-row md:items-end">
              <div className="max-w-xl">
                <span className="inline-flex rounded-full bg-[#EFEAFE] px-3.5 py-1 text-xs font-bold text-[#653EE6] dark:bg-[#1D183D] dark:text-[#C4B5FD]">
                  {blueprint.workflowEyebrow}
                </span>
                <h2
                  id="workflow-heading"
                  className="mt-3 text-[clamp(1.7rem,2.8vw,2.45rem)] font-bold leading-[1.15] tracking-[-0.025em] text-[#271F50] dark:text-[#F8FAFF]"
                >
                  {blueprint.workflowHeading}
                </h2>
              </div>
              <p className="max-w-sm text-sm leading-relaxed text-[#605E77] dark:text-[#A5B0C8]">
                {blueprint.workflowSubtitle}
              </p>
            </ScrollReveal>

            <ScrollReveal className="relative mt-10">
              {/* Desktop horizontal dashed connector line */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute left-[16%] right-[16%] top-7 hidden border-t-2 border-dashed border-[#C4B5FD] dark:border-[#4C3599] md:block"
              />

              <div className="snx-stagger-grid grid grid-cols-1 gap-5 md:grid-cols-3 md:gap-6">
                {feature.dailySteps.map((row, idx) => (
                  <article
                    key={row.step}
                    className="snx-card-interactive relative flex flex-col rounded-[24px] border border-[#E4E1F3] bg-white p-5 shadow-[0_14px_34px_rgba(39,31,80,0.06)] dark:border-[#29304D] dark:bg-[#11152D] sm:p-6"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="relative z-10 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#653EE6] to-[#4A25CC] text-base font-extrabold tabular-nums text-white shadow-[0_10px_22px_rgba(101,62,230,0.3)] sm:h-14 sm:w-14 sm:text-lg">
                        0{idx + 1}
                      </span>
                      <span className="rounded-full bg-[#F4F2FF] px-3 py-1 text-[11px] font-bold text-[#653EE6] dark:bg-[#1D183D] dark:text-[#C4B5FD]">
                        {row.step}
                      </span>
                    </div>
                    <h3 className="mt-4 text-lg font-bold text-[#271F50] dark:text-[#F8FAFF] sm:mt-5 sm:text-xl">
                      {row.title}
                    </h3>
                    <p className="mt-2 text-sm leading-[1.68] text-[#4F4D66] dark:text-[#CBD5E1]">
                      {row.text}
                    </p>
                  </article>
                ))}
              </div>
            </ScrollReveal>
          </div>
        </section>

        {/* =================================================================
            7. DEEP ROYAL-PURPLE "WHO THIS HELPS" BAND (Zero blur lag!)
            ================================================================= */}
        <section
          id="roles"
          aria-labelledby="roles-heading"
          className="bg-white py-12 dark:bg-[#07091A] sm:py-16 lg:py-20"
        >
          <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
            <ScrollReveal direction="scale">
              <div
                data-spotlight
                className="relative overflow-hidden rounded-[28px] bg-[#2f1c6a] px-5 py-9 text-white shadow-[0_28px_70px_rgba(47,28,106,0.24)] dark:border dark:border-[#4C3599]/60 dark:bg-[#1E1348] sm:rounded-[32px] sm:px-10 sm:py-12 lg:px-14 lg:py-14"
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full"
                  style={{
                    background:
                      "radial-gradient(circle, rgba(103,61,230,0.44) 0%, transparent 70%)",
                  }}
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -bottom-20 -left-16 h-64 w-64 rounded-full"
                  style={{
                    background:
                      "radial-gradient(circle, rgba(56,189,248,0.2) 0%, transparent 70%)",
                  }}
                />

                <div className="relative z-10">
                  <div className="flex flex-col items-start justify-between gap-4 lg:flex-row lg:items-end">
                    <div className="max-w-xl">
                      <span className="inline-flex rounded-full bg-white/12 px-3.5 py-1 text-xs font-semibold text-[#EEE8FF]">
                        {blueprint.rolesEyebrow}
                      </span>
                      <h2
                        id="roles-heading"
                        className="mt-3 text-[clamp(1.65rem,3vw,2.6rem)] font-bold leading-[1.12] tracking-[-0.025em] text-white"
                      >
                        {blueprint.rolesHeading}
                      </h2>
                    </div>
                    <p className="max-w-sm text-sm leading-relaxed text-[#D4CDF0]">
                      {blueprint.rolesSubtitle}
                    </p>
                  </div>

                  <div className="snx-stagger-grid mt-8 grid grid-cols-1 gap-4 md:grid-cols-3 md:gap-5">
                    {feature.whoUsesIt.map((entry, idx) => {
                      const RoleIcon = ROLE_ICON_CYCLE[idx % ROLE_ICON_CYCLE.length] ?? Users;
                      return (
                        <article
                          key={entry.role}
                          className="snx-card-interactive rounded-[22px] border border-white/16 bg-white/8 p-5 transition-colors hover:bg-white/14 sm:p-6"
                        >
                          <span className="flex h-11 w-11 items-center justify-center rounded-[13px] bg-[#673de6] text-white shadow-[0_8px_20px_rgba(103,61,230,0.4)]">
                            <RoleIcon className="h-5 w-5" aria-hidden="true" />
                          </span>
                          <h3 className="mt-4 text-lg font-bold text-white">
                            {entry.role}
                          </h3>
                          <p className="mt-2 text-sm leading-[1.68] text-[#DDD6FE]">
                            {entry.benefit}
                          </p>
                        </article>
                      );
                    })}
                  </div>
                </div>
              </div>
            </ScrollReveal>
          </div>
        </section>

        {/* =================================================================
            8. TWO-COLUMN FAQ + MODULE-SPECIFIC WALKTHROUGH CALLOUT
            ================================================================= */}
        <section
          id="faqs"
          aria-labelledby="feature-faq-heading"
          className="bg-[#FCFCFF] py-12 dark:bg-[#0B0E23] sm:py-16 lg:py-20"
        >
          <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12 lg:gap-10">
              {/* Left Intro + Walkthrough Card */}
              <ScrollReveal direction="left" className="space-y-6 lg:col-span-5">
                <div>
                  <span className="inline-flex rounded-full bg-[#EFEAFE] px-3.5 py-1 text-xs font-bold text-[#653EE6] dark:bg-[#1D183D] dark:text-[#C4B5FD]">
                    Straight answers
                  </span>
                  <h2
                    id="feature-faq-heading"
                    className="mt-3 text-[clamp(1.65rem,2.6vw,2.35rem)] font-bold leading-[1.15] tracking-[-0.025em] text-[#271F50] dark:text-[#F8FAFF]"
                  >
                    Common questions about {feature.title}
                  </h2>
                  <p className="mt-3 text-sm leading-[1.68] text-[#4F4D66] dark:text-[#A5B0C8] sm:text-base">
                    Honest answers on setup, permissions, and how this module connects
                    with the rest of your school.
                  </p>
                </div>

                <div className="snx-card-interactive rounded-[22px] border border-[#DDD6FE] bg-[#F4F2FF] p-5 dark:border-[#3D3170] dark:bg-[#171336] sm:p-6">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#653EE6] text-white">
                    <MessageSquare className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <p className="mt-4 text-base font-bold text-[#271F50] dark:text-[#F8FAFF]">
                    {blueprint.walkthroughTitle}
                  </p>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#4F4D66] dark:text-[#CBD5E1]">
                    {blueprint.walkthroughSubtitle}
                  </p>
                  <Link
                    href="/contact?intent=demo"
                    className="snx-tap mt-4 inline-flex items-center gap-1.5 text-sm font-bold text-[#653EE6] transition-colors hover:text-[#5025d1] dark:text-[#C4B5FD] dark:hover:text-white"
                  >
                    <span>Book a guided walkthrough</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </div>
              </ScrollReveal>

              {/* Right Accordion Stack */}
              <ScrollReveal direction="right" delayMs={60} className="space-y-3.5 lg:col-span-7">
                {feature.faqs.map((faq, idx) => (
                  <details
                    key={faq.question}
                    open={idx === 0}
                    className="snx-card-interactive group overflow-hidden rounded-[20px] border border-[#E4E1F3] bg-white shadow-[0_6px_18px_rgba(39,31,80,0.04)] transition-colors open:border-[#653EE6]/55 dark:border-[#29304D] dark:bg-[#11152D] dark:open:border-[#8B5CF6]"
                  >
                    <summary className="snx-tap flex cursor-pointer list-none items-center justify-between gap-4 p-4 text-left marker:content-none hover:bg-[#FAF8FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#653EE6] dark:hover:bg-[#181D3A] sm:p-6">
                      <span className="text-[15px] font-bold leading-snug text-[#271F50] dark:text-[#F8FAFF] sm:text-[17px]">
                        {faq.question}
                      </span>
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#EFEAFE] text-[#653EE6] transition-transform duration-200 group-open:rotate-180 group-open:bg-[#653EE6] group-open:text-white dark:bg-[#231B4B] dark:text-[#C4B5FD]">
                        <ChevronDown className="h-4 w-4" aria-hidden="true" />
                      </span>
                    </summary>
                    <div className="border-t border-[#EFEAFE] px-4 pt-4 pb-5 dark:border-[#252C49] sm:px-6 sm:pb-6">
                      <p className="text-sm leading-[1.72] text-[#4F4D66] dark:text-[#CBD5E1] sm:text-[15px]">
                        {faq.answer}
                      </p>
                    </div>
                  </details>
                ))}
              </ScrollReveal>
            </div>
          </div>
        </section>

        {/* =================================================================
            9. RELATED FEATURE GUIDES (Rich Illustrated Cards)
            ================================================================= */}
        <section className="border-t border-[#EEF0F7] bg-white py-12 dark:border-[#1E2440] dark:bg-[#07091A] sm:py-16 lg:py-20">
          <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
            <ScrollReveal className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#653EE6] dark:text-[#A78BFA]">
                  Connected modules
                </p>
                <h2 className="mt-1.5 text-[clamp(1.55rem,2.5vw,2.2rem)] font-bold tracking-[-0.02em] text-[#271F50] dark:text-[#F8FAFF]">
                  Explore more ScholoNix tools
                </h2>
              </div>
              <Link
                href="/features"
                className="snx-tap inline-flex items-center gap-1.5 rounded-full border border-[#E4E1F3] bg-[#FAF9FF] px-4 py-2 text-xs font-bold text-[#653EE6] transition-colors hover:border-[#653EE6] hover:bg-[#EFEAFE] dark:border-[#29304D] dark:bg-[#11152D] dark:text-[#C4B5FD] dark:hover:border-[#8B5CF6] dark:hover:bg-[#1D183D] dark:hover:text-white"
              >
                <span>View all features</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </ScrollReveal>

            <ScrollReveal className="mt-8">
              <div className="snx-stagger-grid grid grid-cols-1 gap-6 md:grid-cols-3">
                {related.map((item) => (
                  <Link
                    key={item.slug}
                    href={`/features/${item.slug}` as Route}
                    className="snx-card-interactive group flex flex-col overflow-hidden rounded-[24px] border border-[#E4E1F3] bg-white shadow-[0_10px_28px_rgba(39,31,80,0.05)] hover:border-[#653EE6]/55 hover:shadow-[0_22px_48px_rgba(47,28,106,0.12)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#653EE6] dark:border-[#29304D] dark:bg-[#11152D] dark:hover:border-[#8B5CF6]"
                  >
                    <div className="relative overflow-hidden bg-[#673de6]">
                      <Image
                        src={item.image}
                        alt={item.imageAlt}
                        width={960}
                        height={834}
                        sizes="(max-width: 767px) 92vw, 390px"
                        className="h-auto w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                      <span className="absolute left-3.5 top-3.5 rounded-full bg-[#1F1545]/85 px-2.5 py-0.5 text-[11px] font-bold text-white">
                        {item.category}
                      </span>
                    </div>
                    <div className="flex flex-1 flex-col p-5">
                      <h3 className="text-lg font-bold text-[#271F50] transition-colors group-hover:text-[#653EE6] dark:text-[#F8FAFF] dark:group-hover:text-[#C4B5FD]">
                        {item.title}
                      </h3>
                      <p className="mt-1.5 line-clamp-2 flex-1 text-sm leading-relaxed text-[#4F4D66] dark:text-[#CBD5E1]">
                        {item.shortDesc}
                      </p>
                      <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-[#653EE6] dark:text-[#C4B5FD]">
                        <span>Read guide</span>
                        <ArrowRight
                          className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5"
                          aria-hidden="true"
                        />
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            </ScrollReveal>
          </div>
        </section>

        {/* =================================================================
            10. BOTTOM CONVERSION BAND (Module-specific copy)
            ================================================================= */}
        <section
          data-spotlight
          className="relative overflow-hidden bg-[#2f1c6a] py-14 text-center text-white dark:border-t dark:border-[#3D2C7A] sm:py-16"
        >
          <ScrollReveal className="relative z-10 mx-auto max-w-2xl px-4 sm:px-6 lg:px-8">
            <h2 className="text-[clamp(1.7rem,3vw,2.55rem)] font-bold leading-[1.14] tracking-[-0.025em] text-white">
              {blueprint.ctaHeading}
            </h2>
            <p className="mt-3 text-sm text-[#D4CDF0] sm:text-base">
              {blueprint.ctaSubtext}
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3.5">
              <WebsiteActionLink
                action="register"
                href="/register?step=1"
                fallbackHref="/contact?intent=demo"
                fallbackLabel="Schedule Walkthrough"
                className="snx-btn-shine snx-tap group inline-flex h-[50px] items-center justify-center gap-2 rounded-full bg-[#673de6] px-8 text-sm font-bold text-white shadow-[0_12px_28px_rgba(103,61,230,0.42)] hover:-translate-y-0.5 hover:bg-[#5025d1]"
              >
                <span>Get Started Today</span>
                <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
              </WebsiteActionLink>
              <Link
                href="/contact?intent=demo"
                className="snx-tap inline-flex h-[50px] items-center justify-center rounded-full border border-white/25 bg-white/10 px-7 text-sm font-semibold text-white transition-colors hover:bg-white/18"
              >
                Talk to Our Team
              </Link>
            </div>
          </ScrollReveal>
        </section>
      </main>

      <MarketingFooter />
    </div>
  );
}
