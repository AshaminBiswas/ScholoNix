"use client";

import React, { useEffect, useRef } from "react";
import type { Route } from "next";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  BellRing,
  Check,
  MessageSquare,
  ShieldCheck,
  TrendingUp,
  Video,
} from "lucide-react";
import { ScrollReveal } from "../scroll-reveal";

interface CampusStoryRow {
  id: string;
  shortTag: string;
  title: string;
  description: string;
  highlights: string[];
  image: string;
  imageWidth: number;
  imageHeight: number;
  imageAlt: string;
  imageSide: "left" | "right";
  theme: "light" | "purple";
  ctaLabel: string;
  ctaHref: Route;
  icon: React.ComponentType<{ className?: string }>;
}

const CAMPUS_STORIES: CampusStoryRow[] = [
  {
    id: "live-classes",
    shortTag: "Real-Time Video",
    title: "Run Live Class & Staff Calls Right Inside Your Workspace",
    description:
      "Start clear one-to-one or teacher-only group voice and video calls without juggling third-party meeting links. Keep audio routed cleanly on Bluetooth headsets and minimize calls while multitasking.",
    highlights: [
      "Direct 1-to-1 and group video or voice calling",
      "Bluetooth audio support & picture-in-picture multitasking",
      "In-call messaging synchronized with the class thread",
    ],
    image: "/images/connected-campus/live-classes.webp",
    imageWidth: 1000,
    imageHeight: 714,
    imageAlt:
      "Student attending a live school video call on a laptop with speaker controls and class grid",
    imageSide: "left",
    theme: "light",
    ctaLabel: "Explore Live Features",
    ctaHref: "/features" as Route,
    icon: Video,
  },
  {
    id: "role-portals",
    shortTag: "Unified Access",
    title: "One Secure Sign-In for Admin, Staff, Parents & Students",
    description:
      "Every person on campus lands on the exact screens built for their daily job. Strict permissions and PostgreSQL Row-Level Security keep school records cleanly separated by tenant and role.",
    highlights: [
      "Dedicated Admin, Teacher, Parent & Student portals",
      "Tenant-isolated permissions down to every database row",
      "Single workspace across web, Campus App & Driver App",
    ],
    image: "/images/connected-campus/role-portals.webp",
    imageWidth: 1000,
    imageHeight: 714,
    imageAlt:
      "Educator holding a laptop beside a unified role-based sign-in screen for Admin, Staff, and Student",
    imageSide: "right",
    theme: "light",
    ctaLabel: "See School Workflows",
    ctaHref: "/for-schools" as Route,
    icon: ShieldCheck,
  },
  {
    id: "team-chat",
    shortTag: "In-App Chat",
    title: "Keep Staff Conversations, Files & Voice Notes Organized",
    description:
      "Replace scattered personal messaging groups with school-owned chat threads. Share PDFs, spreadsheets, PPTs, ZIP packs, and voice notes up to 100 MB through private, type-validated cloud storage.",
    highlights: [
      "Real-time school-scoped messaging across staff & classes",
      "100 MB private Cloudflare R2 file vault with signature checks",
      "Instant voice notes and signed, time-limited downloads",
    ],
    image: "/images/connected-campus/team-collaboration.webp",
    imageWidth: 1000,
    imageHeight: 714,
    imageAlt:
      "Smiling educator typing on a laptop surrounded by ScholoNix real-time team chat bubbles",
    imageSide: "left",
    theme: "light",
    ctaLabel: "View Communication Tools",
    ctaHref: "/features" as Route,
    icon: MessageSquare,
  },
  {
    id: "student-progress",
    shortTag: "Scores & Attendance",
    title: "Track Attendance, Exams & Co-Scholastic Growth Clearly",
    description:
      "Bring daily roll call, exam marks, and skill observations onto one student record. Teachers enter grades once while ScholoNix prepares print-ready report cards across 12 customizable themes.",
    highlights: [
      "Connected attendance, exam scores & behavior remarks",
      "Background PDF rendering across 12 report card themes",
      "Single-click full-class result export for teachers",
    ],
    image: "/images/connected-campus/performance-tracking.webp",
    imageWidth: 960,
    imageHeight: 1048,
    imageAlt:
      "Smiling graduate framed by sample exam score, attendance progress, and skill domain cards",
    imageSide: "right",
    theme: "purple",
    ctaLabel: "Explore Report Cards",
    ctaHref: "/features/report-cards-certificates" as Route,
    icon: TrendingUp,
  },
  {
    id: "instant-alerts",
    shortTag: "Smart Updates",
    title: "Reach Every Parent Quickly With Circulars & Alerts",
    description:
      "Publish fee reminders, exam schedules, bus route updates, and urgent notices from one screen—keeping families informed across in-app notifications, email, and supported messaging gateways.",
    highlights: [
      "Centralized circulars with delivery & read acknowledgements",
      "Multilingual app alerts in English, Hindi, Bengali & Arabic",
      "Configured SMS, email & push workflows per school tenant",
    ],
    image: "/images/connected-campus/instant-alerts.webp",
    imageWidth: 1000,
    imageHeight: 714,
    imageAlt:
      "School administrator dispatching instant app, message, and notification alerts from one dashboard",
    imageSide: "left",
    theme: "light",
    ctaLabel: "Explore Attendance & Alerts",
    ctaHref: "/features/attendance" as Route,
    icon: BellRing,
  },
];

export function ConnectedCampusSection() {
  const spineContainerRef = useRef<HTMLDivElement>(null);
  const fillLineRef = useRef<HTMLDivElement>(null);
  const pulseDotRef = useRef<HTMLDivElement>(null);
  const nodeRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const row4TopRef = useRef<HTMLSpanElement>(null);
  const row4BottomRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const container = spineContainerRef.current;
    const fill = fillLineRef.current;
    const dot = pulseDotRef.current;
    if (!container || !fill || !dot) return;

    const reduced =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const getAllNodes = () => [
      ...nodeRefs.current.filter((n): n is HTMLSpanElement => Boolean(n)),
      ...(row4TopRef.current ? [row4TopRef.current] : []),
      ...(row4BottomRef.current ? [row4BottomRef.current] : []),
    ];

    if (reduced) {
      fill.style.transform = "scaleY(1)";
      dot.style.opacity = "0";
      for (const node of getAllNodes()) {
        node.dataset.nodeActive = "true";
      }
      return;
    }

    let rafId = 0;
    let displayProgress = 0;
    let targetProgress = 0;

    const syncNodes = (lineHeightPx: number, filledPx: number) => {
      const containerRect = container.getBoundingClientRect();
      const spineTopOffset = 40; // matches top-10 (2.5rem)
      for (const node of getAllNodes()) {
        const nodeRect = node.getBoundingClientRect();
        const nodeCenterY = nodeRect.top - containerRect.top + nodeRect.height / 2;
        const thresholdPx = Math.max(0, nodeCenterY - spineTopOffset);
        const reached = filledPx >= Math.min(lineHeightPx, thresholdPx - 4);
        node.dataset.nodeActive = reached ? "true" : "false";
      }
    };

    const measureTarget = () => {
      const rect = container.getBoundingClientRect();
      const anchorY = window.innerHeight * 0.62;
      const spineHeight = Math.max(1, rect.height - 80); // matches top-10 / bottom-10
      const raw = (anchorY - (rect.top + 40)) / spineHeight;
      targetProgress = Math.max(0, Math.min(1, raw));
    };

    const render = () => {
      rafId = 0;
      displayProgress += (targetProgress - displayProgress) * 0.16;
      if (Math.abs(targetProgress - displayProgress) < 0.002) {
        displayProgress = targetProgress;
      }

      const spineHeight = Math.max(1, container.clientHeight - 80);
      const filledPx = displayProgress * spineHeight;

      fill.style.transform = `scaleY(${displayProgress})`;
      dot.style.transform = `translate3d(0, ${filledPx}px, 0)`;
      dot.style.opacity = displayProgress > 0.005 && displayProgress < 0.998 ? "1" : "0";

      syncNodes(spineHeight, filledPx);

      if (Math.abs(targetProgress - displayProgress) >= 0.002) {
        rafId = window.requestAnimationFrame(render);
      }
    };

    const onScrollOrResize = () => {
      measureTarget();
      if (!rafId) rafId = window.requestAnimationFrame(render);
    };

    measureTarget();
    displayProgress = targetProgress;
    render();

    window.addEventListener("scroll", onScrollOrResize, { passive: true });
    window.addEventListener("resize", onScrollOrResize, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", onScrollOrResize);
      window.removeEventListener("resize", onScrollOrResize);
    };
  }, []);

  return (
    <section
      id="connected-campus"
      aria-labelledby="connected-campus-heading"
      className="overflow-x-clip bg-white py-16 dark:bg-[#07091A] sm:py-20 lg:py-24"
    >
      <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
        {/* Centered Editorial Header */}
        <ScrollReveal
          direction="depth"
          durationMs={800}
          className="mx-auto max-w-2xl text-center"
        >
          <div
            className="snx-stagger-cinema"
            style={{ "--snx-stagger-step": "90ms" } as React.CSSProperties}
          >
          <span className="inline-flex items-center rounded-full bg-[#EFEAFE] px-4 py-1.5 text-xs font-bold uppercase tracking-[0.09em] text-[#653EE6] dark:bg-[#1D183D] dark:text-[#C4B5FD]">
            Connected Campus
          </span>
          <h2
            id="connected-campus-heading"
            className="mt-4 text-[clamp(2rem,3.6vw,3.1rem)] font-bold leading-[1.1] tracking-[-0.025em] text-[#271F50] dark:text-[#F8FAFF]"
          >
            Built for Everyday School Communication &amp; Growth
          </h2>
          <p className="mt-3 text-base leading-relaxed text-[#605E77] dark:text-[#A5B0C8]">
            Five core workflows shown side by side—from live classes and role-based
            portals to real-time chat, student progress, and instant parent alerts.
          </p>
          </div>
        </ScrollReveal>

        {/* Alternating Zig-Zag Editorial Story Rows Connected by an Animated Single Continuous Line */}
        <div
          ref={spineContainerRef}
          className="relative mt-14 space-y-16 sm:mt-16 sm:space-y-20 lg:mt-20 lg:space-y-24"
        >
          {/* Base faint guide line (left rail on mobile/tablet, dead-center gutter on desktop) */}
          <div
            aria-hidden="true"
            data-story-connector="true"
            className="pointer-events-none absolute bottom-10 left-[15px] top-10 z-0 w-[2px] bg-[#673de6]/18 dark:bg-[#8B5CF6]/22 lg:left-1/2 lg:-translate-x-1/2"
          >
            {/* GPU scroll-drawn active gradient fill line */}
            <div
              ref={fillLineRef}
              data-story-fill="true"
              className="h-full w-full origin-top bg-gradient-to-b from-[#673de6] via-[#8B5CF6] to-[#38bdf8] shadow-[0_0_12px_rgba(103,61,230,0.45)]"
              style={{ transform: "scaleY(0)" }}
            />
            {/* Ambient traveling light pulse dot riding the tip of the filled line */}
            <div
              ref={pulseDotRef}
              data-story-pulse="true"
              className="pointer-events-none absolute left-1/2 top-0 -ml-[6px] -mt-[6px] h-3 w-3 rounded-full bg-[#673de6] shadow-[0_0_0_4px_rgba(103,61,230,0.28),0_0_16px_rgba(56,189,248,0.85)] transition-opacity duration-200 dark:bg-[#C4B5FD]"
              style={{ opacity: 0, transform: "translate3d(0, 0, 0)" }}
            >
              <span className="snx-spine-beacon absolute inset-0 rounded-full bg-[#38bdf8]" />
            </div>
          </div>

          {CAMPUS_STORIES.map((story, idx) => {
            const Icon = story.icon;
            const isPurple = story.theme === "purple";
            const imageFirst = story.imageSide === "left";

            if (isPurple) {
              return (
                <ScrollReveal key={story.id} direction="scale" className="relative z-10 pl-10 lg:pl-0">
                  {/* Mobile/tablet left-rail milestone node */}
                  <span
                    ref={(el) => {
                      nodeRefs.current[idx] = el;
                    }}
                    data-node-active="false"
                    aria-hidden="true"
                    className="snx-spine-node group absolute left-[7px] top-10 z-20 flex h-[18px] w-[18px] items-center justify-center rounded-full border-2 border-[#673de6] bg-white ring-4 ring-white transition-all duration-300 data-[node-active=true]:scale-110 data-[node-active=true]:bg-[#673de6] dark:border-[#A78BFA] dark:bg-[#11152D] dark:ring-[#07091A] dark:data-[node-active=true]:bg-[#A78BFA] lg:hidden"
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-[#673de6] transition-colors group-data-[node-active=true]:bg-white" />
                  </span>

                  <article
                    data-story-id={story.id}
                    data-spotlight
                    className="snx-scroll-chapter-card relative overflow-clip rounded-[30px] bg-gradient-to-br from-[#2f1c6a] via-[#27165B] to-[#1E1348] p-6 text-white shadow-[0_28px_72px_rgba(47,28,106,0.28)] dark:border dark:border-[#4C3599]/60 sm:rounded-[38px] sm:p-10 lg:p-14"
                  >
                    {/* Desktop top & bottom entry/exit nodes activating when the traveling line plugs in */}
                    <span
                      ref={row4TopRef}
                      data-node-active="false"
                      aria-hidden="true"
                      className="pointer-events-none absolute -top-2 left-1/2 z-20 hidden h-4 w-4 -translate-x-1/2 rounded-full border-2 border-white bg-[#1E1348] transition-all duration-300 data-[node-active=true]:scale-125 data-[node-active=true]:bg-[#38bdf8] data-[node-active=true]:shadow-[0_0_0_6px_rgba(56,189,248,0.28),0_0_18px_rgba(56,189,248,0.85)] lg:block"
                    />
                    <span
                      ref={row4BottomRef}
                      data-node-active="false"
                      aria-hidden="true"
                      className="pointer-events-none absolute -bottom-2 left-1/2 z-20 hidden h-4 w-4 -translate-x-1/2 rounded-full border-2 border-white bg-[#1E1348] transition-all duration-300 data-[node-active=true]:scale-125 data-[node-active=true]:bg-[#38bdf8] data-[node-active=true]:shadow-[0_0_0_6px_rgba(56,189,248,0.28),0_0_18px_rgba(56,189,248,0.85)] lg:block"
                    />

                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full"
                      style={{
                        background:
                          "radial-gradient(circle, rgba(121,82,255,0.34) 0%, transparent 70%)",
                      }}
                    />
                    <div className="relative z-10 grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-16">
                      {/* Copy Left */}
                      <div
                        className="snx-stagger-cinema space-y-5 lg:order-1 lg:col-span-6"
                        style={{ "--snx-stagger-step": "95ms" } as React.CSSProperties}
                      >
                        <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-1.5 text-xs font-bold text-[#EEE8FF]">
                          <Icon className="h-3.5 w-3.5 text-[#C4B5FD]" aria-hidden="true" />
                          <span>{story.shortTag}</span>
                        </span>

                        <h3 className="text-[clamp(1.6rem,2.6vw,2.3rem)] font-bold leading-[1.15] tracking-[-0.025em] text-white">
                          {story.title}
                        </h3>

                        <p className="text-sm leading-[1.72] text-[#D4CDF0] sm:text-[16px]">
                          {story.description}
                        </p>

                        <ul className="space-y-2.5 pt-1">
                          {story.highlights.map((bullet) => (
                            <li
                              key={bullet}
                              className="snx-micro-row flex items-start gap-2.5 text-sm font-semibold text-white"
                            >
                              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#09AD91] text-white">
                                <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
                              </span>
                              <span>{bullet}</span>
                            </li>
                          ))}
                        </ul>

                        <div className="flex flex-wrap items-center gap-4 pt-2">
                          <Link
                            href={story.ctaHref}
                            className="snx-btn-shine group inline-flex h-[48px] items-center justify-center gap-2 rounded-full bg-[#673de6] px-7 text-sm font-bold text-white shadow-[0_12px_28px_rgba(103,61,230,0.42)] hover:-translate-y-0.5 hover:bg-[#5025d1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C4B5FD]"
                          >
                            <span>{story.ctaLabel}</span>
                            <ArrowRight
                              className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5"
                              aria-hidden="true"
                            />
                          </Link>
                          <span className="text-[11px] font-medium text-[#CFC8EC]">
                            Sample visual preview
                          </span>
                        </div>
                      </div>

                      {/* Deep Purple Native Artwork Stage Right */}
                      <div className="lg:order-2 lg:col-span-6">
                        <div className="snx-scroll-media relative mx-auto flex max-w-[500px] items-center justify-center overflow-hidden rounded-[24px] bg-[#1E1348]/75 p-2 ring-1 ring-white/15 sm:p-4">
                          <Image
                            src={story.image}
                            alt={story.imageAlt}
                            width={story.imageWidth}
                            height={story.imageHeight}
                            sizes="(max-width: 1023px) 92vw, 500px"
                            className="h-auto w-full select-none object-contain"
                          />
                        </div>
                      </div>
                    </div>
                  </article>
                </ScrollReveal>
              );
            }

            return (
              <ScrollReveal
                key={story.id}
                direction={imageFirst ? "left" : "right"}
                durationMs={840}
                className="relative z-10 pl-10 lg:pl-0"
              >
                {/* Milestone node sitting strictly ON the single continuous connector line — lights up as the line passes */}
                <span
                  ref={(el) => {
                    nodeRefs.current[idx] = el;
                  }}
                  data-node-active="false"
                  aria-hidden="true"
                  className="snx-spine-node absolute left-[4px] top-10 z-20 flex h-6 w-6 items-center justify-center rounded-full border-2 border-[#673de6]/50 bg-white text-[10px] font-extrabold tabular-nums text-[#673de6] shadow-[0_0_0_4px_#ffffff] transition-all duration-300 data-[node-active=true]:scale-110 data-[node-active=true]:border-[#673de6] data-[node-active=true]:bg-[#673de6] data-[node-active=true]:text-white data-[node-active=true]:shadow-[0_0_0_5px_rgba(103,61,230,0.22),0_0_16px_rgba(103,61,230,0.45)] dark:border-[#A78BFA]/50 dark:bg-[#11152D] dark:text-[#C4B5FD] dark:shadow-[0_0_0_4px_#07091A] dark:data-[node-active=true]:border-[#A78BFA] dark:data-[node-active=true]:bg-[#673de6] dark:data-[node-active=true]:text-white lg:left-1/2 lg:top-1/2 lg:h-8 lg:w-8 lg:-translate-x-1/2 lg:-translate-y-1/2 lg:text-[11px]"
                >
                  {idx + 1}
                </span>

                <article
                  data-story-id={story.id}
                  className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-16"
                >
                  {/* Visual Column (strictly half-width on desktop so center spine passes cleanly through the 64px gutter!) */}
                  <div
                    className={`lg:col-span-6 ${
                      imageFirst ? "lg:order-1" : "lg:order-2"
                    }`}
                  >
                    <div className="snx-scroll-media relative overflow-hidden rounded-[28px] border border-[#E4E1F3] bg-[#FAF9FF] p-3 shadow-[0_20px_52px_rgba(47,28,106,0.08)] dark:border-[#393066] dark:bg-[#F5F3FF] sm:p-5 lg:p-6">
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute -right-14 -top-14 h-44 w-44 rounded-full"
                        style={{
                          background:
                            "radial-gradient(circle, rgba(103,61,230,0.12) 0%, transparent 70%)",
                        }}
                      />
                      <Image
                        src={story.image}
                        alt={story.imageAlt}
                        width={story.imageWidth}
                        height={story.imageHeight}
                        sizes="(max-width: 1023px) 92vw, 560px"
                        className="relative h-auto w-full select-none object-contain"
                      />
                    </div>
                  </div>

                  {/* Narrative Copy Column */}
                  <div
                    className={`snx-stagger-cinema space-y-5 lg:col-span-6 ${
                      imageFirst ? "lg:order-2 lg:pl-4" : "lg:order-1 lg:pr-4"
                    }`}
                    style={{ "--snx-stagger-step": "90ms" } as React.CSSProperties}
                  >
                    <span className="inline-flex items-center gap-2 rounded-full border border-[#DDD6FE] bg-[#F5F2FF] px-3.5 py-1.5 text-xs font-bold text-[#653EE6] dark:border-[#3D3170] dark:bg-[#1D183D] dark:text-[#C4B5FD]">
                      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{story.shortTag}</span>
                    </span>

                    <h3 className="text-[clamp(1.6rem,2.6vw,2.3rem)] font-bold leading-[1.15] tracking-[-0.025em] text-[#271F50] dark:text-[#F8FAFF]">
                      {story.title}
                    </h3>

                    <p className="text-sm leading-[1.72] text-[#4F4D66] dark:text-[#CBD5E1] sm:text-[16px]">
                      {story.description}
                    </p>

                    <ul className="space-y-2.5 pt-1">
                      {story.highlights.map((bullet) => (
                        <li
                          key={bullet}
                          className="snx-micro-row flex items-start gap-2.5 text-sm font-semibold text-[#271F50] dark:text-[#E2E8F0]"
                        >
                          <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#09AD91]/15 text-[#09AD91] dark:bg-[#09AD91]/25 dark:text-[#4ADE80]">
                            <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
                          </span>
                          <span>{bullet}</span>
                        </li>
                      ))}
                    </ul>

                    <div className="flex flex-wrap items-center gap-4 pt-2">
                      <Link
                        href={story.ctaHref}
                        className="snx-btn-shine group inline-flex h-[48px] items-center justify-center gap-2 rounded-full bg-[#673de6] px-7 text-sm font-bold text-white shadow-[0_10px_24px_rgba(103,61,230,0.28)] hover:-translate-y-0.5 hover:bg-[#5025d1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#673de6]"
                      >
                        <span>{story.ctaLabel}</span>
                        <ArrowRight
                          className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5"
                          aria-hidden="true"
                        />
                      </Link>
                      <span className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                        Sample visual preview
                      </span>
                    </div>
                  </div>
                </article>
              </ScrollReveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}
