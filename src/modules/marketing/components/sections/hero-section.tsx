"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Cloud,
  CodeXml,
  PlayCircle,
  Zap,
} from "lucide-react";
import { HeroDashboardVisual } from "../hero-dashboard-visual";

interface HeroSectionProps {
  allowTrialWithoutCard?: boolean;
  defaultTrialDays?: number;
}

export function HeroSection({
  allowTrialWithoutCard = true,
  defaultTrialDays = 14,
}: HeroSectionProps) {
  void allowTrialWithoutCard;
  void defaultTrialDays;

  return (
    <section
      id="top"
      className="sx-hero-bg relative overflow-x-clip pt-6 pb-16 sm:pt-8 sm:pb-20 lg:pt-10 lg:pb-24"
    >
      {/* Subtle 48px technical grid backdrop */}
      <div
        aria-hidden="true"
        className="sx-tech-grid pointer-events-none absolute inset-0"
      />

      {/* Ambient GPU-accelerated floating lighting */}
      <div
        aria-hidden="true"
        className="animate-orb-a pointer-events-none absolute -top-24 right-[8%] h-72 w-72 rounded-full bg-[#8B3DFF]/15 blur-3xl dark:bg-[#635BFF]/18"
      />
      <div
        aria-hidden="true"
        className="animate-orb-b pointer-events-none absolute top-[28%] left-[4%] h-72 w-72 rounded-full bg-[#2400FF]/10 blur-3xl dark:bg-[#8B5CF6]/14"
      />

      <div className="relative mx-auto flex max-w-7xl flex-col items-center px-4 text-center sm:px-6 lg:px-8">
        {/* Main Display Headline */}
        <h1 className="animate-hero-headline max-w-4xl text-balance text-[clamp(2.25rem,5.8vw,4.5rem)] font-extrabold leading-[1.06] tracking-[-0.035em] text-[#0B1035] dark:text-[#F8FAFF]">
          Run Your Entire School.
          <br />
          <span className="sx-hero-text-gradient animate-gradient-flow">
            From One Powerful Platform.
          </span>
        </h1>

        {/* Concise Description */}
        <p className="animate-hero-subtitle mt-5 max-w-[720px] text-pretty text-base leading-[1.65] text-[#475569] dark:text-[#CBD5E1] sm:text-lg lg:text-[19px]">
          Manage admissions, attendance, academics, fees, staff and parent communication
          with one connected, cloud-based school management platform.
        </p>

        {/* Primary & Secondary CTAs */}
        <div className="mt-7 flex w-full flex-col items-center justify-center gap-3.5 sm:w-auto sm:flex-row">
          <Link
            id="hero-register-btn"
            href="/register?step=1"
            className="animate-hero-btn-primary sx-btn-gradient group relative inline-flex h-[54px] w-full items-center justify-center gap-2.5 overflow-hidden rounded-[12px] px-7 text-[15px] font-bold text-white transition-transform duration-200 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B3DFF] focus-visible:ring-offset-2 dark:focus-visible:ring-[#B6A1FF] dark:focus-visible:ring-offset-[#07091A] sm:w-auto"
          >
            <span
              aria-hidden="true"
              className="animate-btn-shimmer pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/30 to-transparent"
            />
            <span className="relative z-10">Get Started</span>
            <ArrowRight
              className="relative z-10 h-[18px] w-[18px] transition-transform duration-200 group-hover:translate-x-1"
              aria-hidden="true"
            />
          </Link>

          <a
            id="hero-explore-btn"
            href="#product-tour"
            className="animate-hero-btn-secondary inline-flex h-[54px] w-full items-center justify-center gap-2.5 rounded-[12px] border border-[#DDD6FE] bg-white px-7 text-[15px] font-semibold text-[#0B1035] shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-[#7952FF] hover:bg-[#F5F3FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B3DFF] dark:border-[#29304D] dark:bg-[#11152D] dark:text-[#F8FAFF] dark:hover:border-[#51458A] dark:hover:bg-[#181D3A] sm:w-auto"
          >
            <PlayCircle className="h-[18px] w-[18px] text-[#7200FF] dark:text-[#B5A3FF]" aria-hidden="true" />
            <span>Explore Product</span>
          </a>
        </div>

        {/* Supporting Trust Points */}
        <div className="animate-hero-checklist mt-6 mb-10 flex flex-wrap items-center justify-center gap-x-7 gap-y-2.5 sm:mb-12">
          <div className="inline-flex items-center gap-2 text-[13px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
            <Zap className="h-4 w-4 text-[#7200FF] dark:text-[#B5A3FF]" aria-hidden="true" />
            <span>Quick Setup</span>
          </div>
          <div className="inline-flex items-center gap-2 text-[13px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
            <CodeXml className="h-4 w-4 text-[#7200FF] dark:text-[#B5A3FF]" aria-hidden="true" />
            <span>No Coding Required</span>
          </div>
          <div className="inline-flex items-center gap-2 text-[13px] font-semibold text-[#0B1035] dark:text-[#F8FAFF]">
            <Cloud className="h-4 w-4 text-[#7200FF] dark:text-[#B5A3FF]" aria-hidden="true" />
            <span>Cloud-Based Access</span>
          </div>
        </div>

        {/* Interactive Browser-Framed Dashboard Showcase */}
        <HeroDashboardVisual />
      </div>
    </section>
  );
}
