"use client";

import React, { useMemo, useState } from "react";
import type { Route } from "next";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Building2,
  Clock,
  GraduationCap,
  Search,
  Users,
  X,
} from "lucide-react";
import type { CmsBlogPost } from "@/modules/platform/website-cms-types";
import { ALL_BLOG_POSTS } from "../data/blog-data";
import { MarketingHeader } from "./marketing-header";
import { MarketingFooter } from "./marketing-footer";
import { MarketingPageHero } from "./marketing-page-hero";
import { ScrollReveal } from "./scroll-reveal";
import { FinalCtaSection } from "./sections/final-cta-section";

interface BlogPageProps {
  posts?: CmsBlogPost[];
}

function buildFallbackPosts(): CmsBlogPost[] {
  return ALL_BLOG_POSTS.map((post, idx) => ({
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
    tags: post.tags,
    intro: post.content.intro,
    sectionHeading: post.content.section1.heading,
    sectionText: post.content.section1.text,
    steps: post.content.section2.steps,
    conclusionHeading: post.content.conclusion.heading,
    conclusionText: post.content.conclusion.text,
    visualType: post.visualType,
    featured: Boolean(post.featured),
    isPublished: true,
    sortOrder: idx + 1,
    updatedAt: "2027-01-01T00:00:00.000Z",
  }));
}

function VisualTile({ visualType }: { visualType: CmsBlogPost["visualType"] }) {
  const Icon =
    visualType === "analytics"
      ? BarChart3
      : visualType === "books"
        ? BookOpen
        : visualType === "family"
          ? Users
          : visualType === "classroom"
            ? GraduationCap
            : Building2;

  return (
    <div className="relative flex aspect-[16/9] w-full items-center justify-center overflow-hidden rounded-[18px] bg-gradient-to-br from-[#2f1c6a] via-[#5025d1] to-[#673de6] text-white">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-white/15 blur-2xl"
      />
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-white/25 bg-white/15 shadow-lg backdrop-blur-md">
        <Icon className="h-8 w-8 text-white" aria-hidden="true" />
      </div>
    </div>
  );
}

export function BlogPage({ posts }: BlogPageProps) {
  const list = useMemo(
    () => (posts && posts.length > 0 ? posts : buildFallbackPosts()),
    [posts],
  );
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  const categories = useMemo(() => {
    const map = new Map<string, { id: string; name: string; count: number }>();
    for (const p of list) {
      const existing = map.get(p.categoryId);
      if (existing) existing.count += 1;
      else map.set(p.categoryId, { id: p.categoryId, name: p.categoryName, count: 1 });
    }
    return Array.from(map.values());
  }, [list]);

  const featuredPost = useMemo(
    () => list.find((p) => p.featured) ?? list[0] ?? null,
    [list],
  );

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return list.filter((post) => {
      if (selectedCategory !== "all" && post.categoryId !== selectedCategory) return false;
      if (!q) return true;
      return `${post.title} ${post.excerpt} ${post.categoryName} ${post.tags.join(" ")}`
        .toLowerCase()
        .includes(q);
    });
  }, [list, searchQuery, selectedCategory]);

  return (
    <div className="relative min-h-screen overflow-x-clip bg-white text-[#2f1c6a] transition-colors duration-200 dark:bg-[#07091A] dark:text-[#F8FAFF]">
      <MarketingHeader />

      <main id="main-content">
        <MarketingPageHero
          badge="ScholoNix Blog & Insights"
          title="Practical Guides for"
          highlight="Modern School Leaders."
          description="Real-world playbooks on digital admissions, attendance, fee governance, academic planning, and parent communication."
          align="center"
          compact
        >
          <div className="relative w-full max-w-xl">
            <Search
              className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#CBD5E1]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search articles, topics, or tags..."
              aria-label="Search blog articles"
              className="h-12 w-full rounded-full border border-white/25 bg-white/12 pl-11 pr-11 text-sm text-white placeholder:text-[#CBD5E1] backdrop-blur-md focus:border-[#C4B5FD] focus:bg-white/18 focus:outline-none focus:ring-2 focus:ring-[#A78BFA]/40"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Clear blog search"
                className="absolute right-3 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-white/80 hover:bg-white/15"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </MarketingPageHero>

        <section className="bg-[#f4f5ff] py-14 dark:bg-[#0B0E23] sm:py-20">
          <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
            {/* Featured Article Spotlight */}
            {featuredPost && selectedCategory === "all" && !searchQuery.trim() && (
              <ScrollReveal direction="depth" className="mb-12">
                <Link
                  href={`/blog/${featuredPost.slug}` as Route}
                  className="snx-card-interactive group grid grid-cols-1 items-center gap-8 rounded-[28px] border border-[#e2e0ef] bg-white p-6 shadow-sm hover:border-[#673de6]/50 dark:border-[#29304D] dark:bg-[#11152D] lg:grid-cols-12 lg:p-8"
                >
                  <div className="lg:col-span-5">
                    <VisualTile visualType={featuredPost.visualType} />
                  </div>
                  <div className="space-y-4 lg:col-span-7">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-[#673de6] px-3 py-1 text-[11px] font-bold text-white">
                        Featured
                      </span>
                      <span className="rounded-full bg-[#EFEAFE] px-3 py-1 text-[11px] font-bold text-[#653EE6] dark:bg-[#1D183D] dark:text-[#C4B5FD]">
                        {featuredPost.categoryName}
                      </span>
                    </div>
                    <h2 className="text-2xl font-bold leading-tight text-[#24184d] transition-colors group-hover:text-[#673de6] dark:text-[#F8FAFF] dark:group-hover:text-[#C4B5FD] sm:text-3xl">
                      {featuredPost.title}
                    </h2>
                    <p className="text-[15px] leading-relaxed text-[#475569] dark:text-[#CBD5E1]">
                      {featuredPost.excerpt}
                    </p>
                    <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-[#64748B] dark:text-[#94A3B8]">
                      <span>{featuredPost.authorName}</span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        {featuredPost.readTime}
                      </span>
                      <span>·</span>
                      <span>{featuredPost.publishedDate}</span>
                    </div>
                  </div>
                </Link>
              </ScrollReveal>
            )}

            {/* Category Filters */}
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedCategory("all")}
                className={`snx-tap rounded-full px-4 py-2 text-xs font-bold sm:text-sm ${
                  selectedCategory === "all"
                    ? "bg-[#673de6] text-white"
                    : "border border-[#e2e0ef] bg-white text-[#24184d] hover:bg-[#EFEAFE] dark:border-[#29304D] dark:bg-[#11152D] dark:text-[#CBD5E1]"
                }`}
              >
                All Articles ({list.length})
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`snx-tap rounded-full px-4 py-2 text-xs font-bold sm:text-sm ${
                    selectedCategory === cat.id
                      ? "bg-[#673de6] text-white"
                      : "border border-[#e2e0ef] bg-white text-[#24184d] hover:bg-[#EFEAFE] dark:border-[#29304D] dark:bg-[#11152D] dark:text-[#CBD5E1]"
                  }`}
                >
                  {cat.name} ({cat.count})
                </button>
              ))}
            </div>

            {filtered.length > 0 ? (
              <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
                {filtered.map((post) => (
                  <article key={post.id} className="flex">
                    <Link
                      href={`/blog/${post.slug}` as Route}
                      className="snx-card-interactive group flex w-full flex-col overflow-hidden rounded-[24px] border border-[#e2e0ef] bg-white p-4 shadow-sm hover:border-[#673de6]/50 dark:border-[#29304D] dark:bg-[#11152D] dark:hover:border-[#8B5CF6]/70"
                    >
                      <VisualTile visualType={post.visualType} />
                      <div className="flex flex-1 flex-col p-2 pt-4">
                        <span className="inline-flex w-fit rounded-full bg-[#EFEAFE] px-3 py-1 text-[11px] font-bold text-[#653EE6] dark:bg-[#1D183D] dark:text-[#C4B5FD]">
                          {post.categoryName}
                        </span>
                        <h3 className="mt-3 text-lg font-bold leading-snug text-[#24184d] transition-colors group-hover:text-[#673de6] dark:text-[#F8FAFF] dark:group-hover:text-[#C4B5FD]">
                          {post.title}
                        </h3>
                        <p className="mt-2 flex-1 text-sm leading-relaxed text-[#475569] dark:text-[#A5B0C8]">
                          {post.excerpt}
                        </p>
                        <div className="mt-4 flex items-center justify-between border-t border-[#EEF0F7] pt-3.5 text-xs font-semibold dark:border-[#222845]">
                          <span className="text-[#64748B] dark:text-[#94A3B8]">
                            {post.readTime} · {post.publishedDate}
                          </span>
                          <span className="inline-flex items-center gap-1 text-[#673de6] dark:text-[#A78BFA]">
                            Read
                            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </span>
                        </div>
                      </div>
                    </Link>
                  </article>
                ))}
              </div>
            ) : (
              <div className="mx-auto mt-10 max-w-lg rounded-[24px] border border-[#e2e0ef] bg-white p-10 text-center dark:border-[#29304D] dark:bg-[#11152D]">
                <p className="text-base font-bold text-[#24184d] dark:text-[#F8FAFF]">
                  No articles match &ldquo;{searchQuery}&rdquo;
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory("all");
                    setSearchQuery("");
                  }}
                  className="snx-tap mt-4 rounded-full bg-[#673de6] px-5 py-2 text-sm font-bold text-white"
                >
                  Reset Filters
                </button>
              </div>
            )}
          </div>
        </section>

        <ScrollReveal direction="scale">
          <FinalCtaSection />
        </ScrollReveal>
      </main>

      <MarketingFooter />
    </div>
  );
}
