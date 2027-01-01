"use client";

import React, { useEffect, useRef, useState } from "react";
import Image from "next/image";
import {
  Layers,
  Lightbulb,
  MoreHorizontal,
  Settings,
  Smile,
  Target,
  TrendingUp,
} from "lucide-react";
import { SchoolManagementShowcase } from "../showcase/SchoolManagementShowcase";
import { ScrollReveal } from "../scroll-reveal";
import whyStyles from "./why-section.module.css";

const WHY_POINTS = [
  {
    title: "Automation at our core",
    description:
      "Marks entry triggers background report card PDFs across 12 customizable themes, while verified fee payments generate downloadable receipts automatically.",
    icon: Lightbulb,
  },
  {
    title: "Simplifying complexity",
    description:
      "Attendance, timetables, encrypted P2P and teacher-only group calling, 100 MB validated files, and circulars stay clear in English, Hindi, Bengali, and Arabic (RTL).",
    icon: Target,
  },
  {
    title: "Built for institutional growth",
    description:
      "Multi-branch governance, strict role-based permissions, PostgreSQL Row-Level Security, and rate-limited cloud infrastructure designed to scale with every campus.",
    icon: TrendingUp,
  },
];

function MiniArc({
  percent,
  visible,
  size = 40,
  strokeWidth = 4,
  label,
  trackColor = "#E8EAF0",
  strokeColor = "#673de6",
  textColor = "text-[#2f1c6a] dark:text-[#F8FAFF]",
}: {
  percent: number;
  visible: boolean;
  size?: number;
  strokeWidth?: number;
  label?: string;
  trackColor?: string;
  strokeColor?: string;
  textColor?: string;
}) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = visible ? circumference * (1 - percent / 100) : circumference;

  return (
    <div
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
        aria-hidden="true"
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={trackColor}
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          strokeLinecap="round"
          className={whyStyles.arcDraw}
        />
      </svg>
      {label && (
        <span className={`absolute font-bold tabular-nums ${textColor} ${size >= 90 ? "text-2xl" : "text-[9px]"}`}>
          {label}
        </span>
      )}
    </div>
  );
}

export function WhyScholoNixSection() {
  const bandRef = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = bandRef.current;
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
      { threshold: 0.12 },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <>
      {/* 3a. Reference-Matched SchoolManagementShowcase Section (preserved untouched) */}
      <SchoolManagementShowcase />

      {/* 3b. "Why Choose ScholoNix?" Composite (exact reference layout, honest ScholoNix data) */}
      <section
        ref={bandRef}
        id="why-scholonix"
        aria-labelledby="why-scholonix-heading"
        className="bg-white py-1.5 dark:bg-[#07091A] sm:py-6 lg:py-8"
      >
        <div className="mx-auto max-w-[1400px] px-2 sm:px-6 lg:px-8">
          <div className="ek-why-tint overflow-clip rounded-[22px] border border-[#E5E7F2]/80 px-2.5 py-3 dark:border-[#29304D] sm:rounded-[32px] sm:px-6 sm:py-6 lg:rounded-[40px] lg:p-6">
            <div className="grid grid-cols-1 items-center gap-3.5 sm:gap-6 lg:grid-cols-12 lg:gap-6 xl:gap-8">
              {/* IMAGES / 2×2 COLLAGE (Right on desktop) */}
              <ScrollReveal
                direction="depth"
                delayMs={120}
                durationMs={860}
                className="relative lg:order-2 lg:col-span-6"
              >
                <div className="relative grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-5">
                {/* Top-Left: Miniature Analytics Wireframe + Floating Vertical Dark Toolbar */}
                <div className="relative pt-1 pl-6 sm:pt-2 sm:pl-8">
                  {/* Floating Vertical Dark Toolbar */}
                  <div
                    aria-hidden="true"
                    className={`${whyStyles.toolbarFloat} absolute left-0 top-12 z-20 flex flex-col items-center gap-2 rounded-[14px] bg-[#1F1F26] px-1.5 py-2.5 text-white shadow-[0_18px_38px_rgba(15,12,35,0.32)] ring-1 ring-white/10`}
                  >
                    <Lightbulb className="h-4 w-4 text-[#E2E8F0]" strokeWidth={1.7} />
                    <span className="inline-flex items-center gap-1 rounded-[9px] bg-[#673de6] px-2 py-1.5 text-[10px] font-bold text-white shadow-[0_6px_14px_rgba(103,61,230,0.45)]">
                      <span>12</span>
                      <Layers className="h-3 w-3" />
                    </span>
                    <Settings className="h-4 w-4 text-[#CBD5E1]" strokeWidth={1.7} />
                    <MoreHorizontal className="h-4 w-4 text-[#94A3B8]" />
                  </div>

                  {/* White Wireframe Analytics Card */}
                  <div className="overflow-hidden rounded-[16px] border border-[#E5E7F2] bg-white p-2.5 shadow-[0_16px_40px_rgba(47,28,106,0.08)] dark:border-[#29304D] dark:bg-[#11152D] sm:rounded-[20px] sm:p-4">
                    {/* Mini top strip */}
                    <div className="flex items-center justify-between gap-2 border-b border-[#EEF0F7] pb-2.5 dark:border-[#252C49]">
                      <div className="flex items-center gap-2">
                        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-br from-[#673de6] to-[#2f1c6a] text-[8px] font-bold text-white">
                          SN
                        </span>
                        <div className="space-y-1">
                          <div className="h-1.5 w-16 rounded-full bg-[#CBD5E1] dark:bg-[#334155]" />
                          <div className="h-1 w-10 rounded-full bg-[#E2E8F0] dark:bg-[#252C49]" />
                        </div>
                      </div>
                      <span className="h-6 w-6 rounded-full border-2 border-[#2f1c6a]/70 dark:border-[#8B5CF6]" />
                    </div>

                    {/* Pie + 2 mini rings */}
                    <div className="mt-3 flex items-center justify-between gap-2">
                      <svg viewBox="0 0 40 40" className="h-10 w-10 shrink-0" aria-hidden="true">
                        <circle cx="20" cy="20" r="16" fill="#F2EFFF" className="dark:fill-[#1D183D]" />
                        <path d="M20 20 L20 4 A16 16 0 0 1 36 20 Z" fill="#5142D9" />
                      </svg>
                      <MiniArc
                        percent={67}
                        visible={visible}
                        size={38}
                        strokeWidth={3.5}
                        label="67%"
                      />
                      <MiniArc
                        percent={56}
                        visible={visible}
                        size={38}
                        strokeWidth={3.5}
                        label="56%"
                      />
                    </div>

                    {/* Central Donut */}
                    <div className="mt-4 flex justify-center">
                      <MiniArc
                        percent={72}
                        visible={visible}
                        size={76}
                        strokeWidth={8}
                        strokeColor="#673de6"
                      />
                    </div>

                    {/* Bottom Fee Progress Bar */}
                    <div className="mt-4 rounded-[12px] border border-[#EEF0F7] bg-[#FAFBFD] p-2.5 dark:border-[#252C49] dark:bg-[#151933]">
                      <div className="mb-1 flex items-center justify-between text-[9px] font-bold">
                        <span className="text-[#64748B] dark:text-[#94A3B8]">Fee Sync</span>
                        <span className="text-[#673de6] tabular-nums dark:text-[#C4B5FD]">75%</span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-[#EAE7FE] dark:bg-[#222845]">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#5142D9] to-[#7664F6] transition-all duration-1000"
                          style={{ width: visible ? "75%" : "0%" }}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Top-Right: Supplied Boy Graduate Portrait + Floating White Pill Badge */}
                <div className="relative">
                  <div className="snx-scroll-media relative aspect-[5/6] w-full overflow-hidden rounded-[24px] bg-[#673de6] shadow-[0_22px_50px_rgba(103,61,230,0.28)]">
                    <Image
                      src="/images/why-student.webp"
                      alt="Smiling school student in a blue graduation cap and gown framed by a colorful ring"
                      width={760}
                      height={912}
                      priority={false}
                      sizes="(max-width: 639px) 92vw, (max-width: 1023px) 44vw, 310px"
                      className="h-full w-full select-none object-cover object-top"
                    />
                  </div>

                  {/* Overlapping White Stat Card (honest ScholoNix capability) */}
                  <div
                    className={`${whyStyles.badgeFloat} absolute -bottom-3 right-2 z-20 flex items-center gap-3 rounded-[16px] border border-[#E5E7F2] bg-white px-4 py-3 shadow-[0_18px_40px_rgba(15,12,35,0.16)] dark:border-[#39416B] dark:bg-[#151933] sm:right-2 sm:bottom-8`}
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-[#1F1F26] text-white dark:bg-[#673de6]">
                      <Smile className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div className="leading-tight">
                      <p className="text-lg font-extrabold text-[#2f1c6a] tabular-nums dark:text-[#F8FAFF]">
                        12 Themes
                      </p>
                      <p className="text-xs font-medium text-[#64748B] dark:text-[#A5B0C8]">
                        Report Card Studio
                      </p>
                    </div>
                  </div>
                </div>

                {/* Bottom-Left: Dark #1E1E24 Circular Ring Card */}
                <div className="flex flex-col items-center justify-center rounded-[20px] border border-[#2F334D] bg-[#1E1E24] p-3.5 text-center text-white shadow-[0_20px_46px_rgba(15,12,35,0.28)] sm:rounded-[24px] sm:p-5">
                  <MiniArc
                    percent={100}
                    visible={visible}
                    size={104}
                    strokeWidth={8.5}
                    label="4/4"
                    trackColor="#343544"
                    strokeColor="#673de6"
                    textColor="text-white"
                  />
                  <p className="mt-2.5 text-sm font-bold leading-snug text-white sm:mt-3.5">
                    Unified portals synced live
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#A5B0C8]">
                    Admin, Teacher, Parent/Student &amp; Driver apps
                  </p>
                </div>

                {/* Bottom-Right: 3 Stacked Tilted Pills */}
                <div className="flex flex-col items-center justify-center gap-2 py-1 sm:gap-3 sm:py-2">
                  <span className="-rotate-3 rounded-full bg-[#673de6] px-4 py-2 text-xs font-bold text-white shadow-[0_12px_26px_rgba(103,61,230,0.34)] transition-transform duration-200 hover:-rotate-1 hover:-translate-y-0.5 sm:px-6 sm:py-2.5 sm:text-sm">
                    Zero Spreadsheets
                  </span>
                  <span className="rotate-1 rounded-full bg-[#1F1F26] px-4 py-2 text-xs font-bold text-white shadow-[0_12px_26px_rgba(15,12,35,0.28)] transition-transform duration-200 hover:rotate-0 hover:-translate-y-0.5 dark:border dark:border-white/15 sm:px-6 sm:py-2.5 sm:text-sm">
                    Instant PDF Receipts
                  </span>
                  <span className="-rotate-2 rounded-full bg-[#673de6] px-4 py-2 text-xs font-bold text-white shadow-[0_12px_26px_rgba(103,61,230,0.34)] transition-transform duration-200 hover:rotate-0 hover:-translate-y-0.5 sm:px-6 sm:py-2.5 sm:text-sm">
                    Built to Scale
                  </span>
                </div>
                </div>
              </ScrollReveal>

              {/* CONTENT COLUMN (Left on desktop — clean open layout without background card) */}
              <ScrollReveal
                direction="left"
                delayMs={40}
                durationMs={800}
                className="px-1 py-2 sm:px-3 sm:py-4 lg:order-1 lg:col-span-6 lg:px-4"
              >
                <div
                  className="snx-stagger-cinema"
                  style={{ "--snx-stagger-step": "95ms" } as React.CSSProperties}
                >
                <span className="inline-flex rounded-full bg-[#EFEAFE] px-3 py-1 text-[11px] font-bold text-[#653EE6] dark:bg-[#1D183D] dark:text-[#C4B5FD] sm:px-3.5 sm:text-xs">
                  Why Choose ScholoNix?
                </span>

                <h2
                  id="why-scholonix-heading"
                  className="mt-2.5 text-[clamp(1.6rem,3vw,2.5rem)] font-medium leading-[1.15] tracking-[-0.025em] text-[#2f1c6a] dark:text-[#F8FAFF] sm:mt-3.5"
                >
                  <strong className="font-bold">ScholoNix</strong> is built for modern school{" "}
                  <strong className="font-bold">management</strong>
                </h2>

                <div className="mt-4 space-y-3 sm:mt-6 sm:space-y-4">
                  {WHY_POINTS.map((item) => {
                    const Icon = item.icon;
                    return (
                      <div key={item.title} className="snx-micro-row group flex items-start gap-3 sm:gap-5">
                        <span className="relative mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-[#2f1c6a] transition-all duration-200 group-hover:scale-110 group-hover:bg-[#EFEAFE] dark:text-[#C4B5FD] dark:group-hover:bg-[#1D183D] sm:h-12 sm:w-12">
                          <span
                            aria-hidden="true"
                            className="absolute right-1 top-1 h-2.5 w-2.5 rounded-full bg-[#673de6]/30 transition-transform duration-200 group-hover:scale-125"
                          />
                          <Icon
                            className="relative h-6 w-6 text-[#2f1c6a] transition-colors duration-200 group-hover:text-[#653EE6] dark:text-[#C4B5FD] sm:h-8 sm:w-8"
                            strokeWidth={1.6}
                            aria-hidden="true"
                          />
                        </span>
                        <div>
                          <h3 className="text-base font-bold text-[#2f1c6a] dark:text-[#F8FAFF] sm:text-lg">
                            {item.title}
                          </h3>
                          <p className="mt-1 text-xs leading-[1.55] text-[#555555] dark:text-[#A5B0C8] sm:mt-1.5 sm:text-[15px] sm:leading-[1.65]">
                            {item.description}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
                </div>
              </ScrollReveal>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
