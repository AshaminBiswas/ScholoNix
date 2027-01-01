"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  Folder,
  GraduationCap,
  Receipt,
  Sparkles,
  Video,
} from "lucide-react";
import {
  STUDIO_WORKFLOWS,
  type StudioWorkflowConfig,
  type StudioWorkflowId,
} from "../studio/studio-data";
import { StudioWorkflowDiagram } from "../studio/StudioWorkflowDiagram";
import { ScrollReveal } from "../scroll-reveal";
import { useWebsiteConfig } from "@/components/marketing/website-config-provider";
import styles from "../studio/studio.module.css";

const BUTTON_ICON_MAP = {
  "graduation-cap": GraduationCap,
  receipt: Receipt,
  video: Video,
  folder: Folder,
} as const;

export function ProductTourSection() {
  const { showRegisterOnWebsite } = useWebsiteConfig();
  const [activeId, setActiveId] = useState<StudioWorkflowId>("report-cards");
  const activeWorkflow: StudioWorkflowConfig =
    STUDIO_WORKFLOWS.find((w) => w.id === activeId) ?? STUDIO_WORKFLOWS[0];

  return (
    <section
      id="automation-studio"
      aria-labelledby="studio-heading"
      className="overflow-x-clip bg-[#FCFCFF] py-14 dark:bg-[#07091A] sm:py-16 lg:py-24"
    >
      {/* Max 1280px, 2-col desktop (46% / 54%), gap 48–64px, mobile order: header+selectors -> diagram -> CTA */}
      <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-[46%_54%] lg:gap-x-12 lg:gap-y-6 xl:gap-x-16">
          {/* 1. Left Top: Pill + Heading + Description + 2×2 Feature Selectors */}
          <ScrollReveal
            direction="left"
            durationMs={800}
            className="lg:col-start-1 lg:row-start-1 lg:self-end"
          >
            <div
              className="snx-stagger-cinema space-y-6"
              style={{ "--snx-stagger-step": "90ms" } as React.CSSProperties}
            >
            {/* Lavender Pill Badge */}
            <div className="snx-badge-shimmer inline-flex items-center gap-2 rounded-full border border-[#DDD6FE]/70 bg-[#EFEAFE] px-4 py-1.5 text-sm font-semibold text-[#653EE6] dark:border-[#3D3170] dark:bg-[#1D183D] dark:text-[#C4B5FD]">
              <Sparkles className="h-4 w-4 animate-dot-pulse" aria-hidden="true" />
              <span>How it works</span>
            </div>

            {/* Main Heading */}
            <h2
              id="studio-heading"
              className="text-[clamp(2.1rem,4vw,3.35rem)] font-bold leading-[1.08] tracking-[-0.03em] text-[#271F50] dark:text-[#F8FAFF]"
            >
              Meet Your School
              <br />
              <span className="text-[#653EE6] dark:text-[#A78BFA]">
                Automation Studio
              </span>
            </h2>

            {/* Description */}
            <p className="max-w-lg text-[17px] leading-[1.55] text-[#605E77] dark:text-[#A5B0C8] sm:text-[19px]">
              Enter marks once and generate a report card for every student. You can
              also automate fee receipts, start class calls and share files from the
              same workspace.
            </p>

            {/* 2×2 Interactive Feature Selection Grid */}
            <div
              role="tablist"
              aria-label="Automation Studio workflows"
              className="snx-stagger-grid grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2"
            >
              {STUDIO_WORKFLOWS.map((workflow) => {
                const isSelected = workflow.id === activeId;
                const Icon = BUTTON_ICON_MAP[workflow.buttonIcon];
                return (
                  <button
                    key={workflow.id}
                    id={`studio-tab-${workflow.id}`}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => setActiveId(workflow.id)}
                    className={`snx-tap snx-card-interactive group flex min-h-[54px] w-full items-center justify-between gap-2 rounded-[14px] px-4 py-3 text-left text-[15px] font-semibold transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#653EE6] focus-visible:ring-offset-2 dark:focus-visible:ring-[#A78BFA] dark:focus-visible:ring-offset-[#07091A] sm:text-[16px] ${
                      isSelected
                        ? "border-2 border-[#653EE6] bg-[#F5F2FF] text-[#653EE6] shadow-[0_8px_20px_rgba(101,62,230,0.16)] hover:bg-[#ECE7FF] dark:border-[#8B5CF6] dark:bg-[#231B4B] dark:text-[#F5F3FF] dark:shadow-[0_10px_24px_rgba(101,62,230,0.28)] dark:hover:border-[#A78BFA] dark:hover:bg-[#2D235E] dark:hover:text-white"
                        : "border border-[#E4E1F3] bg-white text-[#271F50] hover:border-[#7952FF]/65 hover:bg-[#F5F2FF] hover:text-[#5025d1] dark:border-[#29304D] dark:bg-[#11152D] dark:text-[#E2E8F0] dark:hover:border-[#8B5CF6] dark:hover:bg-[#1B2042] dark:hover:text-white"
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2.5 truncate">
                      <Icon
                        className={`h-4 w-4 shrink-0 transition-transform duration-200 group-hover:scale-110 ${
                          isSelected
                            ? "text-[#653EE6] dark:text-[#C4B5FD]"
                            : "text-[#605E77] group-hover:text-[#653EE6] dark:text-[#94A3B8] dark:group-hover:text-[#C4B5FD]"
                        }`}
                        aria-hidden="true"
                      />
                      <span className="truncate">{workflow.buttonLabel}</span>
                    </span>
                    {isSelected && (
                      <span
                        aria-hidden="true"
                        className={`${styles.checkPop} flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#653EE6] text-white dark:bg-[#8B5CF6]`}
                      >
                        <Check className="h-3 w-3" strokeWidth={3} />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            </div>
          </ScrollReveal>

          {/* 2. Right Side: Interactive Lavender Workflow Diagram (spans rows 1–2 on desktop, second on mobile) */}
          <ScrollReveal
            direction="depth"
            delayMs={130}
            durationMs={880}
            className="lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-center"
          >
            <div className="snx-scroll-media">
              <div key={activeId} className="snx-panel-swap">
                <StudioWorkflowDiagram workflow={activeWorkflow} />
              </div>
            </div>
          </ScrollReveal>

          {/* 3. CTA Button (below selectors on desktop, below diagram on mobile) */}
          <ScrollReveal
            direction="up"
            delayMs={140}
            className="flex justify-center lg:col-start-1 lg:row-start-2 lg:justify-start lg:self-start"
          >
            <Link
              href={showRegisterOnWebsite ? "/register?step=1" : "/contact?intent=demo"}
              className="snx-btn-shine snx-tap group inline-flex h-[54px] items-center justify-center gap-2.5 rounded-full bg-[#653EE6] px-8 text-[15px] font-bold text-white shadow-[0_14px_30px_rgba(101,62,230,0.34)] hover:-translate-y-0.5 hover:bg-[#5025d1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#653EE6] focus-visible:ring-offset-2 dark:focus-visible:ring-[#A78BFA] dark:focus-visible:ring-offset-[#07091A]"
            >
              <span>{showRegisterOnWebsite ? "Try Automation Studio" : "Request Studio Demo"}</span>
              <ArrowRight
                className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1"
                aria-hidden="true"
              />
            </Link>
          </ScrollReveal>
        </div>
      </div>
    </section>
  );
}
