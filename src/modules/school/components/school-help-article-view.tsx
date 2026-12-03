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
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#64748B] dark:text-[#94A3B8]">
        <Link href={dashboardHref} className="hover:text-[#7A38E5] dark:hover:text-[#29D8F5]">
          {school.name}
        </Link>
        <span>/</span>
        <Link href={helpHomeHref} className="hover:text-[#7A38E5] dark:hover:text-[#29D8F5]">
          Help Center
        </Link>
        <span>/</span>
        <span className="text-[#0F172A] font-bold dark:text-[#F8FAFC]">{article.title}</span>
      </nav>

      {/* Main Article Card */}
      <article className="relative overflow-hidden rounded-[22px] border border-[#E2E8F0]/90 bg-gradient-to-br from-white/95 via-[#F6F2FF]/90 to-[#EFFAFF]/88 backdrop-blur-md p-5 sm:p-8 shadow-[0_12px_32px_rgba(15, 23, 42,0.07)] space-y-6 dark:border-[#334155]/90 dark:from-[#0F172A]/95 dark:via-[#0F172A]/90 dark:to-[#0F172A]/88 dark:shadow-[0_12px_32px_rgba(2, 6, 23,0.45)]">
        <div className="border-b border-[#F0F2FA] pb-5 dark:border-[#1E293B]">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold mb-3">
            <span className="rounded-full bg-[#F6F2FF] px-3 py-1 text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
              {article.category}
            </span>
            <span className="inline-flex items-center gap-1 text-[#64748B] dark:text-[#94A3B8]">
              <Clock className="h-3.5 w-3.5" />
              {article.readTime}
            </span>
            <span className="text-[#64748B] dark:text-[#94A3B8]">Updated {article.lastUpdated}</span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
            {article.title}
          </h1>
          <p className="mt-2 text-xs sm:text-sm leading-relaxed text-[#475569] dark:text-[#94A3B8]">
            {article.subtitle}
          </p>
        </div>

        {/* Overview & Prerequisites */}
        <div className="space-y-4">
          <div>
            <h2 className="text-sm font-extrabold text-[#0F172A] mb-1.5 flex items-center gap-2 dark:text-[#F8FAFC]">
              <BookOpen className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
              <span>Overview</span>
            </h2>
            <p className="text-xs sm:text-sm leading-relaxed text-[#475569] dark:text-[#94A3B8]">
              {article.overviewText}
            </p>
          </div>

          <div className="rounded-[14px] border border-[#DCEAF8] bg-[#F4F8FD] p-4 flex items-start gap-2.5 dark:border-[#1E3A5F] dark:bg-[#102238]">
            <Info className="h-4 w-4 shrink-0 text-[#2563EB] mt-0.5 dark:text-[#60A5FA]" />
            <div>
              <p className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">Before You Start</p>
              <p className="mt-0.5 text-xs text-[#475569] dark:text-[#B4C6E7]">{article.beforeYouStart}</p>
            </div>
          </div>
        </div>

        {/* Steps */}
        <div className="space-y-3">
          <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">Step-by-Step Instructions</h2>
          <ol className="space-y-3">
            {article.setupSteps.map((step) => (
              <li
                key={step.number}
                className="flex items-start gap-3 rounded-[14px] border border-[#DDD5FA]/90 bg-gradient-to-r from-[#F6F2FF]/95 to-[#F1F6FF]/95 p-4 dark:border-[#2C285A] dark:from-[#151836]/95 dark:to-[#131D3D]/95"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] text-xs font-bold text-white shadow-[0_4px_12px_rgba(122, 56, 229,0.28)]">
                  {step.number}
                </span>
                <div>
                  <h3 className="text-xs sm:text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">{step.title}</h3>
                  <p className="mt-0.5 text-xs text-[#475569] leading-relaxed dark:text-[#94A3B8]">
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
            <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">Next Recommended Guides</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {article.whatsNext.map((item) => (
                <Link
                  key={item.title}
                  href={rewriteHelpHref(item.href)}
                  className="rounded-[14px] border border-[#E2E8F0]/90 bg-white/85 backdrop-blur-sm p-3.5 hover:border-[#7A38E5] hover:shadow-[0_6px_18px_rgba(122, 56, 229,0.12)] transition flex items-center justify-between gap-2 dark:border-[#334155] dark:bg-[#0B1222]/85 dark:hover:border-[#1FA2FF]"
                >
                  <div>
                    <p className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">{item.title}</p>
                    <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">{item.description}</p>
                  </div>
                  <ArrowRight className="h-4 w-4 text-[#7A38E5] shrink-0 dark:text-[#29D8F5]" />
                </Link>
              ))}
            </div>
          </div>
        )}

        {/* Prev / Next Navigation */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] pt-5 dark:border-[#1E293B]">
          {prevArticle ? (
            <Link
              href={buildSchoolRoute(school.slug, `help/${prevArticle.slug}`)}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#7A38E5] hover:underline dark:text-[#29D8F5]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{prevArticle.title}</span>
            </Link>
          ) : (
            <Link
              href={helpHomeHref}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#7A38E5] hover:underline dark:text-[#29D8F5]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>All Help Guides</span>
            </Link>
          )}

          {nextArticle && (
            <Link
              href={buildSchoolRoute(school.slug, `help/${nextArticle.slug}`)}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#7A38E5] hover:underline dark:text-[#29D8F5]"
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
          <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">Related School Guides</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {relatedArticles.map((rel) => (
              <Link
                key={rel.id}
                href={buildSchoolRoute(school.slug, `help/${rel.slug}`)}
                className="rounded-[16px] border border-[#E2E8F0]/90 bg-gradient-to-br from-white/95 via-[#F7F9FC]/95 to-[#EFFAFF]/75 backdrop-blur-md p-4 hover:border-[#7A38E5] hover:shadow-[0_8px_22px_rgba(122, 56, 229,0.12)] transition dark:border-[#334155]/90 dark:from-[#0F172A]/95 dark:via-[#0F172A]/90 dark:to-[#0F172A]/85 dark:hover:border-[#1FA2FF]"
              >
                <span className="text-[10px] font-bold text-[#7A38E5] dark:text-[#29D8F5]">{rel.category}</span>
                <p className="mt-1 text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">{rel.title}</p>
              </Link>
            ))}
          </div>
        </section>
      )}
    </SchoolWorkspaceShell>
  );
}
