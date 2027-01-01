"use client";

import React, { useMemo, useState } from "react";
import type { Route } from "next";
import Link from "next/link";
import { ArrowRight, Clock, FileText, Search, X } from "lucide-react";
import type { CmsGuideItem } from "@/modules/platform/website-cms-types";
import { ALL_GUIDES } from "../data/guides-data";
import { MarketingHeader } from "./marketing-header";
import { MarketingFooter } from "./marketing-footer";
import { MarketingPageHero } from "./marketing-page-hero";
import { ScrollReveal } from "./scroll-reveal";
import { FinalCtaSection } from "./sections/final-cta-section";

interface GuidesPageProps {
  guides?: CmsGuideItem[];
}

function buildFallbackGuides(): CmsGuideItem[] {
  return ALL_GUIDES.map((g, idx) => ({
    id: g.id,
    slug: g.slug,
    categoryId: g.categoryId,
    categoryName: g.category,
    title: g.title,
    description: g.description,
    readingTime: g.readingTime,
    badgeType: g.badgeType,
    overview: g.overview ?? g.description,
    steps: g.steps ?? [],
    featured: Boolean(g.featured),
    popular: Boolean(g.popular),
    isPublished: true,
    sortOrder: idx + 1,
    updatedAt: "2027-01-01T00:00:00.000Z",
  }));
}

export function GuidesPage({ guides }: GuidesPageProps) {
  const list = useMemo(
    () => (guides && guides.length > 0 ? guides : buildFallbackGuides()),
    [guides],
  );
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  const categories = useMemo(() => {
    const map = new Map<string, { id: string; name: string; count: number }>();
    for (const g of list) {
      const existing = map.get(g.categoryId);
      if (existing) existing.count += 1;
      else map.set(g.categoryId, { id: g.categoryId, name: g.categoryName, count: 1 });
    }
    return Array.from(map.values());
  }, [list]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return list.filter((g) => {
      if (selectedCategory !== "all" && g.categoryId !== selectedCategory) return false;
      if (!q) return true;
      return `${g.title} ${g.description} ${g.categoryName}`.toLowerCase().includes(q);
    });
  }, [list, searchQuery, selectedCategory]);

  return (
    <div className="relative min-h-screen overflow-x-clip bg-white text-[#2f1c6a] transition-colors duration-200 dark:bg-[#07091A] dark:text-[#F8FAFF]">
      <MarketingHeader />

      <main id="main-content">
        <MarketingPageHero
          badge="Step-by-Step Setup Guides"
          title="Launch Every Module"
          highlight="With Confidence."
          description="Practical walkthroughs written for school principals, administrators, accountants, and teachers rolling out ScholoNix."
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
              placeholder="Search setup guides..."
              aria-label="Search guides"
              className="h-12 w-full rounded-full border border-white/25 bg-white/12 pl-11 pr-11 text-sm text-white placeholder:text-[#CBD5E1] backdrop-blur-md focus:border-[#C4B5FD] focus:bg-white/18 focus:outline-none focus:ring-2 focus:ring-[#A78BFA]/40"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Clear guide search"
                className="absolute right-3 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-white/80 hover:bg-white/15"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </MarketingPageHero>

        <section className="bg-[#f4f5ff] py-14 dark:bg-[#0B0E23] sm:py-20">
          <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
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
                All Guides ({list.length})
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
                {filtered.map((g) => (
                  <article key={g.id} className="flex">
                    <Link
                      href={`/guides/${g.slug}` as Route}
                      className="snx-card-interactive group flex w-full flex-col justify-between rounded-[24px] border border-[#e2e0ef] bg-white p-6 shadow-sm hover:border-[#673de6]/50 dark:border-[#29304D] dark:bg-[#11152D]"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex h-10 w-10 items-center justify-center rounded-[12px] bg-[#eaeaff] text-[#5025d1] dark:bg-[#1D183D] dark:text-[#C4B5FD]">
                            <FileText className="h-5 w-5" aria-hidden="true" />
                          </span>
                          <span className="rounded-full bg-[#EFEAFE] px-3 py-1 text-[11px] font-bold text-[#653EE6] dark:bg-[#1D183D] dark:text-[#C4B5FD]">
                            {g.badgeType}
                          </span>
                        </div>
                        <h2 className="mt-4 text-lg font-bold leading-snug text-[#24184d] transition-colors group-hover:text-[#673de6] dark:text-[#F8FAFF] dark:group-hover:text-[#C4B5FD]">
                          {g.title}
                        </h2>
                        <p className="mt-2 text-sm leading-relaxed text-[#475569] dark:text-[#A5B0C8]">
                          {g.description}
                        </p>
                      </div>

                      <div className="mt-5 flex items-center justify-between border-t border-[#EEF0F7] pt-4 text-xs font-semibold dark:border-[#222845]">
                        <span className="inline-flex items-center gap-1.5 text-[#64748B] dark:text-[#94A3B8]">
                          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                          {g.readingTime}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[#673de6] dark:text-[#A78BFA]">
                          Open guide
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </span>
                      </div>
                    </Link>
                  </article>
                ))}
              </div>
            ) : (
              <div className="mx-auto mt-10 max-w-lg rounded-[24px] border border-[#e2e0ef] bg-white p-10 text-center dark:border-[#29304D] dark:bg-[#11152D]">
                <p className="text-base font-bold text-[#24184d] dark:text-[#F8FAFF]">
                  No guides match &ldquo;{searchQuery}&rdquo;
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
