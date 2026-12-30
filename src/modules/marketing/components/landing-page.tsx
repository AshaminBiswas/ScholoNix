"use client";

import React from "react";
import {
  DEFAULT_LANDING_PRICING_CONFIG,
  type LandingPricingConfig,
  type PlatformPlanRecord,
} from "@/modules/platform/types";
import { MarketingHeader } from "./marketing-header";
import { MarketingFooter } from "./marketing-footer";
import { LandingScrollProgress, ScrollReveal } from "./scroll-reveal";
import { HeroSection } from "./sections/hero-section";
import { TrustStripSection } from "./sections/trust-strip-section";
import { ModulesBentoSection } from "./sections/modules-bento-section";
import { ProductTourSection } from "./sections/product-tour-section";
import { RoleShowcaseSection } from "./sections/role-showcase-section";
import { WhyScholoNixSection } from "./sections/why-scholonix-section";
import { HowItWorksSection } from "./sections/how-it-works-section";
import { SecurityTrustSection } from "./sections/security-trust-section";
import { PricingPreviewSection } from "./sections/pricing-preview-section";
import { WorkflowsSection } from "./sections/workflows-section";
import { OnboardingFaqSection } from "./sections/onboarding-faq-section";
import { FinalCtaSection } from "./sections/final-cta-section";

export interface LandingPageProps {
  plans?: PlatformPlanRecord[];
  startingMonthlyPriceRupees?: number;
  currencySymbol?: string;
  yearlyDiscountPercent?: number;
  gstTaxPercent?: number;
  defaultTrialDays?: number;
  allowTrialWithoutCard?: boolean;
  showPricingOnWebsite?: boolean;
  landingPricing?: LandingPricingConfig;
}

export function LandingPage({
  plans = [],
  startingMonthlyPriceRupees = 1999,
  currencySymbol = "₹",
  yearlyDiscountPercent = 20,
  gstTaxPercent = 18,
  defaultTrialDays = 14,
  allowTrialWithoutCard = true,
  showPricingOnWebsite = true,
  landingPricing = DEFAULT_LANDING_PRICING_CONFIG,
}: LandingPageProps = {}) {
  return (
    <div className="relative min-h-screen overflow-x-clip bg-white text-[#0B1035] transition-colors duration-200 dark:bg-[#07091A] dark:text-[#F8FAFF]">
      <LandingScrollProgress />
      <MarketingHeader activePath="/" />

      <main id="main-content">
        {/* 02. Hero Section & Interactive Dashboard Showcase */}
        <HeroSection
          allowTrialWithoutCard={allowTrialWithoutCard}
          defaultTrialDays={defaultTrialDays}
        />

        {/* 03. Trust & Credibility (Verified Capabilities) */}
        <ScrollReveal>
          <TrustStripSection />
        </ScrollReveal>

        {/* 04. Product Features — Asymmetric Bento Grid */}
        <ScrollReveal>
          <ModulesBentoSection />
        </ScrollReveal>

        {/* 05. Interactive Product Tour */}
        <ScrollReveal>
          <ProductTourSection />
        </ScrollReveal>

        {/* 06. Solutions by User Role */}
        <ScrollReveal>
          <RoleShowcaseSection />
        </ScrollReveal>

        {/* 07. Why ScholoNix — Dark Navy Ecosystem */}
        <ScrollReveal>
          <WhyScholoNixSection />
        </ScrollReveal>

        {/* 08. How It Works — 3-Step Journey */}
        <ScrollReveal>
          <HowItWorksSection />
        </ScrollReveal>

        {/* 09. Security & Reliability */}
        <ScrollReveal>
          <SecurityTrustSection />
        </ScrollReveal>

        {/* 10. Live Pricing Section */}
        <ScrollReveal>
          <PricingPreviewSection
            plans={plans}
            currencySymbol={currencySymbol}
            yearlyDiscountPercent={yearlyDiscountPercent}
            gstTaxPercent={gstTaxPercent}
            defaultTrialDays={defaultTrialDays}
            allowTrialWithoutCard={allowTrialWithoutCard}
            showPricingOnWebsite={showPricingOnWebsite}
            startingMonthlyPriceRupees={startingMonthlyPriceRupees}
            landingPricing={landingPricing}
          />
        </ScrollReveal>

        {/* 11. Real Schools. Real Workflows. */}
        <ScrollReveal>
          <WorkflowsSection />
        </ScrollReveal>

        {/* 12. Frequently Asked Questions (12-item accordion) */}
        <ScrollReveal>
          <OnboardingFaqSection />
        </ScrollReveal>

        {/* 13. Final Call to Action */}
        <ScrollReveal direction="scale">
          <FinalCtaSection />
        </ScrollReveal>
      </main>

      {/* 14. Corporate Footer (Preserved untouched) */}
      <MarketingFooter />
    </div>
  );
}

export { LandingPage as HomePage };
