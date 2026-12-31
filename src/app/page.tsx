import type { Metadata } from "next";
import { siteConfig } from "@/config/site";
import { HomePage } from "@/modules/marketing/components/landing-page";
import { platformPlansService } from "@/server/platform/platform-plans-service";

export const dynamic = "force-static";
export const revalidate = 300;

export const metadata: Metadata = {
  title: "ScholoNix | Connected School Management SaaS Platform",
  description:
    "All-in-one cloud school management platform unifying admissions, attendance, automated fee receipt PDFs, 12-theme report cards, real-time calling, live bus tracking, and multilingual mobile apps.",
  keywords: [
    "ScholoNix",
    "school management software",
    "school erp",
    "student information system",
    "report card generator",
    "fee management saas",
    "cbse icse school portal",
  ],
  alternates: {
    canonical: siteConfig.url,
  },
  openGraph: {
    title: "ScholoNix | One Connected School Operating System",
    description:
      "Unify admissions, attendance, automated fee receipts, 12-theme report cards, calling, and multilingual mobile apps on one tenant-isolated platform.",
    url: siteConfig.url,
    siteName: "ScholoNix",
    type: "website",
  },
};

export default async function RootHomePage() {
  const { plans, settings } = await platformPlansService.listPublicPlansAndSettings();
  const publicPlans = plans.filter((p) => p.code !== "test-1-inr");
  const pricedPlans = publicPlans.filter((p) => !p.isCustomPricing && p.monthlyPaise > 0);
  const minMonthlyPaise =
    pricedPlans.length > 0 ? Math.min(...pricedPlans.map((p) => p.monthlyPaise)) : 199_900;

  const overrideRupees = settings.landingPricingConfig?.startingPriceOverrideRupees;
  const computedRupees =
    typeof overrideRupees === "number" && Number.isFinite(overrideRupees)
      ? overrideRupees
      : Math.round(minMonthlyPaise / 100);

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        name: "ScholoNix",
        url: siteConfig.url,
        description: siteConfig.description,
      },
      {
        "@type": "Organization",
        name: "ScholoNix",
        url: siteConfig.url,
        logo: `${siteConfig.url}/icon.png`,
        description: siteConfig.description,
      },
      {
        "@type": "SoftwareApplication",
        name: "ScholoNix",
        applicationCategory: "EducationalApplication",
        operatingSystem: "Web, Android, iOS",
        url: siteConfig.url,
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
