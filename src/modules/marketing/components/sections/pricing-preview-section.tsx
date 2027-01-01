"use client";

import React, { useCallback, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { useWebsiteConfig } from "@/components/marketing/website-config-provider";
import {
  DEFAULT_LANDING_PRICING_CONFIG,
  type LandingPricingConfig,
  type PlatformPlanRecord,
} from "@/modules/platform/types";

const HIDDEN_MARKETING_PLAN_CODES = new Set(["test-1-inr"]);

function isPublicMarketingPlan(plan: PlatformPlanRecord): boolean {
  if (!plan.isActive || !plan.showOnWebsite) return false;
  if (HIDDEN_MARKETING_PLAN_CODES.has(plan.code.toLowerCase())) return false;
  if (/^test\s*₹?\s*1\s*plan$/i.test(plan.name.trim())) return false;
  return true;
}

interface PricingPreviewSectionProps {
  plans: PlatformPlanRecord[];
  currencySymbol?: string;
  yearlyDiscountPercent?: number;
  gstTaxPercent?: number;
  defaultTrialDays?: number;
  allowTrialWithoutCard?: boolean;
  showPricingOnWebsite?: boolean;
  startingMonthlyPriceRupees?: number;
  landingPricing?: LandingPricingConfig;
}

export function PricingPreviewSection({
  plans,
  currencySymbol = "₹",
  yearlyDiscountPercent = 20,
  gstTaxPercent = 18,
  defaultTrialDays = 14,
  allowTrialWithoutCard = true,
  showPricingOnWebsite = true,
  startingMonthlyPriceRupees = 1999,
  landingPricing = DEFAULT_LANDING_PRICING_CONFIG,
}: PricingPreviewSectionProps) {
  const { showRegisterOnWebsite } = useWebsiteConfig();
  const [billingCycle, setBillingCycle] = useState<"monthly" | "yearly">("yearly");
  const [activeCardIdx, setActiveCardIdx] = useState(0);
  const trackRef = useRef<HTMLDivElement>(null);

  const visiblePlans = plans
    .filter(isPublicMarketingPlan)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  const handleTrackScroll = useCallback(() => {
    const el = trackRef.current;
    if (!el || visiblePlans.length <= 1) return;
    const first = el.querySelector<HTMLElement>("[data-pricing-card]");
    const step = first ? first.offsetWidth + 16 : el.clientWidth;
    if (step <= 0) return;
    const next = Math.max(
      0,
      Math.min(visiblePlans.length - 1, Math.round(el.scrollLeft / step)),
    );
    if (next !== activeCardIdx) {
      setActiveCardIdx(next);
    }
  }, [activeCardIdx, visiblePlans.length]);

  const scrollToPlanCard = useCallback((idx: number) => {
    const el = trackRef.current;
    if (!el) return;
    const cards = el.querySelectorAll<HTMLElement>("[data-pricing-card]");
    const target = cards[idx];
    if (!target) return;
    setActiveCardIdx(idx);
    if (typeof el.scrollTo === "function") {
      el.scrollTo({ left: target.offsetLeft - el.offsetLeft, behavior: "smooth" });
    } else {
      el.scrollLeft = target.offsetLeft - el.offsetLeft;
    }
  }, []);

  if (!showPricingOnWebsite) {
    return null;
  }

  return (
    <section
      id="pricing"
      className="bg-white py-16 dark:bg-[#07091A] sm:py-20 lg:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div
          className="snx-stagger-cinema mx-auto max-w-2xl text-center"
          style={{ "--snx-stagger-step": "85ms" } as React.CSSProperties}
        >
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#673de6] dark:text-[#A78BFA]">
            {landingPricing.badgeText}
          </p>
          <h2 className="mt-2.5 text-3xl font-bold tracking-[-0.025em] text-[#2f1c6a] dark:text-[#F8FAFF] sm:text-4xl lg:text-[46px] lg:leading-[1.12]">
            Simple Pricing. Clear Value.
          </h2>
          <p className="mt-3 text-base leading-relaxed text-[#475569] dark:text-[#A5B0C8]">
            {landingPricing.subtitle}
          </p>

          {/* Monthly / Annual Toggle */}
          {visiblePlans.length > 0 && (
            <div className="mt-7 inline-flex items-center rounded-full border border-[#DDD6FE] bg-[#f4f5ff] p-1 shadow-xs dark:border-[#29304D] dark:bg-[#0B0E23]">
              <button
                type="button"
                aria-pressed={billingCycle === "monthly"}
                onClick={() => setBillingCycle("monthly")}
                className={`snx-tap rounded-full px-4 py-1.5 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#673de6] dark:focus-visible:ring-[#B6A1FF] ${
                  billingCycle === "monthly"
                    ? "bg-[#673de6] text-white"
                    : "text-[#475569] hover:text-[#2f1c6a] dark:text-[#A5B0C8] dark:hover:text-[#F8FAFF]"
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                aria-pressed={billingCycle === "yearly"}
                onClick={() => setBillingCycle("yearly")}
                className={`snx-tap inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#673de6] dark:focus-visible:ring-[#B6A1FF] ${
                  billingCycle === "yearly"
                    ? "bg-[#673de6] text-white"
                    : "text-[#475569] hover:text-[#2f1c6a] dark:text-[#A5B0C8] dark:hover:text-[#F8FAFF]"
                }`}
              >
                <span>Annual</span>
                {yearlyDiscountPercent > 0 && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                      billingCycle === "yearly"
                        ? "bg-white/20 text-white"
                        : "bg-[#DCFCE7] text-[#15803D] dark:bg-[#0D2B24] dark:text-[#4ADE80]"
                    }`}
                  >
                    Save {yearlyDiscountPercent}%
                  </span>
                )}
              </button>
            </div>
          )}
        </div>

        {/* Live Plans: Horizontal side-by-side swipe on mobile, clean multi-column grid on tablet/desktop */}
        {visiblePlans.length > 0 ? (
          <>
            <div
              ref={trackRef}
              onScroll={handleTrackScroll}
              data-pricing-track="true"
              style={
                {
                  "--snx-stagger-base": "180ms",
                  "--snx-stagger-step": "100ms",
                } as React.CSSProperties
              }
              className={`snx-stagger-cinema no-scrollbar -mx-4 mt-10 flex snap-x snap-mandatory gap-4 overflow-x-auto overscroll-x-contain px-4 pb-3 pt-2 md:mx-0 md:mt-12 md:grid md:grid-cols-2 md:gap-5 md:overflow-visible md:px-0 md:pb-0 md:pt-0 ${
                visiblePlans.length >= 4 ? "lg:grid-cols-4" : "lg:grid-cols-3"
              }`}
            >
              {visiblePlans.map((plan) => {
                const monthlyRupees = Math.round(plan.monthlyPaise / 100);
                const yearlyMonthlyRupees =
                  plan.yearlyPaise > 0
                    ? Math.round(plan.yearlyPaise / 100 / 12)
                    : Math.round(monthlyRupees * (1 - yearlyDiscountPercent / 100));
                const displayRupees =
                  billingCycle === "yearly" ? yearlyMonthlyRupees : monthlyRupees;
                const isHighlighted = plan.isMostPopular;

                return (
                  <div
                    key={plan.id}
                    data-pricing-card="true"
                    className={`flex w-[80vw] max-w-[300px] shrink-0 snap-center flex-col justify-between rounded-[20px] border p-5 transition-all duration-200 hover:-translate-y-0.5 md:w-auto md:max-w-none md:shrink md:p-6 ${
                      isHighlighted
                        ? "sx-product-shadow border-2 border-[#7952FF] bg-white dark:border-[#8B5CF6]/70 dark:bg-[#11152D]"
                        : "sx-card-shadow border-[#E5E7F2] bg-white hover:border-[#DDD6FE] dark:border-[#252C49] dark:bg-[#11152D] dark:hover:border-[#51458A] dark:hover:bg-[#181D3A]"
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFF]">
                          {plan.name}
                        </h3>
                        {(plan.badgeText || isHighlighted) && (
                          <span className="rounded-full bg-[#F3E8FF] px-2.5 py-0.5 text-[10px] font-bold text-[#6D28D9] dark:bg-[#151933] dark:text-[#B5A3FF]">
                            {plan.badgeText || "Most Popular"}
                          </span>
                        )}
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-[#475569] dark:text-[#A5B0C8]">
                        {plan.tagline}
                      </p>

                      <div
                        key={billingCycle}
                        className="snx-panel-swap mt-5 border-y border-[#E2E8F0] py-4 dark:border-[#29304D]"
                      >
                        {plan.isCustomPricing ? (
                          <div className="text-2xl font-extrabold text-[#0F172A] dark:text-[#F8FAFF]">
                            {plan.customPriceLabel || "Custom Quote"}
                          </div>
                        ) : (
                          <div className="flex items-baseline gap-1">
                            <span className="text-3xl font-extrabold tracking-tight text-[#0F172A] tabular-nums dark:text-[#F8FAFF]">
                              {currencySymbol}
                              {displayRupees.toLocaleString("en-IN")}
                            </span>
                            <span className="text-xs font-medium text-[#475569] dark:text-[#929DB8]">
                              /month
                            </span>
                          </div>
                        )}
                        {!plan.isCustomPricing && billingCycle === "yearly" && (
                          <p className="mt-1 text-[11px] font-medium text-[#15803D] dark:text-[#4ADE80]">
                            Billed annually ({currencySymbol}
                            {(plan.yearlyPaise > 0
                              ? Math.round(plan.yearlyPaise / 100)
                              : yearlyMonthlyRupees * 12
                            ).toLocaleString("en-IN")}
                            /yr)
                          </p>
                        )}
                      </div>

                      <ul className="mt-5 space-y-2.5">
                        {plan.features.slice(0, 5).map((feature) => (
                          <li
                            key={feature}
                            className="flex items-start gap-2 text-xs font-medium text-[#334155] dark:text-[#CBD5E1]"
                          >
                            <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#10B981] dark:text-[#4ADE80]" aria-hidden="true" />
                            <span>{feature}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="mt-6">
                      <Link
                        href={
                          plan.isCustomPricing || !showRegisterOnWebsite
                            ? "/contact?intent=demo"
                            : (`/register?step=1&plan=${plan.code}` as never)
                        }
                        className={`group flex w-full items-center justify-center gap-1.5 rounded-[12px] py-3 text-sm font-bold transition-all ${
                          isHighlighted
                            ? "snx-btn-shine sx-btn-gradient text-white hover:-translate-y-0.5"
                            : "snx-tap border border-[#DDD6FE] bg-white text-[#0B1035] hover:border-[#7952FF] hover:bg-[#F5F3FF] dark:border-[#29304D] dark:bg-[#0B0E23] dark:text-[#F8FAFF] dark:hover:border-[#51458A] dark:hover:bg-[#181D3A]"
                        }`}
                      >
                        <span>
                          {plan.isCustomPricing
                            ? "Contact Sales"
                            : showRegisterOnWebsite
                              ? "Start Free Trial"
                              : "Book a Demo"}
                        </span>
                        <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Mobile-only side-by-side swipe indicator dots */}
            {visiblePlans.length > 1 && (
              <div
                className="mt-3 flex items-center justify-center gap-1.5 md:hidden"
                aria-label="Pricing plans"
              >
                {visiblePlans.map((plan, idx) => {
                  const isCurrent = idx === activeCardIdx;
                  return (
                    <button
                      key={plan.id}
                      type="button"
                      onClick={() => scrollToPlanCard(idx)}
                      aria-label={`View ${plan.name} plan`}
                      aria-current={isCurrent ? "true" : undefined}
                      className={`h-2 rounded-full transition-all duration-200 ${
                        isCurrent
                          ? "w-6 bg-[#673de6] dark:bg-[#A78BFA]"
                          : "w-2 bg-[#CBD5E1] dark:bg-[#334155]"
                      }`}
                    />
                  );
                })}
              </div>
            )}
          </>
        ) : (
          <div className="mt-10 grid grid-cols-1 items-center gap-6 rounded-[16px] border border-[#E2E8F0] bg-white p-6 dark:border-[#252C49] dark:bg-[#11152D] lg:grid-cols-12">
            <div className="lg:col-span-4">
              <span className="text-xs font-bold text-[#475569] dark:text-[#A5B0C8]">
                {landingPricing.pricePrefix}
              </span>
              <div className="mt-1 text-3xl font-extrabold text-[#6D28D9] tabular-nums dark:text-[#B5A3FF]">
                {currencySymbol}
                {startingMonthlyPriceRupees.toLocaleString("en-IN")}
                <span className="text-sm font-medium text-[#475569] dark:text-[#929DB8]">
                  {landingPricing.priceSuffix}
                </span>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:col-span-5">
              {landingPricing.highlights.map((feature) => (
                <div key={feature} className="flex items-center gap-2 text-xs font-semibold text-[#1E293B] dark:text-[#F8FAFF]">
                  <Check className="h-4 w-4 shrink-0 text-[#10B981] dark:text-[#4ADE80]" aria-hidden="true" />
                  <span>{feature}</span>
                </div>
              ))}
            </div>
            <div className="lg:col-span-3 lg:text-right">
              <Link
                href={(landingPricing.ctaHref || "/pricing") as never}
                className="sx-btn-gradient inline-flex w-full items-center justify-center rounded-[10px] px-5 py-3 text-sm font-bold text-white lg:w-auto"
              >
                {landingPricing.ctaLabel}
              </Link>
            </div>
          </div>
        )}

        <div className="mt-8 flex flex-col items-center justify-between gap-3 text-xs text-[#475569] dark:text-[#929DB8] sm:flex-row">
          <p>
            {defaultTrialDays > 0 ? `${defaultTrialDays}-day free trial` : "Flexible onboarding"}
            {allowTrialWithoutCard ? " · No credit card required" : ""}
            {gstTaxPercent > 0 ? ` · Prices exclude ${gstTaxPercent}% GST` : ""}
          </p>
          <Link
            href="/pricing"
            className="group inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-sm font-bold text-[#6D28D9] transition-colors hover:text-[#7C3AED] hover:underline hover:underline-offset-4 dark:text-[#B5A3FF] dark:hover:text-[#DDD6FE]"
          >
            <span>Compare full features &amp; limits</span>
            <ArrowRight className="h-4 w-4 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5" />
          </Link>
        </div>
      </div>
    </section>
  );
}
