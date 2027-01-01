"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Route } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  ChevronDown,
  Cloud,
  Copy,
  Crown,
  GraduationCap,
  Headphones,
  HelpCircle,
  Loader2,
  Printer,
  ShieldCheck,
  Sparkles,
  Sprout,
  Star,
  Tag,
  X,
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
import {
  FALLBACK_TIERS,
  buildDefaultPricingFaqs,
  computePricingBreakdownPaise,
  formatLimit,
  formatPaiseToCurrency,
  formatStorage,
  isPublicMarketingPlan,
  mapDbPlanToTier,
  type DisplayPlanTier,
  type PricingFaqItem,
  type ValidatedCouponResult,
} from "./pricing/pricing-helpers";
import { PricingRecommender } from "./pricing/pricing-recommender";
import { PricingComparisonMatrix } from "./pricing/pricing-comparison-matrix";

const TRUST_CARDS = [
  {
    icon: Zap,
    title: "Quick Setup",
    desc: "Configure classes, staff, and fee plans fast with guided onboarding.",
  },
  {
    icon: Cloud,
    title: "Cloud-Based Access",
    desc: "Use web portals, Campus App, and Driver App from any device.",
  },
  {
    icon: ShieldCheck,
    title: "Tenant-Isolated Security",
    desc: "Strict tenant isolation, private document storage, and exact fee math.",
  },
  {
    icon: Headphones,
    title: "Guided Onboarding",
    desc: "CSV bulk imports, role training, and responsive school support.",
  },
];

const INCLUDED_ON_EVERY_PLAN = [
  "Zero hidden setup charges",
  "GST-ready PDF invoices & receipts",
  "CSV & Excel bulk exports",
  "Role-based access control",
  "Light & Dark theme support",
  "Switch or upgrade anytime",
];

function tierIcon(baseTier: DisplayPlanTier["baseTier"]) {
  if (baseTier === "ESSENTIAL") return Sprout;
  if (baseTier === "ENTERPRISE") return Crown;
  if (baseTier === "CUSTOM") return Sparkles;
  return GraduationCap;
}

function isGlobalCouponError(message: string): boolean {
  return /invalid|inactive|expired|not started|limit reached|too many/i.test(message);
}

interface PricingPageProps {
  initialPlans?: PlatformPlanRecord[];
  initialSettings?: PlatformPlanSettingsRecord;
  initialCampaigns?: PlatformCampaignRecord[];
  initialCmsFaqs?: PricingFaqItem[];
}

export function PricingPage({
  initialPlans,
  initialSettings,
  initialCampaigns,
  initialCmsFaqs,
}: PricingPageProps = {}) {
  const { showRegisterOnWebsite } = useWebsiteConfig();
  const [billingCycle, setBillingCycle] = useState<"monthly" | "yearly">("monthly");
  const [includeGst, setIncludeGst] = useState(false);
  const [livePlans, setLivePlans] = useState<PlatformPlanRecord[] | undefined>(initialPlans);
  const [planSettings, setPlanSettings] = useState<PlatformPlanSettingsRecord | undefined>(
    initialSettings,
  );
  const [liveCampaigns, setLiveCampaigns] = useState<PlatformCampaignRecord[]>(
    initialCampaigns ?? [],
  );
  const [highlightedPlanId, setHighlightedPlanId] = useState<string | null>(null);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const [activeCardIdx, setActiveCardIdx] = useState(0);
  const [summaryCopied, setSummaryCopied] = useState(false);

  // Live promo coupon validator state
  const [couponInput, setCouponInput] = useState("");
  const [appliedCode, setAppliedCode] = useState<string | null>(null);
  const [couponsByPlan, setCouponsByPlan] = useState<Record<string, ValidatedCouponResult>>({});
  const [couponLoading, setCouponLoading] = useState(false);
  const [couponFeedback, setCouponFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const trackRef = useRef<HTMLDivElement>(null);
  const urlHydratedRef = useRef(false);

  // Edge-cached live catalog sync (respects CDN s-maxage + ETag 304)
  useEffect(() => {
    let active = true;
    fetch("/api/public/plans")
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
        // Keep SSR-delivered catalog silently
      });
    return () => {
      active = false;
    };
  }, []);

  const currencySymbol = planSettings?.currencySymbol || "₹";
  const yearlySavePercent = planSettings?.yearlyDiscountPercent ?? 20;
  const gstTaxPercent = planSettings?.gstTaxPercent ?? 18;
  const defaultTrialDays = planSettings?.defaultTrialDays ?? 14;
  const allowTrialWithoutCard = planSettings?.allowTrialWithoutCard ?? true;
  const showPricing = planSettings?.showPricingOnWebsite ?? true;

  const displayedTiers = useMemo<DisplayPlanTier[]>(() => {
    if (livePlans && livePlans.length > 0) {
      const publicOnly = livePlans
        .filter(isPublicMarketingPlan)
        .sort((a, b) => a.sortOrder - b.sortOrder);
      if (publicOnly.length > 0) {
        return publicOnly.map((plan) => mapDbPlanToTier(plan, yearlySavePercent));
      }
    }
    return FALLBACK_TIERS;
  }, [livePlans, yearlySavePercent]);

  const validateAndApplyCoupon = useCallback(
    async (rawCode: string, cycle: "monthly" | "yearly", tiersSnapshot: DisplayPlanTier[]) => {
      const cleanCode = rawCode.trim().toUpperCase();
      if (cleanCode.length < 2) {
        setCouponFeedback({ type: "error", text: "Enter a valid promo code (min 2 characters)." });
        return;
      }

      const eligible = tiersSnapshot.filter((t) => !t.isCustomPricing);
      if (eligible.length === 0) {
        setCouponFeedback({ type: "error", text: "No self-serve plans available for coupons." });
        return;
      }

      setCouponLoading(true);
      setCouponFeedback(null);
      const apiCycle = cycle === "yearly" ? "YEARLY" : "MONTHLY";
      const nextMap: Record<string, ValidatedCouponResult> = {};
      let firstError = "Coupon code could not be applied to active plans.";

      try {
        for (const tier of eligible) {
          const res = await fetch("/api/public/coupons/validate", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              code: cleanCode,
              planCode: tier.id,
              billingCycle: apiCycle,
            }),
          });
          const data = await res.json().catch(() => null);
          if (res.ok && data?.success && data.valid) {
            nextMap[tier.id.toLowerCase()] = {
              couponId: data.couponId,
              campaignId: data.campaignId ?? null,
              couponCode: data.couponCode,
              title: data.title,
              discountType: data.discountType,
              discountValue: data.discountValue,
              planName: data.planName,
              baseAmountPaise: data.baseAmountPaise,
              discountPaise: data.discountPaise,
              finalAmountPaise: data.finalAmountPaise,
            };
          } else {
            const msg = String(data?.error?.message || data?.message || "");
            if (msg) firstError = msg;
            // Short-circuit immediately on global errors to protect API rate-limit budget
            if (res.status === 429 || (msg && isGlobalCouponError(msg))) {
              break;
            }
          }
        }

        const matchedPlans = Object.values(nextMap);
        if (matchedPlans.length > 0) {
          const sample = matchedPlans[0]!;
          const discountLabel =
            sample.discountType === "PERCENT"
              ? `${sample.discountValue}% off`
              : `${formatPaiseToCurrency(sample.discountValue, currencySymbol)} off`;
          setAppliedCode(cleanCode);
          setCouponInput(cleanCode);
          setCouponsByPlan(nextMap);
          setCouponFeedback({
            type: "success",
            text: `${cleanCode} applied (${discountLabel}) across ${matchedPlans.length} ${matchedPlans.length === 1 ? "plan" : "plans"}.`,
          });
        } else {
          setAppliedCode(null);
          setCouponsByPlan({});
          setCouponFeedback({ type: "error", text: firstError });
        }
      } catch {
        setCouponFeedback({
          type: "error",
          text: "Could not verify promo code right now. Please try again.",
        });
      } finally {
        setCouponLoading(false);
      }
    },
    [currencySymbol],
  );

  // SSG-safe URL query prefill (?billing=yearly&plan=professional&coupon=SCHOOL25)
  useEffect(() => {
    if (urlHydratedRef.current || typeof window === "undefined") return;
    urlHydratedRef.current = true;
    const params = new URLSearchParams(window.location.search);
    const urlBilling = params.get("billing")?.toLowerCase();
    const effectiveCycle: "monthly" | "yearly" =
      urlBilling === "yearly" || urlBilling === "annual" ? "yearly" : "monthly";
    if (effectiveCycle === "yearly") {
      setBillingCycle("yearly");
    }
    const urlPlan = params.get("plan")?.trim().toLowerCase();
    if (urlPlan) {
      setHighlightedPlanId(urlPlan);
    }
    const urlCoupon = params.get("coupon")?.trim();
    if (urlCoupon) {
      setCouponInput(urlCoupon.toUpperCase());
      void validateAndApplyCoupon(urlCoupon, effectiveCycle, displayedTiers);
    }
  }, [displayedTiers, validateAndApplyCoupon]);

  const handleBillingCycleChange = (nextCycle: "monthly" | "yearly") => {
    setBillingCycle(nextCycle);
    if (appliedCode) {
      void validateAndApplyCoupon(appliedCode, nextCycle, displayedTiers);
    }
  };

  const clearCoupon = () => {
    setAppliedCode(null);
    setCouponInput("");
    setCouponsByPlan({});
    setCouponFeedback(null);
  };

  const handleHighlightPlan = useCallback((planId: string) => {
    setHighlightedPlanId(planId);
    const section = document.getElementById("plans");
    section?.scrollIntoView({ behavior: "smooth", block: "start" });
    const idx = displayedTiers.findIndex((t) => t.id.toLowerCase() === planId.toLowerCase());
    if (idx >= 0 && trackRef.current) {
      const cards = trackRef.current.querySelectorAll<HTMLElement>("[data-pricing-page-card]");
      const target = cards[idx];
      if (target && typeof trackRef.current.scrollTo === "function") {
        setActiveCardIdx(idx);
        trackRef.current.scrollTo({
          left: target.offsetLeft - trackRef.current.offsetLeft,
          behavior: "smooth",
        });
      }
    }
  }, [displayedTiers]);

  const pricingFaqs = useMemo<PricingFaqItem[]>(() => {
    if (initialCmsFaqs && initialCmsFaqs.length > 0) {
      return initialCmsFaqs;
    }
    return buildDefaultPricingFaqs({
      defaultTrialDays,
      allowTrialWithoutCard,
      gstTaxPercent,
    });
  }, [allowTrialWithoutCard, defaultTrialDays, gstTaxPercent, initialCmsFaqs]);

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

  const handleCopyFullSummary = async () => {
    const lines = [
      `ScholoNix Plans Summary (${billingCycle === "yearly" ? "Annual" : "Monthly"}, ${includeGst ? `Incl. ${gstTaxPercent}% GST` : `Excl. ${gstTaxPercent}% GST`})`,
      appliedCode ? `Promo Code: ${appliedCode}` : "",
      ...displayedTiers.map((t) => {
        if (t.isCustomPricing) return `- ${t.name}: ${t.customPriceLabel || "Contact Us"}`;
        const b = computePricingBreakdownPaise({
          tier: t,
          billingCycle,
          coupon: couponsByPlan[t.id.toLowerCase()] ?? null,
          gstPercent: gstTaxPercent,
          includeGst,
        });
        return `- ${t.name}: ${formatPaiseToCurrency(b.displayMonthlyFinalPaise, currencySymbol)}/mo (${formatLimit(t.maxStudents)} students, ${formatLimit(t.maxBranches)} branches)`;
      }),
    ].filter(Boolean);
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setSummaryCopied(true);
      setTimeout(() => setSummaryCopied(false), 2200);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div className="relative min-h-screen overflow-x-clip bg-white text-[#2f1c6a] transition-colors duration-200 dark:bg-[#07091A] dark:text-[#F8FAFF]">
      <div className="print:hidden">
        <MarketingHeader activePath="/pricing" />
      </div>

      <main id="main-content">
        {/* =====================================================================
            1. HOMEPAGE-MATCHED DARK ROYAL HERO + BILLING & TAX CONTROLS
            ===================================================================== */}
        <MarketingPageHero
          badge="Transparent Pricing · Edge-Ready"
          title="Simple Pricing."
          highlight="Built to Scale."
          description="Pick the right plan for your campus size, test live promo codes instantly, compare all 34 platform modules, and see exact GST-inclusive totals before you start."
          align="center"
          compact
        >
          <div className="flex flex-col items-center gap-4">
            {/* Monthly / Yearly + GST Toggles */}
            <div className="flex flex-wrap items-center justify-center gap-3">
              <div
                role="group"
                aria-label="Billing cycle"
                className="inline-flex items-center rounded-full border border-white/20 bg-white/10 p-1 backdrop-blur-md"
              >
                <button
                  type="button"
                  aria-pressed={billingCycle === "monthly"}
                  onClick={() => handleBillingCycleChange("monthly")}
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
                  onClick={() => handleBillingCycleChange("yearly")}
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

              {gstTaxPercent > 0 && (
                <button
                  type="button"
                  aria-pressed={includeGst}
                  onClick={() => setIncludeGst((prev) => !prev)}
                  className={`snx-tap inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-bold backdrop-blur-md transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C4B5FD] ${
                    includeGst
                      ? "border-[#4ADE80]/60 bg-[#4ADE80]/20 text-white"
                      : "border-white/20 bg-white/10 text-[#E2E8F0] hover:text-white"
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${
                      includeGst ? "bg-[#4ADE80]" : "bg-white/50"
                    }`}
                    aria-hidden="true"
                  />
                  <span>
                    {includeGst ? `Incl. ${gstTaxPercent}% GST` : `Excl. ${gstTaxPercent}% GST`}
                  </span>
                </button>
              )}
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

            {/* Quick Section Jump Pills */}
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1 text-[11px] font-semibold print:hidden">
              {[
                { href: "#plans", label: "Plans & Offers" },
                { href: "#finder", label: "Smart Plan Finder" },
                { href: "#compare", label: "Compare 34 Modules" },
                { href: "#pricing-faqs", label: "FAQs" },
              ].map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[#E2E8F0] transition-colors hover:bg-white/15 hover:text-white"
                >
                  {item.label}
                </a>
              ))}
            </div>
          </div>
        </MarketingPageHero>

        {/* =====================================================================
            2. LIVE CAMPAIGNS, PROMO VALIDATOR & PLAN CARDS (Soft Lavender Band)
            ===================================================================== */}
        <section
          id="plans"
          aria-labelledby="plans-heading"
          className="scroll-mt-[72px] bg-[#f4f5ff] py-14 dark:bg-[#0B0E23] sm:py-16 lg:py-20"
        >
          <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
            <h2 id="plans-heading" className="sr-only">
              Subscription plans
            </h2>

            {/* Active Company Admin Promotional Banners */}
            {liveCampaigns.length > 0 && (
              <div className="mb-6 space-y-3">
                {liveCampaigns.slice(0, 2).map((campaign) => {
                  const planParam = campaign.applicablePlanCodes[0]
                    ? `&plan=${encodeURIComponent(campaign.applicablePlanCodes[0])}`
                    : "";
                  const couponParam = campaign.promoCode
                    ? `&coupon=${encodeURIComponent(campaign.promoCode)}`
                    : "";
                  const endsLabel = campaign.endsAt
                    ? `Valid till ${campaign.endsAt}`
                    : null;
                  const isCampaignCodeApplied =
                    Boolean(campaign.promoCode) &&
                    appliedCode === campaign.promoCode?.toUpperCase();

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
                        {endsLabel && (
                          <span className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                            {endsLabel}
                          </span>
                        )}
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-2 print:hidden">
                        {campaign.promoCode && (
                          <button
                            type="button"
                            onClick={() =>
                              void validateAndApplyCoupon(
                                campaign.promoCode!,
                                billingCycle,
                                displayedTiers,
                              )
                            }
                            disabled={couponLoading || isCampaignCodeApplied}
                            className={`snx-tap inline-flex h-10 items-center justify-center gap-1.5 rounded-full border px-4 text-xs font-bold transition-colors ${
                              isCampaignCodeApplied
                                ? "border-[#15803D]/30 bg-[#DCFCE7] text-[#15803D] dark:border-[#4ADE80]/30 dark:bg-[#0F2C24] dark:text-[#4ADE80]"
                                : "border-[#DDD6FE] bg-[#F8F9FF] text-[#5025d1] hover:border-[#673de6] hover:bg-[#EFEAFE] dark:border-[#3D3170] dark:bg-[#0B0E23] dark:text-[#C4B5FD]"
                            }`}
                          >
                            {isCampaignCodeApplied ? (
                              <>
                                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Applied</span>
                              </>
                            ) : (
                              <>
                                <Tag className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Apply Code</span>
                              </>
                            )}
                          </button>
                        )}
                        <WebsiteActionLink
                          action="register"
                          href={`/register?step=1${planParam}${couponParam}`}
                          fallbackHref="/contact?intent=demo"
                          fallbackLabel="Claim with Demo"
                          className="snx-btn-shine inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-[#673de6] px-5 text-xs font-bold text-white hover:bg-[#5025d1]"
                        >
                          <span>Claim Offer</span>
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </WebsiteActionLink>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Live Promo Code Validator & Quote Actions Toolbar */}
            {showPricing && (
              <div className="mb-8 flex flex-col gap-3 rounded-[20px] border border-[#e2e0ef] bg-white p-4 shadow-xs dark:border-[#29304D] dark:bg-[#11152D] lg:flex-row lg:items-center lg:justify-between print:hidden">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void validateAndApplyCoupon(couponInput, billingCycle, displayedTiers);
                  }}
                  className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center"
                >
                  <label htmlFor="promo-code-input" className="sr-only">
                    Promo or coupon code
                  </label>
                  <div className="relative flex-1 sm:max-w-xs">
                    <Tag
                      className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]"
                      aria-hidden="true"
                    />
                    <input
                      id="promo-code-input"
                      type="text"
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                      placeholder="Have a promo code? e.g. SCHOOL25"
                      maxLength={40}
                      className="h-10 w-full rounded-[10px] border border-[#CBD5E1] bg-white pl-9 pr-9 font-mono text-xs font-semibold uppercase tracking-wide text-[#1E293B] placeholder:font-sans placeholder:normal-case placeholder:tracking-normal placeholder:text-[#64748B] focus:border-[#673de6] focus:outline-none focus:ring-2 focus:ring-[#673de6]/20 dark:border-[#313761] dark:bg-[#0B0E23] dark:text-[#F8FAFF] dark:placeholder:text-[#7C83AA]"
                    />
                    {couponInput && (
                      <button
                        type="button"
                        onClick={clearCoupon}
                        aria-label="Clear promo code"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#24184d] dark:hover:text-white"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                  <button
                    type="submit"
                    disabled={couponLoading || couponInput.trim().length < 2}
                    className="snx-tap inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-[10px] bg-[#673de6] px-5 text-xs font-bold text-white transition-colors hover:bg-[#5025d1] disabled:cursor-not-allowed disabled:opacity-55"
                  >
                    {couponLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                    <span>{couponLoading ? "Checking..." : "Apply Coupon"}</span>
                  </button>
                  {couponFeedback && (
                    <p
                      role="status"
                      aria-live="polite"
                      className={`text-xs font-semibold ${
                        couponFeedback.type === "success"
                          ? "text-[#15803D] dark:text-[#4ADE80]"
                          : "text-[#DC2626] dark:text-[#FB7185]"
                      }`}
                    >
                      {couponFeedback.text}
                    </p>
                  )}
                </form>

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyFullSummary}
                    className="snx-tap inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-[#DDD6FE] bg-[#F8F9FF] px-3.5 text-xs font-semibold text-[#24184d] transition-colors hover:border-[#673de6] hover:bg-[#EFEAFE] dark:border-[#313761] dark:bg-[#0B0E23] dark:text-[#CBD5E1] dark:hover:border-[#8B5CF6]"
                  >
                    {summaryCopied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#15803D] dark:text-[#4ADE80]" aria-hidden="true" />
                        <span>Summary Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Copy Summary</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="snx-tap inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-[#DDD6FE] bg-[#F8F9FF] px-3.5 text-xs font-semibold text-[#24184d] transition-colors hover:border-[#673de6] hover:bg-[#EFEAFE] dark:border-[#313761] dark:bg-[#0B0E23] dark:text-[#CBD5E1] dark:hover:border-[#8B5CF6]"
                  >
                    <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Print Quote</span>
                  </button>
                </div>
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
                    const appliedCoupon = couponsByPlan[tier.id.toLowerCase()] ?? null;
                    const breakdown = computePricingBreakdownPaise({
                      tier,
                      billingCycle,
                      coupon: appliedCoupon,
                      gstPercent: gstTaxPercent,
                      includeGst,
                    });
                    const isMatched = highlightedPlanId === tier.id.toLowerCase();
                    const isFeatured = tier.popular || isMatched;
                    const fallbackCampaignCode = !appliedCoupon && !tier.isCustomPricing
                      ? liveCampaigns.find(
                          (c) =>
                            Boolean(c.promoCode) &&
                            (c.applicablePlanCodes.length === 0 ||
                              c.applicablePlanCodes.some(
                                (p) => p.toLowerCase() === tier.id.toLowerCase(),
                              )),
                        )?.promoCode
                      : null;
                    const couponQuery = appliedCoupon
                      ? `&coupon=${encodeURIComponent(appliedCoupon.couponCode)}`
                      : fallbackCampaignCode
                        ? `&coupon=${encodeURIComponent(fallbackCampaignCode)}`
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
                        onClick={() => setHighlightedPlanId(tier.id.toLowerCase())}
                        className={`relative flex w-[84vw] max-w-[330px] shrink-0 cursor-pointer snap-center flex-col justify-between rounded-[24px] p-6 transition-all duration-200 hover:-translate-y-1 md:w-auto md:max-w-none md:shrink ${
                          isFeatured
                            ? "border-2 border-[#673de6] bg-white shadow-[0_24px_60px_rgba(103,61,230,0.18)] dark:border-[#8B5CF6] dark:bg-[#151933]"
                            : "border border-[#e2e0ef] bg-white shadow-[0_8px_24px_rgba(47,28,106,0.05)] hover:border-[#673de6]/50 dark:border-[#29304D] dark:bg-[#11152D] dark:hover:border-[#8B5CF6]/70"
                        }`}
                      >
                        {(tier.popular || isMatched) && (
                          <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 whitespace-nowrap">
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#673de6] px-3.5 py-1 text-[11px] font-bold uppercase tracking-wider text-white shadow-md">
                              <Star className="h-3 w-3 fill-amber-300 text-amber-300" aria-hidden="true" />
                              <span>
                                {isMatched && !tier.popular
                                  ? "Selected Match"
                                  : tier.badgeText || "Most Popular"}
                              </span>
                            </span>
                          </div>
                        )}

                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`flex h-11 w-11 items-center justify-center rounded-[14px] ${
                                isFeatured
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
                            key={`${billingCycle}-${includeGst}-${appliedCoupon?.couponCode ?? ""}`}
                            className="snx-panel-swap mt-5 border-y border-[#EEF0F7] py-4 dark:border-[#222845]"
                          >
                            {tier.isCustomPricing ? (
                              <>
                                <div className="text-3xl font-extrabold tracking-tight text-[#24184d] dark:text-[#F8FAFF]">
                                  {tier.customPriceLabel || "Contact Us"}
                                </div>
                                <p className="mt-1 text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                                  Custom quotas, SLAs &amp; module overrides
                                </p>
                              </>
                            ) : (
                              <>
                                {appliedCoupon && breakdown.discountPaise > 0 && (
                                  <div className="mb-1 flex items-center gap-2">
                                    <span className="text-xs font-semibold text-[#64748B] line-through tabular-nums dark:text-[#94A3B8]">
                                      {formatPaiseToCurrency(
                                        includeGst
                                          ? Math.round(
                                              (breakdown.originalCyclePaise +
                                                Math.round(
                                                  (breakdown.originalCyclePaise * gstTaxPercent) / 100,
                                                )) /
                                                (billingCycle === "yearly" ? 12 : 1),
                                            )
                                          : breakdown.displayMonthlyOriginalPaise,
                                        currencySymbol,
                                      )}
                                    </span>
                                    <span className="rounded-full bg-[#DCFCE7] px-2 py-0.5 text-[10px] font-bold text-[#15803D] dark:bg-[#0F2C24] dark:text-[#4ADE80]">
                                      {appliedCoupon.couponCode} applied
                                    </span>
                                  </div>
                                )}
                                <div className="flex items-baseline gap-1">
                                  <span className="text-3xl font-extrabold tracking-tight tabular-nums text-[#24184d] dark:text-[#F8FAFF] sm:text-[34px]">
                                    {formatPaiseToCurrency(
                                      breakdown.displayMonthlyFinalPaise,
                                      currencySymbol,
                                    )}
                                  </span>
                                  <span className="text-xs font-semibold text-[#64748B] dark:text-[#94A3B8]">
                                    /month
                                  </span>
                                </div>
                                {billingCycle === "yearly" ? (
                                  <p className="mt-1 text-[11px] font-bold text-[#15803D] dark:text-[#4ADE80]">
                                    Billed annually (
                                    {formatPaiseToCurrency(
                                      breakdown.totalCyclePaise,
                                      currencySymbol,
                                    )}
                                    /yr{includeGst ? " incl. GST" : ""})
                                  </p>
                                ) : (
                                  <p className="mt-1 text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                                    {includeGst
                                      ? `Incl. ${formatPaiseToCurrency(breakdown.gstOnCyclePaise, currencySymbol)} GST (${gstTaxPercent}%)`
                                      : `Billed monthly · Excl. ${gstTaxPercent}% GST`}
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
                                {formatLimit(tier.maxBranches)}{" "}
                                {tier.maxBranches === 1 ? "branch" : "branches"}
                              </span>
                              <span className="rounded-md bg-[#F4F5FF] px-2 py-1 dark:bg-[#0B0E23]">
                                {formatStorage(tier.maxStorageMb)}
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

                        <div className="mt-6 print:hidden">
                          <Link
                            href={ctaHref}
                            onClick={(e) => e.stopPropagation()}
                            className={`group flex h-11 w-full items-center justify-center gap-1.5 rounded-[12px] text-sm font-bold transition-all ${
                              isFeatured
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
                    className="mt-3 flex items-center justify-center gap-1.5 md:hidden print:hidden"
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
                    All prices are listed in {planSettings?.currencyCode || "INR"}{" "}
                    {includeGst
                      ? `including ${gstTaxPercent}% GST.`
                      : `and exclude ${gstTaxPercent}% GST where applicable.`}
                  </p>
                )}
              </>
            )}
          </div>
        </section>

        {/* =====================================================================
            3. SMART PLAN FINDER & COST CALCULATOR (White Band)
            ===================================================================== */}
        {showPricing && (
          <PricingRecommender
            tiers={displayedTiers}
            billingCycle={billingCycle}
            includeGst={includeGst}
            gstTaxPercent={gstTaxPercent}
            currencySymbol={currencySymbol}
            couponsByPlan={couponsByPlan}
            showRegisterOnWebsite={showRegisterOnWebsite}
            onHighlightPlan={handleHighlightPlan}
          />
        )}

        {/* =====================================================================
            4. FULL 34-MODULE & EXTENDED QUOTA COMPARISON MATRIX (Lavender Band)
            ===================================================================== */}
        {showPricing && (
          <PricingComparisonMatrix
            tiers={displayedTiers}
            billingCycle={billingCycle}
            includeGst={includeGst}
            gstTaxPercent={gstTaxPercent}
            currencySymbol={currencySymbol}
            couponsByPlan={couponsByPlan}
            highlightedPlanId={highlightedPlanId}
          />
        )}

        {/* =====================================================================
            5. TRUST CARDS & INCLUDED ON EVERY PLAN (White Band)
            ===================================================================== */}
        <section className="bg-white py-16 dark:bg-[#07091A] sm:py-20">
          <div className="mx-auto max-w-[1280px] space-y-10 px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {TRUST_CARDS.map((card) => {
                const Icon = card.icon;
                return (
                  <div
                    key={card.title}
                    className="snx-card-interactive flex items-start gap-4 rounded-[20px] border border-[#e2e0ef] bg-[#F8F9FF] p-5 shadow-xs dark:border-[#29304D] dark:bg-[#11152D]"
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

            <div className="rounded-[24px] border border-[#e2e0ef] bg-[#F8F9FF] px-6 py-5 dark:border-[#29304D] dark:bg-[#11152D]">
              <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2.5">
                <span className="text-xs font-bold uppercase tracking-[0.1em] text-[#653EE6] dark:text-[#A78BFA]">
                  Included on Every Plan
                </span>
                {INCLUDED_ON_EVERY_PLAN.map((item) => (
                  <span
                    key={item}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]"
                  >
                    <Check
                      className="h-3.5 w-3.5 text-[#15803D] dark:text-[#4ADE80]"
                      strokeWidth={2.75}
                      aria-hidden="true"
                    />
                    {item}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* =====================================================================
            6. LIVE CMS-SYNCED PRICING FAQS (Soft Lavender Band)
            ===================================================================== */}
        <section
          id="pricing-faqs"
          className="scroll-mt-[72px] bg-[#f4f5ff] py-16 dark:bg-[#0B0E23] sm:py-20"
        >
          <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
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
                  Need more details? Browse our full FAQ library or talk with our onboarding team.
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
                      key={faq.id}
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
            7. REUSED DEEP PURPLE PRE-FOOTER CTA
            ===================================================================== */}
        <div className="print:hidden">
          <ScrollReveal direction="scale">
            <FinalCtaSection />
          </ScrollReveal>
        </div>
      </main>

      <div className="print:hidden">
        <MarketingFooter />
      </div>
    </div>
  );
}
