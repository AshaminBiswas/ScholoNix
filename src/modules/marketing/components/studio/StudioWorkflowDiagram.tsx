"use client";

import React from "react";
import {
  Archive,
  CheckCircle2,
  Download,
  FileCheck2,
  FileText,
  Folder,
  Layers,
  Palette,
  Pencil,
  Phone,
  PhoneCall,
  Receipt,
  Send,
  ShieldCheck,
  Sparkles,
  Users,
  Video,
  Wallet,
} from "lucide-react";
import type { StudioStep, StudioWorkflowConfig } from "./studio-data";
import { StudioIllustration } from "./StudioIllustration";
import styles from "./studio.module.css";

interface StudioWorkflowDiagramProps {
  workflow: StudioWorkflowConfig;
}

const STEP_ICON_MAP = {
  pencil: Pencil,
  palette: Palette,
  "file-text": FileText,
  wallet: Wallet,
  sparkles: Sparkles,
  download: Download,
  users: Users,
  phone: Phone,
  video: Video,
  folder: Folder,
  shield: ShieldCheck,
  send: Send,
} as const;

const HEADER_ICON_MAP = {
  "graduation-cap": Layers,
  receipt: Receipt,
  video: Video,
  folder: Folder,
} as const;

const OUTPUT_ICON_MAP = {
  archive: Archive,
  "file-check": FileCheck2,
  "phone-call": PhoneCall,
  "cloud-check": CheckCircle2,
} as const;

const TONE_CLASSES: Record<StudioStep["tone"], string> = {
  lavender: "bg-[#EFEAFE] text-[#653EE6] dark:bg-[#271E54] dark:text-[#C4B5FD]",
  amber: "bg-[#FFF3DC] text-[#D97706] dark:bg-[#3A2811] dark:text-[#FBBF24]",
  mint: "bg-[#E2F7F2] text-[#09AD91] dark:bg-[#0E2F2A] dark:text-[#4ADE80]",
  sky: "bg-[#E0F2FE] text-[#0284C7] dark:bg-[#0F2A42] dark:text-[#38BDF8]",
};

export function StudioWorkflowDiagram({ workflow }: StudioWorkflowDiagramProps) {
  const HeaderIcon = HEADER_ICON_MAP[workflow.buttonIcon];
  const OutputIcon = OUTPUT_ICON_MAP[workflow.outputIcon];

  return (
    <div
      className={`${styles.dottedSurface} relative overflow-hidden rounded-[28px] bg-[#EFEAFE] p-4 dark:border dark:border-[#2C2456] dark:bg-[#14102E] sm:rounded-[36px] sm:p-8 lg:p-10`}
    >
      {/* Decorative translucent purple circle */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 h-[330px] w-[330px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#C7B8FC]/55 dark:bg-[#653EE6]/22 sm:h-[400px] sm:w-[400px]"
      />

      {/* Colorful Elliptical Gradient Orbit (#FFB845 -> #FF638A -> #8960FF -> #1ED5DD) */}
      <svg
        aria-hidden="true"
        viewBox="0 0 640 420"
        className={`${styles.orbitDrift} pointer-events-none absolute inset-0 h-full w-full`}
        fill="none"
      >
        <defs>
          <linearGradient id="studioOrbitGrad" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#FFB845" />
            <stop offset="32%" stopColor="#FF638A" />
            <stop offset="66%" stopColor="#8960FF" />
            <stop offset="100%" stopColor="#1ED5DD" />
          </linearGradient>
        </defs>
        <ellipse
          cx="320"
          cy="210"
          rx="295"
          ry="138"
          stroke="url(#studioOrbitGrad)"
          strokeWidth="8"
          strokeLinecap="round"
        />
      </svg>

      {/* Small 4-point decorative sparkle stars */}
      <svg
        aria-hidden="true"
        viewBox="0 0 28 28"
        className="pointer-events-none absolute left-5 top-8 h-7 w-7 text-[#653EE6] sm:left-7 sm:top-10"
        fill="currentColor"
      >
        <path d="M14 0 L17 11 L28 14 L17 17 L14 28 L11 17 L0 14 L11 11 Z" />
      </svg>
      <svg
        aria-hidden="true"
        viewBox="0 0 20 20"
        className="pointer-events-none absolute left-3 top-14 h-4 w-4 text-[#7952FF]/70 sm:left-4 sm:top-16"
        fill="currentColor"
      >
        <path d="M10 0 L12 8 L20 10 L12 12 L10 20 L8 12 L0 10 L8 8 Z" />
      </svg>
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        className="pointer-events-none absolute bottom-14 right-5 h-6 w-6 text-[#653EE6]/85 sm:bottom-16 sm:right-7"
        fill="currentColor"
      >
        <path d="M12 0 L14.5 9.5 L24 12 L14.5 14.5 L12 24 L9.5 14.5 L0 12 L9.5 9.5 Z" />
      </svg>

      {/* Keyed content wrapper for smooth workflow swap animations */}
      <div key={workflow.id} className={`${styles.workflowSwap} relative z-10`}>
        {/* Floating White Workflow Card */}
        <div
          role="tabpanel"
          aria-labelledby={`studio-tab-${workflow.id}`}
          className="relative rounded-[24px] border border-[#E4E1F3] bg-white p-5 shadow-[0_24px_56px_rgba(39,31,80,0.14)] dark:border-[#2F375E] dark:bg-[#11152D] dark:shadow-[0_26px_62px_rgba(0,0,0,0.48)] sm:p-6"
        >
          {/* Card Header */}
          <div className="flex items-center gap-3.5 border-b border-[#EFEAFE] pb-4 dark:border-[#252C49]">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] bg-gradient-to-br from-[#653EE6] to-[#7952FF] text-white shadow-[0_8px_18px_rgba(101,62,230,0.34)]">
              <HeaderIcon className="h-6 w-6" aria-hidden="true" />
            </span>
            <div>
              <h3 className="text-[20px] font-bold leading-tight text-[#271F50] dark:text-[#F8FAFF] sm:text-[23px]">
                {workflow.cardTitle}
              </h3>
              <p className="mt-0.5 text-xs font-medium text-[#605E77] dark:text-[#A5B0C8] sm:text-sm">
                {workflow.cardSubtitle}
              </p>
            </div>
          </div>

          {/* Steps (left) + Dynamic Illustration (right) */}
          <div className="mt-5 grid grid-cols-1 items-center gap-6 sm:grid-cols-[1.1fr_0.9fr]">
            {/* 3 Staggered Processing Steps with vertical dashed line */}
            <ol className="relative space-y-4">
              {workflow.steps.map((step, idx) => {
                const StepIcon = STEP_ICON_MAP[step.icon];
                const isLast = idx === workflow.steps.length - 1;
                return (
                  <li
                    key={step.id}
                    className={`${styles.stepReveal} relative flex items-start gap-3.5`}
                    style={{ animationDelay: `${idx * 90}ms` }}
                  >
                    {!isLast && (
                      <span
                        aria-hidden="true"
                        className="absolute left-[19px] top-10 h-[26px] w-px border-l-2 border-dashed border-[#A78BFA]/70"
                      />
                    )}
                    <span
                      className={`relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${TONE_CLASSES[step.tone]}`}
                    >
                      <StepIcon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="pt-0.5">
                      <p className="text-[15px] font-semibold leading-snug text-[#271F50] dark:text-[#F8FAFF] sm:text-[16px]">
                        {step.title}
                      </p>
                      <p className="mt-0.5 text-[13px] text-[#605E77] dark:text-[#A5B0C8]">
                        {step.detail}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>

            {/* Dynamic Miniature Illustration + Green Completion Checkmark */}
            <StudioIllustration
              workflowId={workflow.id}
              completionLabel={workflow.completionLabel}
            />
          </div>

          {/* Anchor dot for bottom dashed connector */}
          <span
            aria-hidden="true"
            className="absolute -bottom-[6px] left-12 hidden h-3 w-3 rounded-full bg-[#653EE6] ring-4 ring-white dark:ring-[#11152D] sm:block"
          />
        </div>

        {/* Animated Dashed Curved Connector Arrow + Purple Output Card */}
        <div className="relative mt-4 flex flex-col items-stretch sm:mt-5 sm:flex-row sm:items-end sm:pl-12">
          {/* Desktop Curved Dashed SVG Connector */}
          <svg
            aria-hidden="true"
            viewBox="0 0 110 74"
            className="pointer-events-none -mt-5 hidden h-[74px] w-[104px] shrink-0 sm:block"
            fill="none"
          >
            <path
              d="M6 0 V32 Q6 56 30 56 H94"
              stroke="#653EE6"
              strokeWidth="2.5"
              strokeLinecap="round"
              className={styles.connectorDash}
            />
            <path
              d="M86 48 L96 56 L86 64"
              stroke="#653EE6"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>

          {/* Mobile Vertical Connector */}
          <div aria-hidden="true" className="mx-auto mb-2 h-6 w-px border-l-2 border-dashed border-[#653EE6] sm:hidden" />

          {/* Connected Purple Output Card */}
          <div className="flex flex-1 items-center gap-3.5 rounded-[20px] bg-gradient-to-r from-[#653EE6] to-[#5630D4] px-5 py-4 text-white shadow-[0_18px_36px_rgba(101,62,230,0.38)]">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] bg-white/18 text-white backdrop-blur-sm">
              <OutputIcon className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[16px] font-bold leading-snug text-white sm:text-[18px]">
                {workflow.outputTitle}
              </p>
              <p className="text-[13px] text-[#E6E0FA] sm:text-[14px]">
                {workflow.outputSubtitle}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
