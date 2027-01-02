import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { HelpArticlePage } from "@/modules/marketing/components/help-article-page";
import type { DetailedHelpArticle } from "@/modules/marketing/data/help-data";
import { buildStorefrontMetadata } from "@/modules/marketing/seo/social-metadata";
import { websiteCmsService } from "@/server/platform/website-cms-service";

export const revalidate = 60;

interface HelpArticleRouteProps {
  params: Promise<{ slug: string }>;
}

function mapCmsToHelpArticle(item: {
  id: string;
  slug: string;
  title: string;
  categoryName: string;
  categoryId: string;
  subtitle: string;
  updatedAt: string;
  readTime: string;
  overviewText: string;
  beforeYouStart: string;
  setupSteps: { number: number; title: string; description: string }[];
  allSetMessage: string;
  relatedSlugs: string[];
}): DetailedHelpArticle {
  return {
    id: item.id,
    slug: item.slug,
    title: item.title,
    category: item.categoryName,
    categoryId: item.categoryId,
    subtitle: item.subtitle,
    lastUpdated: item.updatedAt.slice(0, 10),
    readTime: item.readTime,
    overviewText: item.overviewText,
    beforeYouStart: item.beforeYouStart,
    setupSteps: item.setupSteps,
    allSetMessage: item.allSetMessage,
    whatsNext: [],
    relatedSlugs: item.relatedSlugs,
  };
}

export async function generateMetadata({
  params,
}: HelpArticleRouteProps): Promise<Metadata> {
  const { slug } = await params;
  const cms = await websiteCmsService.getPublicStore();
  const item = cms.helpArticles.find((a) => a.slug === slug || a.id === slug);
  if (!item) return { title: "Help Article Not Found | ScholoNix" };
  return buildStorefrontMetadata({
    title: `${item.title} | ScholoNix Help Center`,
    description: item.subtitle,
    path: `/help/${item.slug}`,
    type: "article",
  });
}

export default async function HelpArticleRoutePage({ params }: HelpArticleRouteProps) {
  const { slug } = await params;
  const cms = await websiteCmsService.getPublicStore();
  const mappedAll = cms.helpArticles.map(mapCmsToHelpArticle);
  const index = mappedAll.findIndex((a) => a.slug === slug || a.id === slug);
  if (index === -1) notFound();

  const article = mappedAll[index]!;
  const relatedArticles = mappedAll
    .filter((a) => a.slug !== article.slug && (article.relatedSlugs.includes(a.slug) || a.categoryId === article.categoryId))
    .slice(0, 4);
  const prevArticle = index > 0 ? mappedAll[index - 1] ?? null : null;
  const nextArticle = index < mappedAll.length - 1 ? mappedAll[index + 1] ?? null : null;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "HowTo",
    name: article.title,
    description: article.subtitle,
    step: article.setupSteps.map((step) => ({
      "@type": "HowToStep",
      position: step.number,
      name: step.title,
      text: step.description,
    })),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <HelpArticlePage
        article={article}
        relatedArticles={relatedArticles}
        prevArticle={prevArticle}
        nextArticle={nextArticle}
      />
    </>
  );
}
