"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";
import { BrandLogo } from "@/components/ui/brand-logo";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { ResourcesDropdown, MobileResourcesMenu } from "./resources-dropdown";

interface MarketingHeaderProps {
  activePath?: "/" | "/features" | "/for-schools" | "/pricing" | "/security" | "/about" | "/contact";
}

const NAV_LINKS: Array<{
  href: "/features" | "/for-schools" | "/pricing" | "/security";
  label: string;
}> = [
  { href: "/features", label: "Features" },
  { href: "/for-schools", label: "For Schools" },
  { href: "/pricing", label: "Pricing" },
  { href: "/security", label: "Security" },
];

export function MarketingHeader({ activePath = "/" }: MarketingHeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [mobileMenuOpen]);

  return (
    <header className="sticky top-0 z-50 border-b border-[#E2E8F0]/80 bg-white/88 backdrop-blur-xl transition-colors dark:border-[#2E2A69]/80 dark:bg-[#0B0F24]/88">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <BrandLogo className="h-8 sm:h-9 shrink-0" />

        <nav
          aria-label="Primary"
          className="hidden items-center gap-7 text-sm font-semibold text-[#475569] dark:text-[#CBD5E1] md:flex"
        >
          {NAV_LINKS.map((item) => {
            const isActive = activePath === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] rounded-md px-1 py-0.5 ${
                  isActive
                    ? "text-[#6D28D9] dark:text-[#A78BFA]"
                    : "hover:text-[#0F172A] dark:hover:text-[#F8FAFC]"
                }`}
                aria-current={isActive ? "page" : undefined}
              >
                {item.label}
              </Link>
            );
          })}
          <ResourcesDropdown />
        </nav>

        <div className="flex items-center gap-2 sm:gap-3">
          <ThemeToggle />

          <Link
            href="/login"
            className="hidden rounded-lg px-3 py-2 text-sm font-semibold text-[#334155] transition-colors duration-150 hover:bg-[#F1F5F9] hover:text-[#0F172A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] dark:text-[#CBD5E1] dark:hover:bg-[#1E1B4B] dark:hover:text-[#F8FAFC] md:inline-flex"
          >
            Sign In
          </Link>

          <Link
            href="/register?step=1"
            className="hidden items-center justify-center rounded-[10px] bg-gradient-to-r from-[#7C3AED] to-[#3B82F6] px-4 py-2 text-sm font-bold text-white shadow-[0_6px_18px_rgba(124,58,237,0.28)] transition-all duration-150 hover:brightness-110 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#0B0F24] sm:inline-flex"
          >
            Start Free Trial
          </Link>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] border border-[#E2E8F0] bg-white text-[#0F172A] shadow-xs transition-colors hover:bg-[#F1F5F9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] dark:border-[#2E2A69] dark:bg-[#111827] dark:text-[#F8FAFC] dark:hover:bg-[#1E1B4B] md:hidden"
            aria-label="Toggle Navigation Menu"
            aria-expanded={mobileMenuOpen}
            aria-controls="marketing-mobile-nav"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <div
          id="marketing-mobile-nav"
          className="border-t border-[#E2E8F0] bg-white/98 px-4 pt-3 pb-5 shadow-xl backdrop-blur-xl dark:border-[#2E2A69] dark:bg-[#0B0F24]/98 md:hidden"
        >
          <nav
            aria-label="Mobile"
            className="flex flex-col space-y-1 text-sm font-semibold text-[#1E293B] dark:text-[#F8FAFC]"
          >
            {NAV_LINKS.map((item) => {
              const isActive = activePath === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`rounded-[10px] px-3 py-2.5 transition-colors ${
                    isActive
                      ? "bg-[#F1F5F9] text-[#6D28D9] dark:bg-[#1E1B4B] dark:text-[#A78BFA]"
                      : "hover:bg-[#F1F5F9] hover:text-[#6D28D9] dark:hover:bg-[#1E1B4B] dark:hover:text-[#A78BFA]"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
            <MobileResourcesMenu onItemClick={() => setMobileMenuOpen(false)} />
          </nav>

          <div className="mt-4 flex flex-col gap-2.5 border-t border-[#E2E8F0] pt-4 dark:border-[#2E2A69]">
            <Link
              href="/login"
              onClick={() => setMobileMenuOpen(false)}
              className="flex w-full items-center justify-center rounded-[10px] border border-[#E2E8F0] bg-white py-2.5 text-sm font-semibold text-[#0F172A] transition-colors hover:bg-[#F1F5F9] dark:border-[#2E2A69] dark:bg-[#111827] dark:text-[#F8FAFC] dark:hover:bg-[#1E1B4B]"
            >
              Sign In
            </Link>
            <Link
              href="/register?step=1"
              onClick={() => setMobileMenuOpen(false)}
              className="flex w-full items-center justify-center rounded-[10px] bg-gradient-to-r from-[#7C3AED] to-[#3B82F6] py-2.5 text-sm font-bold text-white shadow-md"
            >
              Start Free Trial &rarr;
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
