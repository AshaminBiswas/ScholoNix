import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GuideDetailPage } from "@/modules/marketing/components/guide-detail-page";
import type { GuideItem } from "@/modules/marketing/data/guides-data";
import { buildStorefrontMetadata } from "@/modules/marketing/seo/social-metadata";
import { websiteCmsService } from "@/server/platform/website-cms-service";
import type { CmsGuideItem } from "@/modules/platform/website-cms-types";

export const revalidate = 60;

interface PageProps {
  params: Promise<{ slug: string }>;
}

function mapCmsToGuide(item: CmsGuideItem): GuideItem {
  return {
    id: item.id,
    slug: item.slug,
    title: item.title,
    description: item.description,
    category: item.categoryName,
    categoryId: item.categoryId,
    readingTime: item.readingTime,
    badgeType: item.badgeType,
    iconType: "rocket",
    stepsCount: item.steps.length,
    featured: item.featured,
    popular: item.popular,
    overview: item.overview,
    steps: item.steps,
  };
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const cms = await websiteCmsService.getPublicStore();
  const guide = cms.guides.find((g) => g.slug === slug || g.id === slug);
  if (!guide) return { title: "Guide Not Found | ScholoNix" };
  return buildStorefrontMetadata({
    title: `${guide.title} | Step-by-Step Guides | ScholoNix`,
    description: guide.description,
    path: `/guides/${slug}`,
    type: "article",
  });
}

export default async function DynamicGuidePage({ params }: PageProps) {
  const { slug } = await params;
  const cms = await websiteCmsService.getPublicStore();
  const allGuides = cms.guides.map(mapCmsToGuide);
  const index = allGuides.findIndex((g) => g.slug === slug || g.id === slug);
  if (index === -1) notFound();

  const guide = allGuides[index]!;
  const relatedGuides = allGuides
    .filter((g) => g.categoryId === guide.categoryId && g.slug !== guide.slug)
    .slice(0, 3);
  const prevGuide = index > 0 ? allGuides[index - 1] ?? null : null;
  const nextGuide = index < allGuides.length - 1 ? allGuides[index + 1] ?? null : null;

  const howToSchema = {
    "@context": "https://schema.org",
    "@type": "HowTo",
    name: guide.title,
    description: guide.description,
    step: (guide.steps ?? []).map((s) => ({
      "@type": "HowToStep",
      position: s.stepNumber,
      name: s.title,
      text: s.description,
    })),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(howToSchema) }}
      />
      <GuideDetailPage
        guide={guide}
        relatedGuides={relatedGuides}
        prevGuide={prevGuide}
        nextGuide={nextGuide}
      />
    </>
  );
}
