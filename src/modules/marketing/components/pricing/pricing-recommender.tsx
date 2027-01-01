"use client";

import React, { useState } from "react";
import type { Route } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Building2,
  Calculator,
  Check,
  Copy,
  Sparkles,
  Users,
} from "lucide-react";
import type { FeatureModuleKey } from "@/modules/platform/feature-engine";
import {
  RECOMMENDER_MODULES,
  computePricingBreakdownPaise,
  formatLimit,
  formatPaiseToCurrency,
  recommendPlanForNeeds,
  type DisplayPlanTier,
  type ValidatedCouponResult,
} from "./pricing-helpers";

interface PricingRecommenderProps {
  tiers: DisplayPlanTier[];
  billingCycle: "monthly" | "yearly";
  includeGst: boolean;
  gstTaxPercent: number;
  currencySymbol: string;
  couponsByPlan: Record<string, ValidatedCouponResult>;
  showRegisterOnWebsite: boolean;
  onHighlightPlan: (planId: string) => void;
}

export function PricingRecommender({
  tiers,
  billingCycle,
  includeGst,
  gstTaxPercent,
  currencySymbol,
  couponsByPlan,
  showRegisterOnWebsite,
  onHighlightPlan,
}: PricingRecommenderProps) {
  const [students, setStudents] = useState(800);
  const [branches, setBranches] = useState(1);
  const [selectedModules, setSelectedModules] = useState<FeatureModuleKey[]>([
    "examsResults",
    "transportLiveGps",
  ]);
  const [copied, setCopied] = useState(false);

  const toggleModule = (key: FeatureModuleKey) => {
    setSelectedModules((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  };

  const recommendation = recommendPlanForNeeds({
    tiers,
    students,
    branches,
    requiredModules: selectedModules,
  });

  if (!recommendation) return null;

  const recTier = recommendation.tier;
  const activeCoupon = couponsByPlan[recTier.id.toLowerCase()] ?? null;
  const breakdown = computePricingBreakdownPaise({
    tier: recTier,
    billingCycle,
    coupon: activeCoupon,
    gstPercent: gstTaxPercent,
    includeGst,
  });

  const perStudentPaise =
    !recTier.isCustomPricing && students > 0
      ? Math.round(breakdown.displayMonthlyFinalPaise / students)
      : 0;

  const couponParam = activeCoupon
    ? `&coupon=${encodeURIComponent(activeCoupon.couponCode)}`
    : "";
  const ctaHref = (
    recTier.isCustomPricing || !showRegisterOnWebsite
      ? `/contact?intent=demo&plan=${encodeURIComponent(recTier.id)}&students=${students}&branches=${branches}`
      : `/register?step=1&plan=${encodeURIComponent(recTier.id)}&billing=${billingCycle}${couponParam}`
  ) as Route;

  const handleCopyEstimate = async () => {
    const lines = [
      `ScholoNix Pricing Estimate`,
      `Recommended Plan: ${recTier.name}`,
      `Campus Size: ${students.toLocaleString("en-IN")} students, ${branches} ${branches === 1 ? "branch" : "branches"}`,
      `Billing: ${billingCycle === "yearly" ? "Annual" : "Monthly"}`,
    ];
    if (recTier.isCustomPricing) {
      lines.push(`Price: Custom Quote`);
    } else {
      lines.push(
        `Price: ${formatPaiseToCurrency(breakdown.displayMonthlyFinalPaise, currencySymbol)}/month (${includeGst ? `Incl. ${gstTaxPercent}% GST` : `Excl. ${gstTaxPercent}% GST`})`,
      );
      if (activeCoupon) {
        lines.push(`Coupon Applied: ${activeCoupon.couponCode}`);
      }
      lines.push(
        `Cycle Total: ${formatPaiseToCurrency(breakdown.totalCyclePaise, currencySymbol)}${breakdown.perCycleLabel}`,
      );
    }
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // Clipboard unavailable in restricted browser context
    }
  };

  return (
    <section
      id="finder"
      aria-labelledby="finder-heading"
      className="bg-white py-16 dark:bg-[#07091A] sm:py-20"
    >
      <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EFEAFE] px-3.5 py-1.5 text-xs font-bold uppercase tracking-[0.09em] text-[#653EE6] dark:bg-[#1D183D] dark:text-[#C4B5FD]">
            <Calculator className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Smart Plan Finder</span>
          </span>
          <h2
            id="finder-heading"
            className="mt-4 text-[clamp(1.9rem,3.4vw,2.75rem)] font-bold tracking-[-0.025em] text-[#24184d] dark:text-[#F8FAFF]"
          >
            Find the Right Plan for Your Campus
          </h2>
          <p className="mt-2.5 text-sm leading-relaxed text-[#475569] dark:text-[#A5B0C8] sm:text-base">
            Slide your student count, pick your branches, and toggle the modules you need
            to get an instant plan match with exact per-student cost.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-stretch">
          {/* Left Controls */}
          <div className="space-y-6 rounded-[24px] border border-[#e2e0ef] bg-[#F8F9FF] p-6 dark:border-[#29304D] dark:bg-[#11152D] sm:p-8 lg:col-span-7">
            {/* Students Slider */}
            <div>
              <div className="flex items-center justify-between gap-3">
                <label
                  htmlFor="pricing-finder-students"
                  className="inline-flex items-center gap-2 text-sm font-bold text-[#24184d] dark:text-[#F8FAFF]"
                >
                  <Users className="h-4 w-4 text-[#673de6] dark:text-[#A78BFA]" aria-hidden="true" />
                  <span>Total Students</span>
                </label>
                <output
                  htmlFor="pricing-finder-students"
                  className="rounded-lg bg-white px-3 py-1 text-sm font-extrabold tabular-nums text-[#673de6] shadow-xs ring-1 ring-[#DDD6FE] dark:bg-[#0B0E23] dark:text-[#C4B5FD] dark:ring-[#3D3170]"
                >
                  {students.toLocaleString("en-IN")}
                </output>
              </div>
              <input
                id="pricing-finder-students"
                type="range"
                min={100}
                max={25000}
                step={100}
                value={students}
                aria-valuetext={`${students.toLocaleString("en-IN")} students`}
                onChange={(e) => setStudents(Number(e.target.value))}
                className="mt-3 h-2 w-full cursor-pointer appearance-none rounded-full bg-[#DDD6FE] accent-[#673de6] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#673de6] dark:bg-[#29304D] dark:accent-[#A78BFA]"
              />
              <div className="mt-1.5 flex justify-between text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                <span>100</span>
                <span>2,500</span>
                <span>10,000</span>
                <span>25,000+</span>
              </div>
            </div>

            {/* Branches Slider */}
            <div>
              <div className="flex items-center justify-between gap-3">
                <label
                  htmlFor="pricing-finder-branches"
                  className="inline-flex items-center gap-2 text-sm font-bold text-[#24184d] dark:text-[#F8FAFF]"
                >
                  <Building2 className="h-4 w-4 text-[#673de6] dark:text-[#A78BFA]" aria-hidden="true" />
                  <span>Campuses / Branches</span>
                </label>
                <output
                  htmlFor="pricing-finder-branches"
                  className="rounded-lg bg-white px-3 py-1 text-sm font-extrabold tabular-nums text-[#673de6] shadow-xs ring-1 ring-[#DDD6FE] dark:bg-[#0B0E23] dark:text-[#C4B5FD] dark:ring-[#3D3170]"
                >
                  {branches} {branches === 1 ? "Branch" : "Branches"}
                </output>
              </div>
              <input
                id="pricing-finder-branches"
                type="range"
                min={1}
                max={25}
                step={1}
                value={branches}
                aria-valuetext={`${branches} branches`}
                onChange={(e) => setBranches(Number(e.target.value))}
                className="mt-3 h-2 w-full cursor-pointer appearance-none rounded-full bg-[#DDD6FE] accent-[#673de6] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#673de6] dark:bg-[#29304D] dark:accent-[#A78BFA]"
              />
              <div className="mt-1.5 flex justify-between text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                <span>1</span>
                <span>3</span>
                <span>10</span>
                <span>25+</span>
              </div>
            </div>

            {/* Must-Have Edge Modules */}
            <div>
              <p className="text-sm font-bold text-[#24184d] dark:text-[#F8FAFF]">
                Must-Have Edge Modules
              </p>
              <p className="mt-0.5 text-xs text-[#64748B] dark:text-[#94A3B8]">
                Select capabilities your campus needs on day one.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {RECOMMENDER_MODULES.map((mod) => {
                  const active = selectedModules.includes(mod.key);
                  return (
                    <button
                      key={mod.key}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleModule(mod.key)}
                      title={mod.hint}
                      className={`snx-tap inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#673de6] ${
                        active
                          ? "border-[#673de6] bg-[#673de6] text-white shadow-sm"
                          : "border-[#DDD6FE] bg-white text-[#24184d] hover:border-[#673de6]/60 hover:bg-[#EFEAFE] dark:border-[#29304D] dark:bg-[#0B0E23] dark:text-[#CBD5E1] dark:hover:border-[#8B5CF6]/60 dark:hover:bg-[#1D183D]"
                      }`}
                    >
                      {active && <Check className="h-3.5 w-3.5" strokeWidth={2.75} aria-hidden="true" />}
                      <span>{mod.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right Live Recommendation Output */}
          <div className="ek-hero-bg relative flex flex-col justify-between overflow-hidden rounded-[24px] p-6 text-white shadow-[0_24px_60px_rgba(47,28,106,0.22)] sm:p-8 lg:col-span-5">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-[#8B5CF6]/30 blur-2xl"
            />
            <div className="relative z-10">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#DDD6FE]">
                <Sparkles className="h-3 w-3 text-[#C4B5FD]" aria-hidden="true" />
                <span>Recommended Match</span>
              </div>

              <h3 className="mt-4 text-3xl font-extrabold tracking-tight text-white">
                {recTier.name}
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[#CBD5E1]">
                {recTier.tagline}
              </p>

              <div className="mt-6 rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-md">
                {recTier.isCustomPricing ? (
                  <div>
                    <div className="text-2xl font-extrabold text-white">
                      {recTier.customPriceLabel || "Contact Us"}
                    </div>
                    <p className="mt-1 text-xs text-[#CBD5E1]">
                      Tailored volume contract for your trust or campus group.
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="flex flex-wrap items-baseline gap-2">
                      <span className="text-3xl font-extrabold tabular-nums text-white">
                        {formatPaiseToCurrency(breakdown.displayMonthlyFinalPaise, currencySymbol)}
                      </span>
                      <span className="text-xs font-semibold text-[#DDD6FE]">/month</span>
                      {activeCoupon && breakdown.discountPaise > 0 && (
                        <span className="rounded-full bg-[#4ADE80]/20 px-2 py-0.5 text-[10px] font-bold text-[#4ADE80]">
                          Coupon {activeCoupon.couponCode}
                        </span>
                      )}
                    </div>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[#DDD6FE]">
                      <span>
                        {includeGst
                          ? `Incl. ${gstTaxPercent}% GST (${formatPaiseToCurrency(Math.round(breakdown.gstOnCyclePaise / (billingCycle === "yearly" ? 12 : 1)), currencySymbol)}/mo)`
                          : `Excl. ${gstTaxPercent}% GST`}
                      </span>
                      <span className="font-bold tabular-nums text-white">
                        ~{formatPaiseToCurrency(perStudentPaise, currencySymbol, true)}/student/mo
                      </span>
                    </div>
                  </>
                )}
              </div>

              <ul className="mt-5 space-y-2.5 text-xs font-medium text-[#E2E8F0]">
                {recommendation.reasons.map((reason) => (
                  <li key={reason} className="flex items-start gap-2">
                    <Check
                      className="mt-0.5 h-4 w-4 shrink-0 text-[#4ADE80]"
                      strokeWidth={2.75}
                      aria-hidden="true"
                    />
                    <span>{reason}</span>
                  </li>
                ))}
                {!recTier.isCustomPricing && (
                  <li className="flex items-start gap-2">
                    <Check
                      className="mt-0.5 h-4 w-4 shrink-0 text-[#4ADE80]"
                      strokeWidth={2.75}
                      aria-hidden="true"
                    />
                    <span>
                      Includes up to {formatLimit(recTier.maxTeachers)} teachers &amp;{" "}
                      {formatLimit(recTier.maxStaff)} staff accounts
                    </span>
                  </li>
                )}
              </ul>
            </div>

            <div className="relative z-10 mt-6 flex flex-col gap-2.5 print:hidden">
              <Link
                href={ctaHref}
                className="snx-btn-shine flex h-11 w-full items-center justify-center gap-2 rounded-[12px] bg-white text-sm font-bold text-[#24184d] shadow-md transition-all hover:bg-[#F5F3FF]"
              >
                <span>
                  {recTier.isCustomPricing
                    ? "Request Custom Quote"
                    : showRegisterOnWebsite
                      ? `Start ${recTier.name} Trial`
                      : `Book ${recTier.name} Demo`}
                </span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onHighlightPlan(recTier.id)}
                  className="snx-tap inline-flex h-9 items-center justify-center rounded-[10px] border border-white/25 bg-white/10 px-3 text-xs font-semibold text-white transition-colors hover:bg-white/20"
                >
                  View in Cards
                </button>
                <button
                  type="button"
                  onClick={handleCopyEstimate}
                  className="snx-tap inline-flex h-9 items-center justify-center gap-1.5 rounded-[10px] border border-white/25 bg-white/10 px-3 text-xs font-semibold text-white transition-colors hover:bg-white/20"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#4ADE80]" aria-hidden="true" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copy Quote</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
