"use client";

import React, { useEffect, useMemo, useState } from "react";
import type { WebsiteSectionKey } from "@/config/website-themes";

interface ChapterMeta {
  id: string;
  label: string;
}

const SECTION_CHAPTER_MAP: Partial<Record<WebsiteSectionKey, ChapterMeta>> = {
  why: { id: "why-scholonix", label: "Why ScholoNix" },
  security: { id: "security", label: "Security" },
  studio: { id: "automation-studio", label: "Studio" },
  carousel: { id: "features-carousel", label: "Features" },
  campus: { id: "connected-campus", label: "Connected Campus" },
  pricing: { id: "pricing", label: "Pricing" },
};

interface StoryChapterRailProps {
  sectionOrder: readonly WebsiteSectionKey[];
}

/**
 * Minimalist desktop-only (xl+) chapter navigation rail tracking the homepage story
 * dynamically across all 12 switchable theme section orders.
 * Uses IntersectionObserver (zero scroll-event thrashing) and full Light/Dark parity.
 */
export function StoryChapterRail({ sectionOrder }: StoryChapterRailProps) {
  const chapters = useMemo<ChapterMeta[]>(() => {
    const list: ChapterMeta[] = [{ id: "hero-top", label: "Overview" }];
    for (const key of sectionOrder) {
      const meta = SECTION_CHAPTER_MAP[key];
      if (meta) list.push(meta);
    }
    return list;
  }, [sectionOrder]);

  const [activeId, setActiveId] = useState<string>("hero-top");

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;

    const elements = chapters
      .map((c) => document.getElementById(c.id))
      .filter((el): el is HTMLElement => Boolean(el));

    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        const top = visible[0]?.target;
        if (top?.id) {
          setActiveId(top.id);
        }
      },
      { rootMargin: "-32% 0px -46% 0px", threshold: [0.05, 0.25, 0.5] },
    );

    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [chapters]);

  const handleJump = (id: string) => {
    const reduced =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (id === "hero-top") {
      window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
      return;
    }

    const target = document.getElementById(id);
    if (!target) return;
    target.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
  };

  return (
    <nav
      aria-label="Page story chapters"
      data-testid="story-chapter-rail"
      className="fixed right-4 top-1/2 z-40 hidden -translate-y-1/2 flex-col items-end gap-2.5 xl:flex"
    >
      {chapters.map((chapter) => {
        const isActive = activeId === chapter.id;
        return (
          <button
            key={chapter.id}
            type="button"
            onClick={() => handleJump(chapter.id)}
            aria-label={`Jump to ${chapter.label}`}
            aria-current={isActive ? "true" : undefined}
            className="group flex items-center gap-2 rounded-full py-0.5 pl-2 pr-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#673de6] dark:focus-visible:ring-[#A78BFA]"
          >
            <span className="pointer-events-none translate-x-1 rounded-full border border-[#E4E1F3] bg-white/95 px-2.5 py-0.5 text-[11px] font-semibold text-[#2f1c6a] opacity-0 shadow-sm transition-all duration-200 group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100 dark:border-[#29304D] dark:bg-[#11152D]/95 dark:text-[#F8FAFF]">
              {chapter.label}
            </span>
            <span
              aria-hidden="true"
              className={`block rounded-full transition-all duration-300 ${
                isActive
                  ? "h-5 w-2 bg-[var(--snx-primary,#673de6)] shadow-[0_0_12px_rgba(103,61,230,0.45)]"
                  : "h-2 w-2 bg-[#94A3B8]/55 hover:bg-[var(--snx-primary,#673de6)]/80 dark:bg-[#CBD5E1]/40 dark:hover:bg-[#A78BFA]"
              }`}
            />
          </button>
        );
      })}
    </nav>
  );
}
