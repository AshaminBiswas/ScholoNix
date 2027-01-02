import type { Metadata } from "next";
import { siteConfig } from "@/config/site";

export const OG_IMAGE_WIDTH = 1200;
export const OG_IMAGE_HEIGHT = 630;
export const DEFAULT_OG_IMAGE_PATH = "/images/og/scholonix-home.jpg";

export const SECTION_OG_IMAGES = {
  home: "/images/og/scholonix-home.jpg",
  features: "/images/og/features.jpg",
  mobileApps: "/images/og/mobile-apps.jpg",
  pricing: "/images/og/pricing.jpg",
  blog: "/images/og/blog.jpg",
} as const;

export function getFeatureOgImagePath(slug: string): string {
  const safeSlug = slug.trim().toLowerCase().replace(/[^a-z0-9-]/g, "");
  return safeSlug ? `/images/og/features/${safeSlug}.jpg` : SECTION_OG_IMAGES.features;
}

export function resolveAbsoluteSiteUrl(pathOrUrl: string): string {
  if (/^https?:\/\//i.test(pathOrUrl)) {
    return pathOrUrl;
  }
  const normalizedPath = pathOrUrl.startsWith("/") ? pathOrUrl : `/${pathOrUrl}`;
  return `${siteConfig.url}${normalizedPath}`;
}

function inferImageMimeType(imageUrl: string): "image/jpeg" | "image/png" | "image/webp" {
  const lower = imageUrl.toLowerCase().split("?")[0] ?? "";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".webp")) return "image/webp";
  return "image/jpeg";
}

export interface StorefrontMetadataInput {
  title: string;
  description: string;
  path: string;
  imagePath?: string;
  imageAlt?: string;
  keywords?: string[];
  type?: "website" | "article";
  publishedTime?: string;
  modifiedTime?: string;
}

/**
 * Canonical Next.js Metadata builder for all PUBLIC storefront routes.
 *
 * Guarantees:
 * - Never accidentally drops `og:image` (Next.js replaces parent `openGraph` instead of merging).
 * - Uses WhatsApp/Meta/X/LinkedIn-safe 1200x630 JPEG URLs with explicit width, height, type, secureUrl & alt.
 * - Enables rich snippet directives for SEO, AEO, and GEO (`max-image-preview: large`, `max-snippet: -1`).
 */
export function buildStorefrontMetadata(input: StorefrontMetadataInput): Metadata {
  const canonicalUrl = resolveAbsoluteSiteUrl(input.path);
  const ogImageUrl = resolveAbsoluteSiteUrl(input.imagePath ?? DEFAULT_OG_IMAGE_PATH);
  const ogImageAlt = input.imageAlt ?? `${input.title} — ScholoNix`;
  const mimeType = inferImageMimeType(ogImageUrl);

  return {
    title: input.title,
    description: input.description,
    ...(input.keywords?.length ? { keywords: input.keywords } : {}),
    alternates: {
      canonical: canonicalUrl,
    },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        "max-image-preview": "large",
        "max-snippet": -1,
        "max-video-preview": -1,
      },
    },
    openGraph: {
      title: input.title,
      description: input.description,
      url: canonicalUrl,
      siteName: "ScholoNix",
      locale: "en_IN",
      type: input.type ?? "website",
      ...(input.type === "article" && input.publishedTime
        ? { publishedTime: input.publishedTime }
        : {}),
      ...(input.type === "article" && input.modifiedTime
        ? { modifiedTime: input.modifiedTime }
        : {}),
      images: [
        {
          url: ogImageUrl,
          secureUrl: ogImageUrl.startsWith("https://") ? ogImageUrl : undefined,
          width: OG_IMAGE_WIDTH,
          height: OG_IMAGE_HEIGHT,
          type: mimeType,
          alt: ogImageAlt,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: input.title,
      description: input.description,
      images: [
        {
          url: ogImageUrl,
          alt: ogImageAlt,
        },
      ],
    },
  };
}

/**
 * Shared metadata directive locking private Admin, School Portal, and Auth routes
 * completely out of public search engine and AI crawler indexes.
 */
export const PRIVATE_NOINDEX_ROBOTS: Metadata["robots"] = {
  index: false,
  follow: false,
  nocache: true,
  googleBot: {
    index: false,
    follow: false,
    noimageindex: true,
    "max-snippet": 0,
  },
};

export interface SocialShareKitInput {
  url: string;
  title: string;
  description: string;
  imagePath?: string;
  hashtags?: string[];
  campaign?: string;
}

export type SocialChannelId =
  | "whatsapp"
  | "linkedin"
  | "x"
  | "facebook"
  | "telegram"
  | "email";

export interface SocialShareKitLinks {
  canonicalUrl: string;
  imageUrl: string;
  whatsappMessage: string;
  shortCaption: string;
  urls: Record<SocialChannelId, string>;
}

function appendUtm(rawUrl: string, source: string, campaign: string): string {
  try {
    const parsed = new URL(rawUrl);
    parsed.searchParams.set("utm_source", source);
    parsed.searchParams.set("utm_medium", "social");
    parsed.searchParams.set("utm_campaign", campaign);
    return parsed.toString();
  } catch {
    return rawUrl;
  }
}

/**
 * Generates clean, pre-encoded share URLs and formatted captions for WhatsApp
 * and major social platforms with consistent UTM attribution.
 */
export function buildSocialShareKit(input: SocialShareKitInput): SocialShareKitLinks {
  const canonicalUrl = resolveAbsoluteSiteUrl(input.url);
  const imageUrl = resolveAbsoluteSiteUrl(input.imagePath ?? DEFAULT_OG_IMAGE_PATH);
  const campaign = (input.campaign ?? "share_kit").replace(/[^a-z0-9_-]/gi, "_").toLowerCase();
  const hashtags = (input.hashtags ?? ["ScholoNix", "SchoolERP", "EdTechIndia"])
    .map((h) => h.replace(/^#/, "").trim())
    .filter(Boolean);

  const cleanTitle = input.title.replace(/\s*\|\s*ScholoNix.*$/i, "").trim();
  const trimmedDesc =
    input.description.length > 140
      ? `${input.description.slice(0, 137).trim()}...`
      : input.description.trim();

  const whatsappUrl = appendUtm(canonicalUrl, "whatsapp", campaign);
  const linkedinUrl = appendUtm(canonicalUrl, "linkedin", campaign);
  const xUrl = appendUtm(canonicalUrl, "x", campaign);
  const facebookUrl = appendUtm(canonicalUrl, "facebook", campaign);
  const telegramUrl = appendUtm(canonicalUrl, "telegram", campaign);
  const emailUrl = appendUtm(canonicalUrl, "email", campaign);

  // WhatsApp formats bold *Title*, short summary, and trailing bare URL so crawler fetches full 1200x630 banner
  const whatsappMessage = `*${cleanTitle} — ScholoNix*\n${trimmedDesc}\n\n${whatsappUrl}`;
  const shortCaption = `${cleanTitle} — ${trimmedDesc}`;
  const hashParam = hashtags.join(",");

  return {
    canonicalUrl,
    imageUrl,
    whatsappMessage,
    shortCaption,
    urls: {
      whatsapp: `https://wa.me/?text=${encodeURIComponent(whatsappMessage)}`,
      linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(linkedinUrl)}`,
      x: `https://twitter.com/intent/tweet?text=${encodeURIComponent(shortCaption)}&url=${encodeURIComponent(xUrl)}${hashParam ? `&hashtags=${encodeURIComponent(hashParam)}` : ""}`,
      facebook: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(facebookUrl)}&quote=${encodeURIComponent(shortCaption)}`,
      telegram: `https://t.me/share/url?url=${encodeURIComponent(telegramUrl)}&text=${encodeURIComponent(shortCaption)}`,
      email: `mailto:?subject=${encodeURIComponent(`${cleanTitle} — ScholoNix`)}&body=${encodeURIComponent(`${cleanTitle}\n${trimmedDesc}\n\nExplore more: ${emailUrl}`)}`,
    },
  };
}
