import type { Metadata } from "next";
import { siteConfig } from "@/config/site";
import { GuidesPage } from "@/modules/marketing/components/guides-page";
import { buildStorefrontMetadata } from "@/modules/marketing/seo/social-metadata";
import { websiteCmsService } from "@/server/platform/website-cms-service";

export const revalidate = 60;

export const metadata: Metadata = buildStorefrontMetadata({
  title: "Step-by-Step Guides | ScholoNix",
  description:
    "Learn how to set up and run every ScholoNix module with step-by-step operational guides for school teams.",
  path: "/guides",
});

export default async function Page() {
  const cms = await websiteCmsService.getPublicStore();
  const guidesSchema = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "ScholoNix Step-by-Step Guides",
    itemListElement: cms.guides.map((guide, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: guide.title,
      description: guide.description,
      url: `${siteConfig.url}/guides/${guide.slug}`,
    })),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(guidesSchema) }}
      />
      <GuidesPage guides={cms.guides} />
    </>
  );
}
