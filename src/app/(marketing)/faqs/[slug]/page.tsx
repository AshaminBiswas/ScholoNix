import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FaqDetailPage } from "@/modules/marketing/components/faq-detail-page";
import { getFaqBySlug, type DetailedFAQArticle } from "@/modules/marketing/data/faqs-data";
import { buildStorefrontMetadata } from "@/modules/marketing/seo/social-metadata";
import { websiteCmsService } from "@/server/platform/website-cms-service";

export const revalidate = 60;

interface PageProps {
  params: Promise<{ slug: string }>;
}

async function resolveFaqArticle(slug: string): Promise<DetailedFAQArticle | null> {
  const cms = await websiteCmsService.getPublicStore();
  const matched = cms.faqs.find((item) => item.slug === slug || item.id === slug);
  if (!matched) return null;

  const base = getFaqBySlug(slug);
  const related = cms.faqs
    .filter((item) => item.slug !== matched.slug && item.categoryId === matched.categoryId)
    .slice(0, 4)
    .map((item) => ({ id: item.slug, question: item.question, answer: item.answer }));

  if (base) {
    return {
      ...base,
      id: matched.slug,
      question: matched.question,
      category: matched.categoryName,
      categoryId: matched.categoryId,
      overview: matched.answer,
      relatedFaqs: related.length > 0 ? related : base.relatedFaqs,
    };
  }

  return {
    id: matched.slug,
    question: matched.question,
    subtitle: `Clear guidance regarding ${matched.question.toLowerCase().replace(/\?$/, "")}.`,
    category: matched.categoryName,
    categoryId: matched.categoryId,
    lastUpdated: matched.updatedAt.slice(0, 10),
    readingTime: "3 min",
    overview: matched.answer,
    howItWorks:
      "ScholoNix connects admissions, attendance, examinations, fees, and mobile communication inside one tenant-isolated platform.",
    keyBenefits: [],
    steps: [
      {
        stepNumber: 1,
        title: "Open School Admin settings",
        description: "Navigate to the relevant module from the left navigation menu.",
      },
      {
        stepNumber: 2,
        title: "Review & save configuration",
        description: "Align permissions, branding, and schedules with your school policy.",
      },
    ],
    callout: "Updates are synced securely across web portals, Campus App, and Driver App.",
    relatedFaqs: related,
  };
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const article = await resolveFaqArticle(slug);
  if (!article) return { title: "FAQ Not Found | ScholoNix" };
  return buildStorefrontMetadata({
    title: `${article.question} | ScholoNix FAQs`,
    description: article.subtitle || article.overview.slice(0, 160),
    path: `/faqs/${slug}`,
    type: "article",
  });
}

export default async function DynamicFaqPage({ params }: PageProps) {
  const { slug } = await params;
  const article = await resolveFaqArticle(slug);
  if (!article) notFound();

  const faqDetailSchema = {
    "@context": "https://schema.org",
    "@type": "Question",
    name: article.question,
    text: article.overview,
    acceptedAnswer: {
      "@type": "Answer",
      text: `${article.overview} ${article.howItWorks}`,
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqDetailSchema) }}
      />
      <FaqDetailPage article={article} />
    </>
  );
}
