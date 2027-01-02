import type { Metadata } from "next";
import { siteConfig } from "@/config/site";
import { BlogPage } from "@/modules/marketing/components/blog-page";
import {
  SECTION_OG_IMAGES,
  buildStorefrontMetadata,
} from "@/modules/marketing/seo/social-metadata";
import { websiteCmsService } from "@/server/platform/website-cms-service";

export const revalidate = 60;

export const metadata: Metadata = buildStorefrontMetadata({
  title: "School Management Insights & Resources | Blog | ScholoNix",
  description:
    "Explore practical articles, tips, and best practices on school management, digital transformation, report cards, and parent communication.",
  path: "/blog",
  imagePath: SECTION_OG_IMAGES.blog,
  imageAlt: "ScholoNix Blog — School Management Insights & Playbooks",
});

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
