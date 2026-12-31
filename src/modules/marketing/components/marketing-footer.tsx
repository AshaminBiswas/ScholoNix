"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ChevronRight,
  Globe,
  HardDrive,
  Languages,
  Layers,
  Lock,
  Mail,
  PhoneCall,
  ShieldCheck,
  Smartphone,
  Tablet,
} from "lucide-react";
import { BrandLogo } from "@/components/ui/brand-logo";

const PLATFORM_STRIP_BADGES = [
  { label: "PostgreSQL RLS", icon: ShieldCheck },
  { label: "Private Cloudflare R2", icon: HardDrive },
  { label: "RealtimeKit Calling", icon: PhoneCall },
  { label: "4 Languages (RTL)", icon: Languages },
  { label: "12 Report Themes", icon: Layers },
  { label: "Tenant Isolated", icon: Lock },
];

export function MarketingFooter() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState("");

  const handleUpdatesSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = email.trim();
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setEmailError("Enter a valid school email address.");
      return;
    }
    setEmailError("");
    router.push(`/contact?intent=demo&email=${encodeURIComponent(trimmed)}` as never);
  };

  return (
    <footer className="border-t border-[#D6E0FA] bg-[#e7edfc] text-[#3F465E] transition-colors dark:border-[#222845] dark:bg-[#090C20] dark:text-[#A5B0C8]">
      <div className="mx-auto max-w-[1360px] px-4 pt-16 pb-10 sm:px-6 lg:px-8">
        {/* Main 4-Column Eskooly-Style Grid */}
        <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-12 lg:gap-8">
          {/* Col 1: Brand & Engagement */}
          <div className="space-y-4 sm:col-span-2 lg:col-span-4">
            <BrandLogo className="h-9" />
            <p className="max-w-sm text-sm leading-relaxed text-[#3F465E] dark:text-[#CBD5E1]">
              ScholoNix unifies admissions, attendance, automated fee receipts, 12-theme
              report cards, encrypted calling, and multilingual mobile apps in one cloud
              platform built for modern K-12 schools.
            </p>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-semibold text-[#2f1c6a] dark:text-[#C4B5FD]">
              <Link href="/about" className="hover:text-[#673de6] dark:hover:text-white">
                About Us
              </Link>
              <Link href="/feedback" className="hover:text-[#673de6] dark:hover:text-white">
                Give Feedback
              </Link>
              <Link href="/security" className="hover:text-[#673de6] dark:hover:text-white">
                Security Architecture
              </Link>
            </div>

            <div className="pt-1">
              <Link
                href="/contact?intent=demo"
                className="snx-btn-shine inline-flex h-10 items-center justify-center rounded-[8px] bg-[#673de6] px-5 text-sm font-semibold text-white shadow-[0_6px_18px_rgba(103,61,230,0.24)] hover:-translate-y-0.5 hover:bg-[#5025d1]"
              >
                Contact Us
              </Link>
            </div>

            {/* Updates / Demo Form (routes honestly to /contact?intent=demo) */}
            <form onSubmit={handleUpdatesSubmit} className="pt-2" noValidate>
              <label
                htmlFor="footer-school-email"
                className="block text-xs font-bold text-[#2f1c6a] dark:text-[#F8FAFF]"
              >
                Get product updates &amp; demo invites
              </label>
              <div className="mt-2 flex max-w-sm flex-col gap-2 sm:flex-row">
                <input
                  id="footer-school-email"
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (emailError) setEmailError("");
                  }}
                  placeholder="principal@yourschool.edu"
                  className="h-10 flex-1 rounded-[8px] border border-[#C6D2F2] bg-white px-3 text-sm text-[#0B1035] placeholder:text-[#64748B] focus:border-[#673de6] focus:outline-none focus:ring-2 focus:ring-[#673de6]/25 dark:border-[#29304D] dark:bg-[#11152D] dark:text-[#F8FAFF] dark:placeholder:text-[#7C83AA]"
                />
                <button
                  type="submit"
                  className="snx-btn-shine group inline-flex h-10 shrink-0 items-center justify-center gap-1 rounded-[8px] bg-[#673de6] px-4 text-sm font-semibold text-white hover:bg-[#5025d1]"
                >
                  <span>Continue</span>
                  <ChevronRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
                </button>
              </div>
              {emailError && (
                <p className="mt-1.5 text-xs font-medium text-[#DC2626] dark:text-[#FB7185]">
                  {emailError}
                </p>
              )}
            </form>
          </div>

          {/* Col 2: Information */}
          <div className="space-y-3 lg:col-span-2">
            <h3 className="text-sm font-bold text-[#2f1c6a] dark:text-[#F8FAFF]">
              Information
            </h3>
            <ul className="space-y-2.5 text-sm font-medium">
              <li>
                <Link href="/features" className="snx-link-underline transition-colors hover:text-[#673de6] dark:hover:text-[#C4B5FD]">
                  Features &amp; Modules
                </Link>
              </li>
              <li>
                <Link href="/for-schools" className="snx-link-underline transition-colors hover:text-[#673de6] dark:hover:text-[#C4B5FD]">
                  For Schools
                </Link>
              </li>
              <li>
                <Link href="/pricing" className="snx-link-underline transition-colors hover:text-[#673de6] dark:hover:text-[#C4B5FD]">
                  Pricing Plans
                </Link>
              </li>
              <li>
                <Link href="/security" className="snx-link-underline transition-colors hover:text-[#673de6] dark:hover:text-[#C4B5FD]">
                  Security
                </Link>
              </li>
              <li>
                <Link href="/blog" className="snx-link-underline transition-colors hover:text-[#673de6] dark:hover:text-[#C4B5FD]">
                  Blog
                </Link>
              </li>
              <li>
                <Link href="/about" className="snx-link-underline transition-colors hover:text-[#673de6] dark:hover:text-[#C4B5FD]">
                  About Us
                </Link>
              </li>
              <li>
                <Link href="/contact" className="snx-link-underline transition-colors hover:text-[#673de6] dark:hover:text-[#C4B5FD]">
                  Contact &amp; Demo
                </Link>
              </li>
              <li>
                <Link href="/login" className="snx-link-underline transition-colors hover:text-[#673de6] dark:hover:text-[#C4B5FD]">
                  Portal Login
                </Link>
              </li>
            </ul>
          </div>

          {/* Col 3: Support stacked over Legal */}
          <div className="space-y-7 lg:col-span-3">
            <div className="space-y-3">
              <h3 className="text-sm font-bold text-[#2f1c6a] dark:text-[#F8FAFF]">
                Support
              </h3>
              <ul className="space-y-2.5 text-sm font-medium">
                <li>
                  <Link href="/help" className="snx-link-underline transition-colors hover:text-[#673de6] dark:hover:text-[#C4B5FD]">
                    Help Center
                  </Link>
                </li>
                <li>
                  <Link href="/guides" className="snx-link-underline transition-colors hover:text-[#673de6] dark:hover:text-[#C4B5FD]">
                    Setup Guides
                  </Link>
                </li>
                <li>
                  <Link href="/faqs" className="snx-link-underline transition-colors hover:text-[#673de6] dark:hover:text-[#C4B5FD]">
                    FAQs
                  </Link>
                </li>
                <li>
                  <Link href="/api-docs" className="snx-link-underline transition-colors hover:text-[#673de6] dark:hover:text-[#C4B5FD]">
                    API Documentation
                  </Link>
                </li>
              </ul>
            </div>

            <div className="space-y-3">
              <h3 className="text-sm font-bold text-[#2f1c6a] dark:text-[#F8FAFF]">
                Legal
              </h3>
              <ul className="space-y-2.5 text-sm font-medium">
                <li>
                  <Link href="/privacy" className="snx-link-underline transition-colors hover:text-[#673de6] dark:hover:text-[#C4B5FD]">
                    Privacy Policy
                  </Link>
                </li>
                <li>
                  <Link href="/terms" className="snx-link-underline transition-colors hover:text-[#673de6] dark:hover:text-[#C4B5FD]">
                    Terms of Service
                  </Link>
                </li>
                <li>
                  <Link href="/feedback" className="snx-link-underline transition-colors hover:text-[#673de6] dark:hover:text-[#C4B5FD]">
                    Submit Feedback
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          {/* Col 4: Mobile Apps, Web Portals & Contact */}
          <div className="space-y-6 lg:col-span-3">
            <div className="space-y-2.5">
              <h3 className="text-sm font-bold text-[#2f1c6a] dark:text-[#F8FAFF]">
                Mobile Apps
              </h3>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1">
                <Link
                  href="/features"
                  className="snx-tap group flex items-center gap-3 rounded-[10px] border border-[#C6D2F2] bg-white/85 px-3.5 py-2.5 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#673de6] hover:bg-white hover:shadow-sm dark:border-[#29304D] dark:bg-[#11152D] dark:hover:border-[#8B5CF6] dark:hover:bg-[#181D3A]"
                >
                  <Smartphone className="h-5 w-5 shrink-0 text-[#673de6] transition-transform duration-200 group-hover:scale-110 dark:text-[#A78BFA]" aria-hidden="true" />
                  <span>
                    <span className="block text-[10px] font-semibold uppercase tracking-wide text-[#555555] dark:text-[#94A3B8]">
                      Android &amp; iOS
                    </span>
                    <span className="block text-xs font-bold text-[#2f1c6a] dark:text-[#F8FAFF]">
                      Campus App
                    </span>
                  </span>
                </Link>
                <Link
                  href="/features"
                  className="snx-tap group flex items-center gap-3 rounded-[10px] border border-[#C6D2F2] bg-white/85 px-3.5 py-2.5 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#673de6] hover:bg-white hover:shadow-sm dark:border-[#29304D] dark:bg-[#11152D] dark:hover:border-[#8B5CF6] dark:hover:bg-[#181D3A]"
                >
                  <Tablet className="h-5 w-5 shrink-0 text-[#673de6] transition-transform duration-200 group-hover:scale-110 dark:text-[#A78BFA]" aria-hidden="true" />
                  <span>
                    <span className="block text-[10px] font-semibold uppercase tracking-wide text-[#555555] dark:text-[#94A3B8]">
                      Safety Mode
                    </span>
                    <span className="block text-xs font-bold text-[#2f1c6a] dark:text-[#F8FAFF]">
                      Driver Route App
                    </span>
                  </span>
                </Link>
              </div>
            </div>

            <div className="space-y-2.5">
              <h3 className="text-sm font-bold text-[#2f1c6a] dark:text-[#F8FAFF]">
                Web Portals
              </h3>
              <div className="flex flex-wrap gap-2">
                {["Admin", "Teacher", "Parent", "Student"].map((portal) => (
                  <Link
                    key={portal}
                    href="/login"
                    className="snx-tap inline-flex items-center gap-1.5 rounded-[8px] border border-[#C6D2F2] bg-white/80 px-2.5 py-1.5 text-xs font-semibold text-[#2f1c6a] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#673de6] hover:text-[#673de6] dark:border-[#29304D] dark:bg-[#11152D] dark:text-[#CBD5E1] dark:hover:border-[#8B5CF6] dark:hover:text-white"
                  >
                    <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{portal}</span>
                  </Link>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-sm font-bold text-[#2f1c6a] dark:text-[#F8FAFF]">
                Contacts
              </h3>
              <Link
                href="/contact"
                className="flex items-center gap-2 text-sm font-medium text-[#3F465E] transition-colors hover:text-[#673de6] dark:text-[#CBD5E1] dark:hover:text-[#C4B5FD]"
              >
                <Mail className="h-4 w-4 text-[#673de6] dark:text-[#A78BFA]" aria-hidden="true" />
                <span>Contact ScholoNix Desk</span>
              </Link>
            </div>
          </div>
        </div>

        {/* Platform Capabilities Strip (Honest, Zero Fake Awards) */}
        <div className="mt-12 grid grid-cols-2 gap-3 border-t border-[#C6D2F2]/80 pt-8 dark:border-[#222845] sm:grid-cols-3 lg:grid-cols-6">
          {PLATFORM_STRIP_BADGES.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.label}
                className="group flex items-center justify-center gap-2 rounded-[10px] border border-[#C6D2F2]/70 bg-white/60 px-3 py-2.5 text-xs font-semibold text-[#3F465E] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#673de6]/50 hover:bg-white/95 hover:shadow-sm dark:border-[#29304D] dark:bg-[#11152D]/80 dark:text-[#CBD5E1] dark:hover:border-[#8B5CF6]/60 dark:hover:bg-[#181D3A]"
              >
                <Icon className="h-3.5 w-3.5 shrink-0 text-[#673de6] transition-transform duration-200 group-hover:scale-115 dark:text-[#A78BFA]" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </div>
            );
          })}
        </div>

        {/* Copyright Bottom Bar */}
        <div className="mt-8 flex flex-col items-center justify-between gap-3 border-t border-[#C6D2F2]/80 pt-6 text-xs text-[#3F465E] dark:border-[#222845] dark:text-[#94A3B8] sm:flex-row">
          <p className="font-medium">
            Copyright &copy; {new Date().getFullYear()} ScholoNix. All rights reserved.
          </p>
          <p className="font-semibold text-[#2f1c6a] dark:text-[#C4B5FD]">
            Built for Modern K-12 Schools &amp; Multi-Campus Trusts
          </p>
        </div>
      </div>
    </footer>
  );
}