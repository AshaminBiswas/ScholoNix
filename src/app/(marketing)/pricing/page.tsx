import type { Metadata } from "next";
import { siteConfig } from "@/config/site";
import { PricingPage } from "@/modules/marketing/components/pricing-page";
import { platformPlansService } from "@/server/platform/platform-plans-service";

export const dynamic = "force-static";
export const revalidate = 300;

export const metadata: Metadata = {
  title: "Simple & Transparent Pricing | ScholoNix",
  description:
    "Flexible, transparent school management software pricing for Indian schools. Starter, Professional, and Enterprise plans with zero hidden fees and a 14-day free trial.",
  keywords: [
    "school management pricing",
    "school erp cost india",
    "school software subscription",
    "cbse school management pricing",
    "school fee management pricing",
  ],
  openGraph: {
    title: "Simple & Transparent Pricing | ScholoNix",
    description:
      "Choose a school management plan that fits your school's size and needs. Full feature access, secure & reliable, dedicated support.",
    url: `${siteConfig.url}/pricing`,
    siteName: "ScholoNix",
    type: "website",
  },
  alternates: {
    canonical: `${siteConfig.url}/pricing`,
  },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "ScholoNix",
  applicationCategory: "EducationalApplication",
  operatingSystem: "Web, Android, iOS",
  url: `${siteConfig.url}/pricing`,
  offers: [
    {
      "@type": "Offer",
      name: "Essential Plan",
      price: "1999",
      priceCurrency: "INR",
      billingDuration: "P1M",
      description: "Ideal for small schools getting started with digital school management.",
    },
    {
      "@type": "Offer",
      name: "Professional Plan",
      price: "3999",
      priceCurrency: "INR",
      billingDuration: "P1M",
      description: "Perfect for growing schools with advanced needs and more users.",
    },
    {
      "@type": "Offer",
      name: "Enterprise Plan",
      price: "7999",
      priceCurrency: "INR",
      billingDuration: "P1M",
      description: "Best for large schools or school groups with multi-branch requirements.",
    },
  ],
};

export default async function PricingRoutePage() {
  const { plans, settings, activeCampaigns } =
    await platformPlansService.listPublicPlansAndSettings();
  const publicPlans = plans.filter(
    (p) =>
      p.code.toLowerCase() !== "test-1-inr" &&
      !/^test\s*₹?\s*1\s*plan$/i.test(p.name.trim()),
  );
  const dynamicOffers = publicPlans
    .filter((p) => !p.isCustomPricing)
    .map((p) => ({
      "@type": "Offer",
      name: `${p.name} Plan`,
      price: String(Math.round(p.monthlyPaise / 100)),
      priceCurrency: settings.currencyCode || "INR",
      billingDuration: "P1M",
      description: p.tagline,
    }));

  const dynamicJsonLd = {
    ...jsonLd,
    offers: dynamicOffers.length > 0 ? dynamicOffers : jsonLd.offers,
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(dynamicJsonLd) }}
      />
      <PricingPage
        initialPlans={publicPlans}
        initialSettings={settings}
        initialCampaigns={activeCampaigns}
      />
    </>
  );
}
