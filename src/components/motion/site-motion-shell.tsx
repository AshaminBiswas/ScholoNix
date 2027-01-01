"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { ArrowUp } from "lucide-react";

const SKIP_REVEAL_PATHS = ["/admin", "/dashboard"];
const SCROLL_TOP_THRESHOLD_PX = 420;
const AUTO_REVEAL_EXCLUDE = [
  "#features-carousel",
  ".snx-reveal",
  ".no-reveal",
  "dialog",
  "[role='dialog']",
  "[data-no-reveal]",
].join(",");

function shouldSkipAutoReveal(pathname: string): boolean {
  if (!pathname) return false;
  if (SKIP_REVEAL_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    return true;
  }
  const segments = pathname.split("/").filter(Boolean);
  if (
    segments.length >= 2 &&
    !["features", "blog", "faqs", "guides", "help", "api-docs"].includes(
      segments[0] ?? "",
    )
  ) {
    return true;
  }
  return false;
}

function isReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/**
 * Global lightweight zero-dependency motion shell mounted once in RootLayout:
 * - Native off-main-thread compositor scrolling (NO JS wheel hijack = zero stutter!)
 * - Clean native OS cursor for maximum clarity and enterprise SaaS polish
 * - Ultra-cheap GPU scaleX top reading progress bar
 * - Floating scroll-to-top button (solid translucent fill, zero fixed backdrop-blur lag)
 * - Cached hero orb parallax (updates only 2 nodes while scrollY < 920; zero :root recalc)
 * - Delegated smooth hash-anchor scrolling with sticky header clearance
 * - Progressive site-wide scroll-reveal observer across public pages
 */
export function SiteMotionShell() {
  const pathname = usePathname() ?? "/";
  const progressRef = useRef<HTMLDivElement | null>(null);
  const [showTop, setShowTop] = useState(false);

  // 1. Cheap compositor-friendly scroll progress bar + scroll-to-top + cached orb parallax
  useEffect(() => {
    const bar = progressRef.current;
    if (!bar) return;

    const reduced = isReducedMotion();
    const supportsNativeScrollTimeline =
      typeof CSS !== "undefined" &&
      typeof CSS.supports === "function" &&
      CSS.supports("(animation-timeline: view()) and (animation-range: entry)");

    let orbs: HTMLElement[] = Array.from(
      document.querySelectorAll<HTMLElement>(".snx-parallax-orb"),
    );
    let heroCopyNodes: HTMLElement[] = supportsNativeScrollTimeline
      ? []
      : Array.from(document.querySelectorAll<HTMLElement>(".snx-scroll-hero-copy"));
    let heroStageNodes: HTMLElement[] = supportsNativeScrollTimeline
      ? []
      : Array.from(document.querySelectorAll<HTMLElement>(".snx-scroll-hero-stage"));
    let rafId = 0;
    let lastShowTop = false;
    let lastParallaxY = -1;

    const refreshOrbsTimer = window.setTimeout(() => {
      orbs = Array.from(document.querySelectorAll<HTMLElement>(".snx-parallax-orb"));
      if (!supportsNativeScrollTimeline) {
        heroCopyNodes = Array.from(
          document.querySelectorAll<HTMLElement>(".snx-scroll-hero-copy"),
        );
        heroStageNodes = Array.from(
          document.querySelectorAll<HTMLElement>(".snx-scroll-hero-stage"),
        );
      }
    }, 80);

    const update = () => {
      rafId = 0;
      const scrollTop = window.scrollY || document.documentElement.scrollTop || 0;
      const maxScroll = Math.max(
        1,
        document.documentElement.scrollHeight - window.innerHeight,
      );
      const ratio = maxScroll > 1 ? Math.min(1, Math.max(0, scrollTop / maxScroll)) : 0;
      bar.style.transform = reduced ? "scaleX(0)" : `scaleX(${ratio})`;

      const nextShowTop = scrollTop > SCROLL_TOP_THRESHOLD_PX;
      if (nextShowTop !== lastShowTop) {
        lastShowTop = nextShowTop;
        setShowTop(nextShowTop);
      }

      if (!reduced && scrollTop < 960) {
        const y = Math.round(scrollTop * 0.14);
        if (y !== lastParallaxY) {
          lastParallaxY = y;
          for (const orb of orbs) {
            orb.style.transform = `translate3d(0, ${y}px, 0)`;
          }
          // Fallback hero depth parallax ONLY when browser lacks native CSS Scroll-Driven Animations
          if (!supportsNativeScrollTimeline) {
            const p = Math.min(1, Math.max(0, scrollTop / 680));
            const copyY = Math.round(-44 * p);
            const copyOpacity = (1 - p * 0.68).toFixed(3);
            for (const node of heroCopyNodes) {
              node.style.transform = `translate3d(0, ${copyY}px, 0)`;
              node.style.opacity = copyOpacity;
            }
            const stageY = Math.round(-22 * p);
            const stageScale = (1 + p * 0.04).toFixed(4);
            for (const node of heroStageNodes) {
              node.style.transform = `translate3d(0, ${stageY}px, 0) scale(${stageScale})`;
            }
          }
        }
      }
    };

    const schedule = () => {
      if (!rafId) rafId = window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });
    return () => {
      window.clearTimeout(refreshOrbsTimer);
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [pathname]);

  // 2. Delegated smooth anchor scrolling respecting sticky header & reduced motion
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }
      const target = event.target as HTMLElement | null;
      const anchor = target?.closest?.('a[href^="#"]') as HTMLAnchorElement | null;
      if (!anchor) return;
      const href = anchor.getAttribute("href");
      if (!href || href === "#") return;
      const id = href.slice(1);
      const dest = document.getElementById(id);
      if (!dest) return;

      event.preventDefault();
      dest.scrollIntoView({
        behavior: isReducedMotion() ? "auto" : "smooth",
        block: "start",
      });
      if (window.history?.pushState) {
        window.history.pushState(null, "", `#${id}`);
      }
    };

    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  // 3. Subtle rAF-throttled cursor spotlight tracking on [data-spotlight] sections
  useEffect(() => {
    if (
      isReducedMotion() ||
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function" ||
      !window.matchMedia("(hover: hover) and (pointer: fine)").matches
    ) {
      return;
    }

    let rafId = 0;
    let pending: { el: HTMLElement; x: number; y: number } | null = null;

    const flush = () => {
      rafId = 0;
      if (!pending) return;
      pending.el.style.setProperty("--snx-mx", `${pending.x}px`);
      pending.el.style.setProperty("--snx-my", `${pending.y}px`);
      pending = null;
    };

    const onMove = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      const surface = target?.closest?.("[data-spotlight]") as HTMLElement | null;
      if (!surface) return;
      const rect = surface.getBoundingClientRect();
      pending = {
        el: surface,
        x: Math.round(event.clientX - rect.left),
        y: Math.round(event.clientY - rect.top),
      };
      if (!rafId) rafId = window.requestAnimationFrame(flush);
    };

    document.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      document.removeEventListener("pointermove", onMove);
    };
  }, []);

  // 4. Progressive auto-reveal observer on public/marketing pages (never hides hero or LCP)
  useEffect(() => {
    if (
      shouldSkipAutoReveal(pathname) ||
      isReducedMotion() ||
      typeof IntersectionObserver === "undefined"
    ) {
      return;
    }

    const revealedTimers: number[] = [];
    let observer: IntersectionObserver | null = null;
    const initTimer = window.setTimeout(() => {
      const main = document.querySelector("main");
      if (!main) return;

      const sections = Array.from(main.querySelectorAll("section"));
      const candidates: HTMLElement[] = [];

      sections.forEach((sec, index) => {
        if (index === 0) return;
        if (sec.matches(AUTO_REVEAL_EXCLUDE) || sec.closest(AUTO_REVEAL_EXCLUDE)) {
          return;
        }
        if (sec.querySelector(":scope > .snx-reveal")) return;

        const rect = sec.getBoundingClientRect();
        if (rect.top > window.innerHeight * 0.92) {
          sec.classList.add("snx-auto-reveal");
          candidates.push(sec);
        }
      });

      if (candidates.length === 0) return;

      observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) {
              const node = entry.target as HTMLElement;
              node.classList.add("snx-auto-reveal-visible");
              observer?.unobserve(node);
            }
          }
        },
        { threshold: 0.02, rootMargin: "0px 0px -12px 0px" },
      );

      for (const el of candidates) {
        observer.observe(el);
      }

      const safetyTimer = window.setTimeout(() => {
        for (const el of candidates) {
          const rect = el.getBoundingClientRect();
          if (rect.top < window.innerHeight * 1.2) {
            el.classList.add("snx-auto-reveal-visible");
          }
        }
      }, 700);
      revealedTimers.push(safetyTimer);
    }, 24);

    return () => {
      window.clearTimeout(initTimer);
      for (const id of revealedTimers) window.clearTimeout(id);
      observer?.disconnect();
    };
  }, [pathname]);

  const scrollToTop = useCallback(() => {
    window.scrollTo({
      top: 0,
      behavior: isReducedMotion() ? "auto" : "smooth",
    });
  }, []);

  return (
    <>
      {/* Global top reading progress bar (GPU scaleX only) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 z-[60] h-[3px] bg-transparent"
      >
        <div
          ref={progressRef}
          className="snx-progress-bar h-full w-full origin-left bg-gradient-to-r from-[#7C3AED] via-[#3B82F6] to-[#22D3EE]"
          style={{ transform: "scaleX(0)" }}
        />
      </div>

      {/* Global smooth scroll-to-top floating button (zero backdrop-blur for silky scroll FPS) */}
      <button
        type="button"
        onClick={scrollToTop}
        aria-label="Scroll to top"
        data-testid="scroll-to-top"
        tabIndex={showTop ? 0 : -1}
        aria-hidden={!showTop}
        className={`group fixed bottom-5 right-5 z-50 flex h-11 w-11 items-center justify-center rounded-full border border-[#DDD6FE] bg-white/96 text-[#5025d1] shadow-[0_10px_26px_rgba(47,28,106,0.16)] transition-all duration-250 ease-out hover:-translate-y-0.5 hover:border-[#673de6] hover:bg-[#673de6] hover:text-white active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#673de6] focus-visible:ring-offset-2 dark:border-white/20 dark:bg-[#151136]/96 dark:text-[#C4B5FD] dark:shadow-[0_12px_28px_rgba(0,0,0,0.45)] dark:hover:border-[#8B5CF6] dark:hover:bg-[#673de6] dark:hover:text-white dark:focus-visible:ring-offset-[#07091A] motion-reduce:transition-none ${
          showTop
            ? "pointer-events-auto translate-y-0 scale-100 opacity-100"
            : "pointer-events-none translate-y-4 scale-90 opacity-0"
        }`}
      >
        <ArrowUp
          className="h-5 w-5 transition-transform duration-200 group-hover:-translate-y-0.5 motion-reduce:transform-none"
          strokeWidth={2.25}
          aria-hidden="true"
        />
      </button>
    </>
  );
}
