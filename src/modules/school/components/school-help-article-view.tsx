"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Info,
  BookOpen,
} from "lucide-react";
import type { DetailedHelpArticle } from "@/modules/marketing/data/help-data";
import {
  SchoolWorkspaceShell,
  buildSchoolRoute,
  type SchoolShellSchool,
  type SchoolShellUser,
} from "./school-workspace-shell";

interface SchoolHelpArticleViewProps {
  school: SchoolShellSchool;
  user: SchoolShellUser;
  article: DetailedHelpArticle;
  relatedArticles: DetailedHelpArticle[];
  prevArticle: DetailedHelpArticle | null;
  nextArticle: DetailedHelpArticle | null;
}

export function SchoolHelpArticleView({
  school,
  user,
  article,
  relatedArticles,
  prevArticle,
  nextArticle,
}: SchoolHelpArticleViewProps) {
  const helpHomeHref = buildSchoolRoute(school.slug, "help");
  const dashboardHref = buildSchoolRoute(school.slug);

  const rewriteHelpHref = (rawHref: string) => {
    const slug = rawHref.replace(/^\/?help\/?/, "").trim();
    return slug ? buildSchoolRoute(school.slug, `help/${slug}`) : helpHomeHref;
  };

  return (
    <SchoolWorkspaceShell school={school} user={user} activeNav="help">
      {/* Breadcrumbs */}
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#76799C] dark:text-[#9DA6CC]">
        <Link href={dashboardHref} className="hover:text-[#663CF6] dark:hover:text-[#A78BFA]">
          {school.name}
        </Link>
        <span>/</span>
        <Link href={helpHomeHref} className="hover:text-[#663CF6] dark:hover:text-[#A78BFA]">
          Help Center
        </Link>
        <span>/</span>
        <span className="text-[#08093B] font-bold dark:text-[#F3F5FF]">{article.title}</span>
      </nav>

      {/* Main Article Card */}
      <article className="relative overflow-hidden rounded-[22px] border border-[#D6DBF0]/90 bg-gradient-to-br from-white/95 via-[#FAF8FF]/90 to-[#F1F5FF]/88 backdrop-blur-md p-5 sm:p-8 shadow-[0_12px_32px_rgba(24,18,77,0.07)] space-y-6 dark:border-[#2C3159]/90 dark:from-[#141731]/95 dark:via-[#171A38]/90 dark:to-[#121734]/88 dark:shadow-[0_12px_32px_rgba(3,5,18,0.45)]">
        <div className="border-b border-[#F0F2FA] pb-5 dark:border-[#232746]">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold mb-3">
            <span className="rounded-full bg-[#EDE7FF] px-3 py-1 text-[#663CF6] dark:bg-[#251D4A] dark:text-[#CBB8FF]">
              {article.category}
            </span>
            <span className="inline-flex items-center gap-1 text-[#76799C] dark:text-[#9DA6CC]">
              <Clock className="h-3.5 w-3.5" />
              {article.readTime}
            </span>
            <span className="text-[#76799C] dark:text-[#9DA6CC]">Updated {article.lastUpdated}</span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-[#08093B] dark:text-[#F3F5FF]">
            {article.title}
          </h1>
          <p className="mt-2 text-xs sm:text-sm leading-relaxed text-[#4D5072] dark:text-[#9DA6CC]">
            {article.subtitle}
          </p>
        </div>

        {/* Overview & Prerequisites */}
        <div className="space-y-4">
          <div>
            <h2 className="text-sm font-extrabold text-[#08093B] mb-1.5 flex items-center gap-2 dark:text-[#F3F5FF]">
              <BookOpen className="h-4 w-4 text-[#663CF6] dark:text-[#A78BFA]" />
              <span>Overview</span>
            </h2>
            <p className="text-xs sm:text-sm leading-relaxed text-[#4D5072] dark:text-[#9DA6CC]">
              {article.overviewText}
            </p>
          </div>

          <div className="rounded-[14px] border border-[#DCEAF8] bg-[#F4F8FD] p-4 flex items-start gap-2.5 dark:border-[#1E3A5F] dark:bg-[#102238]">
            <Info className="h-4 w-4 shrink-0 text-[#2563EB] mt-0.5 dark:text-[#60A5FA]" />
            <div>
              <p className="text-xs font-bold text-[#08093B] dark:text-[#F3F5FF]">Before You Start</p>
              <p className="mt-0.5 text-xs text-[#4D5072] dark:text-[#B4C6E7]">{article.beforeYouStart}</p>
            </div>
          </div>
        </div>

        {/* Steps */}
        <div className="space-y-3">
          <h2 className="text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">Step-by-Step Instructions</h2>
          <ol className="space-y-3">
            {article.setupSteps.map((step) => (
              <li
                key={step.number}
                className="flex items-start gap-3 rounded-[14px] border border-[#DDD5FA]/90 bg-gradient-to-r from-[#FAF8FF]/95 to-[#F1F6FF]/95 p-4 dark:border-[#2C285A] dark:from-[#151836]/95 dark:to-[#131D3D]/95"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#7C3AED] via-[#663CF6] to-[#4F27E8] text-xs font-bold text-white shadow-[0_4px_12px_rgba(102,60,246,0.28)]">
                  {step.number}
                </span>
                <div>
                  <h3 className="text-xs sm:text-sm font-bold text-[#08093B] dark:text-[#F3F5FF]">{step.title}</h3>
                  <p className="mt-0.5 text-xs text-[#4D5072] leading-relaxed dark:text-[#9DA6CC]">
                    {step.description}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </div>

        {/* Completion Note */}
        <div className="rounded-[14px] border border-emerald-200 bg-emerald-50 p-4 flex items-start gap-2.5 dark:border-emerald-800 dark:bg-emerald-950/40">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 mt-0.5 dark:text-emerald-400" />
          <p className="text-xs font-semibold text-emerald-900 dark:text-emerald-300">{article.allSetMessage}</p>
        </div>

        {/* What's Next (In-portal links) */}
        {article.whatsNext.length > 0 && (
          <div className="space-y-2.5 pt-2">
            <h2 className="text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">Next Recommended Guides</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {article.whatsNext.map((item) => (
                <Link
                  key={item.title}
                  href={rewriteHelpHref(item.href)}
                  className="rounded-[14px] border border-[#D6DBF0]/90 bg-white/85 backdrop-blur-sm p-3.5 hover:border-[#7C3AED] hover:shadow-[0_6px_18px_rgba(102,60,246,0.12)] transition flex items-center justify-between gap-2 dark:border-[#2C3159] dark:bg-[#10142C]/85 dark:hover:border-[#8B5CF6]"
                >
                  <div>
                    <p className="text-xs font-bold text-[#08093B] dark:text-[#F3F5FF]">{item.title}</p>
                    <p className="text-[11px] text-[#76799C] dark:text-[#9DA6CC]">{item.description}</p>
                  </div>
                  <ArrowRight className="h-4 w-4 text-[#663CF6] shrink-0 dark:text-[#A78BFA]" />
                </Link>
              ))}
            </div>
          </div>
        )}

        {/* Prev / Next Navigation */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#DFE3F5] pt-5 dark:border-[#232746]">
          {prevArticle ? (
            <Link
              href={buildSchoolRoute(school.slug, `help/${prevArticle.slug}`)}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#663CF6] hover:underline dark:text-[#A78BFA]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{prevArticle.title}</span>
            </Link>
          ) : (
            <Link
              href={helpHomeHref}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#663CF6] hover:underline dark:text-[#A78BFA]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>All Help Guides</span>
            </Link>
          )}

          {nextArticle && (
            <Link
              href={buildSchoolRoute(school.slug, `help/${nextArticle.slug}`)}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#663CF6] hover:underline dark:text-[#A78BFA]"
            >
              <span>{nextArticle.title}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>
      </article>

      {/* Related Guides */}
      {relatedArticles.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">Related School Guides</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {relatedArticles.map((rel) => (
              <Link
                key={rel.id}
                href={buildSchoolRoute(school.slug, `help/${rel.slug}`)}
                className="rounded-[16px] border border-[#D6DBF0]/90 bg-gradient-to-br from-white/95 via-[#FAF8FF]/90 to-[#F1F5FF]/85 backdrop-blur-md p-4 hover:border-[#7C3AED] hover:shadow-[0_8px_22px_rgba(102,60,246,0.12)] transition dark:border-[#2C3159]/90 dark:from-[#141731]/95 dark:via-[#171A38]/90 dark:to-[#121734]/85 dark:hover:border-[#8B5CF6]"
              >
                <span className="text-[10px] font-bold text-[#663CF6] dark:text-[#A78BFA]">{rel.category}</span>
                <p className="mt-1 text-xs font-bold text-[#08093B] dark:text-[#F3F5FF]">{rel.title}</p>
              </Link>
            ))}
          </div>
        </section>
      )}
    </SchoolWorkspaceShell>
  );
}
