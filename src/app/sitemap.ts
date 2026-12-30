import type { MetadataRoute } from "next";
import { siteConfig } from "@/config/site";

const PUBLIC_STATIC_PATHS = [
  "",
  "/features",
  "/pricing",
  "/for-schools",
  "/security",
  "/about",
  "/contact",
  "/blog",
  "/faqs",
  "/guides",
  "/help",
  "/privacy",
  "/terms",
];

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = siteConfig.url;
  const lastModified = new Date();

  return PUBLIC_STATIC_PATHS.map((routePath) => ({
    url: `${baseUrl}${routePath}`,
    lastModified,
    changeFrequency: routePath === "" ? "weekly" : "monthly",
    priority: routePath === "" ? 1 : routePath === "/pricing" || routePath === "/features" ? 0.8 : 0.7,
  }));
}
