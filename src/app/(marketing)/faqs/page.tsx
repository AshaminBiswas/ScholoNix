import type { Metadata } from "next";
import { FaqsPage } from "@/modules/marketing/components/faqs-page";
import { buildStorefrontMetadata } from "@/modules/marketing/seo/social-metadata";
import { websiteCmsService } from "@/server/platform/website-cms-service";

export const revalidate = 60;

export const metadata: Metadata = buildStorefrontMetadata({
  title: "Frequently Asked Questions (FAQs) | ScholoNix",
  description:
    "Find quick answers to common questions about ScholoNix features, pricing plans, security, attendance, report cards, and onboarding.",
  path: "/faqs",
});

export default async function Page() {
  const cms = await websiteCmsService.getPublicStore();
  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: cms.faqs.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
      />
      <FaqsPage items={cms.faqs} />
    </>
  );
}
