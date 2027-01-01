"use client";

import React from "react";
import type { Route } from "next";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Clock, Lightbulb } from "lucide-react";
import type { GuideItem } from "../data/guides-data";
import { MarketingHeader } from "./marketing-header";
import { MarketingFooter } from "./marketing-footer";
import { MarketingPageHero } from "./marketing-page-hero";
import { ScrollReveal } from "./scroll-reveal";
import { FinalCtaSection } from "./sections/final-cta-section";

interface GuideDetailPageProps {
  guide: GuideItem;
  relatedGuides: GuideItem[];
  prevGuide: GuideItem | null;
  nextGuide: GuideItem | null;
}

export function GuideDetailPage({
  guide,
  relatedGuides,
  prevGuide,
  nextGuide,
}: GuideDetailPageProps) {
  const steps =
    guide.steps && guide.steps.length > 0
      ? guide.steps
      : [
          {
            stepNumber: 1,
            title: `Open ${guide.category} workspace`,
            description: `Sign in to your School Admin panel and select ${guide.category}.`,
          },
          {
            stepNumber: 2,
            title: "Configure preferences",
            description: `Adjust options for ${guide.title.toLowerCase()} to match your campus rules.`,
          },
          {
            stepNumber: 3,
            title: "Publish live",
            description: "Save settings so teachers, parents, and students see updates immediately.",
          },
        ];

  return (
    <div className="relative min-h-screen overflow-x-clip bg-white text-[#2f1c6a] transition-colors duration-200 dark:bg-[#07091A] dark:text-[#F8FAFF]">
      <MarketingHeader />

      <main id="main-content">
        <MarketingPageHero
          badge={`${guide.badgeType} · ${guide.category}`}
          title={guide.title}
          description={guide.description}
          compact
        >
          <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-[#DDD6FE]">
            <Link
              href="/guides"
              className="snx-tap inline-flex h-10 items-center gap-2 rounded-full border border-white/25 bg-white/10 px-5 text-sm text-white hover:bg-white/18"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>All Guides</span>
            </Link>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              {guide.readingTime}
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
                  {guide.overview || guide.description}
                </p>
              </div>

              <div>
                <h2 className="text-xl font-bold text-[#24184d] dark:text-[#F8FAFF]">
                  Walkthrough Steps
                </h2>
                <ol className="mt-4 space-y-4">
                  {steps.map((step) => (
                    <li
                      key={step.stepNumber}
                      className="rounded-[18px] border border-[#EEF0F7] bg-[#F8F9FF] p-5 dark:border-[#252C49] dark:bg-[#151933]"
                    >
                      <div className="flex items-start gap-3.5">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#673de6] text-xs font-bold tabular-nums text-white">
                          {step.stepNumber}
                        </span>
                        <div className="space-y-2">
                          <h3 className="text-base font-bold text-[#24184d] dark:text-[#F8FAFF]">
                            {step.title}
                          </h3>
                          <p className="text-sm leading-relaxed text-[#475569] dark:text-[#A5B0C8]">
                            {step.description}
                          </p>
                          {step.tip && (
                            <p className="flex items-start gap-2 rounded-[12px] bg-[#EFEAFE] px-3 py-2 text-xs font-medium text-[#5025d1] dark:bg-[#1D183D] dark:text-[#C4B5FD]">
                              <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              <span>{step.tip}</span>
                            </p>
                          )}
                        </div>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>

              {(prevGuide || nextGuide) && (
                <div className="grid grid-cols-1 gap-3 border-t border-[#EEF0F7] pt-6 dark:border-[#222845] sm:grid-cols-2">
                  {prevGuide ? (
                    <Link
                      href={`/guides/${prevGuide.slug}` as Route}
                      className="rounded-[14px] border border-[#e2e0ef] p-4 hover:border-[#673de6] dark:border-[#29304D]"
                    >
                      <span className="text-xs font-semibold text-[#64748B]">Previous</span>
                      <p className="mt-1 text-sm font-bold text-[#24184d] dark:text-[#F8FAFF]">
                        {prevGuide.title}
                      </p>
                    </Link>
                  ) : (
                    <div />
                  )}
                  {nextGuide && (
                    <Link
                      href={`/guides/${nextGuide.slug}` as Route}
                      className="rounded-[14px] border border-[#e2e0ef] p-4 text-right hover:border-[#673de6] dark:border-[#29304D]"
                    >
                      <span className="text-xs font-semibold text-[#64748B]">Next</span>
                      <p className="mt-1 text-sm font-bold text-[#24184d] dark:text-[#F8FAFF]">
                        {nextGuide.title}
                      </p>
                    </Link>
                  )}
                </div>
              )}
            </article>

            <aside className="space-y-6 lg:col-span-4">
              {relatedGuides.length > 0 && (
                <div className="rounded-[24px] border border-[#e2e0ef] bg-white p-6 dark:border-[#29304D] dark:bg-[#11152D]">
                  <h2 className="text-sm font-bold uppercase tracking-wider text-[#673de6] dark:text-[#A78BFA]">
                    Related Guides
                  </h2>
                  <ul className="mt-4 space-y-2.5">
                    {relatedGuides.map((rel) => (
                      <li key={rel.id}>
                        <Link
                          href={`/guides/${rel.slug}` as Route}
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
