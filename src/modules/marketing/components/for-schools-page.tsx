"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  GraduationCap,
  Layers,
  ShieldCheck,
  Smartphone,
  Users,
} from "lucide-react";
import { useWebsiteConfig } from "@/components/marketing/website-config-provider";
import { MarketingHeader } from "./marketing-header";
import { MarketingFooter } from "./marketing-footer";
import { MarketingPageHero } from "./marketing-page-hero";
import { ScrollReveal } from "./scroll-reveal";
import { FinalCtaSection } from "./sections/final-cta-section";

const SCHOOL_TYPES = [
  {
    title: "K-12 Private Schools",
    desc: "Unify admissions, attendance, automated fee receipts, exams, and 12-theme report cards under one roof.",
    icon: GraduationCap,
  },
  {
    title: "CBSE, ICSE & State Boards",
    desc: "Flexible grading rules, scholastic/co-scholastic remarks, and board-ready result export packages.",
    icon: Layers,
  },
  {
    title: "Multi-Campus Trusts",
    desc: "Keep every school branch strictly isolated with PostgreSQL RLS while overseeing operations centrally.",
    icon: Building2,
  },
  {
    title: "Connected School Families",
    desc: "Give parents, students, teachers, and drivers focused apps in English, Hindi, Bengali, and Arabic (RTL).",
    icon: Smartphone,
  },
];

const WORKFLOW_POINTS = [
  "Role-scoped dashboards for Principals, Admins, Accountants, Teachers, Parents & Students",
  "Exact minor-unit fee ledgers with instant PDF receipts and reconciliation trails",
  "Background report card PDF generation across 12 customizable school themes",
  "Encrypted 1-to-1 and teacher-only group voice/video calling with Bluetooth support",
  "100 MB private Cloudflare R2 vault for homework, circulars, and voice notes",
  "Dedicated Driver Route App with checkpoint progress and boarding manifests",
];

export function ForSchoolsPage() {
  const { showRegisterOnWebsite } = useWebsiteConfig();

  return (
    <div className="relative min-h-screen overflow-x-clip bg-white text-[#2f1c6a] transition-colors duration-200 dark:bg-[#07091A] dark:text-[#F8FAFF]">
      <MarketingHeader activePath="/for-schools" />

      <main id="main-content">
        <MarketingPageHero
          badge="Built for Schools & Trusts"
          title="Designed Around How"
          highlight="Real Schools Run."
          description="Whether you manage a single K-12 campus or a multi-branch educational trust, ScholoNix connects academics, finance, communication, and transport cleanly."
          align="center"
        >
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Link
              href={showRegisterOnWebsite ? "/register?step=1" : "/contact?intent=demo"}
              className="snx-btn-shine inline-flex h-12 items-center gap-2 rounded-full bg-[#673de6] px-8 text-sm font-bold text-white shadow-[0_12px_28px_rgba(103,61,230,0.4)] hover:bg-[#5025d1]"
            >
              <span>{showRegisterOnWebsite ? "Start Free Trial" : "Book a Live Demo"}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href="/features"
              className="snx-tap inline-flex h-12 items-center rounded-full border border-white/25 bg-white/10 px-7 text-sm font-semibold text-white hover:bg-white/18"
            >
              Explore All 17 Features
            </Link>
          </div>
        </MarketingPageHero>

        <section className="bg-[#f4f5ff] py-16 dark:bg-[#0B0E23] sm:py-20">
          <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
            <ScrollReveal direction="depth">
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                {SCHOOL_TYPES.map((item) => {
                  const Icon = item.icon;
                  return (
                    <article
                      key={item.title}
                      className="snx-card-interactive flex items-start gap-5 rounded-[24px] border border-[#e2e0ef] bg-white p-7 shadow-sm dark:border-[#29304D] dark:bg-[#11152D]"
                    >
                      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[16px] bg-[#eaeaff] text-[#5025d1] dark:bg-[#1D183D] dark:text-[#C4B5FD]">
                        <Icon className="h-6 w-6" aria-hidden="true" />
                      </span>
                      <div>
                        <h2 className="text-lg font-bold text-[#24184d] dark:text-[#F8FAFF]">
                          {item.title}
                        </h2>
                        <p className="mt-2 text-sm leading-relaxed text-[#475569] dark:text-[#A5B0C8]">
                          {item.desc}
                        </p>
                      </div>
                    </article>
                  );
                })}
              </div>
            </ScrollReveal>

            <ScrollReveal direction="up" className="mt-12">
              <div className="rounded-[28px] border border-[#e2e0ef] bg-white p-7 shadow-sm dark:border-[#29304D] dark:bg-[#11152D] sm:p-10">
                <div className="flex items-center gap-2.5 text-sm font-bold text-[#673de6] dark:text-[#A78BFA]">
                  <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                  <span>Included Across Every Core School Flow</span>
                </div>
                <h2 className="mt-2 text-2xl font-bold text-[#24184d] dark:text-[#F8FAFF] sm:text-3xl">
                  Everything Your Campus Team Needs Daily
                </h2>
                <ul className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
                  {WORKFLOW_POINTS.map((point) => (
                    <li
                      key={point}
                      className="flex items-start gap-2.5 text-sm leading-relaxed text-[#475569] dark:text-[#CBD5E1]"
                    >
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#673de6] dark:text-[#A78BFA]" aria-hidden="true" />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>

                <div className="mt-8 flex flex-wrap gap-3">
                  <Link
                    href="/pricing"
                    className="snx-btn-shine inline-flex h-11 items-center gap-2 rounded-full bg-[#673de6] px-6 text-sm font-bold text-white hover:bg-[#5025d1]"
                  >
                    <Users className="h-4 w-4" aria-hidden="true" />
                    <span>View Pricing Plans</span>
                  </Link>
                  <Link
                    href="/security"
                    className="snx-tap inline-flex h-11 items-center rounded-full border border-[#e2e0ef] px-6 text-sm font-bold text-[#24184d] hover:bg-[#EFEAFE] dark:border-[#29304D] dark:text-[#F8FAFF]"
                  >
                    Review Security Architecture
                  </Link>
                </div>
              </div>
            </ScrollReveal>
          </div>
        </section>

        <ScrollReveal direction="scale">
          <FinalCtaSection />
        </ScrollReveal>
      </main>

      <MarketingFooter />
    </div>
  );
}
