import type { MetadataRoute } from "next";
import { siteConfig } from "@/config/site";
import { SINGLE_STOP_FEATURES } from "@/modules/marketing/data/feature-details-data";
import {
  SECTION_OG_IMAGES,
  getFeatureOgImagePath,
} from "@/modules/marketing/seo/social-metadata";
import { websiteCmsService } from "@/server/platform/website-cms-service";

export const revalidate = 300;

const PUBLIC_STATIC_PATHS: Array<{
  path: string;
  changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"];
  priority: number;
  image?: string;
}> = [
  { path: "", changeFrequency: "weekly", priority: 1, image: SECTION_OG_IMAGES.home },
  {
    path: "/features",
    changeFrequency: "weekly",
    priority: 0.9,
    image: SECTION_OG_IMAGES.features,
  },
  {
    path: "/features/mobile",
    changeFrequency: "weekly",
    priority: 0.85,
    image: SECTION_OG_IMAGES.mobileApps,
  },
  {
    path: "/pricing",
    changeFrequency: "weekly",
    priority: 0.9,
    image: SECTION_OG_IMAGES.pricing,
  },
  {
    path: "/for-schools",
    changeFrequency: "monthly",
    priority: 0.85,
    image: SECTION_OG_IMAGES.home,
  },
  {
    path: "/security",
    changeFrequency: "monthly",
    priority: 0.8,
    image: SECTION_OG_IMAGES.home,
  },
  {
    path: "/share-kit",
    changeFrequency: "monthly",
    priority: 0.65,
    image: SECTION_OG_IMAGES.home,
  },
  { path: "/about", changeFrequency: "monthly", priority: 0.7 },
  { path: "/contact", changeFrequency: "monthly", priority: 0.75 },
  { path: "/feedback", changeFrequency: "monthly", priority: 0.6 },
  {
    path: "/blog",
    changeFrequency: "weekly",
    priority: 0.8,
    image: SECTION_OG_IMAGES.blog,
  },
  { path: "/faqs", changeFrequency: "monthly", priority: 0.75 },
  { path: "/guides", changeFrequency: "monthly", priority: 0.75 },
  { path: "/help", changeFrequency: "monthly", priority: 0.75 },
  { path: "/privacy", changeFrequency: "yearly", priority: 0.4 },
  { path: "/terms", changeFrequency: "yearly", priority: 0.4 },
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = siteConfig.url;
  const lastModified = new Date();
  const seen = new Set<string>();
  const entries: MetadataRoute.Sitemap = [];
  const cms = await websiteCmsService.getPublicStore();

  const pushEntry = (
    routePath: string,
    changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"],
    priority: number,
    imagePath?: string,
  ) => {
    const url = `${baseUrl}${routePath}`;
    if (seen.has(url)) return;
    seen.add(url);
    entries.push({
      url,
      lastModified,
      changeFrequency,
      priority,
      ...(imagePath ? { images: [`${baseUrl}${imagePath}`] } : {}),
    });
  };

  for (const item of PUBLIC_STATIC_PATHS) {
    pushEntry(item.path, item.changeFrequency, item.priority, item.image);
  }
  for (const feature of SINGLE_STOP_FEATURES) {
    pushEntry(
      `/features/${feature.slug}`,
      "monthly",
      0.8,
      getFeatureOgImagePath(feature.slug),
    );
  }
  for (const post of cms.blogPosts) {
    pushEntry(`/blog/${post.slug}`, "monthly", 0.7, SECTION_OG_IMAGES.blog);
  }
  for (const guide of cms.guides) {
    pushEntry(`/guides/${guide.slug}`, "monthly", 0.7);
  }
  for (const article of cms.helpArticles) {
    pushEntry(`/help/${article.slug}`, "monthly", 0.65);
  }
  for (const faq of cms.faqs) {
    pushEntry(`/faqs/${faq.slug}`, "monthly", 0.6);
  }

  return entries;
}
