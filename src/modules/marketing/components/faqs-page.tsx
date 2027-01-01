"use client";

import React, { useMemo, useState } from "react";
import type { Route } from "next";
import Link from "next/link";
import {
  ArrowRight,
  ChevronDown,
  Headphones,
  HelpCircle,
  Search,
  X,
} from "lucide-react";
import type { CmsFaqItem } from "@/modules/platform/website-cms-types";
import { FAQ_CATEGORIES } from "../data/faqs-data";
import { MarketingHeader } from "./marketing-header";
import { MarketingFooter } from "./marketing-footer";
import { MarketingPageHero } from "./marketing-page-hero";
import { ScrollReveal } from "./scroll-reveal";
import { FinalCtaSection } from "./sections/final-cta-section";

interface FaqsPageProps {
  items?: CmsFaqItem[];
}

function buildFallbackFaqs(): CmsFaqItem[] {
  let order = 1;
  return FAQ_CATEGORIES.flatMap((cat) =>
    cat.items.map((item) => ({
      id: item.id,
      slug: item.id,
      categoryId: cat.id,
      categoryName: cat.name,
      question: item.question,
      answer: item.answer,
      isPublished: true,
      sortOrder: order++,
      updatedAt: "2027-01-01T00:00:00.000Z",
    })),
  );
}

export function FaqsPage({ items }: FaqsPageProps) {
  const faqList = useMemo(
    () => (items && items.length > 0 ? items : buildFallbackFaqs()),
    [items],
  );
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [openId, setOpenId] = useState<string | null>(faqList[0]?.id ?? null);

  const categories = useMemo(() => {
    const map = new Map<string, { id: string; name: string; count: number }>();
    for (const faq of faqList) {
      const existing = map.get(faq.categoryId);
      if (existing) existing.count += 1;
      else map.set(faq.categoryId, { id: faq.categoryId, name: faq.categoryName, count: 1 });
    }
    return Array.from(map.values());
  }, [faqList]);

  const filteredFaqs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return faqList.filter((faq) => {
      if (selectedCategory !== "all" && faq.categoryId !== selectedCategory) return false;
      if (!q) return true;
      return `${faq.question} ${faq.answer} ${faq.categoryName}`.toLowerCase().includes(q);
    });
  }, [faqList, searchQuery, selectedCategory]);

  return (
    <div className="relative min-h-screen overflow-x-clip bg-white text-[#2f1c6a] transition-colors duration-200 dark:bg-[#07091A] dark:text-[#F8FAFF]">
      <MarketingHeader />

      <main id="main-content">
        <MarketingPageHero
          badge="Frequently Asked Questions"
          title="Clear Answers for"
          highlight="Every School Team."
          description="Quick, straightforward answers on ScholoNix features, security, onboarding, pricing plans, mobile apps, and multi-campus management."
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
              placeholder="Search questions (e.g. fees, attendance, security)..."
              aria-label="Search FAQs"
              className="h-12 w-full rounded-full border border-white/25 bg-white/12 pl-11 pr-11 text-sm text-white placeholder:text-[#CBD5E1] backdrop-blur-md focus:border-[#C4B5FD] focus:bg-white/18 focus:outline-none focus:ring-2 focus:ring-[#A78BFA]/40"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Clear FAQ search"
                className="absolute right-3 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-white/80 hover:bg-white/15 hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </MarketingPageHero>

        <section className="bg-[#f4f5ff] py-14 dark:bg-[#0B0E23] sm:py-20">
          <div className="mx-auto max-w-[1160px] px-4 sm:px-6 lg:px-8">
            {/* Category Filter Pills */}
            <div
              role="tablist"
              aria-label="Filter FAQ categories"
              className="flex flex-wrap items-center justify-center gap-2"
            >
              <button
                type="button"
                role="tab"
                aria-selected={selectedCategory === "all"}
                onClick={() => setSelectedCategory("all")}
                className={`snx-tap rounded-full px-4 py-2 text-xs font-bold transition-all sm:text-sm ${
                  selectedCategory === "all"
                    ? "bg-[#673de6] text-white shadow-[0_8px_20px_rgba(103,61,230,0.28)]"
                    : "border border-[#e2e0ef] bg-white text-[#24184d] hover:border-[#673de6]/50 hover:bg-[#EFEAFE] dark:border-[#29304D] dark:bg-[#11152D] dark:text-[#CBD5E1] dark:hover:bg-[#1B2042]"
                }`}
              >
                All ({faqList.length})
              </button>
              {categories.map((cat) => {
                const active = selectedCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`snx-tap rounded-full px-4 py-2 text-xs font-bold transition-all sm:text-sm ${
                      active
                        ? "bg-[#673de6] text-white shadow-[0_8px_20px_rgba(103,61,230,0.28)]"
                        : "border border-[#e2e0ef] bg-white text-[#24184d] hover:border-[#673de6]/50 hover:bg-[#EFEAFE] dark:border-[#29304D] dark:bg-[#11152D] dark:text-[#CBD5E1] dark:hover:bg-[#1B2042]"
                    }`}
                  >
                    {cat.name} ({cat.count})
                  </button>
                );
              })}
            </div>

            {/* Accordion List */}
            {filteredFaqs.length > 0 ? (
              <div className="mx-auto mt-10 max-w-4xl space-y-3">
                {filteredFaqs.map((faq) => {
                  const isOpen = openId === faq.id;
                  return (
                    <article
                      key={faq.id}
                      className="overflow-hidden rounded-[20px] border border-[#e2e0ef] bg-white transition-colors dark:border-[#29304D] dark:bg-[#11152D]"
                    >
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => setOpenId(isOpen ? null : faq.id)}
                        className="flex w-full items-center justify-between gap-4 px-6 py-5 text-left transition-colors hover:bg-[#F8F9FF] dark:hover:bg-[#181D3A]"
                      >
                        <div className="min-w-0 space-y-1">
                          <span className="inline-flex rounded-full bg-[#EFEAFE] px-2.5 py-0.5 text-[11px] font-bold text-[#653EE6] dark:bg-[#1D183D] dark:text-[#C4B5FD]">
                            {faq.categoryName}
                          </span>
                          <h2 className="text-base font-bold leading-snug text-[#24184d] dark:text-[#F8FAFF] sm:text-lg">
                            {faq.question}
                          </h2>
                        </div>
                        <ChevronDown
                          className={`h-5 w-5 shrink-0 text-[#673de6] transition-transform duration-200 dark:text-[#A78BFA] ${
                            isOpen ? "rotate-180" : ""
                          }`}
                          aria-hidden="true"
                        />
                      </button>

                      {isOpen && (
                        <div className="snx-panel-swap border-t border-[#EEF0F7] px-6 pb-5 pt-4 dark:border-[#222845]">
                          <p className="text-[15px] leading-[1.7] text-[#475569] dark:text-[#CBD5E1]">
                            {faq.answer}
                          </p>
                          <Link
                            href={`/faqs/${faq.slug}` as Route}
                            className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold text-[#673de6] hover:underline dark:text-[#A78BFA]"
                          >
                            <span>Read full answer</span>
                            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </Link>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="mx-auto mt-10 max-w-xl rounded-[24px] border border-[#e2e0ef] bg-white p-10 text-center dark:border-[#29304D] dark:bg-[#11152D]">
                <HelpCircle className="mx-auto h-10 w-10 text-[#673de6] dark:text-[#A78BFA]" aria-hidden="true" />
                <h2 className="mt-3 text-lg font-bold text-[#24184d] dark:text-[#F8FAFF]">
                  No matching questions found
                </h2>
                <p className="mt-1.5 text-sm text-[#475569] dark:text-[#A5B0C8]">
                  Try another keyword or clear your filters.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory("all");
                    setSearchQuery("");
                  }}
                  className="snx-tap mt-5 rounded-full bg-[#673de6] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#5025d1]"
                >
                  Reset Filters
                </button>
              </div>
            )}

            {/* Still Have Questions Card */}
            <ScrollReveal direction="up" className="mx-auto mt-14 max-w-4xl">
              <div className="flex flex-col items-start justify-between gap-6 rounded-[24px] border border-[#e2e0ef] bg-white p-6 shadow-sm dark:border-[#29304D] dark:bg-[#11152D] sm:flex-row sm:items-center sm:p-8">
                <div className="flex items-start gap-4">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#eaeaff] text-[#5025d1] dark:bg-[#1D183D] dark:text-[#C4B5FD]">
                    <Headphones className="h-6 w-6" aria-hidden="true" />
                  </span>
                  <div>
                    <h3 className="text-lg font-bold text-[#24184d] dark:text-[#F8FAFF]">
                      Still have a question?
                    </h3>
                    <p className="mt-1 text-sm text-[#475569] dark:text-[#A5B0C8]">
                      Browse step-by-step Help Center docs or speak with our school onboarding desk.
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2.5">
                  <Link
                    href="/help"
                    className="snx-tap inline-flex h-10 items-center justify-center rounded-full border border-[#e2e0ef] px-5 text-sm font-bold text-[#24184d] hover:bg-[#EFEAFE] dark:border-[#29304D] dark:text-[#F8FAFF] dark:hover:bg-[#1D183D]"
                  >
                    Help Center
                  </Link>
                  <Link
                    href="/contact?intent=demo"
                    className="snx-btn-shine inline-flex h-10 items-center justify-center rounded-full bg-[#673de6] px-5 text-sm font-bold text-white hover:bg-[#5025d1]"
                  >
                    Contact Support
                  </Link>
                </div>
              </div>
            </ScrollReveal>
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
