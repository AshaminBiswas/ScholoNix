"use client";

import React, { useState } from "react";
import type { Route } from "next";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Check, Clock, Copy } from "lucide-react";
import type { BlogPostData } from "../data/blog-data";
import { MarketingHeader } from "./marketing-header";
import { MarketingFooter } from "./marketing-footer";
import { MarketingPageHero } from "./marketing-page-hero";
import { ScrollReveal } from "./scroll-reveal";
import { FinalCtaSection } from "./sections/final-cta-section";

interface BlogPostPageProps {
  post: BlogPostData;
  relatedPosts: BlogPostData[];
  prevPost: BlogPostData | null;
  nextPost: BlogPostData | null;
}

export function BlogPostPage({
  post,
  relatedPosts,
  prevPost,
  nextPost,
}: BlogPostPageProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div className="relative min-h-screen overflow-x-clip bg-white text-[#2f1c6a] transition-colors duration-200 dark:bg-[#07091A] dark:text-[#F8FAFF]">
      <MarketingHeader />

      <main id="main-content">
        <MarketingPageHero
          badge={`Blog · ${post.categoryName}`}
          title={post.title}
          description={post.subtitle}
          compact
        >
          <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-[#DDD6FE]">
            <Link
              href="/blog"
              className="snx-tap inline-flex h-10 items-center gap-2 rounded-full border border-white/25 bg-white/10 px-5 text-sm text-white hover:bg-white/18"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>All Articles</span>
            </Link>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              {post.author.readTime}
            </span>
            <span>·</span>
            <span>{post.author.date}</span>
            <button
              type="button"
              onClick={handleCopy}
              className="snx-tap inline-flex h-9 items-center gap-1.5 rounded-full border border-white/20 bg-white/8 px-3.5 text-white hover:bg-white/16"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-[#4ADE80]" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? "Copied" : "Share"}</span>
            </button>
          </div>
        </MarketingPageHero>

        <section className="bg-[#f4f5ff] py-14 dark:bg-[#0B0E23] sm:py-20">
          <div className="mx-auto grid max-w-[1200px] grid-cols-1 gap-8 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
            <article className="space-y-8 rounded-[28px] border border-[#e2e0ef] bg-white p-6 shadow-sm dark:border-[#29304D] dark:bg-[#11152D] sm:p-10 lg:col-span-8">
              <p className="text-base leading-[1.8] text-[#334155] dark:text-[#CBD5E1] sm:text-lg">
                {post.content.intro}
              </p>

              <div className="border-t border-[#EEF0F7] pt-7 dark:border-[#222845]">
                <h2 className="text-2xl font-bold text-[#24184d] dark:text-[#F8FAFF]">
                  {post.content.section1.heading}
                </h2>
                <p className="mt-3 text-[15.5px] leading-[1.8] text-[#475569] dark:text-[#CBD5E1]">
                  {post.content.section1.text}
                </p>
              </div>

              {post.content.section2.steps.length > 0 && (
                <div className="border-t border-[#EEF0F7] pt-7 dark:border-[#222845]">
                  <h2 className="text-2xl font-bold text-[#24184d] dark:text-[#F8FAFF]">
                    {post.content.section2.heading}
                  </h2>
                  <ol className="mt-5 space-y-3">
                    {post.content.section2.steps.map((step) => (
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
              )}

              <div className="rounded-[20px] border border-[#DDD6FE] bg-[#F5F2FF] p-6 dark:border-[#3D3170] dark:bg-[#1D183D]">
                <h2 className="text-lg font-bold text-[#2f1c6a] dark:text-[#F8FAFF]">
                  {post.content.conclusion.heading}
                </h2>
                <p className="mt-2 text-sm leading-[1.75] text-[#475569] dark:text-[#CBD5E1]">
                  {post.content.conclusion.text}
                </p>
              </div>

              {post.tags.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {post.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full bg-[#EFEAFE] px-3 py-1 text-xs font-semibold text-[#653EE6] dark:bg-[#1D183D] dark:text-[#C4B5FD]"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              )}

              {(prevPost || nextPost) && (
                <div className="grid grid-cols-1 gap-3 border-t border-[#EEF0F7] pt-6 dark:border-[#222845] sm:grid-cols-2">
                  {prevPost ? (
                    <Link
                      href={`/blog/${prevPost.slug}` as Route}
                      className="rounded-[14px] border border-[#e2e0ef] p-4 hover:border-[#673de6] dark:border-[#29304D]"
                    >
                      <span className="text-xs font-semibold text-[#64748B]">Previous</span>
                      <p className="mt-1 text-sm font-bold text-[#24184d] dark:text-[#F8FAFF]">
                        {prevPost.title}
                      </p>
                    </Link>
                  ) : (
                    <div />
                  )}
                  {nextPost && (
                    <Link
                      href={`/blog/${nextPost.slug}` as Route}
                      className="rounded-[14px] border border-[#e2e0ef] p-4 text-right hover:border-[#673de6] dark:border-[#29304D]"
                    >
                      <span className="text-xs font-semibold text-[#64748B]">Next</span>
                      <p className="mt-1 text-sm font-bold text-[#24184d] dark:text-[#F8FAFF]">
                        {nextPost.title}
                      </p>
                    </Link>
                  )}
                </div>
              )}
            </article>

            <aside className="space-y-6 lg:col-span-4">
              <div className="rounded-[24px] border border-[#e2e0ef] bg-white p-6 dark:border-[#29304D] dark:bg-[#11152D]">
                <div className="flex items-center gap-3">
                  <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#673de6] text-sm font-bold text-white">
                    {post.author.initials}
                  </span>
                  <div>
                    <p className="text-sm font-bold text-[#24184d] dark:text-[#F8FAFF]">
                      {post.author.name}
                    </p>
                    <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                      {post.author.role}
                    </p>
                  </div>
                </div>
              </div>

              {relatedPosts.length > 0 && (
                <div className="rounded-[24px] border border-[#e2e0ef] bg-white p-6 dark:border-[#29304D] dark:bg-[#11152D]">
                  <h2 className="text-sm font-bold uppercase tracking-wider text-[#673de6] dark:text-[#A78BFA]">
                    More to Read
                  </h2>
                  <ul className="mt-4 space-y-2.5">
                    {relatedPosts.map((rel) => (
                      <li key={rel.id}>
                        <Link
                          href={`/blog/${rel.slug}` as Route}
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
