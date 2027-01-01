import type { Metadata } from "next";
import { siteConfig } from "@/config/site";
import { PricingPage } from "@/modules/marketing/components/pricing-page";
import { buildDefaultPricingFaqs } from "@/modules/marketing/components/pricing/pricing-helpers";
import { platformPlansService } from "@/server/platform/platform-plans-service";
import { websiteCmsService } from "@/server/platform/website-cms-service";

export const dynamic = "force-static";
export const revalidate = 300;

export const metadata: Metadata = {
  title: "Simple & Transparent Pricing | ScholoNix",
  description:
    "Flexible school management software pricing for Indian schools. Compare all 34 modules, apply live promo codes, preview GST totals, and estimate cost per student.",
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
      "Compare ScholoNix plans and all 34 modules. Transparent quotas, GST calculator, live coupon validation, and a guided campus plan finder.",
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
  const [{ plans, settings, activeCampaigns }, cmsStore] = await Promise.all([
    platformPlansService.listPublicPlansAndSettings(),
    websiteCmsService.getPublicStore(),
  ]);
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

  const cmsPricingFaqs = cmsStore.faqs
    .filter((f) => /pricing|plan|billing|payment|gst/i.test(`${f.categoryName} ${f.categoryId} ${f.question}`))
    .slice(0, 6)
    .map((f) => ({
      id: f.id,
      question: f.question,
      answer: f.answer,
    }));

  const effectiveFaqs =
    cmsPricingFaqs.length > 0
      ? cmsPricingFaqs
      : buildDefaultPricingFaqs({
          defaultTrialDays: settings.defaultTrialDays,
          allowTrialWithoutCard: settings.allowTrialWithoutCard,
          gstTaxPercent: settings.gstTaxPercent,
        });

  const { "@context": _unusedSchemaContext, ...softwareApplicationNode } = jsonLd;
void _unusedSchemaContext;

const dynamicJsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        ...softwareApplicationNode,
        offers: dynamicOffers.length > 0 ? dynamicOffers : softwareApplicationNode.offers,
      },
      {
        "@type": "FAQPage",
        mainEntity: effectiveFaqs.map((faq) => ({
          "@type": "Question",
          name: faq.question,
          acceptedAnswer: {
            "@type": "Answer",
            text: faq.answer,
          },
        })),
      },
    ],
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
        initialCmsFaqs={effectiveFaqs}
      />
    </>
  );
}
