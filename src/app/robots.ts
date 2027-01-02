import type { MetadataRoute } from "next";
import { siteConfig } from "@/config/site";

const PUBLIC_STOREFRONT_ALLOW = [
  "/",
  "/features",
  "/features/",
  "/pricing",
  "/for-schools",
  "/security",
  "/about",
  "/contact",
  "/feedback",
  "/blog",
  "/blog/",
  "/faqs",
  "/faqs/",
  "/guides",
  "/guides/",
  "/help",
  "/help/",
  "/share-kit",
  "/privacy",
  "/terms",
  "/llms.txt",
  "/llms-full.txt",
];

const PRIVATE_ENTITY_DISALLOW = [
  "/api/",
  "/api-docs",
  "/admin",
  "/admin/",
  "/dashboard",
  "/dashboard/",
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/verify-account",
  "/todos",
];

const AI_ANSWER_ENGINE_BOTS = [
  "OAI-SearchBot",
  "GPTBot",
  "ClaudeBot",
  "PerplexityBot",
  "Google-Extended",
  "Applebot-Extended",
];

export default function robots(): MetadataRoute.Robots {
  const isVercelPreview = process.env.VERCEL_ENV === "preview";

  if (isVercelPreview) {
    return {
      rules: [
        {
          userAgent: "*",
          disallow: "/",
        },
      ],
    };
  }

  return {
    rules: [
      {
        userAgent: "*",
        allow: PUBLIC_STOREFRONT_ALLOW,
        disallow: PRIVATE_ENTITY_DISALLOW,
      },
      ...AI_ANSWER_ENGINE_BOTS.map((userAgent) => ({
        userAgent,
        allow: PUBLIC_STOREFRONT_ALLOW,
        disallow: PRIVATE_ENTITY_DISALLOW,
      })),
    ],
    host: siteConfig.url,
    sitemap: `${siteConfig.url}/sitemap.xml`,
  };
}
