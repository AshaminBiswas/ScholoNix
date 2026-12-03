"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Search,
  BookOpen,
  ArrowRight,
  ArrowLeft,
  Clock,
  Play,
  Rocket,
  Settings,
  Users,
  GraduationCap,
  Calendar,
  CreditCard,
  BarChart3,
  Sparkles,
} from "lucide-react";
import {
  DETAILED_HELP_ARTICLES,
  HELP_TOPICS,
  VIDEO_TUTORIALS,
  type HelpTopic,
} from "@/modules/marketing/data/help-data";
import {
  SchoolWorkspaceShell,
  buildSchoolRoute,
  type SchoolShellSchool,
  type SchoolShellUser,
} from "./school-workspace-shell";

interface SchoolHelpViewProps {
  school: SchoolShellSchool;
  user: SchoolShellUser;
}

function TopicIcon({ type }: { type: HelpTopic["iconType"] }) {
  switch (type) {
    case "rocket":
      return <Rocket className="h-5 w-5" />;
    case "settings":
      return <Settings className="h-5 w-5" />;
    case "users":
      return <Users className="h-5 w-5" />;
    case "academics":
      return <GraduationCap className="h-5 w-5" />;
    case "attendance":
      return <Calendar className="h-5 w-5" />;
    case "fees":
      return <CreditCard className="h-5 w-5" />;
    case "reports":
      return <BarChart3 className="h-5 w-5" />;
    default:
      return <Sparkles className="h-5 w-5" />;
  }
}

export function SchoolHelpView({ school, user }: SchoolHelpViewProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");

  const dashboardHref = buildSchoolRoute(school.slug);

  const filteredTopics = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return HELP_TOPICS.filter((topic) => {
      const categoryOk = selectedCategory === "all" || topic.id === selectedCategory;
      if (!categoryOk) return false;
      if (!q) return true;
      return (
        topic.title.toLowerCase().includes(q) ||
        topic.description.toLowerCase().includes(q) ||
        topic.articles.some((a) => a.toLowerCase().includes(q))
      );
    });
  }, [searchQuery, selectedCategory]);

  const filteredArticles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return DETAILED_HELP_ARTICLES.filter((article) => {
      const categoryOk =
        selectedCategory === "all" || article.categoryId === selectedCategory;
      if (!categoryOk) return false;
      if (!q) return true;
      return (
        article.title.toLowerCase().includes(q) ||
        article.subtitle.toLowerCase().includes(q) ||
        article.category.toLowerCase().includes(q)
      );
    });
  }, [searchQuery, selectedCategory]);

  return (
    <SchoolWorkspaceShell school={school} user={user} activeNav="help">
      {/* Breadcrumb & Header Banner */}
      <div className="relative overflow-hidden rounded-[22px] border border-[#E4D8FD]/90 bg-gradient-to-br from-white/95 via-[#F6F2FF]/90 to-[#EDF4FE]/88 backdrop-blur-md p-5 sm:p-7 shadow-[0_12px_32px_rgba(122, 56, 229,0.09)] dark:border-[#3A3570]/90 dark:from-[#0F172A]/95 dark:via-[#1B1940]/90 dark:to-[#131F40]/88 dark:shadow-[0_12px_32px_rgba(2, 6, 23,0.45)]">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#7A38E5] via-[#7A38E5] to-[#1FA2FF]" />
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <Link
            href={dashboardHref}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#7A38E5] hover:underline dark:text-[#29D8F5]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to {school.name} Dashboard</span>
          </Link>
          <span className="rounded-full bg-[#F6F2FF] px-3 py-1 text-[11px] font-bold text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
            Authenticated School Help Center
          </span>
        </div>

        <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
          Help Center for {school.name}
        </h1>
        <p className="mt-1.5 text-xs sm:text-sm text-[#475569] max-w-2xl dark:text-[#94A3B8]">
          Step-by-step setup guides, workflows, and troubleshooting documentation right inside your school workspace.
        </p>

        {/* Search Input */}
        <div className="mt-5 relative max-w-xl">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#64748B] dark:text-[#94A3B8]" />
          <input
            id="school-help-search-input"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search guides on setup, admissions, attendance, fees..."
            className="w-full rounded-[14px] border border-[#CBD5E1] bg-[#F6F2FF] pl-10 pr-4 py-2.5 text-xs sm:text-sm font-medium text-[#0F172A] placeholder-[#9094B0] focus:border-[#7A38E5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#F6F2FF] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC] dark:placeholder-[#64748B] dark:focus:border-[#1FA2FF] dark:focus:bg-[#0F172A] dark:focus:ring-[#1FA2FF]/30"
          />
        </div>

        {/* Category Filter Pills */}
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSelectedCategory("all")}
            className={`rounded-full px-3 py-1 text-xs font-bold transition cursor-pointer ${
              selectedCategory === "all"
                ? "bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] text-white shadow-[0_6px_16px_rgba(122, 56, 229,0.26)]"
                : "border border-[#E2E8F0]/90 bg-white/85 backdrop-blur-sm text-[#475569] hover:border-[#7A38E5] dark:border-[#334155] dark:bg-[#0B1222]/85 dark:text-[#E2E8F0] dark:hover:border-[#1FA2FF]"
            }`}
          >
            All Topics
          </button>
          {HELP_TOPICS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSelectedCategory(t.id)}
              className={`rounded-full px-3 py-1 text-xs font-bold transition cursor-pointer ${
                selectedCategory === t.id
                  ? "bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] text-white shadow-[0_6px_16px_rgba(122, 56, 229,0.26)]"
                  : "border border-[#E2E8F0]/90 bg-white/85 backdrop-blur-sm text-[#475569] hover:border-[#7A38E5] dark:border-[#334155] dark:bg-[#0B1222]/85 dark:text-[#E2E8F0] dark:hover:border-[#1FA2FF]"
              }`}
            >
              {t.title}
            </button>
          ))}
        </div>
      </div>

      {/* Step-by-Step Articles */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base sm:text-lg font-extrabold text-[#0F172A] flex items-center gap-2 dark:text-[#F8FAFC]">
            <BookOpen className="h-4 w-4 text-[#7A38E5] dark:text-[#29D8F5]" />
            <span>Step-by-Step Guides</span>
          </h2>
          <span className="text-xs font-semibold text-[#64748B] dark:text-[#94A3B8]">
            {filteredArticles.length} guide{filteredArticles.length === 1 ? "" : "s"}
          </span>
        </div>

        {filteredArticles.length === 0 ? (
          <div className="rounded-[18px] border border-[#E2E8F0]/90 bg-gradient-to-br from-white/95 via-[#F7F9FC]/95 to-[#EFFAFF]/75 backdrop-blur-md p-8 text-center text-xs text-[#64748B] dark:border-[#334155]/90 dark:from-[#0F172A]/95 dark:via-[#0F172A]/90 dark:to-[#0F172A]/85 dark:text-[#94A3B8]">
            No help guides matched &ldquo;{searchQuery}&rdquo;. Try another keyword or choose All Topics.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredArticles.map((article) => (
              <Link
                key={article.id}
                href={buildSchoolRoute(school.slug, `help/${article.slug}`)}
                className="group relative overflow-hidden rounded-[18px] border border-[#E2E8F0]/90 bg-gradient-to-br from-white/95 via-[#F7F9FC]/95 to-[#EFFAFF]/75 backdrop-blur-md p-5 shadow-[0_8px_22px_rgba(15, 23, 42,0.06)] transition hover:-translate-y-0.5 hover:border-[#1FA2FF] hover:shadow-[0_14px_32px_rgba(122, 56, 229,0.14)] flex flex-col justify-between dark:border-[#334155]/90 dark:from-[#0F172A]/95 dark:via-[#0F172A]/90 dark:to-[#0F172A]/85 dark:hover:border-[#1FA2FF]"
              >
                <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#7A38E5] to-[#1FA2FF] opacity-0 transition-opacity group-hover:opacity-100" />
                <div>
                  <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                    <span className="rounded-full bg-[#F6F2FF] px-2.5 py-0.5 text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
                      {article.category}
                    </span>
                    <span className="flex items-center gap-1 text-[#64748B] dark:text-[#94A3B8]">
                      <Clock className="h-3 w-3" />
                      {article.readTime}
                    </span>
                  </div>
                  <h3 className="mt-3 text-sm font-extrabold text-[#0F172A] group-hover:text-[#7A38E5] transition dark:text-[#F8FAFC] dark:group-hover:text-[#29D8F5]">
                    {article.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#475569] line-clamp-2 dark:text-[#94A3B8]">
                    {article.subtitle}
                  </p>
                </div>

                <div className="mt-4 pt-3 border-t border-[#F0F2FA] flex items-center justify-between text-xs font-bold text-[#7A38E5] dark:border-[#1E293B] dark:text-[#29D8F5]">
                  <span>Read Guide</span>
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Topics Directory & Quick Video Previews */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-8 space-y-3">
          <h2 className="text-base sm:text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">Browse by Module</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {filteredTopics.map((topic) => (
              <div
                key={topic.id}
                className="group relative overflow-hidden rounded-[18px] border border-[#E2E8F0]/90 bg-gradient-to-br from-white/95 via-[#F7F9FC]/95 to-[#EFFAFF]/75 backdrop-blur-md p-4 shadow-[0_8px_22px_rgba(15, 23, 42,0.06)] transition hover:border-[#1FA2FF] dark:border-[#334155]/90 dark:from-[#0F172A]/95 dark:via-[#0F172A]/90 dark:to-[#0F172A]/85"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-[#F6F2FF] text-[#7A38E5] ring-1 ring-[#D4C5FA] dark:bg-[#1D1538] dark:text-[#D8C8FE] dark:ring-[#43347A]">
                    <TopicIcon type={topic.iconType} />
                  </div>
                  <div>
                    <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{topic.title}</h3>
                    <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">{topic.articleCount} resources</p>
                  </div>
                </div>
                <p className="mt-2.5 text-xs text-[#475569] dark:text-[#94A3B8]">{topic.description}</p>
                <ul className="mt-3 space-y-1.5 border-t border-[#F0F2FA] pt-2.5 text-xs text-[#1E293B] dark:border-[#1E293B] dark:text-[#E2E8F0]">
                  {topic.articles.map((title) => {
                    const matched = DETAILED_HELP_ARTICLES.find(
                      (a) => a.title.toLowerCase() === title.toLowerCase(),
                    );
                    return (
                      <li key={title}>
                        {matched ? (
                          <Link
                            href={buildSchoolRoute(school.slug, `help/${matched.slug}`)}
                            className="font-semibold text-[#7A38E5] hover:underline flex items-center gap-1.5 dark:text-[#29D8F5]"
                          >
                            <ArrowRight className="h-3 w-3 shrink-0" />
                            <span>{title}</span>
                          </Link>
                        ) : (
                          <span className="text-[#475569] flex items-center gap-1.5 dark:text-[#94A3B8]">
                            <span className="h-1.5 w-1.5 rounded-full bg-[#CBD5E1] shrink-0 dark:bg-[#4C5582]" />
                            <span>{title}</span>
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </section>

        <section className="lg:col-span-4 space-y-3">
          <h2 className="text-base sm:text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">Quick Walkthroughs</h2>
          <div className="rounded-[18px] border border-[#E2E8F0]/90 bg-gradient-to-br from-white/95 via-[#F7F9FC]/95 to-[#EFFAFF]/75 backdrop-blur-md p-4 shadow-[0_8px_22px_rgba(15, 23, 42,0.06)] space-y-3 dark:border-[#334155]/90 dark:from-[#0F172A]/95 dark:via-[#0F172A]/90 dark:to-[#0F172A]/85">
            {VIDEO_TUTORIALS.map((vid) => (
              <div
                key={vid.id}
                className="flex items-start gap-3 rounded-[12px] border border-[#DDD5FA]/90 bg-gradient-to-r from-[#F6F2FF]/95 to-[#F1F6FF]/95 p-3 dark:border-[#2C285A] dark:from-[#151836]/95 dark:to-[#131D3D]/95"
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] text-white shadow-[0_4px_12px_rgba(122, 56, 229,0.28)]">
                  <Play className="h-3.5 w-3.5 ml-0.5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#0F172A] leading-snug dark:text-[#F8FAFC]">{vid.title}</p>
                  <p className="mt-0.5 text-[10px] text-[#64748B] dark:text-[#94A3B8]">{vid.duration}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </SchoolWorkspaceShell>
  );
}
