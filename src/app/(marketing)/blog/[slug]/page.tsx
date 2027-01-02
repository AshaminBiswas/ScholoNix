import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { siteConfig } from "@/config/site";
import { BlogPostPage } from "@/modules/marketing/components/blog-post-page";
import type { BlogPostData } from "@/modules/marketing/data/blog-data";
import {
  SECTION_OG_IMAGES,
  buildStorefrontMetadata,
} from "@/modules/marketing/seo/social-metadata";
import { websiteCmsService } from "@/server/platform/website-cms-service";
import type { CmsBlogPost } from "@/modules/platform/website-cms-types";

export const revalidate = 60;

interface BlogPostRouteProps {
  params: Promise<{ slug: string }>;
}

function initialsFromName(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("") || "SN";
}

function mapCmsToBlogPost(item: CmsBlogPost): BlogPostData {
  return {
    id: item.id,
    slug: item.slug,
    categoryId: item.categoryId,
    categoryName: item.categoryName,
    title: item.title,
    subtitle: item.subtitle,
    excerpt: item.excerpt,
    author: {
      name: item.authorName,
      role: item.authorRole,
      title: item.authorRole,
      bio: "",
      initials: initialsFromName(item.authorName),
      readTime: item.readTime,
      date: item.publishedDate,
    },
    tags: item.tags,
    tableOfContents: [],
    content: {
      intro: item.intro,
      section1: { heading: item.sectionHeading, text: item.sectionText },
      benefitsHeading: "Key Benefits",
      benefits: [],
      section2: { heading: "Step-by-Step Guide", steps: item.steps },
      conclusion: { heading: item.conclusionHeading, text: item.conclusionText },
    },
    visualType: item.visualType,
    comments: [],
    featured: item.featured,
  };
}

export async function generateMetadata({
  params,
}: BlogPostRouteProps): Promise<Metadata> {
  const { slug } = await params;
  const cms = await websiteCmsService.getPublicStore();
  const post = cms.blogPosts.find((p) => p.slug === slug || p.id === slug);
  if (!post) return { title: "Article Not Found | ScholoNix" };
  return buildStorefrontMetadata({
    title: `${post.title} | ScholoNix Blog`,
    description: post.subtitle,
    path: `/blog/${post.slug}`,
    imagePath: SECTION_OG_IMAGES.blog,
    imageAlt: `${post.title} — ScholoNix Blog`,
    keywords: post.tags,
    type: "article",
    modifiedTime: post.updatedAt,
  });
}

export default async function BlogPostRoutePage({ params }: BlogPostRouteProps) {
  const { slug } = await params;
  const cms = await websiteCmsService.getPublicStore();
  const allPosts = cms.blogPosts.map(mapCmsToBlogPost);
  const index = allPosts.findIndex((p) => p.slug === slug || p.id === slug);
  if (index === -1) notFound();

  const post = allPosts[index]!;
  const relatedPosts = allPosts.filter((p) => p.slug !== post.slug).slice(0, 3);
  const prevPost = index > 0 ? allPosts[index - 1] ?? null : null;
  const nextPost = index < allPosts.length - 1 ? allPosts[index + 1] ?? null : null;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title,
    description: post.subtitle,
    author: { "@type": "Person", name: post.author.name, jobTitle: post.author.role },
    publisher: { "@type": "Organization", name: "ScholoNix", url: siteConfig.url },
    mainEntityOfPage: { "@type": "WebPage", "@id": `${siteConfig.url}/blog/${post.slug}` },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <BlogPostPage
        post={post}
        relatedPosts={relatedPosts}
        prevPost={prevPost}
        nextPost={nextPost}
      />
    </>
  );
}
