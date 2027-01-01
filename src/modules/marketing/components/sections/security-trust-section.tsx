"use client";

import React from "react";
import Image from "next/image";
import Link from "next/link";
import { Check } from "lucide-react";
import { useWebsiteConfig } from "@/components/marketing/website-config-provider";

const SECURITY_CHECKLIST = [
  "India DPDP Act 2023-ready controls, IT Act 2000 & CERT-In practices",
  "PostgreSQL Row-Level Security (RLS) isolates every school tenant",
  "Private Cloudflare R2 storage with signed URLs & magic-byte scans",
  "TLS 1.3 in transit, distributed rate limits & automatic IP blocking",
];

const TRUST_HIGHLIGHTS = [
  { value: "4", label: "Protected Portals" },
  { value: "RLS", label: "Tenant Isolation" },
  { value: "100 MB", label: "Scanned R2 Vault" },
];

export function SecurityTrustSection() {
  const { showRegisterOnWebsite } = useWebsiteConfig();

  return (
    <section
      id="security"
      aria-labelledby="security-band-heading"
      className="bg-[#f5f5f8] py-4 dark:bg-[#0B0E23] sm:py-8 lg:py-12"
    >
      <div className="mx-auto max-w-[1400px] px-2 sm:px-6 lg:px-8">
        {/* Inner Royal Purple #2f1c6a Rounded Container */}
        <div
          data-spotlight
          className="snx-scroll-chapter-card relative overflow-clip rounded-[22px] bg-[#2f1c6a] px-4 py-7 text-white shadow-[0_28px_70px_rgba(47,28,106,0.28)] dark:border dark:border-[#4C3599]/60 dark:bg-[#1E1348] sm:rounded-[28px] sm:px-8 sm:py-10 lg:px-14 lg:py-12"
        >
          <div className="relative z-10 grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-10">
            {/* CONTENT COLUMN (Right on desktop, First on mobile) */}
            <div
              className="snx-stagger-cinema space-y-5 lg:order-2 lg:col-span-6"
              style={{ "--snx-stagger-step": "95ms" } as React.CSSProperties}
            >
              <h2
                id="security-band-heading"
                className="text-[clamp(1.65rem,2.9vw,2.55rem)] font-bold leading-[1.12] tracking-[-0.025em] text-white"
              >
                Why ScholoNix Stands Out
              </h2>

              <p className="max-w-lg text-sm leading-[1.65] text-[#D1CAE8] sm:text-base">
                Engineered for Indian K-12 schools, CBSE/ICSE/State Board institutions,
                and multi-campus trusts—with DPDP Act 2023-ready safeguards, tenant-level
                PostgreSQL RLS, and signed private cloud storage.
              </p>

              <ul className="space-y-2.5 pt-1">
                {SECURITY_CHECKLIST.map((item) => (
                  <li
                    key={item}
                    className="snx-micro-row group flex items-start gap-2.5 text-sm font-medium text-white sm:text-[15px]"
                  >
                    <Check
                      className="mt-0.5 h-4 w-4 shrink-0 text-white transition-transform duration-200 group-hover:scale-125 group-hover:text-[#6EE7B7]"
                      strokeWidth={2.8}
                      aria-hidden="true"
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>

              <div className="flex flex-wrap items-center gap-4 pt-2">
                <Link
                  href={showRegisterOnWebsite ? "/register?step=1" : "/contact?intent=demo"}
                  className="snx-btn-shine inline-flex h-[48px] items-center justify-center rounded-full bg-[#673de6] px-8 text-sm font-bold text-white shadow-[0_12px_28px_rgba(103,61,230,0.45)] hover:-translate-y-0.5 hover:bg-[#5025d1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C4B5FD]"
                >
                  {showRegisterOnWebsite ? "Sign Up Now" : "Book a Demo"}
                </Link>
                <Link
                  href="/security"
                  className="snx-link-underline text-sm font-semibold text-[#DDD6FE] transition-colors hover:text-white"
                >
                  Security Details
                </Link>
              </div>

              {/* Honest Architecture Highlights (replaces fabricated user/review counts) */}
              <div className="flex flex-wrap items-center gap-5 border-t border-white/15 pt-5">
                {TRUST_HIGHLIGHTS.map((stat) => (
                  <div key={stat.label}>
                    <p className="text-xl font-extrabold tracking-tight text-white tabular-nums sm:text-2xl">
                      {stat.value}
                    </p>
                    <p className="text-[11px] font-medium text-[#CFC8EC]">
                      {stat.label}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* CLEAN PHOTO COLUMN (Left on desktop, Second on mobile — zero overlays/cards/diagram) */}
            <div className="snx-scroll-media relative mx-auto flex w-full max-w-[520px] items-end justify-center lg:order-1 lg:col-span-6">
              <Image
                src="/images/security-educator.webp"
                alt="Smiling educator working on a laptop representing ScholoNix data protection"
                width={840}
                height={840}
                priority={false}
                sizes="(max-width: 639px) 90vw, (max-width: 1023px) 480px, 520px"
                className="h-auto w-full select-none object-contain object-bottom"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
