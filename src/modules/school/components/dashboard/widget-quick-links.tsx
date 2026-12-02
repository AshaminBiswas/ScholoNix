"use client";

import React from "react";
import Link from "next/link";
import {
  UserPlus,
  CalendarCheck2,
  Coins,
  Megaphone,
  CalendarDays,
  FileSpreadsheet,
  BarChart3,
  ShieldCheck,
  Zap,
} from "lucide-react";
import type { EffectiveTenantEntitlements, FeatureModuleKey } from "@/modules/platform/feature-engine";
import { buildSchoolRoute } from "../school-workspace-shell";

interface WidgetQuickLinksProps {
  schoolSlug: string;
  userRole: string;
  entitlements?: EffectiveTenantEntitlements;
}

interface QuickLinkTile {
  id: string;
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  requiredModule?: FeatureModuleKey;
  roles?: string[];
}

export function WidgetQuickLinks({
  schoolSlug,
  userRole,
  entitlements,
}: WidgetQuickLinksProps) {
  const upperRole = userRole.trim().toUpperCase();

  const allTiles: QuickLinkTile[] = [
    {
      id: "add-student",
      label: "Add Student",
      href: buildSchoolRoute(schoolSlug, "students"),
      icon: UserPlus,
      roles: ["PLATFORM_SUPER_ADMIN", "SCHOOL_ADMIN", "PRINCIPAL", "STAFF"],
    },
    {
      id: "mark-attendance",
      label: "Mark Attendance",
      href: buildSchoolRoute(schoolSlug, "attendance"),
      icon: CalendarCheck2,
      requiredModule: "attendance",
    },
    {
      id: "collect-fee",
      label: "Collect Fee",
      href: buildSchoolRoute(schoolSlug, "fees"),
      icon: Coins,
      requiredModule: "feeLedgers",
      roles: ["PLATFORM_SUPER_ADMIN", "SCHOOL_ADMIN", "PRINCIPAL", "ACCOUNTANT", "STAFF"],
    },
    {
      id: "create-notice",
      label: "Create Notice",
      href: buildSchoolRoute(schoolSlug, "communications"),
      icon: Megaphone,
    },
    {
      id: "academic-calendar",
      label: "Academic Calendar",
      href: buildSchoolRoute(schoolSlug, "academics/calendar"),
      icon: CalendarDays,
    },
    {
      id: "exam-setup",
      label: "Exam Setup",
      href: buildSchoolRoute(schoolSlug, "exams"),
      icon: FileSpreadsheet,
      requiredModule: "examsResults",
    },
    {
      id: "reports",
      label: "Reports",
      href: buildSchoolRoute(schoolSlug, "reports"),
      icon: BarChart3,
    },
    {
      id: "manage-approvals",
      label: "Manage Approvals",
      href: buildSchoolRoute(schoolSlug, "admissions?tab=applications"),
      icon: ShieldCheck,
      roles: ["PLATFORM_SUPER_ADMIN", "SCHOOL_ADMIN", "PRINCIPAL", "STAFF"],
    },
  ];

  const visibleTiles = allTiles.filter((tile) => {
    const moduleOk =
      !tile.requiredModule || !entitlements || Boolean(entitlements.modules[tile.requiredModule]);
    const roleOk = !tile.roles || tile.roles.includes(upperRole);
    return moduleOk && roleOk;
  });

  if (visibleTiles.length === 0) return null;

  return (
    <section
      aria-label="Quick links to school operations"
      className="rounded-[14px] border border-[#E3E6F4] bg-white/95 p-3 sm:p-3.5 shadow-[0_4px_16px_rgba(24,18,77,0.04)] dark:border-[#272B4D] dark:bg-[#141731]/95 dark:shadow-[0_6px_22px_rgba(3,5,18,0.45)] flex flex-col justify-between"
    >
      <div className="flex items-center gap-2 pb-2">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#EDE7FF] text-[#663CF6] dark:bg-[#251D4A] dark:text-[#C4B5FD]">
          <Zap className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
        <h2 className="text-xs sm:text-[13px] font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
          Quick Links
        </h2>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {visibleTiles.map((tile) => {
          const Icon = tile.icon;
          return (
            <Link
              key={tile.id}
              href={tile.href}
              className="group flex flex-col items-center justify-center gap-1.5 rounded-xl border border-[#ECEFFB] bg-[#FAF9FE] px-2 py-2.5 text-center transition hover:border-[#9B76FF] hover:bg-[#F3EEFF] dark:border-[#252A4D] dark:bg-[#181B38]/80 dark:hover:border-[#7C5CFF] dark:hover:bg-[#211E4A]"
            >
              <Icon
                className="h-4 w-4 sm:h-[18px] sm:w-[18px] text-[#663CF6] transition-transform group-hover:scale-110 dark:text-[#A78BFA]"
                aria-hidden={true}
              />
              <span className="text-[10.5px] font-bold leading-tight text-[#08093B] dark:text-[#F3F5FF]">
                {tile.label}
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
