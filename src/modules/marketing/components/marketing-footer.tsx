"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { BrandLogo } from "@/components/ui/brand-logo";

export function MarketingFooter() {
  return (
    <footer className="border-t border-[#E2E8F0] bg-white dark:border-[#2E2A69] dark:bg-[#0B0F24]">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-16">
        <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-12 lg:gap-8">
          {/* Brand Column */}
          <div className="space-y-4 sm:col-span-2 lg:col-span-4">
            <BrandLogo className="h-8 sm:h-9" />
            <p className="max-w-sm text-sm leading-relaxed text-[#475569] dark:text-[#94A3B8]">
              One connected cloud operating system for modern schools—unifying admissions,
              fees, attendance, 12-theme report cards, real-time calling, and multilingual
              mobile apps.
            </p>
            <div className="inline-flex items-center gap-2 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-xs font-semibold text-[#334155] dark:border-[#2E2A69] dark:bg-[#111827] dark:text-[#CBD5E1]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#10B981]" />
              <span>Tenant-Isolated · PostgreSQL RLS & Private R2</span>
            </div>
          </div>

          {/* Product */}
          <div className="space-y-3 lg:col-span-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#0F172A] dark:text-[#F8FAFC]">
              Product
            </h3>
            <ul className="space-y-2.5 text-sm font-medium text-[#475569] dark:text-[#94A3B8]">
              <li>
                <Link href="/features" className="transition-colors hover:text-[#6D28D9] dark:hover:text-[#A78BFA]">
                  Features
                </Link>
              </li>
              <li>
                <Link href="/for-schools" className="transition-colors hover:text-[#6D28D9] dark:hover:text-[#A78BFA]">
                  For Schools
                </Link>
              </li>
              <li>
                <Link href="/pricing" className="transition-colors hover:text-[#6D28D9] dark:hover:text-[#A78BFA]">
                  Pricing
                </Link>
              </li>
              <li>
                <Link href="/#mobile-apps" className="transition-colors hover:text-[#6D28D9] dark:hover:text-[#A78BFA]">
                  Mobile Apps
                </Link>
              </li>
              <li>
                <Link href="/security" className="transition-colors hover:text-[#6D28D9] dark:hover:text-[#A78BFA]">
                  Security
                </Link>
              </li>
            </ul>
          </div>

          {/* Resources */}
          <div className="space-y-3 lg:col-span-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#0F172A] dark:text-[#F8FAFC]">
              Resources
            </h3>
            <ul className="space-y-2.5 text-sm font-medium text-[#475569] dark:text-[#94A3B8]">
              <li>
                <Link href="/blog" className="transition-colors hover:text-[#6D28D9] dark:hover:text-[#A78BFA]">
                  Blog
                </Link>
              </li>
              <li>
                <Link href="/help" className="transition-colors hover:text-[#6D28D9] dark:hover:text-[#A78BFA]">
                  Help Center
                </Link>
              </li>
              <li>
                <Link href="/faqs" className="transition-colors hover:text-[#6D28D9] dark:hover:text-[#A78BFA]">
                  FAQs
                </Link>
              </li>
              <li>
                <Link href="/guides" className="transition-colors hover:text-[#6D28D9] dark:hover:text-[#A78BFA]">
                  Guides
                </Link>
              </li>
              <li>
                <Link href="/api-docs" className="transition-colors hover:text-[#6D28D9] dark:hover:text-[#A78BFA]">
                  API Docs
                </Link>
              </li>
            </ul>
          </div>

          {/* Company */}
          <div className="space-y-3 lg:col-span-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#0F172A] dark:text-[#F8FAFC]">
              Company
            </h3>
            <ul className="space-y-2.5 text-sm font-medium text-[#475569] dark:text-[#94A3B8]">
              <li>
                <Link href="/about" className="transition-colors hover:text-[#6D28D9] dark:hover:text-[#A78BFA]">
                  About Us
                </Link>
              </li>
              <li>
                <Link href="/contact" className="transition-colors hover:text-[#6D28D9] dark:hover:text-[#A78BFA]">
                  Contact & Demo
                </Link>
              </li>
              <li>
                <Link href="/feedback" className="transition-colors hover:text-[#6D28D9] dark:hover:text-[#A78BFA]">
                  Give Feedback
                </Link>
              </li>
              <li>
                <Link href="/login" className="transition-colors hover:text-[#6D28D9] dark:hover:text-[#A78BFA]">
                  Portal Sign In
                </Link>
              </li>
            </ul>
          </div>

          {/* Legal & Get Started */}
          <div className="space-y-3 lg:col-span-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#0F172A] dark:text-[#F8FAFC]">
              Legal
            </h3>
            <ul className="space-y-2.5 text-sm font-medium text-[#475569] dark:text-[#94A3B8]">
              <li>
                <Link href="/privacy" className="transition-colors hover:text-[#6D28D9] dark:hover:text-[#A78BFA]">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link href="/terms" className="transition-colors hover:text-[#6D28D9] dark:hover:text-[#A78BFA]">
                  Terms of Service
                </Link>
              </li>
            </ul>
            <div className="pt-3">
              <Link
                href="/contact?intent=demo"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#6D28D9] transition-colors hover:text-[#7C3AED] dark:text-[#A78BFA] dark:hover:text-[#C4B5FD]"
              >
                <span>Talk to our team</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-[#E2E8F0] pt-6 text-xs text-[#475569] dark:border-[#2E2A69] dark:text-[#94A3B8] sm:flex-row">
          <p className="font-medium">
            &copy; {new Date().getFullYear()} ScholoNix. All rights reserved.
          </p>
          <p className="font-semibold text-[#334155] dark:text-[#CBD5E1]">
            Built for Modern K-12 Schools &amp; Multi-Campus Trusts
          </p>
        </div>
      </div>
    </footer>
  );
}
