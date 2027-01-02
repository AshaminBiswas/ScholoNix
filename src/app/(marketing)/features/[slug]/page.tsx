import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { siteConfig } from "@/config/site";
import { FeatureDetailPage } from "@/modules/marketing/components/feature-detail-page";
import {
  getFeatureDetailBySlug,
  SINGLE_STOP_FEATURES,
} from "@/modules/marketing/data/feature-details-data";
import {
  buildStorefrontMetadata,
  getFeatureOgImagePath,
} from "@/modules/marketing/seo/social-metadata";

export const dynamic = "force-static";
export const dynamicParams = false;

interface FeatureRouteProps {
  params: Promise<{ slug: string }>;
}

export function generateStaticParams() {
  return SINGLE_STOP_FEATURES.map((feature) => ({
    slug: feature.slug,
  }));
}

export async function generateMetadata({
  params,
}: FeatureRouteProps): Promise<Metadata> {
  const { slug } = await params;
  const feature = getFeatureDetailBySlug(slug);
  if (!feature) {
    return {
      title: "Feature Not Found | ScholoNix",
    };
  }

  const ogImagePath = getFeatureOgImagePath(feature.slug);

  return buildStorefrontMetadata({
    title: feature.seoTitle,
    description: feature.metaDescription,
    path: `/features/${feature.slug}`,
    imagePath: ogImagePath,
    imageAlt: `${feature.title} — ScholoNix`,
    keywords: feature.keywords,
    type: "article",
  });
}

export default async function FeatureDetailRoutePage({
  params,
}: FeatureRouteProps) {
  const { slug } = await params;
  const feature = getFeatureDetailBySlug(slug);
  if (!feature) {
    notFound();
  }

  const pageUrl = `${siteConfig.url}/features/${feature.slug}`;
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "Home",
            item: siteConfig.url,
          },
          {
            "@type": "ListItem",
            position: 2,
            name: "Features",
            item: `${siteConfig.url}/features`,
          },
          {
            "@type": "ListItem",
            position: 3,
            name: feature.title,
            item: pageUrl,
          },
        ],
      },
      {
        "@type": "WebPage",
        name: feature.seoTitle,
        description: feature.metaDescription,
        url: pageUrl,
        primaryImageOfPage: `${siteConfig.url}${getFeatureOgImagePath(feature.slug)}`,
        isPartOf: {
          "@type": "WebSite",
          name: "ScholoNix",
          url: siteConfig.url,
        },
      },
      {
        "@type": "FAQPage",
        mainEntity: feature.faqs.map((faq) => ({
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
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <FeatureDetailPage feature={feature} />
    </>
  );
}
