"use client";

import React from "react";
import Link from "next/link";
import type { Route } from "next";
import { Lock, ArrowLeft, Sparkles, ShieldAlert } from "lucide-react";
import { AtmosphericBackground } from "@/components/ui/atmospheric-background";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { BrandLogo } from "@/components/ui/brand-logo";
import { buildPortalPath, resolvePrimaryPortalForRole } from "@/modules/school/portals";

interface TenantFeatureLockedViewProps {
  schoolName: string;
  schoolSlug: string;
  planName: string;
  moduleLabel: string;
  moduleKey: string;
  userRole: string;
}

export function TenantFeatureLockedView({
  schoolName,
  schoolSlug,
  planName,
  moduleLabel,
  moduleKey,
  userRole,
}: TenantFeatureLockedViewProps) {
  const isAdmin =
    userRole === "SCHOOL_ADMIN" ||
    userRole === "PRINCIPAL" ||
    userRole === "PLATFORM_SUPER_ADMIN";
  const fallbackHref = buildPortalPath(schoolSlug, resolvePrimaryPortalForRole(userRole));

  return (
    <div className="relative min-h-screen bg-[#F7F9FC] dark:bg-[#090A1A] text-[#0F172A] dark:text-[#F8FAFC] transition-colors">
      <AtmosphericBackground />
      <header className="relative z-10 mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
        <Link href={`/${schoolSlug}` as Route} className="flex items-center gap-2.5">
          <BrandLogo imgClassName="h-7 w-auto" asLink={false} />
        </Link>
        <ThemeToggle />
      </header>

      <main className="relative z-10 mx-auto flex min-h-[75vh] max-w-xl items-center justify-center px-4 py-12">
        <div className="w-full rounded-3xl border border-[#E2E8F0] bg-white/95 p-8 text-center shadow-[0_18px_48px_rgba(8,9,59,0.08)] backdrop-blur-md dark:border-[#1E293B] dark:bg-[#0F172A]/95 dark:shadow-[0_18px_48px_rgba(2, 6, 23,0.55)]">
          <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-200 bg-amber-50 text-amber-600 dark:border-amber-500/30 dark:bg-amber-950/50 dark:text-amber-300">
            <Lock className="h-7 w-7" />
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E4D8FD] bg-[#F5F2FF] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#5B21B6] dark:border-[#413275] dark:bg-[#221A48] dark:text-[#C4B5FD]">
            <Sparkles className="h-3.5 w-3.5" />
            Plan Entitlement Gate · {planName}
          </span>

          <h1 className="mt-4 text-2xl font-extrabold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
            {moduleLabel} Is Not Enabled
          </h1>

          <p className="mt-3 text-sm leading-relaxed text-[#475569] dark:text-[#A3ABD2]">
            <span className="font-semibold text-[#1E293B] dark:text-[#E2E8F0]">{schoolName}</span>{" "}
            is currently on the <span className="font-semibold">{planName}</span> tier, where{" "}
            <code className="rounded bg-[#F1F3FC] px-1.5 py-0.5 text-xs font-semibold text-[#4666E5] dark:bg-[#1C2147] dark:text-[#C4B5FD]">
              {moduleKey}
            </code>{" "}
            is locked by the ScholoNix Feature Engine.
          </p>

          <div className="mt-5 rounded-2xl border border-[#F7F9FC] bg-[#F8F9FE] p-4 text-left text-xs text-[#475569] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#94A3B8]">
            <div className="flex items-start gap-2.5">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#7A38E5] dark:text-[#29D8F5]" />
              <div>
                {isAdmin ? (
                  <span>
                    Upgrade to <strong>Professional</strong>, <strong>Enterprise</strong>, or{" "}
                    <strong>Custom</strong> via ScholoNix Company Admin to unlock this capability
                    across your school tenant.
                  </span>
                ) : (
                  <span>
                    Please contact your school administrator to request access to{" "}
                    <strong>{moduleLabel}</strong>.
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            {isAdmin ? (
              <Link
                href={`/${schoolSlug}` as Route}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:opacity-95"
              >
                <ArrowLeft className="h-4 w-4" />
                Back to Admin Portal
              </Link>
            ) : (
              <Link
                href={fallbackHref as Route}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:opacity-95"
              >
                <ArrowLeft className="h-4 w-4" />
                Return to Portal
              </Link>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
