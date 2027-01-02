import type { Metadata } from "next";
import { siteConfig } from "@/config/site";
import { HomePage } from "@/modules/marketing/components/landing-page";
import { SINGLE_STOP_FEATURES } from "@/modules/marketing/data/feature-details-data";
import {
  SECTION_OG_IMAGES,
  buildStorefrontMetadata,
} from "@/modules/marketing/seo/social-metadata";
import { platformPlansService } from "@/server/platform/platform-plans-service";
import { websiteCmsService } from "@/server/platform/website-cms-service";

export const dynamic = "force-static";
export const revalidate = 300;

export const metadata: Metadata = buildStorefrontMetadata({
  title: "ScholoNix | Connected School Management SaaS Platform",
  description:
    "All-in-one cloud school management platform unifying admissions, attendance, automated fee receipt PDFs, 12-theme report cards, real-time calling, live bus tracking, and multilingual mobile apps.",
  path: "/",
  imagePath: SECTION_OG_IMAGES.home,
  imageAlt: "ScholoNix — Run Your Entire School From One Secure Platform",
  keywords: [
    "ScholoNix",
    "school management software",
    "school erp",
    "student information system",
    "report card generator",
    "fee management saas",
    "cbse icse school portal",
  ],
  type: "website",
});

export default async function RootHomePage() {
  const [{ plans, settings }, cms] = await Promise.all([
    platformPlansService.listPublicPlansAndSettings(),
    websiteCmsService.getPublicStore(),
  ]);
  const publicPlans = plans.filter((p) => p.code !== "test-1-inr");
  const pricedPlans = publicPlans.filter((p) => !p.isCustomPricing && p.monthlyPaise > 0);
  const minMonthlyPaise =
    pricedPlans.length > 0 ? Math.min(...pricedPlans.map((p) => p.monthlyPaise)) : 199_900;

  const overrideRupees = settings.landingPricingConfig?.startingPriceOverrideRupees;
  const computedRupees =
    typeof overrideRupees === "number" && Number.isFinite(overrideRupees)
      ? overrideRupees
      : Math.round(minMonthlyPaise / 100);

  const topFaqs = cms.faqs.slice(0, 5);
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        name: "ScholoNix",
        url: siteConfig.url,
        description: siteConfig.description,
        inLanguage: "en-IN",
        potentialAction: {
          "@type": "SearchAction",
          target: `${siteConfig.url}/faqs?q={search_term_string}`,
          "query-input": "required name=search_term_string",
        },
      },
      {
        "@type": "Organization",
        name: "ScholoNix",
        url: siteConfig.url,
        logo: `${siteConfig.url}/icon.png`,
        description: siteConfig.description,
        areaServed: "IN",
      },
      {
        "@type": "SoftwareApplication",
        name: "ScholoNix",
        applicationCategory: "EducationalApplication",
        operatingSystem: "Web, Android, iOS",
        inLanguage: ["en", "hi", "bn", "ar"],
        url: siteConfig.url,
        image: `${siteConfig.url}${SECTION_OG_IMAGES.home}`,
        featureList: SINGLE_STOP_FEATURES.map((f) => f.title),
        offers: publicPlans
          .filter((p) => p.isActive && p.showOnWebsite && !p.isCustomPricing && p.monthlyPaise > 0)
          .map((p) => ({
            "@type": "Offer",
            name: `${p.name} Plan`,
            price: String(Math.round(p.monthlyPaise / 100)),
            priceCurrency: settings.currencyCode || "INR",
            billingDuration: "P1M",
            description: p.tagline,
          })),
      },
      ...(topFaqs.length > 0
        ? [
            {
              "@type": "FAQPage",
              mainEntity: topFaqs.map((faq) => ({
                "@type": "Question",
                name: faq.question,
                acceptedAnswer: {
                  "@type": "Answer",
                  text: faq.answer,
                },
              })),
            },
          ]
        : []),
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <HomePage
        plans={publicPlans}
        startingMonthlyPriceRupees={computedRupees}
        currencySymbol={settings.currencySymbol || "₹"}
        yearlyDiscountPercent={settings.yearlyDiscountPercent}
        gstTaxPercent={settings.gstTaxPercent}
        defaultTrialDays={settings.defaultTrialDays}
        allowTrialWithoutCard={settings.allowTrialWithoutCard}
        showPricingOnWebsite={settings.showPricingOnWebsite}
        landingPricing={settings.landingPricingConfig}
      />
    </>
  );
}
