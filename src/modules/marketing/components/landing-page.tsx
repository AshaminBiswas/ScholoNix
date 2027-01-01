"use client";

import React from "react";
import {
  getWebsiteThemePreset,
  type WebsiteSectionKey,
} from "@/config/website-themes";
import { useWebsiteConfig } from "@/components/marketing/website-config-provider";
import {
  DEFAULT_LANDING_PRICING_CONFIG,
  type LandingPricingConfig,
  type PlatformPlanRecord,
} from "@/modules/platform/types";
import { MarketingHeader } from "./marketing-header";
import { MarketingFooter } from "./marketing-footer";
import { ScrollReveal } from "./scroll-reveal";
import { StoryChapterRail } from "./story-chapter-rail";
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
  const { layoutTheme } = useWebsiteConfig();
  const preset = getWebsiteThemePreset(layoutTheme);

  const sectionRenderers: Record<WebsiteSectionKey, React.ReactNode> = {
    trust: (
      <ScrollReveal key="trust" direction="up" durationMs={720}>
        <TrustStripSection />
      </ScrollReveal>
    ),
    why: <WhyScholoNixSection key="why" />,
    security: (
      <ScrollReveal key="security" direction="depth" durationMs={840}>
        <SecurityTrustSection />
      </ScrollReveal>
    ),
    studio: <ProductTourSection key="studio" />,
    carousel: (
      <ScrollReveal key="carousel" direction="up" durationMs={740}>
        <FeaturesCarouselSection />
      </ScrollReveal>
    ),
    campus: <ConnectedCampusSection key="campus" />,
    pricing: (
      <ScrollReveal key="pricing" direction="depth" durationMs={800}>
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
    ),
    cta: (
      <ScrollReveal key="cta" direction="scale" durationMs={820}>
        <FinalCtaSection />
      </ScrollReveal>
    ),
  };

  return (
    <div
      data-layout-variant={preset.heroLayout}
      className="relative min-h-screen overflow-x-clip bg-white text-[#2f1c6a] transition-colors duration-200 dark:bg-[#07091A] dark:text-[#F8FAFF]"
    >
      <MarketingHeader activePath="/" />
      <StoryChapterRail sectionOrder={preset.sectionOrder} />

      <main id="main-content">
        <HeroSection
          allowTrialWithoutCard={allowTrialWithoutCard}
          defaultTrialDays={defaultTrialDays}
          layoutVariant={preset.heroLayout}
        />

        {preset.sectionOrder.map((key) => sectionRenderers[key])}
      </main>

      <MarketingFooter />
    </div>
  );
}

export { LandingPage as HomePage };
