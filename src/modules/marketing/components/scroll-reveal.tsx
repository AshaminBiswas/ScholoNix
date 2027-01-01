"use client";

import React, { useEffect, useRef, useState } from "react";

interface ScrollRevealProps {
  children: React.ReactNode;
  className?: string;
  delayMs?: number;
  durationMs?: number;
  direction?: "up" | "left" | "right" | "scale" | "depth" | "clip";
}

export function ScrollReveal({
  children,
  className = "",
  delayMs = 0,
  durationMs,
  direction = "up",
}: ScrollRevealProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    if (prefersReduced || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }

    let revealed = false;
    const reveal = () => {
      if (revealed) return;
      revealed = true;
      setVisible(true);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            reveal();
            observer.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.03, rootMargin: "0px 0px -6% 0px" },
    );

    observer.observe(el);

    const checkInViewport = () => {
      if (revealed) return;
      const rect = el.getBoundingClientRect();
      if (rect.top < window.innerHeight * 0.98 && rect.bottom > 0) {
        reveal();
        observer.unobserve(el);
      }
    };

    // Fast-scroll / initial above-fold safety net so no chapter ever sticks at opacity:0
    const safety = window.setTimeout(() => {
      if (revealed) return;
      const rect = el.getBoundingClientRect();
      if (rect.top < window.innerHeight * 1.12 && rect.bottom > -40) {
        reveal();
      }
    }, 550);

    window.addEventListener("scroll", checkInViewport, { passive: true });
    return () => {
      window.clearTimeout(safety);
      window.removeEventListener("scroll", checkInViewport);
      observer.disconnect();
    };
  }, []);

  const dirClass =
    direction === "left"
      ? "snx-reveal-left"
      : direction === "right"
        ? "snx-reveal-right"
        : direction === "scale"
          ? "snx-reveal-scale"
          : direction === "depth"
            ? "snx-reveal-depth"
            : direction === "clip"
              ? "snx-reveal-clip"
              : "snx-reveal-up";

  const style: React.CSSProperties | undefined =
    delayMs > 0 || durationMs
      ? {
          ...(delayMs > 0 ? { transitionDelay: `${delayMs}ms` } : {}),
          ...(durationMs
            ? ({ "--snx-reveal-dur": `${durationMs}ms` } as React.CSSProperties)
            : {}),
        }
      : undefined;

  return (
    <div
      ref={ref}
      className={`snx-reveal ${dirClass} ${visible ? "snx-reveal-visible" : ""} ${className}`}
      style={style}
    >
      {children}
    </div>
  );
}

export function LandingScrollProgress() {
  const barRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const bar = barRef.current;
    if (!bar) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) {
      bar.style.transform = "scaleX(0)";
      return;
    }

    let rafId = 0;
    const update = () => {
      rafId = 0;
      const scrollTop = window.scrollY || document.documentElement.scrollTop || 0;
      const maxScroll = Math.max(
        1,
        document.documentElement.scrollHeight - window.innerHeight,
      );
      const ratio = Math.min(1, Math.max(0, scrollTop / maxScroll));
      bar.style.transform = `scaleX(${ratio})`;
    };

    const onScroll = () => {
      if (!rafId) rafId = window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-50 h-[3px] bg-transparent"
    >
      <div
        ref={barRef}
        className="h-full w-full origin-left bg-gradient-to-r from-[#7C3AED] via-[#3B82F6] to-[#22D3EE] will-change-transform"
        style={{ transform: "scaleX(0)" }}
      />
    </div>
  );
}
