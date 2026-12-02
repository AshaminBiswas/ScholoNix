"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, Sparkles, Zap } from "lucide-react";
import type { EffectiveTenantEntitlements } from "@/modules/platform/feature-engine";
import { FREQUENT_SCHOOL_QUICK_LINKS } from "@/modules/school/dashboard-registry";
import { buildSchoolRoute } from "@/modules/school/utils/shell-props";

interface WidgetQuickLinksProps {
  schoolSlug: string;
  userRole: string;
  entitlements?: EffectiveTenantEntitlements;
}

export function WidgetQuickLinks({
  schoolSlug,
  userRole,
  entitlements,
}: WidgetQuickLinksProps) {
  const upperRole = String(userRole || "SCHOOL_ADMIN").trim().toUpperCase();
  const visibleLinks = FREQUENT_SCHOOL_QUICK_LINKS.filter((item) => {
    const roleOk = item.allowedRoles.includes(upperRole);
    const modOk =
      !item.requiredModule ||
      !entitlements ||
      Boolean(entitlements.modules[item.requiredModule]);
    return roleOk && modOk;
  });

  if (visibleLinks.length === 0) return null;

  return (
    <section
      aria-label="Quick links to frequently used school operations"
      className="rounded-[20px] border border-[#D6DBF0]/90 bg-gradient-to-br from-white/95 via-[#FAF8FF]/90 to-[#F1F5FF]/85 backdrop-blur-md p-5 shadow-[0_8px_24px_rgba(24,18,77,0.06)] dark:border-[#2C3159]/90 dark:from-[#141731]/95 dark:via-[#171A38]/90 dark:to-[#121734]/85 dark:shadow-[0_10px_28px_rgba(3,5,18,0.45)]"
    >
      <div className="flex items-center justify-between gap-2 mb-4">
        <div className="flex items-center gap-2">
          <Zap className="h-4 w-4 text-[#663CF6] dark:text-[#A78BFA]" />
          <h3 className="text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
            Quick Operations
          </h3>
        </div>
        {entitlements && (
          <span className="inline-flex items-center gap-1 rounded-full bg-[#EDE7FF] px-2.5 py-0.5 text-[10px] font-bold text-[#5B21B6] dark:bg-[#251D4A] dark:text-[#C4B5FD]">
            <Sparkles className="h-3 w-3" />
            {entitlements.planName}
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {visibleLinks.map((link) => (
          <Link
            key={link.id}
            href={buildSchoolRoute(schoolSlug, link.subPath)}
            className="group flex items-center justify-between rounded-xl border border-[#E5E8F5] bg-white/85 px-3.5 py-3 text-left transition hover:border-[#663CF6] hover:bg-[#F7F4FF] dark:border-[#272B4D] dark:bg-[#10132C] dark:hover:border-[#8B5CF6] dark:hover:bg-[#1A1E3F]"
          >
            <div>
              <p className="text-xs font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
                {link.label}
              </p>
              <p className="mt-0.5 text-[11px] text-[#4D5072] dark:text-[#9EA4C8]">
                {link.description}
              </p>
            </div>
            <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#663CF6] transition-transform group-hover:translate-x-0.5 dark:text-[#A78BFA]" />
          </Link>
        ))}
      </div>
    </section>
  );
}
