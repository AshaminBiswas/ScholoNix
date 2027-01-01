"use client";

import React, { useState } from "react";
import type { Route } from "next";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Headphones,
} from "lucide-react";
import type { DetailedFAQArticle } from "../data/faqs-data";
import { MarketingHeader } from "./marketing-header";
import { MarketingFooter } from "./marketing-footer";
import { MarketingPageHero } from "./marketing-page-hero";
import { ScrollReveal } from "./scroll-reveal";
import { FinalCtaSection } from "./sections/final-cta-section";

interface FaqDetailPageProps {
  article: DetailedFAQArticle;
}

export function FaqDetailPage({ article }: FaqDetailPageProps) {
  const [copied, setCopied] = useState(false);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failures in restricted contexts
    }
  };

  return (
    <div className="relative min-h-screen overflow-x-clip bg-white text-[#2f1c6a] transition-colors duration-200 dark:bg-[#07091A] dark:text-[#F8FAFF]">
      <MarketingHeader />

      <main id="main-content">
        <MarketingPageHero
          badge={`FAQ · ${article.category}`}
          title={article.question}
          description={article.subtitle}
          compact
        >
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/faqs"
              className="snx-tap inline-flex h-10 items-center gap-2 rounded-full border border-white/25 bg-white/10 px-5 text-sm font-semibold text-white hover:bg-white/18"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>All FAQs</span>
            </Link>
            <button
              type="button"
              onClick={handleCopyLink}
              className="snx-tap inline-flex h-10 items-center gap-2 rounded-full border border-white/20 bg-white/8 px-4 text-xs font-semibold text-[#DDD6FE] hover:bg-white/16"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-[#4ADE80]" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{copied ? "Link Copied" : "Copy Link"}</span>
            </button>
          </div>
        </MarketingPageHero>

        <section className="bg-[#f4f5ff] py-14 dark:bg-[#0B0E23] sm:py-20">
          <div className="mx-auto grid max-w-[1200px] grid-cols-1 gap-8 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
            <article className="space-y-8 rounded-[28px] border border-[#e2e0ef] bg-white p-6 shadow-sm dark:border-[#29304D] dark:bg-[#11152D] sm:p-10 lg:col-span-8">
              <div>
                <h2 className="text-xl font-bold text-[#24184d] dark:text-[#F8FAFF]">
                  Quick Answer
                </h2>
                <p className="mt-3 text-base leading-[1.75] text-[#475569] dark:text-[#CBD5E1]">
                  {article.overview}
                </p>
              </div>

              <div className="border-t border-[#EEF0F7] pt-7 dark:border-[#222845]">
                <h2 className="text-xl font-bold text-[#24184d] dark:text-[#F8FAFF]">
                  How It Works
                </h2>
                <p className="mt-3 text-[15px] leading-[1.75] text-[#475569] dark:text-[#CBD5E1]">
                  {article.howItWorks}
                </p>
              </div>

              {article.steps.length > 0 && (
                <div className="border-t border-[#EEF0F7] pt-7 dark:border-[#222845]">
                  <h2 className="text-xl font-bold text-[#24184d] dark:text-[#F8FAFF]">
                    Recommended Steps
                  </h2>
                  <ol className="mt-4 space-y-3">
                    {article.steps.map((step) => (
                      <li
                        key={step.stepNumber}
                        className="flex items-start gap-3.5 rounded-[16px] border border-[#EEF0F7] bg-[#F8F9FF] p-4 dark:border-[#252C49] dark:bg-[#151933]"
                      >
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#673de6] text-xs font-bold tabular-nums text-white">
                          {step.stepNumber}
                        </span>
                        <div>
                          <p className="text-sm font-bold text-[#24184d] dark:text-[#F8FAFF]">
                            {step.title}
                          </p>
                          <p className="mt-1 text-sm leading-relaxed text-[#475569] dark:text-[#A5B0C8]">
                            {step.description}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>
              )}

              <div className="flex items-start gap-3 rounded-[18px] border border-[#DDD6FE] bg-[#F5F2FF] p-5 dark:border-[#3D3170] dark:bg-[#1D183D]">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#673de6] dark:text-[#C4B5FD]" aria-hidden="true" />
                <p className="text-sm font-medium leading-relaxed text-[#2f1c6a] dark:text-[#E2E8F0]">
                  {article.callout}
                </p>
              </div>
            </article>

            <aside className="space-y-6 lg:col-span-4">
              {article.relatedFaqs.length > 0 && (
                <div className="rounded-[24px] border border-[#e2e0ef] bg-white p-6 dark:border-[#29304D] dark:bg-[#11152D]">
                  <h2 className="text-sm font-bold uppercase tracking-wider text-[#673de6] dark:text-[#A78BFA]">
                    Related Questions
                  </h2>
                  <ul className="mt-4 space-y-2.5">
                    {article.relatedFaqs.map((rel) => (
                      <li key={rel.id}>
                        <Link
                          href={`/faqs/${rel.id}` as Route}
                          className="group flex items-start justify-between gap-2 rounded-[12px] p-2.5 text-sm font-semibold text-[#24184d] transition-colors hover:bg-[#F5F2FF] hover:text-[#673de6] dark:text-[#CBD5E1] dark:hover:bg-[#181D3A] dark:hover:text-white"
                        >
                          <span>{rel.question}</span>
                          <ArrowRight className="mt-0.5 h-4 w-4 shrink-0 text-[#673de6] transition-transform group-hover:translate-x-0.5 dark:text-[#A78BFA]" aria-hidden="true" />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="rounded-[24px] border border-[#e2e0ef] bg-white p-6 dark:border-[#29304D] dark:bg-[#11152D]">
                <Headphones className="h-6 w-6 text-[#673de6] dark:text-[#A78BFA]" aria-hidden="true" />
                <h2 className="mt-3 text-base font-bold text-[#24184d] dark:text-[#F8FAFF]">
                  Need more help?
                </h2>
                <p className="mt-1.5 text-sm text-[#475569] dark:text-[#A5B0C8]">
                  Reach out to our onboarding team or explore the Help Center.
                </p>
                <div className="mt-4 flex flex-col gap-2">
                  <Link
                    href="/contact?intent=demo"
                    className="snx-btn-shine inline-flex h-10 items-center justify-center rounded-full bg-[#673de6] px-4 text-sm font-bold text-white hover:bg-[#5025d1]"
                  >
                    Contact Support
                  </Link>
                  <Link
                    href="/help"
                    className="snx-tap inline-flex h-10 items-center justify-center rounded-full border border-[#e2e0ef] px-4 text-sm font-bold text-[#24184d] hover:bg-[#EFEAFE] dark:border-[#29304D] dark:text-[#F8FAFF] dark:hover:bg-[#181D3A]"
                  >
                    Open Help Center
                  </Link>
                </div>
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
