import type { Metadata } from "next";
import { siteConfig } from "@/config/site";
import { BlogPage } from "@/modules/marketing/components/blog-page";
import { websiteCmsService } from "@/server/platform/website-cms-service";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "School Management Insights & Resources | Blog",
  description:
    "Explore practical articles, tips, and best practices on school management, digital transformation, report cards, and parent communication.",
  alternates: {
    canonical: `${siteConfig.url}/blog`,
  },
};

export default async function BlogRoutePage() {
  const cms = await websiteCmsService.getPublicStore();
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Blog",
    name: "ScholoNix Blog",
    description:
      "Practical articles and playbooks on school management, digital transformation, and education operations.",
    url: `${siteConfig.url}/blog`,
    publisher: {
      "@type": "Organization",
      name: "ScholoNix",
      url: siteConfig.url,
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <BlogPage posts={cms.blogPosts} />
    </>
  );
}
