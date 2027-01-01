"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Route } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  ChevronDown,
  Cloud,
  Crown,
  GraduationCap,
  Headphones,
  HelpCircle,
  Minus,
  ShieldCheck,
  Sparkles,
  Sprout,
  Star,
  Zap,
} from "lucide-react";
import type {
  PlatformCampaignRecord,
  PlatformPlanRecord,
  PlatformPlanSettingsRecord,
} from "@/modules/platform/types";
import { useWebsiteConfig } from "@/components/marketing/website-config-provider";
import { MarketingHeader } from "./marketing-header";
import { MarketingFooter } from "./marketing-footer";
import { MarketingPageHero } from "./marketing-page-hero";
import { ScrollReveal } from "./scroll-reveal";
import { FinalCtaSection } from "./sections/final-cta-section";
import { WebsiteActionLink } from "./website-action-link";

interface DisplayPlanTier {
  id: string;
  baseTier: "ESSENTIAL" | "PROFESSIONAL" | "ENTERPRISE" | "CUSTOM";
  name: string;
  tagline: string;
  monthlyPrice: number;
  yearlyPrice: number;
  yearlyTotalPrice: number;
  isCustomPricing: boolean;
  customPriceLabel: string | null;
  popular: boolean;
  badgeText: string | null;
  maxStudents: number;
  maxStaff: number;
  maxBranches: number;
  maxStorageMb: number;
  features: string[];
  moduleEntitlements?: Record<string, boolean>;
}

const HIDDEN_PLAN_CODES = new Set(["test-1-inr"]);

function isPublicMarketingPlan(plan: PlatformPlanRecord): boolean {
  if (!plan.isActive || !plan.showOnWebsite) return false;
  if (HIDDEN_PLAN_CODES.has(plan.code.toLowerCase())) return false;
  if (/^test\s*₹?\s*1\s*plan$/i.test(plan.name.trim())) return false;
  return true;
}

const FALLBACK_TIERS: DisplayPlanTier[] = [
  {
    id: "essential",
    baseTier: "ESSENTIAL",
    name: "Essential",
    tagline: "Ideal for growing schools getting digitized with core operations.",
    monthlyPrice: 1999,
    yearlyPrice: 1599,
    yearlyTotalPrice: 19188,
    isCustomPricing: false,
    customPriceLabel: null,
    popular: false,
    badgeText: null,
    maxStudents: 500,
    maxStaff: 50,
    maxBranches: 1,
    maxStorageMb: 2048,
    features: [
      "Up to 500 Students & 50 Staff",
      "School Admin & Teacher Portal",
      "Admissions, Attendance & Fee Ledgers",
      "Reports & CSV Exports",
      "Email Support",
    ],
  },
  {
    id: "professional",
    baseTier: "PROFESSIONAL",
    name: "Professional",
    tagline: "Perfect for modern schools needing Parent & Student Portals + Exams.",
    monthlyPrice: 3999,
    yearlyPrice: 3199,
    yearlyTotalPrice: 38388,
    isCustomPricing: false,
    customPriceLabel: null,
    popular: true,
    badgeText: "Most Popular",
    maxStudents: 2500,
    maxStaff: 250,
    maxBranches: 3,
    maxStorageMb: 10240,
    features: [
      "Up to 2,500 Students & 3 Branches",
      "All 4 Portals (Admin, Teacher, Parent, Student)",
      "Examinations, Grading & 12 Report Themes",
      "Broadcast Notices & Calling",
      "Priority Support",
    ],
  },
  {
    id: "enterprise",
    baseTier: "ENTERPRISE",
    name: "Enterprise",
    tagline: "Best for large schools or multi-branch educational trusts.",
    monthlyPrice: 7999,
    yearlyPrice: 6399,
    yearlyTotalPrice: 76788,
    isCustomPricing: false,
    customPriceLabel: null,
    popular: false,
    badgeText: null,
    maxStudents: 25000,
    maxStaff: 2500,
    maxBranches: 25,
    maxStorageMb: 102400,
    features: [
      "Up to 25,000 Students & Multi-Branch",
      "All Professional Features Included",
      "Driver Route App & Transport Tracking",
      "REST API & Custom Integrations",
      "Dedicated Account Manager",
    ],
  },
  {
    id: "custom",
    baseTier: "CUSTOM",
    name: "Custom",
    tagline: "Tailored contracts, module overrides, and custom SLA per institution.",
    monthlyPrice: 0,
    yearlyPrice: 0,
    yearlyTotalPrice: 0,
    isCustomPricing: true,
    customPriceLabel: "Contact Us",
    popular: false,
    badgeText: null,
    maxStudents: 999999,
    maxStaff: 99999,
    maxBranches: 100,
    maxStorageMb: 512000,
    features: [
      "Custom Student & Staff Quotas",
      "Feature Engine Module Overrides",
      "All 4 Tenant Portals Included",
      "Dedicated Isolation & Onboarding",
      "24/7 Solutions Architect",
    ],
  },
];

const TRUST_CARDS = [
  {
    icon: Zap,
    title: "Quick Setup",
    desc: "Configure classes, staff, and fees fast with guided onboarding.",
  },
  {
    icon: Cloud,
    title: "Cloud-Based Access",
    desc: "Use web portals, Campus App, and Driver App from any device.",
  },
  {
    icon: ShieldCheck,
    title: "Tenant-Isolated Security",
    desc: "Strict PostgreSQL RLS, private R2 storage, and exact fee math.",
  },
  {
    icon: Headphones,
    title: "Dedicated Onboarding",
    desc: "CSV imports, role training, and responsive school support.",
  },
];

function formatLimit(n: number): string {
  if (n >= 900_000) return "Custom";
  return n.toLocaleString("en-IN");
}

function formatStorage(mb: number): string {
  if (mb >= 1024) {
    const gb = Math.round((mb / 1024) * 10) / 10;
    return `${gb} GB`;
  }
  return `${mb} MB`;
}

function tierIcon(baseTier: DisplayPlanTier["baseTier"]) {
  if (baseTier === "ESSENTIAL") return Sprout;
  if (baseTier === "ENTERPRISE") return Crown;
  if (baseTier === "CUSTOM") return Sparkles;
  return GraduationCap;
}

function mapDbPlanToTier(plan: PlatformPlanRecord): DisplayPlanTier {
  const monthlyPrice = Math.round(plan.monthlyPaise / 100);
  const yearlyTotalPrice = Math.round(plan.yearlyPaise / 100);
  const yearlyPrice = Math.round(plan.yearlyPaise / 1200);
  return {
    id: plan.code,
    baseTier: plan.basePlanTier,
    name: plan.name,
    tagline: plan.tagline,
    monthlyPrice,
    yearlyPrice,
    yearlyTotalPrice,
    isCustomPricing: plan.isCustomPricing,
    customPriceLabel: plan.customPriceLabel,
    popular: plan.isMostPopular,
    badgeText: plan.badgeText,
    maxStudents: plan.maxStudents,
    maxStaff: plan.maxStaff,
    maxBranches: plan.maxBranches,
    maxStorageMb: plan.maxStorageMb,
    features: plan.features,
    moduleEntitlements: plan.moduleEntitlements as Record<string, boolean> | undefined,
  };
}

interface PricingPageProps {
  initialPlans?: PlatformPlanRecord[];
  initialSettings?: PlatformPlanSettingsRecord;
  initialCampaigns?: PlatformCampaignRecord[];
}

export function PricingPage({
  initialPlans,
  initialSettings,
  initialCampaigns,
}: PricingPageProps = {}) {
  const { showRegisterOnWebsite } = useWebsiteConfig();
  const [billingCycle, setBillingCycle] = useState<"monthly" | "yearly">("monthly");
  const [livePlans, setLivePlans] = useState<PlatformPlanRecord[] | undefined>(initialPlans);
  const [planSettings, setPlanSettings] = useState<PlatformPlanSettingsRecord | undefined>(
    initialSettings,
  );
  const [liveCampaigns, setLiveCampaigns] = useState<PlatformCampaignRecord[]>(
    initialCampaigns ?? [],
  );
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const [activeCardIdx, setActiveCardIdx] = useState(0);
  const trackRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/public/plans", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!active || !json?.success) return;
        if (Array.isArray(json.plans) && json.plans.length > 0) {
          setLivePlans(json.plans);
        }
        if (json.settings) {
          setPlanSettings(json.settings);
        }
        if (Array.isArray(json.activeCampaigns)) {
          setLiveCampaigns(json.activeCampaigns);
        }
      })
      .catch(() => {
        // Keep SSR-delivered plans silently
      });
    return () => {
      active = false;
    };
  }, []);

  const displayedTiers = useMemo<DisplayPlanTier[]>(() => {
    if (livePlans && livePlans.length > 0) {
      const publicOnly = livePlans
        .filter(isPublicMarketingPlan)
        .sort((a, b) => a.sortOrder - b.sortOrder);
      if (publicOnly.length > 0) {
        return publicOnly.map(mapDbPlanToTier);
      }
    }
    return FALLBACK_TIERS;
  }, [livePlans]);

  const currencySymbol = planSettings?.currencySymbol || "₹";
  const yearlySavePercent = planSettings?.yearlyDiscountPercent ?? 20;
  const gstTaxPercent = planSettings?.gstTaxPercent ?? 18;
  const defaultTrialDays = planSettings?.defaultTrialDays ?? 14;
  const allowTrialWithoutCard = planSettings?.allowTrialWithoutCard ?? true;
  const showPricing = planSettings?.showPricingOnWebsite ?? true;

  const pricingFaqs = useMemo(
    () => [
      {
        question: "Can I switch plans or billing cycles later?",
        answer:
          "Yes. Schools can upgrade, adjust quotas, or move between monthly and annual billing at any time as enrollment grows.",
      },
      {
        question: "Is there a free trial before committing?",
        answer:
          defaultTrialDays > 0
            ? `Yes. Eligible schools can start with a ${defaultTrialDays}-day free trial${allowTrialWithoutCard ? " with no credit card required" : ""} to test core portals with their team.`
            : "Reach out to our onboarding team to arrange a guided sandbox walkthrough tailored to your school.",
      },
      {
        question: "Which payment options are supported?",
        answer:
          "Institutions can settle subscriptions via supported UPI, cards, net banking, or direct bank transfer invoicing with GST-ready receipts.",
      },
      {
        question: "Do multi-branch school trusts get custom pricing?",
        answer:
          "Yes. School groups and trusts operating multiple campuses can request consolidated custom quotes with tailored module entitlements and quotas.",
      },
      {
        question: "Are there hidden setup or onboarding charges?",
        answer:
          "No hidden setup fees. Core CSV bulk import, guided configuration checklists, and onboarding documentation are included with every plan.",
      },
    ],
    [allowTrialWithoutCard, defaultTrialDays],
  );

  const comparisonRows = useMemo(() => {
    const hasEntitlements = displayedTiers.some((t) => Boolean(t.moduleEntitlements));
    const quotaRows: Array<{ label: string; values: Array<string | boolean> }> = [
      {
        label: "Max Students",
        values: displayedTiers.map((t) => (t.isCustomPricing ? "Custom" : formatLimit(t.maxStudents))),
      },
      {
        label: "Max Staff Accounts",
        values: displayedTiers.map((t) => (t.isCustomPricing ? "Custom" : formatLimit(t.maxStaff))),
      },
      {
        label: "Branches Supported",
        values: displayedTiers.map((t) => (t.isCustomPricing ? "Custom" : formatLimit(t.maxBranches))),
      },
      {
        label: "Private Cloud Storage",
        values: displayedTiers.map((t) => (t.isCustomPricing ? "Custom" : formatStorage(t.maxStorageMb))),
      },
    ];

    const featureRows: Array<{ label: string; values: Array<string | boolean> }> = hasEntitlements
      ? [
          {
            label: "Admissions & Fee Ledgers",
            values: displayedTiers.map((t) => Boolean(t.moduleEntitlements?.admissions ?? true)),
          },
          {
            label: "Attendance & Academics",
            values: displayedTiers.map((t) => Boolean(t.moduleEntitlements?.attendance ?? true)),
          },
          {
            label: "Exams & 12 Report Themes",
            values: displayedTiers.map((t) =>
              t.baseTier === "ESSENTIAL"
                ? Boolean(t.moduleEntitlements?.examsResults)
                : Boolean(t.moduleEntitlements?.examsResults ?? true),
            ),
          },
          {
            label: "Parent & Student Portals",
            values: displayedTiers.map((t) =>
              t.baseTier === "ESSENTIAL"
                ? Boolean(t.moduleEntitlements?.portalParent)
                : Boolean(t.moduleEntitlements?.portalParent ?? true),
            ),
          },
          {
            label: "Multi-Branch Management",
            values: displayedTiers.map((t) =>
              t.baseTier === "ENTERPRISE" || t.baseTier === "CUSTOM"
                ? Boolean(t.moduleEntitlements?.multiBranch ?? true)
                : Boolean(t.moduleEntitlements?.multiBranch),
            ),
          },
          {
            label: "REST API & Integrations",
            values: displayedTiers.map((t) =>
              t.baseTier === "ENTERPRISE" || t.baseTier === "CUSTOM"
                ? Boolean(t.moduleEntitlements?.apiAccess ?? true)
                : Boolean(t.moduleEntitlements?.apiAccess),
            ),
          },
        ]
      : [
          { label: "Admissions & Fee Ledgers", values: displayedTiers.map(() => true) },
          { label: "Attendance & Academics", values: displayedTiers.map(() => true) },
          {
            label: "Exams & 12 Report Themes",
            values: displayedTiers.map((t) => t.baseTier !== "ESSENTIAL"),
          },
          {
            label: "Parent & Student Portals",
            values: displayedTiers.map((t) => t.baseTier !== "ESSENTIAL"),
          },
          {
            label: "Multi-Branch Management",
            values: displayedTiers.map((t) => t.baseTier === "ENTERPRISE" || t.baseTier === "CUSTOM"),
          },
          {
            label: "REST API & Integrations",
            values: displayedTiers.map((t) => t.baseTier === "ENTERPRISE" || t.baseTier === "CUSTOM"),
          },
        ];

    return [...quotaRows, ...featureRows];
  }, [displayedTiers]);

  const handleTrackScroll = useCallback(() => {
    const el = trackRef.current;
    if (!el || displayedTiers.length <= 1) return;
    const first = el.querySelector<HTMLElement>("[data-pricing-page-card]");
    const step = first ? first.offsetWidth + 16 : el.clientWidth;
    if (step <= 0) return;
    const next = Math.max(
      0,
      Math.min(displayedTiers.length - 1, Math.round(el.scrollLeft / step)),
    );
    if (next !== activeCardIdx) {
      setActiveCardIdx(next);
    }
  }, [activeCardIdx, displayedTiers.length]);

  const scrollToCard = useCallback((idx: number) => {
    const el = trackRef.current;
    if (!el) return;
    const cards = el.querySelectorAll<HTMLElement>("[data-pricing-page-card]");
    const target = cards[idx];
    if (!target) return;
    setActiveCardIdx(idx);
    if (typeof el.scrollTo === "function") {
      el.scrollTo({ left: target.offsetLeft - el.offsetLeft, behavior: "smooth" });
    } else {
      el.scrollLeft = target.offsetLeft - el.offsetLeft;
    }
  }, []);

  return (
    <div className="relative min-h-screen overflow-x-clip bg-white text-[#2f1c6a] transition-colors duration-200 dark:bg-[#07091A] dark:text-[#F8FAFF]">
      <MarketingHeader activePath="/pricing" />

      <main id="main-content">
        {/* =====================================================================
            1. HOMEPAGE-MATCHED DARK ROYAL HERO + BILLING TOGGLE
            ===================================================================== */}
        <MarketingPageHero
          badge="Transparent Pricing"
          title="Simple Pricing."
          highlight="Built to Scale."
          description="Pick the right plan for your campus size and enabled modules. Clear quotas, zero hidden charges, and live upgrades as your school grows."
          align="center"
          compact
        >
          <div className="flex flex-col items-center gap-5">
            {/* Monthly / Yearly Toggle */}
            <div
              role="group"
              aria-label="Billing cycle"
              className="inline-flex items-center rounded-full border border-white/20 bg-white/10 p-1 backdrop-blur-md"
            >
              <button
                type="button"
                aria-pressed={billingCycle === "monthly"}
                onClick={() => setBillingCycle("monthly")}
                className={`snx-tap rounded-full px-5 py-2 text-xs font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C4B5FD] sm:text-sm ${
                  billingCycle === "monthly"
                    ? "bg-white text-[#24184d] shadow-sm"
                    : "text-[#E2E8F0] hover:text-white"
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                aria-pressed={billingCycle === "yearly"}
                onClick={() => setBillingCycle("yearly")}
                className={`snx-tap inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-xs font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C4B5FD] sm:text-sm ${
                  billingCycle === "yearly"
                    ? "bg-white text-[#24184d] shadow-sm"
                    : "text-[#E2E8F0] hover:text-white"
                }`}
              >
                <span>Yearly</span>
                {yearlySavePercent > 0 && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                      billingCycle === "yearly"
                        ? "bg-[#DCFCE7] text-[#15803D]"
                        : "bg-[#673de6] text-white"
                    }`}
                  >
                    Save {yearlySavePercent}%
                  </span>
                )}
              </button>
            </div>

            {/* Trust Checkpoints */}
            <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-medium text-[#DDD6FE] sm:text-sm">
              <span className="inline-flex items-center gap-1.5">
                <Check className="h-4 w-4 text-[#4ADE80]" strokeWidth={2.75} aria-hidden="true" />
                {defaultTrialDays > 0 ? `${defaultTrialDays}-day free trial` : "Guided onboarding"}
              </span>
              {allowTrialWithoutCard && (
                <span className="inline-flex items-center gap-1.5">
                  <Check className="h-4 w-4 text-[#4ADE80]" strokeWidth={2.75} aria-hidden="true" />
                  No credit card required
                </span>
              )}
              <span className="inline-flex items-center gap-1.5">
                <Check className="h-4 w-4 text-[#4ADE80]" strokeWidth={2.75} aria-hidden="true" />
                Cancel or switch anytime
              </span>
            </div>
          </div>
        </MarketingPageHero>

        {/* =====================================================================
            2. LIVE CAMPAIGNS & PLAN CARDS (Soft Lavender Band)
            ===================================================================== */}
        <section
          id="plans"
          aria-labelledby="plans-heading"
          className="bg-[#f4f5ff] py-14 dark:bg-[#0B0E23] sm:py-20"
        >
          <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
            <h2 id="plans-heading" className="sr-only">
              Subscription plans
            </h2>

            {/* Active Company Admin Promotional Banners */}
            {liveCampaigns.length > 0 && (
              <div className="mb-8 space-y-3">
                {liveCampaigns.slice(0, 2).map((campaign) => {
                  const planParam = campaign.applicablePlanCodes[0]
                    ? `&plan=${encodeURIComponent(campaign.applicablePlanCodes[0])}`
                    : "";
                  const couponParam = campaign.promoCode
                    ? `&coupon=${encodeURIComponent(campaign.promoCode)}`
                    : "";
                  return (
                    <div
                      key={campaign.id}
                      className="flex flex-col justify-between gap-4 rounded-[20px] border border-[#DDD6FE] bg-white px-5 py-4 shadow-sm dark:border-[#3D3170] dark:bg-[#11152D] sm:flex-row sm:items-center"
                    >
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#673de6] px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-white">
                          <Sparkles className="h-3 w-3" aria-hidden="true" />
                          {campaign.name}
                        </span>
                        <p className="text-sm font-bold text-[#24184d] dark:text-[#F8FAFF]">
                          {campaign.offerHeadline}
                        </p>
                        {campaign.promoCode && (
                          <span className="rounded-lg border border-[#DDD6FE] bg-[#EFEAFE] px-2.5 py-0.5 font-mono text-xs font-bold text-[#5025d1] dark:border-[#3D3170] dark:bg-[#1D183D] dark:text-[#C4B5FD]">
                            Code: {campaign.promoCode}
                          </span>
                        )}
                      </div>
                      <WebsiteActionLink
                        action="register"
                        href={`/register?step=1${planParam}${couponParam}`}
                        fallbackHref="/contact?intent=demo"
                        fallbackLabel="Claim with Demo"
                        className="snx-btn-shine inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-full bg-[#673de6] px-5 text-xs font-bold text-white hover:bg-[#5025d1]"
                      >
                        <span>Claim Offer</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </WebsiteActionLink>
                    </div>
                  );
                })}
              </div>
            )}

            {!showPricing ? (
              <div className="rounded-[28px] border border-[#e2e0ef] bg-white p-10 text-center shadow-sm dark:border-[#29304D] dark:bg-[#11152D]">
                <h3 className="text-2xl font-bold text-[#24184d] dark:text-[#F8FAFF]">
                  Custom Institutional Pricing
                </h3>
                <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-[#475569] dark:text-[#A5B0C8]">
                  Public pricing cards are currently paused by the Company Administrator.
                  Request a tailored proposal for your campus size and modules.
                </p>
                <div className="mt-6 flex flex-wrap justify-center gap-3">
                  <Link
                    href="/contact?intent=demo"
                    className="snx-btn-shine inline-flex h-11 items-center rounded-full bg-[#673de6] px-7 text-sm font-bold text-white hover:bg-[#5025d1]"
                  >
                    Request Custom Quote
                  </Link>
                </div>
              </div>
            ) : (
              <>
                <div
                  ref={trackRef}
                  onScroll={handleTrackScroll}
                  data-pricing-page-track="true"
                  className={`no-scrollbar -mx-4 flex snap-x snap-mandatory items-stretch gap-4 overflow-x-auto overscroll-x-contain px-4 pb-3 pt-4 md:mx-0 md:grid md:gap-5 md:overflow-visible md:px-0 md:pb-0 md:pt-2 ${
                    displayedTiers.length >= 4
                      ? "md:grid-cols-2 xl:grid-cols-4"
                      : "md:grid-cols-3"
                  }`}
                >
                  {displayedTiers.map((tier) => {
                    const Icon = tierIcon(tier.baseTier);
                    const price =
                      billingCycle === "monthly" ? tier.monthlyPrice : tier.yearlyPrice;
                    const annualTotal = tier.yearlyTotalPrice || price * 12;
                    const matchingCampaign = !tier.isCustomPricing
                      ? liveCampaigns.find(
                          (c) =>
                            Boolean(c.promoCode) &&
                            (c.applicablePlanCodes.length === 0 ||
                              c.applicablePlanCodes.some(
                                (p) => p.toLowerCase() === tier.id.toLowerCase(),
                              )),
                        )
                      : undefined;
                    const couponQuery = matchingCampaign?.promoCode
                      ? `&coupon=${encodeURIComponent(matchingCampaign.promoCode)}`
                      : "";
                    const ctaHref = (
                      tier.isCustomPricing || !showRegisterOnWebsite
                        ? "/contact?intent=demo"
                        : `/register?step=1&plan=${encodeURIComponent(tier.id)}&billing=${billingCycle}${couponQuery}`
                    ) as Route;

                    return (
                      <article
                        key={tier.id}
                        data-pricing-page-card="true"
                        className={`relative flex w-[84vw] max-w-[330px] shrink-0 snap-center flex-col justify-between rounded-[24px] p-6 transition-all duration-200 hover:-translate-y-1 md:w-auto md:max-w-none md:shrink ${
                          tier.popular
                            ? "border-2 border-[#673de6] bg-white shadow-[0_24px_60px_rgba(103,61,230,0.18)] dark:border-[#8B5CF6] dark:bg-[#151933]"
                            : "border border-[#e2e0ef] bg-white shadow-[0_8px_24px_rgba(47,28,106,0.05)] hover:border-[#673de6]/50 dark:border-[#29304D] dark:bg-[#11152D] dark:hover:border-[#8B5CF6]/70"
                        }`}
                      >
                        {tier.popular && (
                          <div className="absolute -top-3.5 left-1/2 -translate-x-1/2">
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#673de6] px-3.5 py-1 text-[11px] font-bold uppercase tracking-wider text-white shadow-md">
                              <Star className="h-3 w-3 fill-amber-300 text-amber-300" aria-hidden="true" />
                              <span>{tier.badgeText || "Most Popular"}</span>
                            </span>
                          </div>
                        )}

                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`flex h-11 w-11 items-center justify-center rounded-[14px] ${
                                tier.popular
                                  ? "bg-[#673de6] text-white"
                                  : "bg-[#eaeaff] text-[#5025d1] dark:bg-[#1D183D] dark:text-[#C4B5FD]"
                              }`}
                            >
                              <Icon className="h-5 w-5" aria-hidden="true" />
                            </span>
                            {!tier.popular && tier.badgeText && (
                              <span className="rounded-full bg-[#EFEAFE] px-2.5 py-0.5 text-[10px] font-bold text-[#653EE6] dark:bg-[#1D183D] dark:text-[#C4B5FD]">
                                {tier.badgeText}
                              </span>
                            )}
                          </div>

                          <h3 className="mt-4 text-xl font-bold text-[#24184d] dark:text-[#F8FAFF]">
                            {tier.name}
                          </h3>
                          <p className="mt-1.5 min-h-[40px] text-xs leading-relaxed text-[#475569] dark:text-[#A5B0C8]">
                            {tier.tagline}
                          </p>

                          <div
                            key={billingCycle}
                            className="snx-panel-swap mt-5 border-y border-[#EEF0F7] py-4 dark:border-[#222845]"
                          >
                            {tier.isCustomPricing ? (
                              <div className="text-3xl font-extrabold tracking-tight text-[#24184d] dark:text-[#F8FAFF]">
                                {tier.customPriceLabel || "Contact Us"}
                              </div>
                            ) : (
                              <>
                                <div className="flex items-baseline gap-1">
                                  <span className="text-3xl font-extrabold tracking-tight tabular-nums text-[#24184d] dark:text-[#F8FAFF] sm:text-[34px]">
                                    {currencySymbol}
                                    {price.toLocaleString("en-IN")}
                                  </span>
                                  <span className="text-xs font-semibold text-[#64748B] dark:text-[#94A3B8]">
                                    /month
                                  </span>
                                </div>
                                {billingCycle === "yearly" ? (
                                  <p className="mt-1 text-[11px] font-bold text-[#15803D] dark:text-[#4ADE80]">
                                    Billed annually ({currencySymbol}
                                    {annualTotal.toLocaleString("en-IN")}/yr)
                                  </p>
                                ) : (
                                  <p className="mt-1 text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                                    Billed monthly · switch anytime
                                  </p>
                                )}
                              </>
                            )}
                          </div>

                          {!tier.isCustomPricing && (
                            <div className="mt-4 flex flex-wrap gap-1.5 text-[11px] font-semibold text-[#475569] dark:text-[#CBD5E1]">
                              <span className="rounded-md bg-[#F4F5FF] px-2 py-1 dark:bg-[#0B0E23]">
                                {formatLimit(tier.maxStudents)} students
                              </span>
                              <span className="rounded-md bg-[#F4F5FF] px-2 py-1 dark:bg-[#0B0E23]">
                                {formatLimit(tier.maxBranches)} {tier.maxBranches === 1 ? "branch" : "branches"}
                              </span>
                            </div>
                          )}

                          <ul className="mt-5 space-y-2.5">
                            {tier.features.map((feat) => (
                              <li
                                key={feat}
                                className="flex items-start gap-2.5 text-xs font-medium text-[#334155] dark:text-[#CBD5E1]"
                              >
                                <Check
                                  className="mt-0.5 h-4 w-4 shrink-0 text-[#673de6] dark:text-[#A78BFA]"
                                  strokeWidth={2.5}
                                  aria-hidden="true"
                                />
                                <span>{feat}</span>
                              </li>
                            ))}
                          </ul>
                        </div>

                        <div className="mt-6">
                          <Link
                            href={ctaHref}
                            className={`group flex h-11 w-full items-center justify-center gap-1.5 rounded-[12px] text-sm font-bold transition-all ${
                              tier.popular
                                ? "snx-btn-shine bg-[#673de6] text-white shadow-[0_10px_24px_rgba(103,61,230,0.3)] hover:bg-[#5025d1]"
                                : "snx-tap border border-[#DDD6FE] bg-white text-[#24184d] hover:border-[#673de6] hover:bg-[#EFEAFE] dark:border-[#3D3170] dark:bg-[#0B0E23] dark:text-[#F8FAFF] dark:hover:border-[#8B5CF6] dark:hover:bg-[#1D183D]"
                            }`}
                          >
                            <span>
                              {tier.isCustomPricing
                                ? "Contact Sales"
                                : showRegisterOnWebsite
                                  ? "Start Free Trial"
                                  : "Book a Demo"}
                            </span>
                            <ArrowRight
                              className="h-4 w-4 transition-transform group-hover:translate-x-0.5"
                              aria-hidden="true"
                            />
                          </Link>
                        </div>
                      </article>
                    );
                  })}
                </div>

                {/* Mobile Swipe Dots */}
                {displayedTiers.length > 1 && (
                  <div
                    className="mt-3 flex items-center justify-center gap-1.5 md:hidden"
                    aria-label="Pricing plans"
                  >
                    {displayedTiers.map((tier, idx) => (
                      <button
                        key={tier.id}
                        type="button"
                        onClick={() => scrollToCard(idx)}
                        aria-label={`View ${tier.name} plan`}
                        aria-current={activeCardIdx === idx ? "true" : undefined}
                        className={`h-2 rounded-full transition-all ${
                          activeCardIdx === idx
                            ? "w-6 bg-[#673de6] dark:bg-[#A78BFA]"
                            : "w-2 bg-[#CBD5E1] dark:bg-[#334155]"
                        }`}
                      />
                    ))}
                  </div>
                )}

                {gstTaxPercent > 0 && (
                  <p className="mt-6 text-center text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
                    All prices are listed in {planSettings?.currencyCode || "INR"} and exclude{" "}
                    {gstTaxPercent}% GST where applicable.
                  </p>
                )}
              </>
            )}
          </div>
        </section>

        {/* =====================================================================
            3. DYNAMIC FEATURE COMPARISON MATRIX (White Band)
            ===================================================================== */}
        {showPricing && (
          <section
            aria-labelledby="compare-heading"
            className="bg-white py-16 dark:bg-[#07091A] sm:py-20"
          >
            <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
              <ScrollReveal direction="depth">
                <div className="mx-auto max-w-2xl text-center">
                  <span className="inline-flex rounded-full bg-[#EFEAFE] px-3.5 py-1.5 text-xs font-bold uppercase tracking-[0.09em] text-[#653EE6] dark:bg-[#1D183D] dark:text-[#C4B5FD]">
                    Plan Breakdown
                  </span>
                  <h2
                    id="compare-heading"
                    className="mt-4 text-[clamp(1.9rem,3.4vw,2.75rem)] font-bold tracking-[-0.025em] text-[#24184d] dark:text-[#F8FAFF]"
                  >
                    Compare Plans Side by Side
                  </h2>
                  <p className="mt-2.5 text-sm leading-relaxed text-[#475569] dark:text-[#A5B0C8] sm:text-base">
                    Review student quotas, storage, and enabled modules across every active tier.
                  </p>
                </div>
              </ScrollReveal>

              <div className="mt-10 overflow-hidden rounded-[24px] border border-[#e2e0ef] bg-white shadow-sm dark:border-[#29304D] dark:bg-[#11152D]">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[680px] border-collapse text-left text-sm">
                    <thead className="border-b border-[#e2e0ef] bg-[#f8f9ff] dark:border-[#29304D] dark:bg-[#151933]">
                      <tr>
                        <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-[#475569] dark:text-[#A5B0C8]">
                          Capability / Quota
                        </th>
                        {displayedTiers.map((tier) => (
                          <th
                            key={tier.id}
                            className={`px-4 py-4 text-center text-sm font-bold ${
                              tier.popular
                                ? "bg-[#EFEAFE]/70 text-[#5025d1] dark:bg-[#231B4B] dark:text-[#C4B5FD]"
                                : "text-[#24184d] dark:text-[#F8FAFF]"
                            }`}
                          >
                            {tier.name}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EEF0F7] dark:divide-[#222845]">
                      {comparisonRows.map((row) => (
                        <tr
                          key={row.label}
                          className="transition-colors hover:bg-[#FAF9FF] dark:hover:bg-[#181D3A]"
                        >
                          <td className="px-6 py-4 font-semibold text-[#24184d] dark:text-[#E2E8F0]">
                            {row.label}
                          </td>
                          {row.values.map((val, idx) => {
                            const tier = displayedTiers[idx]!;
                            return (
                              <td
                                key={`${row.label}-${tier.id}`}
                                className={`px-4 py-4 text-center ${
                                  tier.popular
                                    ? "bg-[#EFEAFE]/35 dark:bg-[#231B4B]/40"
                                    : ""
                                }`}
                              >
                                {typeof val === "boolean" ? (
                                  val ? (
                                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#DCFCE7] text-[#15803D] dark:bg-[#0F2C24] dark:text-[#4ADE80]">
                                      <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden="true" />
                                      <span className="sr-only">Included</span>
                                    </span>
                                  ) : (
                                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#F1F5F9] text-[#94A3B8] dark:bg-[#1B1F40] dark:text-[#64748B]">
                                      <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                                      <span className="sr-only">Not included</span>
                                    </span>
                                  )
                                ) : (
                                  <span className="font-bold tabular-nums text-[#24184d] dark:text-[#F8FAFF]">
                                    {val}
                                  </span>
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* =====================================================================
            4. TRUST CARDS + PRICING FAQS (Soft Lavender Band)
            ===================================================================== */}
        <section className="bg-[#f4f5ff] py-16 dark:bg-[#0B0E23] sm:py-20">
          <div className="mx-auto max-w-[1280px] space-y-16 px-4 sm:px-6 lg:px-8">
            {/* 4 Trust Badges */}
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {TRUST_CARDS.map((card) => {
                const Icon = card.icon;
                return (
                  <div
                    key={card.title}
                    className="snx-card-interactive flex items-start gap-4 rounded-[20px] border border-[#e2e0ef] bg-white p-5 shadow-sm dark:border-[#29304D] dark:bg-[#11152D]"
                  >
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-[#eaeaff] text-[#5025d1] dark:bg-[#1D183D] dark:text-[#C4B5FD]">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div>
                      <h3 className="text-sm font-bold text-[#24184d] dark:text-[#F8FAFF]">
                        {card.title}
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-[#475569] dark:text-[#A5B0C8]">
                        {card.desc}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Pricing FAQ Accordion */}
            <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-start">
              <div className="space-y-4 lg:col-span-4">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#eaeaff] px-3.5 py-1.5 text-xs font-bold text-[#5025d1] dark:bg-[#1D183D] dark:text-[#C4B5FD]">
                  <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Pricing FAQs</span>
                </span>
                <h2 className="text-[clamp(1.8rem,3vw,2.4rem)] font-bold leading-tight tracking-[-0.025em] text-[#24184d] dark:text-[#F8FAFF]">
                  Common Questions About Plans
                </h2>
                <p className="text-sm leading-relaxed text-[#475569] dark:text-[#A5B0C8]">
                  Need more details? Browse our full FAQ library or talk with our team.
                </p>
                <Link
                  href="/faqs"
                  className="inline-flex items-center gap-1.5 text-sm font-bold text-[#673de6] hover:underline dark:text-[#A78BFA]"
                >
                  <span>View all FAQs</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>

              <div className="space-y-3 lg:col-span-8">
                {pricingFaqs.map((faq, idx) => {
                  const isOpen = openFaqIndex === idx;
                  return (
                    <article
                      key={faq.question}
                      className="overflow-hidden rounded-[20px] border border-[#e2e0ef] bg-white dark:border-[#29304D] dark:bg-[#11152D]"
                    >
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                        className="flex w-full items-center justify-between gap-4 px-6 py-4 text-left transition-colors hover:bg-[#F8F9FF] dark:hover:bg-[#181D3A]"
                      >
                        <span className="text-sm font-bold text-[#24184d] dark:text-[#F8FAFF] sm:text-base">
                          {faq.question}
                        </span>
                        <ChevronDown
                          className={`h-5 w-5 shrink-0 text-[#673de6] transition-transform duration-200 dark:text-[#A78BFA] ${
                            isOpen ? "rotate-180" : ""
                          }`}
                          aria-hidden="true"
                        />
                      </button>
                      {isOpen && (
                        <div className="snx-panel-swap border-t border-[#EEF0F7] px-6 pb-5 pt-4 text-sm leading-[1.7] text-[#475569] dark:border-[#222845] dark:text-[#CBD5E1]">
                          {faq.answer}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* =====================================================================
            5. REUSED DEEP PURPLE PRE-FOOTER CTA
            ===================================================================== */}
        <ScrollReveal direction="scale">
          <FinalCtaSection />
        </ScrollReveal>
      </main>

      <MarketingFooter />
    </div>
  );
}
