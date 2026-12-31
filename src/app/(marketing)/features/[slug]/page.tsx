import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { siteConfig } from "@/config/site";
import { FeatureDetailPage } from "@/modules/marketing/components/feature-detail-page";
import {
  getFeatureDetailBySlug,
  SINGLE_STOP_FEATURES,
} from "@/modules/marketing/data/feature-details-data";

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

  const canonicalUrl = `${siteConfig.url}/features/${feature.slug}`;
  const ogImageUrl = `${siteConfig.url}${feature.image}`;

  return {
    title: feature.seoTitle,
    description: feature.metaDescription,
    keywords: feature.keywords,
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title: feature.seoTitle,
      description: feature.metaDescription,
      url: canonicalUrl,
      siteName: "ScholoNix",
      type: "article",
      images: [
        {
          url: ogImageUrl,
          width: 960,
          height: 834,
          alt: feature.imageAlt,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: feature.seoTitle,
      description: feature.metaDescription,
      images: [ogImageUrl],
    },
  };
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
        primaryImageOfPage: `${siteConfig.url}${feature.image}`,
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
