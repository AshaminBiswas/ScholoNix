"use client";

import React from "react";
import type { Route } from "next";
import Link from "next/link";
import { ArrowLeft, ArrowRight, CheckCircle2, Clock } from "lucide-react";
import type { DetailedHelpArticle } from "../data/help-data";
import { MarketingHeader } from "./marketing-header";
import { MarketingFooter } from "./marketing-footer";
import { MarketingPageHero } from "./marketing-page-hero";
import { ScrollReveal } from "./scroll-reveal";
import { FinalCtaSection } from "./sections/final-cta-section";

interface HelpArticlePageProps {
  article: DetailedHelpArticle;
  relatedArticles: DetailedHelpArticle[];
  prevArticle: DetailedHelpArticle | null;
  nextArticle: DetailedHelpArticle | null;
}

export function HelpArticlePage({
  article,
  relatedArticles,
  prevArticle,
  nextArticle,
}: HelpArticlePageProps) {
  return (
    <div className="relative min-h-screen overflow-x-clip bg-white text-[#2f1c6a] transition-colors duration-200 dark:bg-[#07091A] dark:text-[#F8FAFF]">
      <MarketingHeader />

      <main id="main-content">
        <MarketingPageHero
          badge={`Help Center · ${article.category}`}
          title={article.title}
          description={article.subtitle}
          compact
        >
          <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-[#DDD6FE]">
            <Link
              href="/help"
              className="snx-tap inline-flex h-10 items-center gap-2 rounded-full border border-white/25 bg-white/10 px-5 text-sm text-white hover:bg-white/18"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>All Help Articles</span>
            </Link>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              {article.readTime}
            </span>
          </div>
        </MarketingPageHero>

        <section className="bg-[#f4f5ff] py-14 dark:bg-[#0B0E23] sm:py-20">
          <div className="mx-auto grid max-w-[1200px] grid-cols-1 gap-8 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
            <article className="space-y-8 rounded-[28px] border border-[#e2e0ef] bg-white p-6 shadow-sm dark:border-[#29304D] dark:bg-[#11152D] sm:p-10 lg:col-span-8">
              <div>
                <h2 className="text-xl font-bold text-[#24184d] dark:text-[#F8FAFF]">
                  Overview
                </h2>
                <p className="mt-3 text-base leading-[1.75] text-[#475569] dark:text-[#CBD5E1]">
                  {article.overviewText}
                </p>
              </div>

              {article.beforeYouStart && (
                <div className="rounded-[18px] border border-[#DDD6FE] bg-[#F5F2FF] p-5 dark:border-[#3D3170] dark:bg-[#1D183D]">
                  <h3 className="text-sm font-bold text-[#5025d1] dark:text-[#C4B5FD]">
                    Before You Start
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#2f1c6a] dark:text-[#E2E8F0]">
                    {article.beforeYouStart}
                  </p>
                </div>
              )}

              <div>
                <h2 className="text-xl font-bold text-[#24184d] dark:text-[#F8FAFF]">
                  Step-by-Step Instructions
                </h2>
                <ol className="mt-4 space-y-3">
                  {article.setupSteps.map((step) => (
                    <li
                      key={step.number}
                      className="flex items-start gap-3.5 rounded-[16px] border border-[#EEF0F7] bg-[#F8F9FF] p-4 dark:border-[#252C49] dark:bg-[#151933]"
                    >
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#673de6] text-xs font-bold tabular-nums text-white">
                        {step.number}
                      </span>
                      <div>
                        <h3 className="text-sm font-bold text-[#24184d] dark:text-[#F8FAFF]">
                          {step.title}
                        </h3>
                        <p className="mt-1 text-sm leading-relaxed text-[#475569] dark:text-[#A5B0C8]">
                          {step.description}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>

              {article.allSetMessage && (
                <div className="flex items-start gap-3 rounded-[18px] border border-[#BBF7D0] bg-[#ECFDF3] p-5 dark:border-[#1B5742] dark:bg-[#0F2C24]">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#15803D] dark:text-[#4ADE80]" aria-hidden="true" />
                  <p className="text-sm font-semibold text-[#15803D] dark:text-[#4ADE80]">
                    {article.allSetMessage}
                  </p>
                </div>
              )}

              {(prevArticle || nextArticle) && (
                <div className="grid grid-cols-1 gap-3 border-t border-[#EEF0F7] pt-6 dark:border-[#222845] sm:grid-cols-2">
                  {prevArticle ? (
                    <Link
                      href={`/help/${prevArticle.slug}` as Route}
                      className="rounded-[14px] border border-[#e2e0ef] p-4 text-left hover:border-[#673de6] dark:border-[#29304D]"
                    >
                      <span className="text-xs font-semibold text-[#64748B]">Previous</span>
                      <p className="mt-1 text-sm font-bold text-[#24184d] dark:text-[#F8FAFF]">
                        {prevArticle.title}
                      </p>
                    </Link>
                  ) : (
                    <div />
                  )}
                  {nextArticle && (
                    <Link
                      href={`/help/${nextArticle.slug}` as Route}
                      className="rounded-[14px] border border-[#e2e0ef] p-4 text-right hover:border-[#673de6] dark:border-[#29304D]"
                    >
                      <span className="text-xs font-semibold text-[#64748B]">Next</span>
                      <p className="mt-1 text-sm font-bold text-[#24184d] dark:text-[#F8FAFF]">
                        {nextArticle.title}
                      </p>
                    </Link>
                  )}
                </div>
              )}
            </article>

            <aside className="space-y-6 lg:col-span-4">
              {relatedArticles.length > 0 && (
                <div className="rounded-[24px] border border-[#e2e0ef] bg-white p-6 dark:border-[#29304D] dark:bg-[#11152D]">
                  <h2 className="text-sm font-bold uppercase tracking-wider text-[#673de6] dark:text-[#A78BFA]">
                    Related Articles
                  </h2>
                  <ul className="mt-4 space-y-2.5">
                    {relatedArticles.map((rel) => (
                      <li key={rel.id}>
                        <Link
                          href={`/help/${rel.slug}` as Route}
                          className="group flex items-start justify-between gap-2 rounded-[12px] p-2.5 text-sm font-semibold text-[#24184d] hover:bg-[#F5F2FF] hover:text-[#673de6] dark:text-[#CBD5E1] dark:hover:bg-[#181D3A]"
                        >
                          <span>{rel.title}</span>
                          <ArrowRight className="mt-0.5 h-4 w-4 shrink-0 text-[#673de6]" aria-hidden="true" />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="rounded-[24px] border border-[#e2e0ef] bg-white p-6 dark:border-[#29304D] dark:bg-[#11152D]">
                <h2 className="text-base font-bold text-[#24184d] dark:text-[#F8FAFF]">
                  Still stuck?
                </h2>
                <p className="mt-1.5 text-sm text-[#475569] dark:text-[#A5B0C8]">
                  Contact our onboarding team for a guided walkthrough.
                </p>
                <Link
                  href="/contact"
                  className="snx-btn-shine mt-4 inline-flex h-10 w-full items-center justify-center rounded-full bg-[#673de6] px-4 text-sm font-bold text-white hover:bg-[#5025d1]"
                >
                  Contact Support
                </Link>
              </div>
            </aside>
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
