import { z } from "zod";
import { sanitizedText } from "@/lib/validators/input-sanitizer";

export type CmsContentKind = "faqs" | "help" | "blog" | "guides";
export type CmsVisualType = "school" | "classroom" | "books" | "family" | "analytics";
export type CmsGuideBadgeType = "Step-by-Step" | "Guide" | "Quickstart" | "Deep-Dive";

export interface CmsFaqItem {
  id: string;
  slug: string;
  categoryId: string;
  categoryName: string;
  question: string;
  answer: string;
  isPublished: boolean;
  sortOrder: number;
  updatedAt: string;
}

export interface CmsHelpStep {
  number: number;
  title: string;
  description: string;
}

export interface CmsHelpArticle {
  id: string;
  slug: string;
  categoryId: string;
  categoryName: string;
  title: string;
  subtitle: string;
  readTime: string;
  overviewText: string;
  beforeYouStart: string;
  setupSteps: CmsHelpStep[];
  allSetMessage: string;
  relatedSlugs: string[];
  isPublished: boolean;
  sortOrder: number;
  updatedAt: string;
}

export interface CmsBlogPost {
  id: string;
  slug: string;
  categoryId: string;
  categoryName: string;
  title: string;
  subtitle: string;
  excerpt: string;
  authorName: string;
  authorRole: string;
  readTime: string;
  publishedDate: string;
  tags: string[];
  intro: string;
  sectionHeading: string;
  sectionText: string;
  steps: CmsHelpStep[];
  conclusionHeading: string;
  conclusionText: string;
  visualType: CmsVisualType;
  featured: boolean;
  isPublished: boolean;
  sortOrder: number;
  updatedAt: string;
}

export interface CmsGuideStep {
  stepNumber: number;
  title: string;
  description: string;
  tip?: string;
}

export interface CmsGuideItem {
  id: string;
  slug: string;
  categoryId: string;
  categoryName: string;
  title: string;
  description: string;
  readingTime: string;
  badgeType: CmsGuideBadgeType;
  overview: string;
  steps: CmsGuideStep[];
  featured: boolean;
  popular: boolean;
  isPublished: boolean;
  sortOrder: number;
  updatedAt: string;
}

export interface WebsiteCmsStore {
  faqs: CmsFaqItem[];
  helpArticles: CmsHelpArticle[];
  blogPosts: CmsBlogPost[];
  guides: CmsGuideItem[];
  updatedAt: string;
}

export function slugifyCmsText(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 120);
}

const safeSlugSchema = z
  .string()
  .trim()
  .min(2, "Slug must be at least 2 characters")
  .max(140)
  .regex(/^[a-z0-9][a-z0-9-]*[a-z0-9]$/, "Slug must contain lowercase letters, numbers, and hyphens only");

const helpStepSchema = z.object({
  number: z.coerce.number().int().min(1).max(50),
  title: sanitizedText(180, { min: 1 }),
  description: sanitizedText(1500, { min: 1, allowNewlines: true }),
});

const guideStepSchema = z.object({
  stepNumber: z.coerce.number().int().min(1).max(50),
  title: sanitizedText(180, { min: 1 }),
  description: sanitizedText(1500, { min: 1, allowNewlines: true }),
  tip: sanitizedText(500, { min: 0, allowNewlines: true }).optional(),
});

export const cmsFaqInputSchema = z.object({
  id: z.string().trim().max(140).optional(),
  slug: safeSlugSchema.optional(),
  categoryId: sanitizedText(60, { min: 2 }),
  categoryName: sanitizedText(80, { min: 2 }),
  question: sanitizedText(300, { min: 4 }),
  answer: sanitizedText(4000, { min: 6, allowNewlines: true }),
  isPublished: z.boolean().default(true),
  sortOrder: z.coerce.number().int().min(0).max(10_000).default(100),
});

export const cmsHelpArticleInputSchema = z.object({
  id: z.string().trim().max(140).optional(),
  slug: safeSlugSchema.optional(),
  categoryId: sanitizedText(60, { min: 2 }),
  categoryName: sanitizedText(80, { min: 2 }),
  title: sanitizedText(220, { min: 3 }),
  subtitle: sanitizedText(500, { min: 5, allowNewlines: true }),
  readTime: sanitizedText(40, { min: 2 }).default("5 min read"),
  overviewText: sanitizedText(4000, { min: 6, allowNewlines: true }),
  beforeYouStart: sanitizedText(1200, { min: 0, allowNewlines: true }).default(""),
  setupSteps: z.array(helpStepSchema).min(1, "Add at least one step").max(25),
  allSetMessage: sanitizedText(800, { min: 0, allowNewlines: true }).default(""),
  relatedSlugs: z.array(z.string().trim().max(140)).max(6).default([]),
  isPublished: z.boolean().default(true),
  sortOrder: z.coerce.number().int().min(0).max(10_000).default(100),
});

export const cmsBlogPostInputSchema = z.object({
  id: z.string().trim().max(140).optional(),
  slug: safeSlugSchema.optional(),
  categoryId: sanitizedText(60, { min: 2 }),
  categoryName: sanitizedText(80, { min: 2 }),
  title: sanitizedText(240, { min: 3 }),
  subtitle: sanitizedText(500, { min: 5, allowNewlines: true }),
  excerpt: sanitizedText(500, { min: 5, allowNewlines: true }),
  authorName: sanitizedText(120, { min: 2 }).default("ScholoNix Editorial Team"),
  authorRole: sanitizedText(140, { min: 2 }).default("Product & School Operations"),
  readTime: sanitizedText(40, { min: 2 }).default("6 min read"),
  publishedDate: sanitizedText(40, { min: 4 }).default("Jan 2027"),
  tags: z.array(sanitizedText(48, { min: 1 })).max(10).default([]),
  intro: sanitizedText(4000, { min: 10, allowNewlines: true }),
  sectionHeading: sanitizedText(220, { min: 2 }),
  sectionText: sanitizedText(6000, { min: 10, allowNewlines: true }),
  steps: z.array(helpStepSchema).max(20).default([]),
  conclusionHeading: sanitizedText(160, { min: 2 }).default("Conclusion"),
  conclusionText: sanitizedText(2500, { min: 6, allowNewlines: true }),
  visualType: z
    .enum(["school", "classroom", "books", "family", "analytics"])
    .default("school"),
  featured: z.boolean().default(false),
  isPublished: z.boolean().default(true),
  sortOrder: z.coerce.number().int().min(0).max(10_000).default(100),
});

export const cmsGuideInputSchema = z.object({
  id: z.string().trim().max(140).optional(),
  slug: safeSlugSchema.optional(),
  categoryId: sanitizedText(60, { min: 2 }),
  categoryName: sanitizedText(80, { min: 2 }),
  title: sanitizedText(220, { min: 3 }),
  description: sanitizedText(500, { min: 5, allowNewlines: true }),
  readingTime: sanitizedText(40, { min: 2 }).default("6 min read"),
  badgeType: z
    .enum(["Step-by-Step", "Guide", "Quickstart", "Deep-Dive"])
    .default("Step-by-Step"),
  overview: sanitizedText(4000, { min: 6, allowNewlines: true }),
  steps: z.array(guideStepSchema).min(1, "Add at least one guide step").max(25),
  featured: z.boolean().default(false),
  popular: z.boolean().default(false),
  isPublished: z.boolean().default(true),
  sortOrder: z.coerce.number().int().min(0).max(10_000).default(100),
});

export const websiteCmsUpsertSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("faqs"), data: cmsFaqInputSchema }),
  z.object({ kind: z.literal("help"), data: cmsHelpArticleInputSchema }),
  z.object({ kind: z.literal("blog"), data: cmsBlogPostInputSchema }),
  z.object({ kind: z.literal("guides"), data: cmsGuideInputSchema }),
]);

export const websiteCmsToggleSchema = z.object({
  action: z.literal("toggle_publish"),
  kind: z.enum(["faqs", "help", "blog", "guides"]),
  id: z.string().trim().min(1).max(140),
  isPublished: z.boolean(),
});

export const websiteCmsResetSchema = z.object({
  action: z.literal("reset_defaults"),
});

export const websiteCmsPatchSchema = z.union([
  websiteCmsToggleSchema,
  websiteCmsResetSchema,
  websiteCmsUpsertSchema,
]);
