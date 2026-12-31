"use client";

import React from "react";
import {
  DEFAULT_LANDING_PRICING_CONFIG,
  type LandingPricingConfig,
  type PlatformPlanRecord,
} from "@/modules/platform/types";
import { MarketingHeader } from "./marketing-header";
import { MarketingFooter } from "./marketing-footer";
import { ScrollReveal } from "./scroll-reveal";
import { HeroSection } from "./sections/hero-section";
import { TrustStripSection } from "./sections/trust-strip-section";
import { WhyScholoNixSection } from "./sections/why-scholonix-section";
import { SecurityTrustSection } from "./sections/security-trust-section";
import { ProductTourSection } from "./sections/product-tour-section";
import { FeaturesCarouselSection } from "./sections/features-carousel-section";
import { ConnectedCampusSection } from "./sections/connected-campus-section";
import { PricingPreviewSection } from "./sections/pricing-preview-section";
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
    <div className="relative min-h-screen overflow-x-clip bg-white text-[#2f1c6a] transition-colors duration-200 dark:bg-[#07091A] dark:text-[#F8FAFF]">
      <MarketingHeader activePath="/" />

      <main id="main-content">
        {/* 1. Dark Asymmetric Split Hero */}
        <HeroSection
          allowTrialWithoutCard={allowTrialWithoutCard}
          defaultTrialDays={defaultTrialDays}
        />

        {/* 2. Board & Architecture Logo Marquee */}
        <ScrollReveal>
          <TrustStripSection />
        </ScrollReveal>

        {/* 3. Composite Product Showcase + Why Choose Us */}
        <ScrollReveal>
          <WhyScholoNixSection />
        </ScrollReveal>

        {/* 4. Dark Royal-Purple Security Band */}
        <ScrollReveal>
          <SecurityTrustSection />
        </ScrollReveal>

        {/* 5. Dark Automation Studio Panel */}
        <ScrollReveal>
          <ProductTourSection />
        </ScrollReveal>

        {/* 6. Comprehensive Features — Horizontal Carousel */}
        <ScrollReveal>
          <FeaturesCarouselSection />
        </ScrollReveal>

        {/* 7. Connected Campus Zig-Zag Story Rows (5 cleaned visuals) */}
        <ConnectedCampusSection />

        {/* Live DB Pricing Section (hidden cleanly if disabled in Company Admin) */}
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

        {/* 9. Bottom Royal-Purple CTA Banner */}
        <ScrollReveal direction="scale">
          <FinalCtaSection />
        </ScrollReveal>
      </main>

      {/* 10. Soft Lavender 4-Column Footer */}
      <MarketingFooter />
    </div>
  );
}

export { LandingPage as HomePage };