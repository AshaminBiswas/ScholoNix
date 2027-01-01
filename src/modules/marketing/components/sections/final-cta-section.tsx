"use client";

import React from "react";
import Link from "next/link";
import { useWebsiteConfig } from "@/components/marketing/website-config-provider";

export function FinalCtaSection() {
  const { showRegisterOnWebsite } = useWebsiteConfig();

  return (
    <section
      aria-labelledby="final-cta-heading"
      data-spotlight
      className="snx-scroll-chapter-card relative overflow-hidden bg-[#2f1c6a] py-20 text-center text-white dark:border-t dark:border-[#3D2C7A]"
    >
      <div
        className="snx-stagger-cinema relative z-10 mx-auto max-w-3xl px-4 sm:px-6 lg:px-8"
        style={{ "--snx-stagger-step": "100ms" } as React.CSSProperties}
      >
        <h2
          id="final-cta-heading"
          className="text-[clamp(2rem,3.6vw,3.1rem)] font-bold leading-[1.12] tracking-[-0.025em] text-white"
        >
          Ready to Modernize Your School?
        </h2>
        <p className="mx-auto mt-4 max-w-xl text-base leading-relaxed text-[#D4CDF0] sm:text-lg">
          Bring admissions, attendance, automated fee receipts, 12-theme report cards,
          and encrypted calling together on one secure cloud platform.
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
          {showRegisterOnWebsite && (
            <Link
              href="/register?step=1"
              className="snx-btn-shine inline-flex h-[50px] items-center justify-center rounded-[8px] bg-[#673de6] px-8 text-sm font-bold text-white shadow-[0_12px_30px_rgba(103,61,230,0.42)] hover:-translate-y-0.5 hover:bg-[#5025d1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C4B5FD]"
            >
              Get Started Today
            </Link>
          )}
          <Link
            href="/contact?intent=demo"
            className={
              showRegisterOnWebsite
                ? "snx-tap inline-flex h-[50px] items-center justify-center rounded-[8px] border border-white/25 bg-white/8 px-8 text-sm font-semibold text-white transition-all hover:bg-white/15"
                : "snx-btn-shine inline-flex h-[50px] items-center justify-center rounded-[8px] bg-[#673de6] px-8 text-sm font-bold text-white shadow-[0_12px_30px_rgba(103,61,230,0.42)] hover:-translate-y-0.5 hover:bg-[#5025d1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C4B5FD]"
            }
          >
            Book a Demo
          </Link>
        </div>
      </div>
    </section>
  );
}