import type { MetadataRoute } from "next";
import { siteConfig } from "@/config/site";
import { SINGLE_STOP_FEATURES } from "@/modules/marketing/data/feature-details-data";
import { ALL_BLOG_POSTS } from "@/modules/marketing/data/blog-data";
import { getAllFaqSlugs } from "@/modules/marketing/data/faqs-data";
import { ALL_GUIDES } from "@/modules/marketing/data/guides-data";
import { DETAILED_HELP_ARTICLES } from "@/modules/marketing/data/help-data";

const PUBLIC_STATIC_PATHS: Array<{
  path: string;
  changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"];
  priority: number;
}> = [
  { path: "", changeFrequency: "weekly", priority: 1 },
  { path: "/features", changeFrequency: "weekly", priority: 0.9 },
  { path: "/pricing", changeFrequency: "weekly", priority: 0.9 },
  { path: "/for-schools", changeFrequency: "monthly", priority: 0.85 },
  { path: "/security", changeFrequency: "monthly", priority: 0.8 },
  { path: "/about", changeFrequency: "monthly", priority: 0.7 },
  { path: "/contact", changeFrequency: "monthly", priority: 0.75 },
  { path: "/blog", changeFrequency: "weekly", priority: 0.8 },
  { path: "/faqs", changeFrequency: "monthly", priority: 0.75 },
  { path: "/guides", changeFrequency: "monthly", priority: 0.75 },
  { path: "/help", changeFrequency: "monthly", priority: 0.75 },
  { path: "/privacy", changeFrequency: "yearly", priority: 0.4 },
  { path: "/terms", changeFrequency: "yearly", priority: 0.4 },
];

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = siteConfig.url;
  const lastModified = new Date();
  const seen = new Set<string>();
  const entries: MetadataRoute.Sitemap = [];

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
  for (const post of ALL_BLOG_POSTS) {
    pushEntry(`/blog/${post.slug}`, "monthly", 0.7);
  }
  for (const guide of ALL_GUIDES) {
    pushEntry(`/guides/${guide.slug}`, "monthly", 0.7);
  }
  for (const article of DETAILED_HELP_ARTICLES) {
    pushEntry(`/help/${article.slug}`, "monthly", 0.65);
  }
  for (const faqSlug of getAllFaqSlugs()) {
    pushEntry(`/faqs/${faqSlug}`, "monthly", 0.6);
  }

  return entries;
}
