"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  Building2,
  ChevronDown,
  FileText,
  GraduationCap,
  HelpCircle,
  Layers,
  Lock,
  Menu,
  MessageCircleQuestion,
  PhoneCall,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { BrandLogo } from "@/components/ui/brand-logo";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { useWebsiteConfig } from "@/components/marketing/website-config-provider";
import headerStyles from "./marketing-header.module.css";

interface MarketingHeaderProps {
  activePath?:
    | "/"
    | "/features"
    | "/features/mobile"
    | "/for-schools"
    | "/pricing"
    | "/security"
    | "/about"
    | "/contact";
}

type DropdownId = "products" | "explore" | "support" | null;

const CLOUD_SOLUTIONS = [
  {
    title: "School ERP Cloud",
    desc: "Admissions, attendance, fees & exams",
    href: "/features",
    badge: "Core",
    icon: GraduationCap,
  },
  {
    title: "Mobile Apps (EN · HI · BN · AR)",
    desc: "Parent, Teacher & Driver apps",
    href: "/features/mobile",
    badge: "Included",
    icon: Smartphone,
  },
  {
    title: "Calling & 100 MB Chat",
    desc: "P2P, group calls & private R2 vault",
    href: "/features/homework-materials",
    badge: "Live",
    icon: PhoneCall,
  },
  {
    title: "12-Theme Report Cards",
    desc: "Auto PDF studio & bulk class export",
    href: "/features/report-cards-certificates",
    badge: "Studio",
    icon: Layers,
  },
];

const PLATFORM_OPTIONS = [
  {
    title: "For K-12 Schools",
    desc: "CBSE, ICSE, IB & State Boards",
    href: "/for-schools",
    badge: "Popular",
    icon: Building2,
  },
  {
    title: "Plans & Pricing",
    desc: "Transparent monthly & annual tiers",
    href: "/pricing",
    badge: "Live",
    icon: Sparkles,
  },
  {
    title: "Security & Isolation",
    desc: "PostgreSQL RLS, rate limits & R2",
    href: "/security",
    badge: "RLS",
    icon: ShieldCheck,
  },
];

const EXPLORE_ITEMS = [
  {
    title: "Features & Modules",
    desc: "Inspect every module built into ScholoNix",
    href: "/features",
    icon: Layers,
  },
  {
    title: "Blog & Insights",
    desc: "Best practices for modern school ops",
    href: "/blog",
    icon: FileText,
  },
  {
    title: "Our Story",
    desc: "Learn why schools switch to ScholoNix",
    href: "/about",
    icon: Users,
  },
];

const SUPPORT_ITEMS = [
  {
    title: "Help Center",
    desc: "Setup articles and common workflows",
    href: "/help",
    icon: HelpCircle,
  },
  {
    title: "Setup Guides",
    desc: "Step-by-step onboarding walkthroughs",
    href: "/guides",
    icon: BookOpen,
  },
  {
    title: "FAQs",
    desc: "Quick answers on billing & security",
    href: "/faqs",
    icon: MessageCircleQuestion,
  },
];

export function MarketingHeader({ activePath = "/" }: MarketingHeaderProps) {
  const { showLoginOnWebsite, showRegisterOnWebsite } = useWebsiteConfig();
  const [openDropdown, setOpenDropdown] = useState<DropdownId>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileExpanded, setMobileExpanded] = useState<DropdownId>("products");
  const [scrolled, setScrolled] = useState(false);
  const navRef = useRef<HTMLDivElement>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastHoverOpenRef = useRef<{ id: DropdownId; at: number }>({ id: null, at: 0 });

  const clearTimer = useCallback(() => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const openMenu = useCallback(
    (id: DropdownId) => {
      clearTimer();
      lastHoverOpenRef.current = { id, at: Date.now() };
      setOpenDropdown(id);
    },
    [clearTimer],
  );

  const toggleMenu = useCallback(
    (id: DropdownId) => {
      clearTimer();
      if (
        lastHoverOpenRef.current.id === id &&
        Date.now() - lastHoverOpenRef.current.at < 300
      ) {
        setOpenDropdown(id);
        return;
      }
      setOpenDropdown((cur) => (cur === id ? null : id));
    },
    [clearTimer],
  );

  const scheduleClose = useCallback(() => {
    clearTimer();
    closeTimerRef.current = setTimeout(() => {
      setOpenDropdown(null);
    }, 140);
  }, [clearTimer]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(event.target as Node)) {
        setOpenDropdown(null);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenDropdown(null);
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
      clearTimer();
    };
  }, [clearTimer]);

  const closeAll = useCallback(() => {
    setOpenDropdown(null);
    setMobileMenuOpen(false);
  }, []);

  return (
    <header
      className={`sticky top-0 z-50 h-[70px] border-b transition-all duration-200 ${
        scrolled
          ? "border-[#E5E7F2]/90 bg-white/92 shadow-[0_5px_18px_rgba(15,23,42,0.08)] backdrop-blur-xl dark:border-[#29304D] dark:bg-[#090C20]/92 dark:shadow-[0_6px_22px_rgba(0,0,0,0.45)]"
          : "border-[#E5E7F2]/70 bg-white dark:border-[#1E2440] dark:bg-[#090C20]"
      }`}
    >
      <div
        ref={navRef}
        className="mx-auto flex h-full max-w-[1425px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8"
      >
        {/* Left Logo */}
        <BrandLogo className="h-8 shrink-0 sm:h-9" />

        {/* Centered 3-Dropdown Navigation */}
        <nav
          aria-label="Primary"
          className="hidden items-center gap-2 lg:flex"
        >
          {/* 1. Products Mega-Menu */}
          <div
            className="relative"
            onMouseEnter={() => openMenu("products")}
            onMouseLeave={scheduleClose}
          >
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={openDropdown === "products"}
              onClick={() => toggleMenu("products")}
              className={`inline-flex h-10 items-center gap-1.5 rounded-lg px-4 text-[15px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#673de6] ${
                openDropdown === "products" ||
                activePath === "/features" ||
                activePath === "/features/mobile" ||
                activePath === "/pricing"
                  ? "text-[#673de6] dark:text-[#A78BFA]"
                  : "text-[#1E1E24] hover:text-[#673de6] dark:text-[#E2E8F0] dark:hover:text-[#A78BFA]"
              }`}
            >
              <span>Products</span>
              <ChevronDown
                className={`h-4 w-4 transition-transform duration-200 ${
                  openDropdown === "products" ? "rotate-180" : ""
                }`}
                aria-hidden="true"
              />
            </button>

            {openDropdown === "products" && (
              <div className="absolute left-1/2 top-full z-50 pt-3 -translate-x-1/2">
                <div
                  role="menu"
                  className={`${headerStyles.dropdownEnter} relative w-[680px] overflow-hidden rounded-[24px] border border-white/65 bg-gradient-to-br from-white/[0.84] via-white/[0.72] to-[#F3F0FF]/[0.78] p-5 shadow-[0_30px_80px_rgba(10,6,34,0.28),inset_0_1px_1.5px_rgba(255,255,255,0.95),inset_0_-1px_1px_rgba(103,61,230,0.1)] backdrop-blur-2xl backdrop-saturate-[190%] dark:border-white/20 dark:from-[#161333]/[0.78] dark:via-[#0D1026]/[0.74] dark:to-[#1B133D]/[0.78] dark:shadow-[0_34px_90px_rgba(0,0,0,0.68),inset_0_1px_1.5px_rgba(255,255,255,0.26),inset_0_-1px_1px_rgba(255,255,255,0.06)]`}
                >
                  {/* Top specular liquid glass highlight */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white to-transparent dark:via-white/55"
                  />
                  {/* Subtle iridescent refraction orbs */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -left-16 -top-16 h-44 w-44 rounded-full bg-[#673de6]/16 blur-3xl dark:bg-[#673de6]/28"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -right-14 -bottom-14 h-44 w-44 rounded-full bg-[#38bdf8]/16 blur-3xl dark:bg-[#38bdf8]/20"
                  />

                  <div className="relative grid grid-cols-12 gap-5">
                    <div className="col-span-7 space-y-2">
                      <p className="px-2.5 text-[11px] font-bold uppercase tracking-[0.14em] text-[#5025d1] dark:text-[#C4B5FD]">
                        Cloud Solutions
                      </p>
                      <div className="space-y-1">
                        {CLOUD_SOLUTIONS.map((item) => {
                          const Icon = item.icon;
                          return (
                            <Link
                              key={item.title}
                              href={item.href}
                              role="menuitem"
                              onClick={closeAll}
                              className="group flex items-start gap-3 rounded-[14px] border border-transparent p-2.5 transition-all duration-200 hover:border-white/80 hover:bg-white/65 hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_8px_20px_rgba(103,61,230,0.1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#673de6] dark:hover:border-white/15 dark:hover:bg-white/[0.08] dark:hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.15)]"
                            >
                              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] border border-white/85 bg-white/75 text-[#673de6] shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_4px_12px_rgba(103,61,230,0.12)] transition-all duration-200 group-hover:scale-105 group-hover:border-[#673de6]/50 group-hover:bg-[#673de6] group-hover:text-white dark:border-white/15 dark:bg-white/[0.09] dark:text-[#C4B5FD] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]">
                                <Icon className="h-4 w-4" aria-hidden="true" />
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="flex items-center gap-2 text-sm font-bold text-[#0B1035] dark:text-[#F8FAFF]">
                                  {item.title}
                                  <span className="rounded-full border border-[#673de6]/20 bg-[#673de6]/10 px-2 py-0.5 text-[10px] font-bold text-[#5025d1] dark:border-white/20 dark:bg-white/[0.1] dark:text-[#DDD6FE]">
                                    {item.badge}
                                  </span>
                                </span>
                                <span className="mt-0.5 block text-xs text-[#3F465E] dark:text-[#CBD5E1]">
                                  {item.desc}
                                </span>
                              </span>
                            </Link>
                          );
                        })}
                      </div>
                    </div>

                    <div className="col-span-5 space-y-2 border-l border-[#2f1c6a]/12 pl-5 dark:border-white/12">
                      <p className="px-2.5 text-[11px] font-bold uppercase tracking-[0.14em] text-[#5025d1] dark:text-[#C4B5FD]">
                        Platform &amp; Trust
                      </p>
                      <div className="space-y-1">
                        {PLATFORM_OPTIONS.map((item) => {
                          const Icon = item.icon;
                          return (
                            <Link
                              key={item.title}
                              href={item.href}
                              role="menuitem"
                              onClick={closeAll}
                              className="group flex items-start gap-3 rounded-[14px] border border-transparent p-2.5 transition-all duration-200 hover:border-white/80 hover:bg-white/65 hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_8px_20px_rgba(103,61,230,0.1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#673de6] dark:hover:border-white/15 dark:hover:bg-white/[0.08] dark:hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.15)]"
                            >
                              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] border border-white/85 bg-white/75 text-[#2f1c6a] shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_4px_12px_rgba(47,28,106,0.1)] transition-all duration-200 group-hover:scale-105 group-hover:border-[#2f1c6a]/50 group-hover:bg-[#2f1c6a] group-hover:text-white dark:border-white/15 dark:bg-white/[0.09] dark:text-[#C4B5FD] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]">
                                <Icon className="h-4 w-4" aria-hidden="true" />
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="flex items-center gap-2 text-sm font-bold text-[#0B1035] dark:text-[#F8FAFF]">
                                  {item.title}
                                </span>
                                <span className="mt-0.5 block text-xs text-[#3F465E] dark:text-[#CBD5E1]">
                                  {item.desc}
                                </span>
                              </span>
                            </Link>
                          );
                        })}
                      </div>

                      <Link
                        href={showRegisterOnWebsite ? "/register?step=1" : "/contact?intent=demo"}
                        onClick={closeAll}
                        className="relative mt-3 block overflow-hidden rounded-[14px] border border-white/30 bg-gradient-to-br from-[#2f1c6a]/92 via-[#5025d1]/88 to-[#673de6]/86 p-3.5 text-white shadow-[0_14px_30px_rgba(47,28,106,0.3),inset_0_1px_1px_rgba(255,255,255,0.42)] backdrop-blur-xl transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_18px_36px_rgba(103,61,230,0.4),inset_0_1px_1px_rgba(255,255,255,0.55)]"
                      >
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/75 to-transparent"
                        />
                        <p className="text-xs font-bold">
                          {showRegisterOnWebsite ? "Start 14-Day Free Trial" : "Book a Live Demo"}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#E6E0FA]">
                          {showRegisterOnWebsite
                            ? "Launch all 4 portals in minutes."
                            : "See all 4 portals in a guided walkthrough."}
                        </p>
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 2. Explore Dropdown */}
          <div
            className="relative"
            onMouseEnter={() => openMenu("explore")}
            onMouseLeave={scheduleClose}
          >
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={openDropdown === "explore"}
              onClick={() => toggleMenu("explore")}
              className={`inline-flex h-10 items-center gap-1.5 rounded-lg px-4 text-[15px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#673de6] ${
                openDropdown === "explore" || activePath === "/about" || activePath === "/for-schools"
                  ? "text-[#673de6] dark:text-[#A78BFA]"
                  : "text-[#1E1E24] hover:text-[#673de6] dark:text-[#E2E8F0] dark:hover:text-[#A78BFA]"
              }`}
            >
              <span>Explore</span>
              <ChevronDown
                className={`h-4 w-4 transition-transform duration-200 ${
                  openDropdown === "explore" ? "rotate-180" : ""
                }`}
                aria-hidden="true"
              />
            </button>

            {openDropdown === "explore" && (
              <div className="absolute left-1/2 top-full z-50 pt-3 -translate-x-1/2">
                <div
                  role="menu"
                  className={`${headerStyles.dropdownEnter} relative w-[330px] overflow-hidden rounded-[22px] border border-white/65 bg-gradient-to-br from-white/[0.84] via-white/[0.72] to-[#F3F0FF]/[0.78] p-3 shadow-[0_30px_80px_rgba(10,6,34,0.28),inset_0_1px_1.5px_rgba(255,255,255,0.95),inset_0_-1px_1px_rgba(103,61,230,0.1)] backdrop-blur-2xl backdrop-saturate-[190%] dark:border-white/20 dark:from-[#161333]/[0.78] dark:via-[#0D1026]/[0.74] dark:to-[#1B133D]/[0.78] dark:shadow-[0_34px_90px_rgba(0,0,0,0.68),inset_0_1px_1.5px_rgba(255,255,255,0.26),inset_0_-1px_1px_rgba(255,255,255,0.06)]`}
                >
                  {/* Top specular liquid glass highlight */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white to-transparent dark:via-white/55"
                  />
                  {/* Subtle iridescent refraction orbs */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -left-12 -top-12 h-32 w-32 rounded-full bg-[#673de6]/16 blur-3xl dark:bg-[#673de6]/28"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -right-12 -bottom-12 h-32 w-32 rounded-full bg-[#38bdf8]/16 blur-3xl dark:bg-[#38bdf8]/20"
                  />

                  <div className="relative space-y-1">
                    {EXPLORE_ITEMS.map((item) => {
                      const Icon = item.icon;
                      return (
                        <Link
                          key={item.title}
                          href={item.href}
                          role="menuitem"
                          onClick={closeAll}
                          className="group flex items-center gap-3 rounded-[14px] border border-transparent p-2.5 transition-all duration-200 hover:border-white/80 hover:bg-white/65 hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_8px_20px_rgba(103,61,230,0.1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#673de6] dark:hover:border-white/15 dark:hover:bg-white/[0.08] dark:hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.15)]"
                        >
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] border border-white/85 bg-white/75 text-[#673de6] shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_4px_12px_rgba(103,61,230,0.12)] transition-all duration-200 group-hover:scale-105 group-hover:border-[#673de6]/50 group-hover:bg-[#673de6] group-hover:text-white dark:border-white/15 dark:bg-white/[0.09] dark:text-[#C4B5FD] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]">
                            <Icon className="h-4 w-4" aria-hidden="true" />
                          </span>
                          <span>
                            <span className="block text-sm font-bold text-[#0B1035] dark:text-[#F8FAFF]">
                              {item.title}
                            </span>
                            <span className="mt-0.5 block text-xs text-[#3F465E] dark:text-[#CBD5E1]">
                              {item.desc}
                            </span>
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 3. Support Dropdown */}
          <div
            className="relative"
            onMouseEnter={() => openMenu("support")}
            onMouseLeave={scheduleClose}
          >
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={openDropdown === "support"}
              onClick={() => toggleMenu("support")}
              className={`inline-flex h-10 items-center gap-1.5 rounded-lg px-4 text-[15px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#673de6] ${
                openDropdown === "support" || activePath === "/contact"
                  ? "text-[#673de6] dark:text-[#A78BFA]"
                  : "text-[#1E1E24] hover:text-[#673de6] dark:text-[#E2E8F0] dark:hover:text-[#A78BFA]"
              }`}
            >
              <span>Support</span>
              <ChevronDown
                className={`h-4 w-4 transition-transform duration-200 ${
                  openDropdown === "support" ? "rotate-180" : ""
                }`}
                aria-hidden="true"
              />
            </button>

            {openDropdown === "support" && (
              <div className="absolute left-1/2 top-full z-50 pt-3 -translate-x-1/2">
                <div
                  role="menu"
                  className={`${headerStyles.dropdownEnter} relative w-[520px] overflow-hidden rounded-[24px] border border-white/65 bg-gradient-to-br from-white/[0.84] via-white/[0.72] to-[#F3F0FF]/[0.78] p-4 shadow-[0_30px_80px_rgba(10,6,34,0.28),inset_0_1px_1.5px_rgba(255,255,255,0.95),inset_0_-1px_1px_rgba(103,61,230,0.1)] backdrop-blur-2xl backdrop-saturate-[190%] dark:border-white/20 dark:from-[#161333]/[0.78] dark:via-[#0D1026]/[0.74] dark:to-[#1B133D]/[0.78] dark:shadow-[0_34px_90px_rgba(0,0,0,0.68),inset_0_1px_1.5px_rgba(255,255,255,0.26),inset_0_-1px_1px_rgba(255,255,255,0.06)]`}
                >
                  {/* Top specular liquid glass highlight */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white to-transparent dark:via-white/55"
                  />
                  {/* Subtle iridescent refraction orbs */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -left-14 -top-14 h-36 w-36 rounded-full bg-[#673de6]/16 blur-3xl dark:bg-[#673de6]/28"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -right-14 -bottom-14 h-36 w-36 rounded-full bg-[#38bdf8]/16 blur-3xl dark:bg-[#38bdf8]/20"
                  />

                  <div className="relative grid grid-cols-12 gap-4">
                    <div className="col-span-7 space-y-1">
                      {SUPPORT_ITEMS.map((item) => {
                        const Icon = item.icon;
                        return (
                          <Link
                            key={item.title}
                            href={item.href}
                            role="menuitem"
                            onClick={closeAll}
                            className="group flex items-center gap-3 rounded-[14px] border border-transparent p-2.5 transition-all duration-200 hover:border-white/80 hover:bg-white/65 hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_8px_20px_rgba(103,61,230,0.1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#673de6] dark:hover:border-white/15 dark:hover:bg-white/[0.08] dark:hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.15)]"
                          >
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] border border-white/85 bg-white/75 text-[#673de6] shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_4px_12px_rgba(103,61,230,0.12)] transition-all duration-200 group-hover:scale-105 group-hover:border-[#673de6]/50 group-hover:bg-[#673de6] group-hover:text-white dark:border-white/15 dark:bg-white/[0.09] dark:text-[#C4B5FD] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]">
                              <Icon className="h-4 w-4" aria-hidden="true" />
                            </span>
                            <span>
                              <span className="block text-sm font-bold text-[#0B1035] dark:text-[#F8FAFF]">
                                {item.title}
                              </span>
                              <span className="mt-0.5 block text-xs text-[#3F465E] dark:text-[#CBD5E1]">
                                {item.desc}
                              </span>
                            </span>
                          </Link>
                        );
                      })}
                    </div>

                    <div className="relative col-span-5 flex flex-col justify-between overflow-hidden rounded-[16px] border border-white/75 bg-white/55 p-3.5 shadow-[inset_0_1px_1px_rgba(255,255,255,0.9),0_10px_24px_rgba(47,28,106,0.08)] backdrop-blur-xl dark:border-white/15 dark:bg-white/[0.07] dark:shadow-[inset_0_1px_1px_rgba(255,255,255,0.18)]">
                      <div>
                        <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/35 bg-[#673de6] text-white shadow-[0_6px_16px_rgba(103,61,230,0.3)]">
                          <PhoneCall className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <p className="mt-3 text-sm font-bold text-[#2f1c6a] dark:text-[#F8FAFF]">
                          Need a live walkthrough?
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-[#3F465E] dark:text-[#CBD5E1]">
                          Schedule a guided school demo with our onboarding team.
                        </p>
                      </div>
                      <Link
                        href="/contact?intent=demo"
                        onClick={closeAll}
                        className="mt-3 inline-flex items-center justify-center rounded-[10px] border border-white/25 bg-gradient-to-br from-[#673de6] to-[#5025d1] px-3 py-2 text-xs font-bold text-white shadow-[0_8px_18px_rgba(103,61,230,0.32),inset_0_1px_0_rgba(255,255,255,0.35)] transition-all hover:-translate-y-0.5 hover:brightness-110"
                      >
                        Book a Demo
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </nav>

        {/* Right Actions: ThemeToggle + Admin-Gated Login / Sign Up Now */}
        <div className="flex items-center gap-2.5 sm:gap-3">
          <ThemeToggle />

          {showLoginOnWebsite && (
            <Link
              href="/login"
              className="snx-tap hidden h-[42px] items-center gap-2 rounded-[8px] border border-[#673de6] bg-transparent px-5 text-sm font-semibold text-[#673de6] transition-colors hover:bg-[#F4F5FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#673de6] dark:border-[#8B5CF6] dark:text-[#C4B5FD] dark:hover:bg-[#1D183D] sm:inline-flex"
            >
              <Lock className="h-4 w-4" aria-hidden="true" />
              <span>Login</span>
            </Link>
          )}

          {showRegisterOnWebsite ? (
            <Link
              href="/register?step=1"
              className="snx-btn-shine hidden h-[42px] items-center justify-center rounded-[8px] bg-[#673de6] px-5 text-sm font-semibold text-white shadow-[0_6px_18px_rgba(103,61,230,0.28)] hover:-translate-y-0.5 hover:bg-[#5025d1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#673de6] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#090C20] sm:inline-flex"
            >
              Sign Up Now
            </Link>
          ) : (
            <Link
              href="/contact?intent=demo"
              className="snx-btn-shine hidden h-[42px] items-center justify-center rounded-[8px] bg-[#673de6] px-5 text-sm font-semibold text-white shadow-[0_6px_18px_rgba(103,61,230,0.28)] hover:-translate-y-0.5 hover:bg-[#5025d1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#673de6] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#090C20] sm:inline-flex"
            >
              Book a Demo
            </Link>
          )}

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-[8px] border border-[#E5E7F2] bg-white text-[#2f1c6a] transition-colors hover:bg-[#F4F5FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#673de6] dark:border-[#29304D] dark:bg-[#11152D] dark:text-[#F8FAFF] dark:hover:bg-[#181D3A] lg:hidden"
            aria-label="Toggle Navigation Menu"
            aria-expanded={mobileMenuOpen}
            aria-controls="marketing-mobile-nav"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          id="marketing-mobile-nav"
          className="max-h-[calc(100vh-70px)] overflow-y-auto border-t border-[#E5E7F2] bg-white px-4 py-4 shadow-2xl dark:border-[#29304D] dark:bg-[#090C20] lg:hidden"
        >
          <nav aria-label="Mobile" className="space-y-2">
            {/* Products Accordion */}
            <div className="rounded-[12px] border border-[#EEF0F7] dark:border-[#29304D]">
              <button
                type="button"
                aria-expanded={mobileExpanded === "products"}
                onClick={() => setMobileExpanded((c) => (c === "products" ? null : "products"))}
                className="flex w-full items-center justify-between px-4 py-3 text-sm font-bold text-[#0B1035] dark:text-[#F8FAFF]"
              >
                <span>Products</span>
                <ChevronDown
                  className={`h-4 w-4 transition-transform ${mobileExpanded === "products" ? "rotate-180" : ""}`}
                />
              </button>
              {mobileExpanded === "products" && (
                <div className="space-y-1 border-t border-[#EEF0F7] px-3 py-2 dark:border-[#29304D]">
                  {[...CLOUD_SOLUTIONS, ...PLATFORM_OPTIONS].map((item) => (
                    <Link
                      key={item.title}
                      href={item.href}
                      onClick={closeAll}
                      className="block rounded-lg px-2.5 py-2 text-sm font-medium text-[#36363b] hover:bg-[#F4F5FF] hover:text-[#673de6] dark:text-[#CBD5E1] dark:hover:bg-[#181D3A]"
                    >
                      {item.title}
                    </Link>
                  ))}
                </div>
              )}
            </div>

            {/* Explore Accordion */}
            <div className="rounded-[12px] border border-[#EEF0F7] dark:border-[#29304D]">
              <button
                type="button"
                aria-expanded={mobileExpanded === "explore"}
                onClick={() => setMobileExpanded((c) => (c === "explore" ? null : "explore"))}
                className="flex w-full items-center justify-between px-4 py-3 text-sm font-bold text-[#0B1035] dark:text-[#F8FAFF]"
              >
                <span>Explore</span>
                <ChevronDown
                  className={`h-4 w-4 transition-transform ${mobileExpanded === "explore" ? "rotate-180" : ""}`}
                />
              </button>
              {mobileExpanded === "explore" && (
                <div className="space-y-1 border-t border-[#EEF0F7] px-3 py-2 dark:border-[#29304D]">
                  {EXPLORE_ITEMS.map((item) => (
                    <Link
                      key={item.title}
                      href={item.href}
                      onClick={closeAll}
                      className="block rounded-lg px-2.5 py-2 text-sm font-medium text-[#36363b] hover:bg-[#F4F5FF] hover:text-[#673de6] dark:text-[#CBD5E1] dark:hover:bg-[#181D3A]"
                    >
                      {item.title}
                    </Link>
                  ))}
                </div>
              )}
            </div>

            {/* Support Accordion */}
            <div className="rounded-[12px] border border-[#EEF0F7] dark:border-[#29304D]">
              <button
                type="button"
                aria-expanded={mobileExpanded === "support"}
                onClick={() => setMobileExpanded((c) => (c === "support" ? null : "support"))}
                className="flex w-full items-center justify-between px-4 py-3 text-sm font-bold text-[#0B1035] dark:text-[#F8FAFF]"
              >
                <span>Support</span>
                <ChevronDown
                  className={`h-4 w-4 transition-transform ${mobileExpanded === "support" ? "rotate-180" : ""}`}
                />
              </button>
              {mobileExpanded === "support" && (
                <div className="space-y-1 border-t border-[#EEF0F7] px-3 py-2 dark:border-[#29304D]">
                  {SUPPORT_ITEMS.map((item) => (
                    <Link
                      key={item.title}
                      href={item.href}
                      onClick={closeAll}
                      className="block rounded-lg px-2.5 py-2 text-sm font-medium text-[#36363b] hover:bg-[#F4F5FF] hover:text-[#673de6] dark:text-[#CBD5E1] dark:hover:bg-[#181D3A]"
                    >
                      {item.title}
                    </Link>
                  ))}
                  <Link
                    href="/contact?intent=demo"
                    onClick={closeAll}
                    className="block rounded-lg px-2.5 py-2 text-sm font-semibold text-[#673de6] hover:bg-[#F4F5FF] dark:text-[#B5A3FF] dark:hover:bg-[#181D3A]"
                  >
                    Book a Demo
                  </Link>
                </div>
              )}
            </div>
          </nav>

          <div className="mt-4 flex flex-col gap-2.5 border-t border-[#EEF0F7] pt-4 dark:border-[#29304D]">
            {showLoginOnWebsite && (
              <Link
                href="/login"
                onClick={closeAll}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-[8px] border border-[#673de6] text-sm font-semibold text-[#673de6] dark:border-[#8B5CF6] dark:text-[#C4B5FD]"
              >
                <Lock className="h-4 w-4" aria-hidden="true" />
                <span>Login</span>
              </Link>
            )}
            {showRegisterOnWebsite ? (
              <Link
                href="/register?step=1"
                onClick={closeAll}
                className="flex h-11 w-full items-center justify-center rounded-[8px] bg-[#673de6] text-sm font-semibold text-white hover:bg-[#5025d1]"
              >
                Sign Up Now
              </Link>
            ) : (
              <Link
                href="/contact?intent=demo"
                onClick={closeAll}
                className="flex h-11 w-full items-center justify-center rounded-[8px] bg-[#673de6] text-sm font-semibold text-white hover:bg-[#5025d1]"
              >
                Book a Demo
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
}