import type { Metadata } from "next";
import { HelpPage } from "@/modules/marketing/components/help-page";
import { buildStorefrontMetadata } from "@/modules/marketing/seo/social-metadata";
import { websiteCmsService } from "@/server/platform/website-cms-service";

export const revalidate = 60;

export const metadata: Metadata = buildStorefrontMetadata({
  title: "Help Center & Knowledge Base | ScholoNix",
  description:
    "Step-by-step documentation for setting up your school workspace, importing students, configuring fees, attendance, and report cards.",
  path: "/help",
});

export default async function HelpRoutePage() {
  const cms = await websiteCmsService.getPublicStore();
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: cms.helpArticles.slice(0, 8).map((art) => ({
      "@type": "Question",
      name: art.title,
      acceptedAnswer: {
        "@type": "Answer",
        text: art.overviewText,
      },
    })),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <HelpPage articles={cms.helpArticles} />
    </>
  );
}
