"use client";

import React from "react";
import { Sparkles } from "lucide-react";

interface MarketingPageHeroProps {
  badge: string;
  title: string;
  highlight?: string;
  description: string;
  children?: React.ReactNode;
  aside?: React.ReactNode;
  align?: "left" | "center";
  compact?: boolean;
}

/**
 * Shared homepage-matched dark royal hero band used across redesigned public pages.
 * Automatically adapts to all 12 switchable website themes (.ek-hero-bg) and runs
 * compositor-safe cinematic entrance & scroll parallax animations.
 */
export function MarketingPageHero({
  badge,
  title,
  highlight,
  description,
  children,
  aside,
  align = "left",
  compact = false,
}: MarketingPageHeroProps) {
  const isCentered = align === "center" && !aside;

  return (
    <section
      data-spotlight
      className="ek-hero-bg relative overflow-hidden text-white"
    >
      <div
        aria-hidden="true"
        className="snx-parallax-orb pointer-events-none absolute -right-28 top-4"
      >
        <div
          className="ek-hero-glow h-[440px] w-[440px] rounded-full"
          style={{
            background:
              "radial-gradient(circle, rgba(103,61,230,0.38) 0%, rgba(103,61,230,0.12) 45%, transparent 72%)",
          }}
        />
      </div>
      <div
        aria-hidden="true"
        className="snx-parallax-orb pointer-events-none absolute -bottom-16 -left-24 h-[340px] w-[340px] rounded-full"
        style={{
          background:
            "radial-gradient(circle, rgba(80,37,209,0.28) 0%, rgba(80,37,209,0.08) 48%, transparent 72%)",
        }}
      />

      <div
        className={`relative z-10 mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8 ${
          compact ? "py-10 sm:py-14" : "py-12 sm:py-16 lg:py-20"
        }`}
      >
        <div
          className={`grid grid-cols-1 items-center gap-10 ${
            aside ? "lg:grid-cols-12 lg:gap-12" : ""
          }`}
        >
          <div
            className={`snx-scroll-hero-copy space-y-5 ${
              aside
                ? "lg:col-span-7"
                : isCentered
                  ? "mx-auto max-w-3xl text-center"
                  : "max-w-3xl"
            }`}
          >
            <div className="snx-enter-1 inline-flex items-center gap-2 rounded-full border border-white/18 bg-white/10 px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.09em] text-[#DDD6FE] backdrop-blur-md">
              <Sparkles className="h-3.5 w-3.5 text-[#A78BFA]" aria-hidden="true" />
              <span>{badge}</span>
            </div>

            <h1 className="snx-enter-2 text-[clamp(2.2rem,4.5vw,3.75rem)] font-bold leading-[1.07] tracking-[-0.032em] text-white">
              {title}{" "}
              {highlight && (
                <span className="bg-gradient-to-r from-[#C4B5FD] via-[#A78BFA] to-[#673de6] bg-clip-text text-transparent">
                  {highlight}
                </span>
              )}
            </h1>

            <p
              className={`snx-enter-3 text-base leading-[1.68] text-[#CBD5E1] sm:text-lg ${
                isCentered ? "mx-auto max-w-2xl" : "max-w-2xl"
              }`}
            >
              {description}
            </p>

            {children && (
              <div
                className={`snx-enter-4 pt-2 ${
                  isCentered ? "flex justify-center" : ""
                }`}
              >
                {children}
              </div>
            )}
          </div>

          {aside && (
            <div className="snx-scroll-hero-stage lg:col-span-5">
              <div className="snx-enter-media">{aside}</div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
