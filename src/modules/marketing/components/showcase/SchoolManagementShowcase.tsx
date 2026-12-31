"use client";

import React, { useEffect, useRef, useState } from "react";
import { CompactDashboardPreview } from "./CompactDashboardPreview";
import { DashboardPreview } from "./DashboardPreview";
import { FeatureBadge } from "./FeatureBadge";
import { FloatingStatisticsCard } from "./FloatingStatisticsCard";
import { GraduateVisual } from "./GraduateVisual";
import { SHOWCASE_ANIMATION_TIMING, SHOWCASE_FEATURE_BADGES } from "./showcase-data";
import styles from "./showcase.module.css";

export function SchoolManagementShowcase() {
  const sectionRef = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    if (prefersReduced || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
            observer.unobserve(entry.target);
          }
        }
      },
      { threshold: SHOWCASE_ANIMATION_TIMING.viewportThreshold },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <section
      ref={sectionRef}
      id="showcase"
      aria-labelledby="showcase-heading"
      className="w-full overflow-x-clip bg-white py-16 transition-colors dark:bg-[#07091A]"
    >
      {/* Max 1440px, 5% horizontal padding on desktop, 20px on mobile, min-height 600px */}
      <div className="mx-auto min-h-[600px] max-w-[1440px] px-5 sm:px-[5%]">
        {/*
          Mobile DOM order (<1024px): Heading -> Graduate Visual -> Dashboard Preview -> Feature Badges
          Desktop grid (>=1024px): 42% Left (Graduate spanning rows 1–2) | 58% Right (Heading row 1, Dashboard + Badges row 2)
        */}
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-[42%_58%] lg:gap-x-8 lg:gap-y-8 xl:gap-x-12">
          {/* 1. Heading (Right column row 1 on desktop, first on mobile) */}
          <div className="text-center lg:col-start-2 lg:row-start-1 lg:self-end">
            <h2
              id="showcase-heading"
              className="mx-auto max-w-[740px] text-[24px] font-medium leading-[1.2] tracking-[-0.8px] text-[#2D215F] dark:text-[#F8FAFF] sm:text-[28px] md:text-[32px] lg:text-[34px] xl:text-[36px]"
            >
              <strong className="font-bold">ScholoNix</strong> makes school management{" "}
              <br className="hidden xl:inline" />
              simpler, smarter and{" "}
              <strong className="font-bold">fully customizable</strong>.
            </h2>
          </div>

          {/* 2. Graduate Visual (Left 42% column spanning both rows on desktop, second on mobile) */}
          <div className="lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:self-center">
            <GraduateVisual />
          </div>

          {/* 3. Dashboard Previews + Floating Card + Feature Badges (Right 58% row 2 on desktop, third/fourth on mobile) */}
          <div
            className={`${styles.fadeSlideUp} ${visible ? styles.fadeSlideUpVisible : ""} space-y-7 lg:col-start-2 lg:row-start-2 lg:self-start`}
          >
            {/* Preview wrapper with FloatingStatisticsCard overlapping upper-left cleanly inside reserved slot */}
            <div className="relative pt-16 sm:pt-4">
              {/* Floating Statistics Card (Total Students 1,740 / New Admissions 34) */}
              <FloatingStatisticsCard
                visible={visible}
                className="absolute left-2 top-0 z-20 w-[166px] sm:-left-6 sm:top-[52px] sm:w-[162px] lg:-left-8 lg:top-[54px] lg:w-[168px] xl:-left-9 xl:top-[54px] xl:w-[168px]"
              />

              {/* Side-by-side 70% Desktop + 30% Compact Dashboard Previews */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-[7fr_3fr] sm:items-stretch">
                <DashboardPreview visible={visible} />
                <CompactDashboardPreview visible={visible} />
              </div>
            </div>

            {/* Two Centered Feature Badges */}
            <div className="flex flex-col items-center justify-center gap-4 pt-1 sm:flex-row sm:flex-wrap">
              {SHOWCASE_FEATURE_BADGES.map((badge) => (
                <FeatureBadge
                  key={badge.id}
                  label={badge.label}
                  className={badge.tiltClass}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
