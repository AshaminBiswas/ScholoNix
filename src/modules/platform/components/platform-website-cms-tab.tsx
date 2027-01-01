"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  HelpCircle,
  Loader2,
  Newspaper,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import {
  slugifyCmsText,
  type CmsBlogPost,
  type CmsContentKind,
  type CmsFaqItem,
  type CmsGuideBadgeType,
  type CmsGuideItem,
  type CmsHelpArticle,
  type CmsVisualType,
  type WebsiteCmsStore,
} from "@/modules/platform/website-cms-types";
import { canPlatformRole } from "@/modules/platform/rbac-matrix";
import type { PlatformAdminRoleValue } from "@/modules/platform/types";

interface PlatformWebsiteCmsTabProps {
  adminRole?: PlatformAdminRoleValue;
  onToast: (kind: "success" | "error", text: string) => void;
}

const TAB_CONFIG: Array<{
  id: CmsContentKind;
  label: string;
  livePath: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "faqs", label: "FAQs", livePath: "/faqs", icon: HelpCircle },
  { id: "help", label: "Help Articles", livePath: "/help", icon: BookOpen },
  { id: "blog", label: "Blog Posts", livePath: "/blog", icon: Newspaper },
  { id: "guides", label: "Setup Guides", livePath: "/guides", icon: FileText },
];

type AnyCmsItem = CmsFaqItem | CmsHelpArticle | CmsBlogPost | CmsGuideItem;

function parseLinesToSteps(text: string): Array<{ number: number; title: string; description: string }> {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line, idx) => {
      const [rawTitle, ...rest] = line.split("|");
      const title = (rawTitle ?? "").trim() || `Step ${idx + 1}`;
      const description = rest.join("|").trim() || title;
      return { number: idx + 1, title, description };
    });
}

function parseLinesToGuideSteps(
  text: string,
): Array<{ stepNumber: number; title: string; description: string; tip?: string }> {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line, idx) => {
      const [rawTitle, rawDesc, rawTip] = line.split("|");
      const title = (rawTitle ?? "").trim() || `Step ${idx + 1}`;
      const description = (rawDesc ?? "").trim() || title;
      const tip = (rawTip ?? "").trim();
      return {
        stepNumber: idx + 1,
        title,
        description,
        ...(tip ? { tip } : {}),
      };
    });
}

function formatStepsToLines(
  steps: Array<{ number?: number; stepNumber?: number; title: string; description: string; tip?: string }>,
): string {
  return steps
    .map((s) => (s.tip ? `${s.title} | ${s.description} | ${s.tip}` : `${s.title} | ${s.description}`))
    .join("\n");
}

interface EditorDraft {
  id?: string;
  slug: string;
  categoryId: string;
  categoryName: string;
  title: string; // question for FAQ
  subtitle: string; // excerpt/subtitle/answer preview
  body: string; // answer for FAQ / overview for Help & Guide / intro for Blog
  secondaryHeading: string; // Blog section heading
  secondaryBody: string; // Blog section text / Help beforeYouStart
  conclusionBody: string; // Blog conclusion / Help allSetMessage
  stepsText: string; // pipe-separated lines: Title | Description | Optional Tip
  authorName: string;
  authorRole: string;
  readTime: string;
  publishedDate: string;
  tagsText: string;
  badgeType: CmsGuideBadgeType;
  visualType: CmsVisualType;
  featured: boolean;
  popular: boolean;
  isPublished: boolean;
  sortOrder: number;
}

function createEmptyDraft(kind: CmsContentKind, nextOrder: number): EditorDraft {
  return {
    slug: "",
    categoryId:
      kind === "faqs"
        ? "general"
        : kind === "blog"
          ? "school-management"
          : "getting-started",
    categoryName:
      kind === "faqs"
        ? "General"
        : kind === "blog"
          ? "School Management"
          : "Getting Started",
    title: "",
    subtitle: "",
    body: "",
    secondaryHeading: kind === "blog" ? "Key Takeaways" : "",
    secondaryBody: "",
    conclusionBody:
      kind === "help"
        ? "Your setup is complete and ready for your staff."
        : kind === "blog"
          ? "Bringing these workflows together helps your school team spend more time with students."
          : "",
    stepsText:
      kind === "faqs"
        ? ""
        : "Open Workspace | Sign in to your School Admin panel and select the module.\nConfigure Rules | Match settings to your school academic policy.\nVerify & Publish | Save changes so staff and parents see updates live.",
    authorName: "ScholoNix Editorial Team",
    authorRole: "Product & School Operations",
    readTime: "5 min read",
    publishedDate: "Jan 2027",
    tagsText: "School Management, Operations",
    badgeType: "Step-by-Step",
    visualType: "school",
    featured: false,
    popular: false,
    isPublished: true,
    sortOrder: nextOrder,
  };
}

function draftFromItem(kind: CmsContentKind, item: AnyCmsItem): EditorDraft {
  if (kind === "faqs") {
    const f = item as CmsFaqItem;
    return {
      ...createEmptyDraft("faqs", f.sortOrder),
      id: f.id,
      slug: f.slug,
      categoryId: f.categoryId,
      categoryName: f.categoryName,
      title: f.question,
      body: f.answer,
      isPublished: f.isPublished,
      sortOrder: f.sortOrder,
    };
  }
  if (kind === "help") {
    const h = item as CmsHelpArticle;
    return {
      ...createEmptyDraft("help", h.sortOrder),
      id: h.id,
      slug: h.slug,
      categoryId: h.categoryId,
      categoryName: h.categoryName,
      title: h.title,
      subtitle: h.subtitle,
      readTime: h.readTime,
      body: h.overviewText,
      secondaryBody: h.beforeYouStart,
      conclusionBody: h.allSetMessage,
      stepsText: formatStepsToLines(h.setupSteps),
      isPublished: h.isPublished,
      sortOrder: h.sortOrder,
    };
  }
  if (kind === "blog") {
    const b = item as CmsBlogPost;
    return {
      ...createEmptyDraft("blog", b.sortOrder),
      id: b.id,
      slug: b.slug,
      categoryId: b.categoryId,
      categoryName: b.categoryName,
      title: b.title,
      subtitle: b.subtitle,
      body: b.intro,
      secondaryHeading: b.sectionHeading,
      secondaryBody: b.sectionText,
      conclusionBody: b.conclusionText,
      stepsText: formatStepsToLines(b.steps),
      authorName: b.authorName,
      authorRole: b.authorRole,
      readTime: b.readTime,
      publishedDate: b.publishedDate,
      tagsText: b.tags.join(", "),
      visualType: b.visualType,
      featured: b.featured,
      isPublished: b.isPublished,
      sortOrder: b.sortOrder,
    };
  }
  const g = item as CmsGuideItem;
  return {
    ...createEmptyDraft("guides", g.sortOrder),
    id: g.id,
    slug: g.slug,
    categoryId: g.categoryId,
    categoryName: g.categoryName,
    title: g.title,
    subtitle: g.description,
    readTime: g.readingTime,
    badgeType: g.badgeType,
    body: g.overview,
    stepsText: formatStepsToLines(g.steps),
    featured: g.featured,
    popular: g.popular,
    isPublished: g.isPublished,
    sortOrder: g.sortOrder,
  };
}

export function PlatformWebsiteCmsTab({
  adminRole,
  onToast,
}: PlatformWebsiteCmsTabProps) {
  const canManage = canPlatformRole(adminRole, "WEBSITE_CMS_MANAGE");
  const [cms, setCms] = useState<WebsiteCmsStore | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeKind, setActiveKind] = useState<CmsContentKind>("faqs");
  const [searchQuery, setSearchQuery] = useState("");
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [draft, setDraft] = useState<EditorDraft>(() => createEmptyDraft("faqs", 1));
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadCms = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/platform/website-cms", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error?.message || "Unable to load website CMS.");
      }
      setCms(json.cms);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load CMS content.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCms();
  }, [loadCms]);

  const activeItems = useMemo<AnyCmsItem[]>(() => {
    if (!cms) return [];
    if (activeKind === "faqs") return cms.faqs;
    if (activeKind === "help") return cms.helpArticles;
    if (activeKind === "blog") return cms.blogPosts;
    return cms.guides;
  }, [activeKind, cms]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...activeItems]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .filter((item) => {
        if (!q) return true;
        const title = "question" in item ? item.question : item.title;
        return `${title} ${item.categoryName} ${item.slug}`.toLowerCase().includes(q);
      });
  }, [activeItems, searchQuery]);

  const openCreate = () => {
    setDraft(createEmptyDraft(activeKind, activeItems.length + 1));
    setEditorOpen(true);
  };

  const openEdit = (item: AnyCmsItem) => {
    setDraft(draftFromItem(activeKind, item));
    setEditorOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage) return;
    setSaving(true);
    try {
      const resolvedSlug = draft.slug.trim() || slugifyCmsText(draft.title);
      const resolvedCatId = slugifyCmsText(draft.categoryId || draft.categoryName) || "general";
      let payload: Record<string, unknown>;

      if (activeKind === "faqs") {
        payload = {
          kind: "faqs",
          data: {
            ...(draft.id ? { id: draft.id } : {}),
            slug: resolvedSlug,
            categoryId: resolvedCatId,
            categoryName: draft.categoryName.trim(),
            question: draft.title.trim(),
            answer: draft.body.trim(),
            isPublished: draft.isPublished,
            sortOrder: draft.sortOrder,
          },
        };
      } else if (activeKind === "help") {
        payload = {
          kind: "help",
          data: {
            ...(draft.id ? { id: draft.id } : {}),
            slug: resolvedSlug,
            categoryId: resolvedCatId,
            categoryName: draft.categoryName.trim(),
            title: draft.title.trim(),
            subtitle: draft.subtitle.trim(),
            readTime: draft.readTime.trim() || "5 min read",
            overviewText: draft.body.trim(),
            beforeYouStart: draft.secondaryBody.trim(),
            setupSteps: parseLinesToSteps(draft.stepsText),
            allSetMessage: draft.conclusionBody.trim(),
            relatedSlugs: [],
            isPublished: draft.isPublished,
            sortOrder: draft.sortOrder,
          },
        };
      } else if (activeKind === "blog") {
        payload = {
          kind: "blog",
          data: {
            ...(draft.id ? { id: draft.id } : {}),
            slug: resolvedSlug,
            categoryId: resolvedCatId,
            categoryName: draft.categoryName.trim(),
            title: draft.title.trim(),
            subtitle: draft.subtitle.trim(),
            excerpt: draft.subtitle.trim(),
            authorName: draft.authorName.trim() || "ScholoNix Editorial Team",
            authorRole: draft.authorRole.trim() || "Product & School Operations",
            readTime: draft.readTime.trim() || "6 min read",
            publishedDate: draft.publishedDate.trim() || "Jan 2027",
            tags: draft.tagsText
              .split(",")
              .map((t) => t.trim())
              .filter(Boolean),
            intro: draft.body.trim(),
            sectionHeading: draft.secondaryHeading.trim() || "Key Details",
            sectionText: draft.secondaryBody.trim(),
            steps: parseLinesToSteps(draft.stepsText),
            conclusionHeading: "Conclusion",
            conclusionText: draft.conclusionBody.trim(),
            visualType: draft.visualType,
            featured: draft.featured,
            isPublished: draft.isPublished,
            sortOrder: draft.sortOrder,
          },
        };
      } else {
        payload = {
          kind: "guides",
          data: {
            ...(draft.id ? { id: draft.id } : {}),
            slug: resolvedSlug,
            categoryId: resolvedCatId,
            categoryName: draft.categoryName.trim(),
            title: draft.title.trim(),
            description: draft.subtitle.trim(),
            readingTime: draft.readTime.trim() || "6 min read",
            badgeType: draft.badgeType,
            overview: draft.body.trim(),
            steps: parseLinesToGuideSteps(draft.stepsText),
            featured: draft.featured,
            popular: draft.popular,
            isPublished: draft.isPublished,
            sortOrder: draft.sortOrder,
          },
        };
      }

      const res = await fetch("/api/platform/website-cms", {
        method: draft.id ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error?.message || "Failed to save CMS item.");
      }
      setCms(json.cms);
      setEditorOpen(false);
      onToast("success", "Saved and synced live to website.");
    } catch (err) {
      onToast("error", err instanceof Error ? err.message : "Could not save item.");
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublish = async (item: AnyCmsItem) => {
    if (!canManage) return;
    setBusyId(item.id);
    try {
      const res = await fetch("/api/platform/website-cms", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "toggle_publish",
          kind: activeKind,
          id: item.id,
          isPublished: !item.isPublished,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error?.message || "Failed to update visibility.");
      }
      setCms(json.cms);
      onToast("success", item.isPublished ? "Moved to Draft." : "Published live on website.");
    } catch (err) {
      onToast("error", err instanceof Error ? err.message : "Update failed.");
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (item: AnyCmsItem) => {
    if (!canManage) return;
    const label = "question" in item ? item.question : item.title;
    if (!window.confirm(`Delete "${label}" from the website? This action cannot be undone.`)) {
      return;
    }
    setBusyId(item.id);
    try {
      const res = await fetch(
        `/api/platform/website-cms?kind=${activeKind}&id=${encodeURIComponent(item.id)}`,
        { method: "DELETE" },
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error?.message || "Failed to delete item.");
      }
      setCms(json.cms);
      onToast("success", "Deleted and revalidated website cache.");
    } catch (err) {
      onToast("error", err instanceof Error ? err.message : "Delete failed.");
    } finally {
      setBusyId(null);
    }
  };

  const handleResetDefaults = async () => {
    if (!canManage) return;
    if (!window.confirm("Restore all default FAQs, Help Articles, Blog Posts, and Guides? Custom edits will be replaced.")) {
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/platform/website-cms", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reset_defaults" }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error?.message || "Reset failed.");
      }
      setCms(json.cms);
      onToast("success", "Default website content restored.");
    } catch (err) {
      onToast("error", err instanceof Error ? err.message : "Reset failed.");
    } finally {
      setSaving(false);
    }
  };

  const activeMeta = TAB_CONFIG.find((t) => t.id === activeKind) ?? TAB_CONFIG[0]!;
  const draftCount = cms
    ? cms.faqs.filter((i) => !i.isPublished).length +
      cms.helpArticles.filter((i) => !i.isPublished).length +
      cms.blogPosts.filter((i) => !i.isPublished).length +
      cms.guides.filter((i) => !i.isPublished).length
    : 0;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-[28px] font-bold leading-9 tracking-tight text-[#0B1035] dark:text-[#F8FAFF]">
            Website CMS
          </h1>
          <p className="mt-1 text-sm text-[#475569] dark:text-[#A5B0C8]">
            Manage Help Center articles, FAQs, Blog posts, and Setup Guides live without code deploys.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <a
            href={activeMeta.livePath}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-10 items-center gap-1.5 rounded-[10px] border border-[#E5E7F2] bg-white px-3.5 text-sm font-semibold text-[#1E293B] hover:bg-[#F7F5FF] dark:border-[#29304D] dark:bg-[#11152D] dark:text-[#CBD5E1] dark:hover:bg-[#181D3A]"
          >
            <span>Open {activeMeta.label}</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>

          {canManage && (
            <>
              <button
                type="button"
                onClick={handleResetDefaults}
                disabled={saving || loading}
                className="inline-flex h-10 items-center gap-1.5 rounded-[10px] border border-[#E5E7F2] bg-white px-3.5 text-sm font-semibold text-[#475569] hover:bg-[#F7F5FF] disabled:opacity-50 dark:border-[#29304D] dark:bg-[#11152D] dark:text-[#A5B0C8] dark:hover:bg-[#181D3A]"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Restore Defaults</span>
              </button>
              <button
                type="button"
                onClick={openCreate}
                disabled={loading}
                className="inline-flex h-10 items-center gap-1.5 rounded-[10px] bg-[#673de6] px-4 text-sm font-semibold text-white shadow-[0_4px_14px_rgba(98,0,255,0.2)] hover:bg-[#5025d1] disabled:opacity-50"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Add {activeKind === "faqs" ? "FAQ" : activeKind === "help" ? "Article" : activeKind === "blog" ? "Post" : "Guide"}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        {[
          { label: "FAQs", value: cms?.faqs.length ?? 0, icon: HelpCircle },
          { label: "Help Articles", value: cms?.helpArticles.length ?? 0, icon: BookOpen },
          { label: "Blog Posts", value: cms?.blogPosts.length ?? 0, icon: Newspaper },
          { label: "Setup Guides", value: cms?.guides.length ?? 0, icon: FileText },
          { label: "Draft Items", value: draftCount, icon: EyeOff },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className="rounded-[14px] border border-[#E5E7F2] bg-white p-4 dark:border-[#29304D] dark:bg-[#11152D]"
            >
              <div className="flex items-center justify-between text-xs font-medium text-[#64748B] dark:text-[#A5B0C8]">
                <span>{kpi.label}</span>
                <Icon className="h-4 w-4 text-[#673de6] dark:text-[#A78BFA]" aria-hidden="true" />
              </div>
              <p className="mt-2 text-2xl font-bold tabular-nums text-[#0B1035] dark:text-[#F8FAFF]">
                {kpi.value}
              </p>
            </div>
          );
        })}
      </div>

      {/* Content Type Tabs + Search */}
      <div className="flex flex-col gap-3 rounded-[16px] border border-[#E5E7F2] bg-white p-4 dark:border-[#29304D] dark:bg-[#11152D] sm:flex-row sm:items-center sm:justify-between">
        <div role="tablist" aria-label="CMS content sections" className="flex flex-wrap gap-2">
          {TAB_CONFIG.map((tab) => {
            const Icon = tab.icon;
            const active = activeKind === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setActiveKind(tab.id);
                  setSearchQuery("");
                }}
                className={`inline-flex h-10 items-center gap-2 rounded-[10px] px-4 text-sm font-semibold transition-colors ${
                  active
                    ? "bg-[#673de6] text-white"
                    : "border border-[#E5E7F2] bg-[#F8F9FF] text-[#1E293B] hover:bg-[#EFEAFE] dark:border-[#29304D] dark:bg-[#0D1128] dark:text-[#CBD5E1] dark:hover:bg-[#181D3A]"
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-72">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={`Search ${activeMeta.label.toLowerCase()}...`}
            aria-label={`Search ${activeMeta.label}`}
            className="h-[42px] w-full rounded-[10px] border border-[#CBD5E1] bg-white pl-9 pr-3 text-sm text-[#1E293B] placeholder:text-[#64748B] focus:border-[#673de6] focus:outline-none focus:ring-2 focus:ring-[#673de6]/20 dark:border-[#3A4368] dark:bg-[#0D1128] dark:text-[#F8FAFF] dark:placeholder:text-[#929DB8]"
          />
        </div>
      </div>

      {/* Table / List View */}
      <div className="overflow-hidden rounded-[14px] border border-[#E5E7F2] bg-white dark:border-[#29304D] dark:bg-[#11152D]">
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-[#64748B] dark:text-[#A5B0C8]">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            <span>Loading CMS records...</span>
          </div>
        ) : errorMsg ? (
          <div className="py-12 text-center">
            <p className="text-sm font-medium text-[#DC2626] dark:text-[#FB7185]">{errorMsg}</p>
            <button
              type="button"
              onClick={loadCms}
              className="mt-3 rounded-[10px] bg-[#673de6] px-4 py-2 text-xs font-semibold text-white"
            >
              Retry
            </button>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="py-12 text-center text-sm text-[#64748B] dark:text-[#A5B0C8]">
            No items match your search.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E5E7F2] bg-[#F8F9FF] text-[13px] font-semibold text-[#475569] dark:border-[#29304D] dark:bg-[#1B2140] dark:text-[#CBD5E1]">
                <tr>
                  <th className="px-4 py-3">Title</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Order</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF0F7] dark:divide-[#222845]">
                {filteredItems.map((item) => {
                  const title = "question" in item ? item.question : item.title;
                  const liveHref =
                    activeKind === "faqs"
                      ? `/faqs/${item.slug}`
                      : activeKind === "help"
                        ? `/help/${item.slug}`
                        : activeKind === "blog"
                          ? `/blog/${item.slug}`
                          : `/guides/${item.slug}`;
                  return (
                    <tr
                      key={item.id}
                      className="transition-colors hover:bg-[#F7F5FF] dark:hover:bg-[#181D3A]"
                    >
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#0B1035] dark:text-[#F8FAFF]">{title}</p>
                        <p className="font-mono text-xs text-[#64748B] dark:text-[#929DB8]">
                          {liveHref}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-[#475569] dark:text-[#CBD5E1]">
                        {item.categoryName}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            item.isPublished
                              ? "bg-[#ECFDF3] text-[#15803D] dark:bg-[#0F2C24] dark:text-[#4ADE80]"
                              : "bg-[#FFFBEB] text-[#A16207] dark:bg-[#2E2210] dark:text-[#FBBF24]"
                          }`}
                        >
                          {item.isPublished ? (
                            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                          ) : (
                            <EyeOff className="h-3 w-3" aria-hidden="true" />
                          )}
                          <span>{item.isPublished ? "Published" : "Draft"}</span>
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-[#475569] dark:text-[#CBD5E1]">
                        {item.sortOrder}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <a
                            href={liveHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`View ${title} live`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] border border-[#E5E7F2] text-[#475569] hover:bg-white hover:text-[#673de6] dark:border-[#29304D] dark:text-[#A5B0C8] dark:hover:bg-[#11152D] dark:hover:text-[#C4B5FD]"
                          >
                            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                          </a>
                          {canManage && (
                            <>
                              <button
                                type="button"
                                disabled={busyId === item.id}
                                onClick={() => handleTogglePublish(item)}
                                aria-label={item.isPublished ? `Move ${title} to draft` : `Publish ${title}`}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] border border-[#E5E7F2] text-[#475569] hover:bg-white hover:text-[#673de6] disabled:opacity-50 dark:border-[#29304D] dark:text-[#A5B0C8] dark:hover:bg-[#11152D]"
                              >
                                {item.isPublished ? (
                                  <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                                ) : (
                                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => openEdit(item)}
                                aria-label={`Edit ${title}`}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] border border-[#E5E7F2] text-[#475569] hover:bg-white hover:text-[#673de6] dark:border-[#29304D] dark:text-[#A5B0C8] dark:hover:bg-[#11152D]"
                              >
                                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                disabled={busyId === item.id}
                                onClick={() => handleDelete(item)}
                                aria-label={`Delete ${title}`}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] border border-[#E5E7F2] text-[#DC2626] hover:bg-[#FEF2F2] disabled:opacity-50 dark:border-[#29304D] dark:text-[#FB7185] dark:hover:bg-[#331624]"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create / Edit Modal */}
      {editorOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={draft.id ? "Edit CMS Item" : "Create CMS Item"}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditorOpen(false);
          }}
        >
          <form
            onSubmit={handleSave}
            className="max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-[20px] border border-[#E5E7F2] bg-white p-6 shadow-2xl dark:border-[#29304D] dark:bg-[#11152D]"
          >
            <div className="flex items-center justify-between gap-2 border-b border-[#EEF0F7] pb-4 dark:border-[#29304D]">
              <h2 className="text-lg font-bold text-[#0B1035] dark:text-[#F8FAFF]">
                {draft.id ? "Edit" : "Create"}{" "}
                {activeKind === "faqs"
                  ? "FAQ"
                  : activeKind === "help"
                    ? "Help Article"
                    : activeKind === "blog"
                      ? "Blog Post"
                      : "Setup Guide"}
              </h2>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                aria-label="Close modal"
                className="flex h-8 w-8 items-center justify-center rounded-[8px] border border-[#E5E7F2] text-[#475569] dark:border-[#29304D] dark:text-[#CBD5E1]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-5 space-y-4 text-sm">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block space-y-1.5">
                  <span className="font-medium text-[#1E293B] dark:text-[#CBD5E1]">
                    {activeKind === "faqs" ? "Question *" : "Title *"}
                  </span>
                  <input
                    type="text"
                    required
                    value={draft.title}
                    onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                    className="h-[42px] w-full rounded-[10px] border border-[#CBD5E1] bg-white px-3 text-[#1E293B] focus:border-[#673de6] focus:outline-none dark:border-[#3A4368] dark:bg-[#0D1128] dark:text-[#F8FAFF]"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="font-medium text-[#1E293B] dark:text-[#CBD5E1]">
                    URL Slug (auto if blank)
                  </span>
                  <input
                    type="text"
                    value={draft.slug}
                    onChange={(e) => setDraft({ ...draft, slug: e.target.value })}
                    placeholder={slugifyCmsText(draft.title) || "my-page-slug"}
                    className="h-[42px] w-full rounded-[10px] border border-[#CBD5E1] bg-white px-3 font-mono text-xs text-[#1E293B] focus:border-[#673de6] focus:outline-none dark:border-[#3A4368] dark:bg-[#0D1128] dark:text-[#F8FAFF]"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <label className="block space-y-1.5">
                  <span className="font-medium text-[#1E293B] dark:text-[#CBD5E1]">Category *</span>
                  <input
                    type="text"
                    required
                    value={draft.categoryName}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        categoryName: e.target.value,
                        categoryId: slugifyCmsText(e.target.value) || "general",
                      })
                    }
                    className="h-[42px] w-full rounded-[10px] border border-[#CBD5E1] bg-white px-3 text-[#1E293B] focus:border-[#673de6] focus:outline-none dark:border-[#3A4368] dark:bg-[#0D1128] dark:text-[#F8FAFF]"
                  />
                </label>

                {activeKind !== "faqs" && (
                  <label className="block space-y-1.5">
                    <span className="font-medium text-[#1E293B] dark:text-[#CBD5E1]">Read Time</span>
                    <input
                      type="text"
                      value={draft.readTime}
                      onChange={(e) => setDraft({ ...draft, readTime: e.target.value })}
                      className="h-[42px] w-full rounded-[10px] border border-[#CBD5E1] bg-white px-3 text-[#1E293B] focus:border-[#673de6] focus:outline-none dark:border-[#3A4368] dark:bg-[#0D1128] dark:text-[#F8FAFF]"
                    />
                  </label>
                )}

                <label className="block space-y-1.5">
                  <span className="font-medium text-[#1E293B] dark:text-[#CBD5E1]">Sort Order</span>
                  <input
                    type="number"
                    min={0}
                    max={10000}
                    value={draft.sortOrder}
                    onChange={(e) =>
                      setDraft({ ...draft, sortOrder: Number(e.target.value) || 0 })
                    }
                    className="h-[42px] w-full rounded-[10px] border border-[#CBD5E1] bg-white px-3 tabular-nums text-[#1E293B] focus:border-[#673de6] focus:outline-none dark:border-[#3A4368] dark:bg-[#0D1128] dark:text-[#F8FAFF]"
                  />
                </label>
              </div>

              {activeKind !== "faqs" && (
                <label className="block space-y-1.5">
                  <span className="font-medium text-[#1E293B] dark:text-[#CBD5E1]">
                    {activeKind === "guides" ? "Short Description *" : "Subtitle / Excerpt *"}
                  </span>
                  <input
                    type="text"
                    required
                    value={draft.subtitle}
                    onChange={(e) => setDraft({ ...draft, subtitle: e.target.value })}
                    className="h-[42px] w-full rounded-[10px] border border-[#CBD5E1] bg-white px-3 text-[#1E293B] focus:border-[#673de6] focus:outline-none dark:border-[#3A4368] dark:bg-[#0D1128] dark:text-[#F8FAFF]"
                  />
                </label>
              )}

              <label className="block space-y-1.5">
                <span className="font-medium text-[#1E293B] dark:text-[#CBD5E1]">
                  {activeKind === "faqs"
                    ? "Answer *"
                    : activeKind === "blog"
                      ? "Intro Paragraph *"
                      : "Overview *"}
                </span>
                <textarea
                  rows={4}
                  required
                  value={draft.body}
                  onChange={(e) => setDraft({ ...draft, body: e.target.value })}
                  className="w-full rounded-[10px] border border-[#CBD5E1] bg-white p-3 text-[#1E293B] focus:border-[#673de6] focus:outline-none dark:border-[#3A4368] dark:bg-[#0D1128] dark:text-[#F8FAFF]"
                />
              </label>

              {activeKind === "blog" && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <label className="block space-y-1.5">
                    <span className="font-medium text-[#1E293B] dark:text-[#CBD5E1]">Author Name</span>
                    <input
                      type="text"
                      value={draft.authorName}
                      onChange={(e) => setDraft({ ...draft, authorName: e.target.value })}
                      className="h-[42px] w-full rounded-[10px] border border-[#CBD5E1] bg-white px-3 text-[#1E293B] focus:border-[#673de6] focus:outline-none dark:border-[#3A4368] dark:bg-[#0D1128] dark:text-[#F8FAFF]"
                    />
                  </label>
                  <label className="block space-y-1.5">
                    <span className="font-medium text-[#1E293B] dark:text-[#CBD5E1]">Tags (comma separated)</span>
                    <input
                      type="text"
                      value={draft.tagsText}
                      onChange={(e) => setDraft({ ...draft, tagsText: e.target.value })}
                      className="h-[42px] w-full rounded-[10px] border border-[#CBD5E1] bg-white px-3 text-[#1E293B] focus:border-[#673de6] focus:outline-none dark:border-[#3A4368] dark:bg-[#0D1128] dark:text-[#F8FAFF]"
                    />
                  </label>
                </div>
              )}

              {activeKind !== "faqs" && (
                <>
                  {activeKind === "blog" && (
                    <label className="block space-y-1.5">
                      <span className="font-medium text-[#1E293B] dark:text-[#CBD5E1]">
                        Main Section Body *
                      </span>
                      <textarea
                        rows={3}
                        required
                        value={draft.secondaryBody}
                        onChange={(e) => setDraft({ ...draft, secondaryBody: e.target.value })}
                        className="w-full rounded-[10px] border border-[#CBD5E1] bg-white p-3 text-[#1E293B] focus:border-[#673de6] focus:outline-none dark:border-[#3A4368] dark:bg-[#0D1128] dark:text-[#F8FAFF]"
                      />
                    </label>
                  )}

                  <label className="block space-y-1.5">
                    <span className="font-medium text-[#1E293B] dark:text-[#CBD5E1]">
                      Steps (one per line: Title | Description{activeKind === "guides" ? " | Optional Tip" : ""})
                    </span>
                    <textarea
                      rows={4}
                      value={draft.stepsText}
                      onChange={(e) => setDraft({ ...draft, stepsText: e.target.value })}
                      className="w-full rounded-[10px] border border-[#CBD5E1] bg-white p-3 font-mono text-xs text-[#1E293B] focus:border-[#673de6] focus:outline-none dark:border-[#3A4368] dark:bg-[#0D1128] dark:text-[#F8FAFF]"
                    />
                  </label>
                </>
              )}

              {(activeKind === "blog" || activeKind === "help") && (
                <label className="block space-y-1.5">
                  <span className="font-medium text-[#1E293B] dark:text-[#CBD5E1]">
                    {activeKind === "blog" ? "Conclusion *" : "Completion Message"}
                  </span>
                  <textarea
                    rows={2}
                    required={activeKind === "blog"}
                    value={draft.conclusionBody}
                    onChange={(e) => setDraft({ ...draft, conclusionBody: e.target.value })}
                    className="w-full rounded-[10px] border border-[#CBD5E1] bg-white p-3 text-[#1E293B] focus:border-[#673de6] focus:outline-none dark:border-[#3A4368] dark:bg-[#0D1128] dark:text-[#F8FAFF]"
                  />
                </label>
              )}

              <div className="flex flex-wrap items-center gap-6 pt-1">
                <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-[#1E293B] dark:text-[#CBD5E1]">
                  <input
                    type="checkbox"
                    checked={draft.isPublished}
                    onChange={(e) => setDraft({ ...draft, isPublished: e.target.checked })}
                    className="h-4 w-4 accent-[#673de6]"
                  />
                  <span>Published live on website</span>
                </label>

                {(activeKind === "blog" || activeKind === "guides") && (
                  <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-[#1E293B] dark:text-[#CBD5E1]">
                    <input
                      type="checkbox"
                      checked={draft.featured}
                      onChange={(e) => setDraft({ ...draft, featured: e.target.checked })}
                      className="h-4 w-4 accent-[#673de6]"
                    />
                    <span>Featured</span>
                  </label>
                )}
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-3 border-t border-[#EEF0F7] pt-4 dark:border-[#29304D]">
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="h-10 rounded-[10px] border border-[#E5E7F2] px-4 text-sm font-semibold text-[#475569] hover:bg-[#F8F9FF] dark:border-[#29304D] dark:text-[#CBD5E1] dark:hover:bg-[#181D3A]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex h-10 items-center gap-2 rounded-[10px] bg-[#673de6] px-5 text-sm font-semibold text-white hover:bg-[#5025d1] disabled:opacity-60"
              >
                {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                <span>{draft.id ? "Save Changes" : "Publish Item"}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
