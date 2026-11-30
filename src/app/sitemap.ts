import type { MetadataRoute } from "next";
import { siteConfig } from "@/config/site";

const PUBLIC_STATIC_PATHS = [
  "",
  "/features",
  "/pricing",
  "/for-schools",
  "/contact",
  "/blog",
  "/faqs",
  "/guides",
  "/help",
];

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = siteConfig.url;
  const lastModified = new Date();

  return PUBLIC_STATIC_PATHS.map((routePath) => ({
    url: `${baseUrl}${routePath}`,
    lastModified,
    changeFrequency: routePath === "" ? "weekly" : "monthly",
    priority: routePath === "" ? 1 : 0.7,
  }));
}
