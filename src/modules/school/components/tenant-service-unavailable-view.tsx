"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { buildSchoolRoute } from "@/modules/school/utils/shell-props";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { AtmosphericBackground } from "@/components/ui/atmospheric-background";

interface TenantServiceUnavailableViewProps {
  schoolSlug?: string;
  message?: string;
}

/**
 * Clean fallback UI rendered directly by Server Components when session or tenant lookup
 * encounters a temporary database interruption, avoiding uncaught RSC crashes.
 */
export function TenantServiceUnavailableView({
  schoolSlug,
  message = "We encountered a temporary connection issue loading your school workspace. Please retry in a moment.",
}: TenantServiceUnavailableViewProps) {
  const router = useRouter();
  const dashboardHref = schoolSlug ? buildSchoolRoute(schoolSlug) : null;

  return (
    <main className="relative min-h-screen overflow-x-clip bg-transparent flex items-center justify-center p-6 font-sans">
      <AtmosphericBackground />
      <div className="fixed right-4 top-4 z-50">
        <ThemeToggle />
      </div>
      <div className="w-full max-w-md rounded-[22px] border border-[#D6DBF0]/90 bg-gradient-to-br from-white/95 via-[#FAF8FF]/90 to-[#F1F5FF]/88 backdrop-blur-md p-7 text-center shadow-[0_20px_48px_rgba(79,39,232,0.12)] space-y-4 dark:border-[#2C3159]/90 dark:from-[#141731]/95 dark:via-[#171A38]/90 dark:to-[#121734]/88 dark:shadow-black/50">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400">
          <AlertTriangle className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="text-lg font-extrabold text-[#08093B] dark:text-[#F3F5FF]">Workspace Temporarily Unavailable</h1>
        <p className="text-xs text-[#4D5072] leading-relaxed dark:text-[#9DA6CC]">{message}</p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          <button
            type="button"
            onClick={() => router.refresh()}
            className="inline-flex items-center gap-1.5 rounded-[12px] bg-gradient-to-r from-[#7C3AED] via-[#663CF6] to-[#4F27E8] px-4 py-2 text-xs font-bold text-white shadow-[0_6px_18px_rgba(102,60,246,0.28)] hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#663CF6] cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Try Again</span>
          </button>
          {dashboardHref ? (
            <Link
              href={dashboardHref}
              className="rounded-[12px] border border-[#D6DBF0]/90 bg-white/85 backdrop-blur-sm px-4 py-2 text-xs font-bold text-[#08093B] hover:border-[#7C3AED] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#663CF6] dark:border-[#2E345B] dark:bg-[#10142C]/85 dark:text-[#F3F5FF] dark:hover:border-[#8B5CF6]"
            >
              School Dashboard
            </Link>
          ) : (
            <Link
              href="/login"
              className="rounded-[12px] border border-[#D6DBF0]/90 bg-white/85 backdrop-blur-sm px-4 py-2 text-xs font-bold text-[#08093B] hover:border-[#7C3AED] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#663CF6] dark:border-[#2E345B] dark:bg-[#10142C]/85 dark:text-[#F3F5FF] dark:hover:border-[#8B5CF6]"
            >
              Sign In
            </Link>
          )}
        </div>
      </div>
    </main>
  );
}
