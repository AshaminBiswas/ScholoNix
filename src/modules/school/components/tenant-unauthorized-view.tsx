"use client";

import React from "react";
import Link from "next/link";
import type { Route } from "next";
import { ShieldAlert, ArrowLeft } from "lucide-react";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { AtmosphericBackground } from "@/components/ui/atmospheric-background";

interface TenantUnauthorizedViewProps {
  ownSchoolSlug: string;
  ownSchoolName: string;
}

export function TenantUnauthorizedView({
  ownSchoolSlug,
  ownSchoolName,
}: TenantUnauthorizedViewProps) {
  const ownWorkspaceHref = `/${ownSchoolSlug}` as Route;

  return (
    <div className="relative min-h-screen overflow-x-clip bg-transparent flex items-center justify-center p-4 font-sans">
      <AtmosphericBackground />
      <div className="fixed right-4 top-4 z-50">
        <ThemeToggle />
      </div>
      <div className="w-full max-w-md rounded-[24px] border border-[#E2E8F0]/90 bg-gradient-to-br from-white/95 via-[#F6F2FF]/90 to-[#EFFAFF]/88 backdrop-blur-md p-7 text-center shadow-[0_20px_48px_rgba(79,39,232,0.12)] dark:border-[#334155]/90 dark:from-[#0F172A]/95 dark:via-[#0F172A]/90 dark:to-[#0F172A]/88 dark:shadow-black/50">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-red-50 text-red-600 ring-8 ring-red-50/60 dark:bg-red-950/60 dark:text-red-400 dark:ring-red-950/30">
          <ShieldAlert className="h-7 w-7" />
        </div>
        <h1 className="mt-4 text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
          Access Restricted
        </h1>
        <p className="mt-2 text-xs sm:text-sm leading-relaxed text-[#475569] dark:text-[#94A3B8]">
          You are only authorized to access your own school workspace (
          <strong className="text-[#0F172A] dark:text-[#F8FAFC]">{ownSchoolName}</strong>).
        </p>
        <Link
          href={ownWorkspaceHref}
          className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-[14px] bg-gradient-to-r from-[#7A38E5] to-[#4666E5] px-5 py-3 text-sm font-bold text-white shadow-md shadow-purple-500/25 transition hover:opacity-95"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Go to {ownSchoolName}</span>
        </Link>
      </div>
    </div>
  );
}
