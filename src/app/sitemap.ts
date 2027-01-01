import type { MetadataRoute } from "next";
import { siteConfig } from "@/config/site";
import { SINGLE_STOP_FEATURES } from "@/modules/marketing/data/feature-details-data";
import { websiteCmsService } from "@/server/platform/website-cms-service";

export const revalidate = 300;

const PUBLIC_STATIC_PATHS: Array<{
  path: string;
  changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"];
  priority: number;
}> = [
  { path: "", changeFrequency: "weekly", priority: 1 },
  { path: "/features", changeFrequency: "weekly", priority: 0.9 },
  { path: "/features/mobile", changeFrequency: "weekly", priority: 0.85 },
  { path: "/pricing", changeFrequency: "weekly", priority: 0.9 },
  { path: "/for-schools", changeFrequency: "monthly", priority: 0.85 },
  { path: "/security", changeFrequency: "monthly", priority: 0.8 },
  { path: "/about", changeFrequency: "monthly", priority: 0.7 },
  { path: "/contact", changeFrequency: "monthly", priority: 0.75 },
  { path: "/feedback", changeFrequency: "monthly", priority: 0.6 },
  { path: "/blog", changeFrequency: "weekly", priority: 0.8 },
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
  ) => {
    const url = `${baseUrl}${routePath}`;
    if (seen.has(url)) return;
    seen.add(url);
    entries.push({ url, lastModified, changeFrequency, priority });
  };

  for (const item of PUBLIC_STATIC_PATHS) {
    pushEntry(item.path, item.changeFrequency, item.priority);
  }
  for (const feature of SINGLE_STOP_FEATURES) {
    pushEntry(`/features/${feature.slug}`, "monthly", 0.8);
  }
  for (const post of cms.blogPosts) {
    pushEntry(`/blog/${post.slug}`, "monthly", 0.7);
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
