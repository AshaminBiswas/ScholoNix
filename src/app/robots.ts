import type { MetadataRoute } from "next";
import { siteConfig } from "@/config/site";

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
        allow: [
          "/",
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
        ],
        disallow: [
          "/api/",
          "/admin",
          "/admin/",
          "/dashboard",
          "/login",
          "/register",
          "/forgot-password",
          "/reset-password",
          "/verify-account",
          "/todos",
        ],
      },
    ],
    sitemap: `${siteConfig.url}/sitemap.xml`,
  };
}
