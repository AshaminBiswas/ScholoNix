"use client";

import { useEffect } from "react";
import * as Sentry from "@sentry/nextjs";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AlertTriangle } from "lucide-react";
import { buildSchoolRoute } from "@/modules/school/utils/shell-props";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { AtmosphericBackground } from "@/components/ui/atmospheric-background";

interface SchoolErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function SchoolWorkspaceError({ error, reset }: SchoolErrorProps) {
  const params = useParams<{ schoolSlug?: string }>();
  const slug = typeof params?.schoolSlug === "string" ? params.schoolSlug : "";

  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <main className="relative min-h-screen overflow-x-clip bg-transparent flex items-center justify-center p-4 font-sans">
      <AtmosphericBackground />
      <div className="fixed right-4 top-4 z-50">
        <ThemeToggle />
      </div>
      <div className="w-full max-w-md rounded-[22px] border border-[#E2E8F0]/90 bg-gradient-to-br from-white/95 via-[#F6F2FF]/90 to-[#EFFAFF]/88 backdrop-blur-md p-4 text-center shadow-[0_20px_48px_rgba(79,39,232,0.12)] space-y-4 dark:border-[#334155]/90 dark:from-[#0F172A]/95 dark:via-[#0F172A]/90 dark:to-[#0F172A]/88 dark:shadow-black/50">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400">
          <AlertTriangle className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">Workspace Temporarily Unavailable</h1>
        <p className="text-xs text-[#475569] leading-relaxed dark:text-[#94A3B8]">
          We encountered a temporary issue loading this school view. Please retry or return to your
          school dashboard.
        </p>
        {error.digest && (
          <p className="text-[11px] font-mono text-[#64748B] dark:text-[#8E97C0]">Reference ID: {error.digest}</p>
        )}
        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          <button
            type="button"
            onClick={reset}
            className="rounded-[12px] bg-gradient-to-r from-[#7A38E5] via-[#4666E5] to-[#1FA2FF] px-4 py-2 text-xs font-bold text-white shadow-[0_6px_18px_rgba(122, 56, 229,0.28)] hover:brightness-110 cursor-pointer"
          >
            Try Again
          </button>
          {slug && (
            <Link
              href={buildSchoolRoute(slug)}
              className="rounded-[12px] border border-[#E2E8F0]/90 bg-white/85 backdrop-blur-sm px-4 py-2 text-xs font-bold text-[#0F172A] hover:border-[#7A38E5] dark:border-[#334155] dark:bg-[#0B1222]/85 dark:text-[#F8FAFC] dark:hover:border-[#1FA2FF]"
            >
              School Dashboard
            </Link>
          )}
        </div>
      </div>
    </main>
  );
}
