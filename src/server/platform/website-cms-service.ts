import "server-only";
import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import {
  singleFlightCache,
  systemCache,
  withCacheTtlJitter,
} from "@/server/integrations/redis";
import {
  slugifyCmsText,
  type CmsBlogPost,
  type CmsContentKind,
  type CmsFaqItem,
  type CmsGuideItem,
  type CmsHelpArticle,
  type WebsiteCmsStore,
} from "@/modules/platform/website-cms-types";
import { ALL_BLOG_POSTS } from "@/modules/marketing/data/blog-data";
import { FAQ_CATEGORIES } from "@/modules/marketing/data/faqs-data";
import { DETAILED_HELP_ARTICLES } from "@/modules/marketing/data/help-data";
import { ALL_GUIDES } from "@/modules/marketing/data/guides-data";

const WEBSITE_CMS_CACHE_KEY = "platform:website_cms:v1";
const WEBSITE_CMS_TTL_SECONDS = 300;
const SETTINGS_ID = "default";

const globalForCms = globalThis as unknown as {
  __snxWebsiteCmsMem?: WebsiteCmsStore;
};

function canUsePrismaForCms(): boolean {
  return process.env.NODE_ENV !== "test" && hasConfiguredDatabaseUrl();
}

export function buildDefaultWebsiteCmsStore(): WebsiteCmsStore {
  const nowIso = new Date().toISOString();

  let faqOrder = 1;
  const faqs: CmsFaqItem[] = [];
  for (const cat of FAQ_CATEGORIES) {
    for (const item of cat.items) {
      faqs.push({
        id: item.id,
        slug: item.id,
        categoryId: cat.id,
        categoryName: cat.name,
        question: item.question,
        answer: item.answer,
        isPublished: true,
        sortOrder: faqOrder++,
        updatedAt: nowIso,
      });
    }
  }

  const helpArticles: CmsHelpArticle[] = DETAILED_HELP_ARTICLES.map((art, idx) => ({
    id: art.id,
    slug: art.slug,
    categoryId: art.categoryId,
    categoryName: art.category,
    title: art.title,
    subtitle: art.subtitle,
    readTime: art.readTime,
    overviewText: art.overviewText,
    beforeYouStart: art.beforeYouStart,
    setupSteps: art.setupSteps.map((s) => ({
      number: s.number,
      title: s.title,
      description: s.description,
    })),
    allSetMessage: art.allSetMessage,
    relatedSlugs: [...art.relatedSlugs],
    isPublished: true,
    sortOrder: idx + 1,
    updatedAt: nowIso,
  }));

  const blogPosts: CmsBlogPost[] = ALL_BLOG_POSTS.map((post, idx) => ({
    id: post.id,
    slug: post.slug,
    categoryId: post.categoryId,
    categoryName: post.categoryName,
    title: post.title,
    subtitle: post.subtitle,
    excerpt: post.excerpt,
    authorName: post.author.name,
    authorRole: post.author.role,
    readTime: post.author.readTime,
    publishedDate: post.author.date,
    tags: [...post.tags],
    intro: post.content.intro,
    sectionHeading: post.content.section1.heading,
    sectionText: post.content.section1.text,
    steps: post.content.section2.steps.map((s) => ({
      number: s.number,
      title: s.title,
      description: s.description,
    })),
    conclusionHeading: post.content.conclusion.heading,
    conclusionText: post.content.conclusion.text,
    visualType: post.visualType,
    featured: Boolean(post.featured),
    isPublished: true,
    sortOrder: idx + 1,
    updatedAt: nowIso,
  }));

  const guides: CmsGuideItem[] = ALL_GUIDES.map((g, idx) => ({
    id: g.id,
    slug: g.slug,
    categoryId: g.categoryId,
    categoryName: g.category,
    title: g.title,
    description: g.description,
    readingTime: g.readingTime,
    badgeType: g.badgeType,
    overview:
      g.overview ||
      `${g.description} Follow these clear steps inside ScholoNix to configure and roll out ${g.title.toLowerCase()} smoothly across your school.`,
    steps:
      g.steps && g.steps.length > 0
        ? g.steps.map((s) => ({
            stepNumber: s.stepNumber,
            title: s.title,
            description: s.description,
            ...(s.tip ? { tip: s.tip } : {}),
          }))
        : [
            {
              stepNumber: 1,
              title: `Open ${g.category} workspace`,
              description: `Sign in as School Admin and open the ${g.category} section from the sidebar.`,
            },
            {
              stepNumber: 2,
              title: "Configure parameters & preferences",
              description: `Review default options for ${g.title.toLowerCase()} and align them with your school rules.`,
            },
            {
              stepNumber: 3,
              title: "Verify & publish live",
              description: "Save changes so teachers, parents, and students immediately see the updated setup.",
            },
          ],
    featured: Boolean(g.featured),
    popular: Boolean(g.popular),
    isPublished: true,
    sortOrder: idx + 1,
    updatedAt: nowIso,
  }));

  return {
    faqs,
    helpArticles,
    blogPosts,
    guides,
    updatedAt: nowIso,
  };
}

function normalizeCmsStore(raw: unknown): WebsiteCmsStore {
  const defaults = buildDefaultWebsiteCmsStore();
  if (!raw || typeof raw !== "object") return defaults;
  const obj = raw as Partial<WebsiteCmsStore>;
  return {
    faqs: Array.isArray(obj.faqs) ? obj.faqs : defaults.faqs,
    helpArticles: Array.isArray(obj.helpArticles)
      ? obj.helpArticles
      : defaults.helpArticles,
    blogPosts: Array.isArray(obj.blogPosts) ? obj.blogPosts : defaults.blogPosts,
    guides: Array.isArray(obj.guides) ? obj.guides : defaults.guides,
    updatedAt: typeof obj.updatedAt === "string" ? obj.updatedAt : defaults.updatedAt,
  };
}

function getMemCms(): WebsiteCmsStore {
  if (!globalForCms.__snxWebsiteCmsMem) {
    globalForCms.__snxWebsiteCmsMem = buildDefaultWebsiteCmsStore();
  }
  return globalForCms.__snxWebsiteCmsMem;
}

async function readStoreFromDb(): Promise<WebsiteCmsStore> {
  const row = await db.platformPlanSettings.findUnique({
    where: { id: SETTINGS_ID },
    select: { landingPricingConfig: true },
  });
  const json =
    row?.landingPricingConfig && typeof row.landingPricingConfig === "object"
      ? (row.landingPricingConfig as Record<string, unknown>)
      : null;
  return normalizeCmsStore(json?.websiteCms);
}

async function writeStoreToDb(nextStore: WebsiteCmsStore): Promise<void> {
  const existingRow = await db.platformPlanSettings.findUnique({
    where: { id: SETTINGS_ID },
    select: { landingPricingConfig: true },
  });
  const existingJson =
    existingRow?.landingPricingConfig && typeof existingRow.landingPricingConfig === "object"
      ? (existingRow.landingPricingConfig as Record<string, unknown>)
      : {};
  const mergedJson = {
    ...existingJson,
    websiteCms: nextStore,
  } as unknown as Prisma.InputJsonValue;

  await db.platformPlanSettings.upsert({
    where: { id: SETTINGS_ID },
    create: {
      id: SETTINGS_ID,
      landingPricingConfig: mergedJson,
    },
    update: {
      landingPricingConfig: mergedJson,
    },
  });
}

async function invalidateCmsCache(): Promise<void> {
  await systemCache.del(WEBSITE_CMS_CACHE_KEY).catch(() => {});
}

function sortItems<T extends { sortOrder: number; updatedAt: string }>(items: T[]): T[] {
  return [...items].sort(
    (a, b) => a.sortOrder - b.sortOrder || b.updatedAt.localeCompare(a.updatedAt),
  );
}

export const websiteCmsService = {
  /**
   * Admin read — returns full CMS store (including drafts) without public cache staleness.
   */
  async getAdminStore(): Promise<WebsiteCmsStore> {
    if (!canUsePrismaForCms()) {
      return structuredClone(getMemCms());
    }
    try {
      return await readStoreFromDb();
    } catch {
      return buildDefaultWebsiteCmsStore();
    }
  },

  /**
   * Public read — backed by L1+Redis + singleFlightCache for 50,000+ concurrent users.
   * Always filters down to published items only.
   */
  async getPublicStore(): Promise<WebsiteCmsStore> {
    const filterPublished = (store: WebsiteCmsStore): WebsiteCmsStore => ({
      faqs: sortItems(store.faqs.filter((i) => i.isPublished)),
      helpArticles: sortItems(store.helpArticles.filter((i) => i.isPublished)),
      blogPosts: sortItems(store.blogPosts.filter((i) => i.isPublished)),
      guides: sortItems(store.guides.filter((i) => i.isPublished)),
      updatedAt: store.updatedAt,
    });

    if (!canUsePrismaForCms()) {
      return filterPublished(getMemCms());
    }

    const cached = await systemCache
      .get<WebsiteCmsStore>(WEBSITE_CMS_CACHE_KEY)
      .catch(() => null);
    if (cached && Array.isArray(cached.faqs) && Array.isArray(cached.blogPosts)) {
      return filterPublished(cached);
    }

    const full = await singleFlightCache(WEBSITE_CMS_CACHE_KEY, async () => {
      try {
        const store = await readStoreFromDb();
        await systemCache
          .set(
            WEBSITE_CMS_CACHE_KEY,
            store,
            withCacheTtlJitter(WEBSITE_CMS_TTL_SECONDS),
          )
          .catch(() => {});
        return store;
      } catch {
        return buildDefaultWebsiteCmsStore();
      }
    });

    return filterPublished(full);
  },

  async saveItem(
    kind: CmsContentKind,
    payload: Record<string, unknown>,
  ): Promise<WebsiteCmsStore> {
    const current = await this.getAdminStore();
    const nowIso = new Date().toISOString();

    const rawId = typeof payload.id === "string" && payload.id.trim() ? payload.id.trim() : "";
    const makeSlug = (base: string) => {
      const cleaned = slugifyCmsText(base);
      if (cleaned.length < 2) {
        throw new ValidationError("Enter a valid title or slug (at least 2 alphanumeric characters).");
      }
      return cleaned;
    };

    const next: WebsiteCmsStore = {
      ...current,
      updatedAt: nowIso,
    };

    if (kind === "faqs") {
      const question = String(payload.question ?? "");
      const slug =
        typeof payload.slug === "string" && payload.slug.trim()
          ? makeSlug(payload.slug)
          : makeSlug(question);
      const id = rawId || randomUUID();
      if (next.faqs.some((item) => item.slug === slug && item.id !== id)) {
        throw new ConflictError(`An FAQ with slug "${slug}" already exists.`);
      }
      const record: CmsFaqItem = {
        id,
        slug,
        categoryId: slugifyCmsText(String(payload.categoryId ?? "general")) || "general",
        categoryName: String(payload.categoryName ?? "General").trim(),
        question,
        answer: String(payload.answer ?? ""),
        isPublished: Boolean(payload.isPublished ?? true),
        sortOrder: Number(payload.sortOrder ?? next.faqs.length + 1),
        updatedAt: nowIso,
      };
      const idx = next.faqs.findIndex((item) => item.id === id);
      if (idx >= 0) next.faqs[idx] = record;
      else next.faqs.unshift(record);
    } else if (kind === "help") {
      const title = String(payload.title ?? "");
      const slug =
        typeof payload.slug === "string" && payload.slug.trim()
          ? makeSlug(payload.slug)
          : makeSlug(title);
      const id = rawId || randomUUID();
      if (next.helpArticles.some((item) => item.slug === slug && item.id !== id)) {
        throw new ConflictError(`A help article with slug "${slug}" already exists.`);
      }
      const record: CmsHelpArticle = {
        id,
        slug,
        categoryId: slugifyCmsText(String(payload.categoryId ?? "getting-started")) || "getting-started",
        categoryName: String(payload.categoryName ?? "Getting Started").trim(),
        title,
        subtitle: String(payload.subtitle ?? ""),
        readTime: String(payload.readTime ?? "5 min read"),
        overviewText: String(payload.overviewText ?? ""),
        beforeYouStart: String(payload.beforeYouStart ?? ""),
        setupSteps: Array.isArray(payload.setupSteps)
          ? (payload.setupSteps as CmsHelpArticle["setupSteps"])
          : [],
        allSetMessage: String(payload.allSetMessage ?? ""),
        relatedSlugs: Array.isArray(payload.relatedSlugs)
          ? (payload.relatedSlugs as string[])
          : [],
        isPublished: Boolean(payload.isPublished ?? true),
        sortOrder: Number(payload.sortOrder ?? next.helpArticles.length + 1),
        updatedAt: nowIso,
      };
      const idx = next.helpArticles.findIndex((item) => item.id === id);
      if (idx >= 0) next.helpArticles[idx] = record;
      else next.helpArticles.unshift(record);
    } else if (kind === "blog") {
      const title = String(payload.title ?? "");
      const slug =
        typeof payload.slug === "string" && payload.slug.trim()
          ? makeSlug(payload.slug)
          : makeSlug(title);
      const id = rawId || randomUUID();
      if (next.blogPosts.some((item) => item.slug === slug && item.id !== id)) {
        throw new ConflictError(`A blog post with slug "${slug}" already exists.`);
      }
      const record: CmsBlogPost = {
        id,
        slug,
        categoryId: slugifyCmsText(String(payload.categoryId ?? "school-management")) || "school-management",
        categoryName: String(payload.categoryName ?? "School Management").trim(),
        title,
        subtitle: String(payload.subtitle ?? ""),
        excerpt: String(payload.excerpt ?? payload.subtitle ?? ""),
        authorName: String(payload.authorName ?? "ScholoNix Editorial Team"),
        authorRole: String(payload.authorRole ?? "Product & School Operations"),
        readTime: String(payload.readTime ?? "6 min read"),
        publishedDate: String(payload.publishedDate ?? "Jan 2027"),
        tags: Array.isArray(payload.tags) ? (payload.tags as string[]) : [],
        intro: String(payload.intro ?? ""),
        sectionHeading: String(payload.sectionHeading ?? "Overview"),
        sectionText: String(payload.sectionText ?? ""),
        steps: Array.isArray(payload.steps) ? (payload.steps as CmsBlogPost["steps"]) : [],
        conclusionHeading: String(payload.conclusionHeading ?? "Conclusion"),
        conclusionText: String(payload.conclusionText ?? ""),
        visualType: (payload.visualType as CmsBlogPost["visualType"]) || "school",
        featured: Boolean(payload.featured),
        isPublished: Boolean(payload.isPublished ?? true),
        sortOrder: Number(payload.sortOrder ?? next.blogPosts.length + 1),
        updatedAt: nowIso,
      };
      const idx = next.blogPosts.findIndex((item) => item.id === id);
      if (idx >= 0) next.blogPosts[idx] = record;
      else next.blogPosts.unshift(record);
    } else {
      const title = String(payload.title ?? "");
      const slug =
        typeof payload.slug === "string" && payload.slug.trim()
          ? makeSlug(payload.slug)
          : makeSlug(title);
      const id = rawId || randomUUID();
      if (next.guides.some((item) => item.slug === slug && item.id !== id)) {
        throw new ConflictError(`A guide with slug "${slug}" already exists.`);
      }
      const record: CmsGuideItem = {
        id,
        slug,
        categoryId: slugifyCmsText(String(payload.categoryId ?? "getting-started")) || "getting-started",
        categoryName: String(payload.categoryName ?? "Getting Started").trim(),
        title,
        description: String(payload.description ?? ""),
        readingTime: String(payload.readingTime ?? "6 min read"),
        badgeType: (payload.badgeType as CmsGuideItem["badgeType"]) || "Step-by-Step",
        overview: String(payload.overview ?? ""),
        steps: Array.isArray(payload.steps) ? (payload.steps as CmsGuideItem["steps"]) : [],
        featured: Boolean(payload.featured),
        popular: Boolean(payload.popular),
        isPublished: Boolean(payload.isPublished ?? true),
        sortOrder: Number(payload.sortOrder ?? next.guides.length + 1),
        updatedAt: nowIso,
      };
      const idx = next.guides.findIndex((item) => item.id === id);
      if (idx >= 0) next.guides[idx] = record;
      else next.guides.unshift(record);
    }

    if (canUsePrismaForCms()) {
      await writeStoreToDb(next);
      await invalidateCmsCache();
    } else {
      globalForCms.__snxWebsiteCmsMem = next;
    }
    return next;
  },

  async togglePublish(
    kind: CmsContentKind,
    id: string,
    isPublished: boolean,
  ): Promise<WebsiteCmsStore> {
    const current = await this.getAdminStore();
    const nowIso = new Date().toISOString();
    const listKey =
      kind === "faqs"
        ? "faqs"
        : kind === "help"
          ? "helpArticles"
          : kind === "blog"
            ? "blogPosts"
            : "guides";
    const list = current[listKey];
    const idx = list.findIndex((item) => item.id === id || item.slug === id);
    if (idx === -1) {
      throw new NotFoundError(`CMS item "${id}" not found.`);
    }
    const target = list[idx]!;
    list[idx] = { ...target, isPublished, updatedAt: nowIso } as typeof target;
    current.updatedAt = nowIso;

    if (canUsePrismaForCms()) {
      await writeStoreToDb(current);
      await invalidateCmsCache();
    } else {
      globalForCms.__snxWebsiteCmsMem = current;
    }
    return current;
  },

  async deleteItem(kind: CmsContentKind, id: string): Promise<WebsiteCmsStore> {
    const current = await this.getAdminStore();
    const nowIso = new Date().toISOString();
    const next: WebsiteCmsStore = { ...current, updatedAt: nowIso };
    let removed = 0;

    if (kind === "faqs") {
      const before = next.faqs.length;
      next.faqs = next.faqs.filter((i) => i.id !== id && i.slug !== id);
      removed = before - next.faqs.length;
    } else if (kind === "help") {
      const before = next.helpArticles.length;
      next.helpArticles = next.helpArticles.filter((i) => i.id !== id && i.slug !== id);
      removed = before - next.helpArticles.length;
    } else if (kind === "blog") {
      const before = next.blogPosts.length;
      next.blogPosts = next.blogPosts.filter((i) => i.id !== id && i.slug !== id);
      removed = before - next.blogPosts.length;
    } else {
      const before = next.guides.length;
      next.guides = next.guides.filter((i) => i.id !== id && i.slug !== id);
      removed = before - next.guides.length;
    }

    if (removed === 0) {
      throw new NotFoundError(`CMS item "${id}" not found.`);
    }

    if (canUsePrismaForCms()) {
      await writeStoreToDb(next);
      await invalidateCmsCache();
    } else {
      globalForCms.__snxWebsiteCmsMem = next;
    }
    return next;
  },

  async resetDefaults(): Promise<WebsiteCmsStore> {
    const defaults = buildDefaultWebsiteCmsStore();
    if (canUsePrismaForCms()) {
      await writeStoreToDb(defaults);
      await invalidateCmsCache();
    } else {
      globalForCms.__snxWebsiteCmsMem = defaults;
    }
    return defaults;
  },
};
