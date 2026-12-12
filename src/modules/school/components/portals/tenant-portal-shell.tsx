"use client";

import React, { useState } from "react";
import Link from "next/link";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  BookOpen,
  Building2,
  GraduationCap,
  LogOut,
  ShieldCheck,
  Users,
} from "lucide-react";
import { BrandLogo } from "@/components/ui/brand-logo";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { AtmosphericBackground } from "@/components/ui/atmospheric-background";
import {
  SCHOOL_PORTAL_DEFINITIONS,
  buildPortalPath,
  type SchoolPortalId,
} from "@/modules/school/portals";

interface TenantPortalShellProps {
  school: {
    id: string;
    name: string;
    slug: string;
    uniqueId?: string | null;
    code?: string | null;
  };
  user: {
    id: string;
    name: string;
    role: string;
    email?: string | null;
  };
  activePortal: SchoolPortalId;
  planName: string;
  children: React.ReactNode;
}

export function TenantPortalShell({
  school,
  user,
  activePortal,
  planName,
  children,
}: TenantPortalShellProps) {
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  const portalDef = SCHOOL_PORTAL_DEFINITIONS[activePortal];
  const isLeadership =
    user.role === "SCHOOL_ADMIN" ||
    user.role === "PRINCIPAL" ||
    user.role === "PLATFORM_SUPER_ADMIN";

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      router.push(`/${school.slug}/login` as Route);
      router.refresh();
    }
  };

  return (
    <div className="relative min-h-screen bg-[#F7F9FC] dark:bg-[#090A1A] text-[#0F172A] dark:text-[#F8FAFC] transition-colors">
      <AtmosphericBackground />

      <header className="sticky top-0 z-30 border-b border-[#E2E8F0] bg-white/85 backdrop-blur-md dark:border-[#252A4D] dark:bg-[#10122A]/90">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-4">
          <div className="flex items-center gap-3 min-w-0">
            <Link href={buildPortalPath(school.slug, activePortal) as Route} className="shrink-0">
              <BrandLogo imgClassName="h-7 w-auto" asLink={false} />
            </Link>
            <div className="hidden sm:block h-5 w-px bg-[#E2E8F0] dark:bg-[#1E293B]" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="truncate text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {school.name}
                </span>
                {isLeadership && (
                  <span className="hidden md:inline-flex rounded-full border border-[#E4D8FD] bg-[#F4F0FF] px-2.5 py-0.5 text-[10px] font-bold text-[#5B21B6] dark:border-[#403275] dark:bg-[#241B4C] dark:text-[#C4B5FD]">
                    {planName} Plan
                  </span>
                )}
                {activePortal !== "student" && (
                  <span className="hidden sm:inline-flex rounded-full border border-[#CBD5E1] bg-[#F8FAFC] px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#0F172A] dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#E2E8F0]">
                    School ID: {school.uniqueId || school.slug}
                  </span>
                )}
              </div>
              <p className="text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                {portalDef.name}
                {activePortal !== "student" && school.uniqueId ? ` · ${school.uniqueId}` : ""}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {isLeadership && (
              <div className="hidden lg:flex items-center gap-1 rounded-xl border border-[#DCE0F4] bg-[#F7F9FC] p-1 dark:border-[#2B3159] dark:bg-[#161936]">
                <Link
                  href={`/${school.slug}` as Route}
                  className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold text-[#475569] hover:bg-white hover:text-[#0F172A] dark:text-[#A3ABD2] dark:hover:bg-[#232852] dark:hover:text-white"
                >
                  <ArrowLeft className="h-3 w-3" />
                  Admin
                </Link>
                {(["teacher", "parent", "student"] as const).map((pid) => {
                  const active = activePortal === pid;
                  const Icon =
                    pid === "teacher" ? BookOpen : pid === "parent" ? Users : GraduationCap;
                  return (
                    <Link
                      key={pid}
                      href={buildPortalPath(school.slug, pid) as Route}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                        active
                          ? "bg-gradient-to-r from-[#7A38E5] to-[#4666E5] text-white shadow-xs"
                          : "text-[#475569] hover:bg-white hover:text-[#0F172A] dark:text-[#A3ABD2] dark:hover:bg-[#232852] dark:hover:text-white"
                      }`}
                    >
                      <Icon className="h-3 w-3" />
                      {SCHOOL_PORTAL_DEFINITIONS[pid].shortLabel}
                    </Link>
                  );
                })}
              </div>
            )}

            <ThemeToggle />

            {activePortal === "student" ? (
              <Link
                href={`/${school.slug}/student/profile` as Route}
                className="hidden sm:flex items-center gap-2 rounded-xl border border-[#DCE0F4] bg-white px-3 py-1.5 transition hover:border-[#7A38E5] dark:border-[#2B3159] dark:bg-[#0F172A] dark:hover:border-[#29D8F5]"
                title="Open Student Profile"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#29D8F5]" />
                <div className="text-left leading-tight">
                  <p className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC] truncate max-w-[130px]">
                    {user.name}
                  </p>
                  <p className="text-[10px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                    {portalDef.shortLabel}
                  </p>
                </div>
              </Link>
            ) : (
              <div className="hidden sm:flex items-center gap-2 rounded-xl border border-[#DCE0F4] bg-white px-3 py-1.5 dark:border-[#2B3159] dark:bg-[#0F172A]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#7A38E5] dark:text-[#29D8F5]" />
                <div className="text-left leading-tight">
                  <p className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC] truncate max-w-[130px]">
                    {user.name}
                  </p>
                  <p className="text-[10px] font-semibold text-[#475569] dark:text-[#94A3B8]">
                    {portalDef.shortLabel}
                  </p>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={handleSignOut}
              disabled={signingOut}
              aria-label="Sign out"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE0F4] bg-white px-3 py-1.5 text-xs font-bold text-[#1E293B] hover:bg-[#F7F9FC] dark:border-[#2B3159] dark:bg-[#0F172A] dark:text-[#E2E8F0] dark:hover:bg-[#1E2346]"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{signingOut ? "..." : "Logout"}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-7xl px-4 py-4 sm:px-4">
        {activePortal !== "student" && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#F7F9FC] bg-white/90 px-4 py-3 shadow-xs dark:border-[#1E293B] dark:bg-[#0F172A]/90">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
                <Building2 className="h-4.5 w-4.5" />
              </span>
              <div>
                <h1 className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {portalDef.name}
                </h1>
                <p className="text-xs text-[#475569] dark:text-[#94A3B8]">{portalDef.description}</p>
              </div>
            </div>

            {isLeadership && (
              <Link
                href={`/${school.slug}` as Route}
                className="inline-flex lg:hidden items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-bold text-[#1E293B] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Admin Portal
              </Link>
            )}
          </div>
        )}

        {children}
      </main>
    </div>
  );
}
