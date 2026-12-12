"use client";

import React from "react";
import Link from "next/link";
import {
  CheckCircle2,
  ClipboardCheck,
  FileSpreadsheet,
  IdCard,
  Layers,
  ShieldCheck,
  UserCheck,
  Users,
} from "lucide-react";
import {
  resolveEffectiveTenantEntitlements,
  type EffectiveTenantEntitlements,
} from "@/modules/platform/feature-engine";
import { buildSchoolRoute } from "@/modules/school/utils/shell-props";

interface SisPlanMicroStripProps {
  schoolSlug?: string;
  activeArea: "admissions" | "students";
  entitlements?: EffectiveTenantEntitlements;
  totalStudentsCount?: number;
  pendingApplicantsCount?: number;
  onOpenBulkImport?: () => void;
  onOpenIdCards?: () => void;
  onSelectLifecycleStatus?: (status: "ALL" | "ACTIVE" | "WITHDRAWN" | "ALUMNI") => void;
}

export function SisPlanMicroStrip({
  schoolSlug,
  activeArea,
  entitlements,
  totalStudentsCount,
  pendingApplicantsCount = 0,
  onOpenBulkImport,
  onOpenIdCards,
  onSelectLifecycleStatus,
}: SisPlanMicroStripProps) {
  if (!schoolSlug) return null;

  const effective =
    entitlements ??
    resolveEffectiveTenantEntitlements({
      planTier: "ESSENTIAL",
      planCode: "essential",
      planName: "Essential",
    });

  const maxSeats = effective.limits.maxStudents;
  const usedSeats = totalStudentsCount ?? 0;
  const quotaPct = maxSeats > 0 ? Math.min(100, Math.round((usedSeats / maxSeats) * 100)) : 0;

  const nodes: Array<{
    key: string;
    label: string;
    enabled: boolean;
    href: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      key: "enquiries",
      label: "Enquiries",
      enabled: effective.modules.enquiries,
      href: buildSchoolRoute(schoolSlug, "admissions?tab=enquiries"),
      icon: Layers,
    },
    {
      key: "admissions",
      label:
        pendingApplicantsCount > 0
          ? `Applicants (${pendingApplicantsCount})`
          : "Admissions & SIS",
      enabled: effective.modules.admissions,
      href: buildSchoolRoute(schoolSlug, "admissions?tab=enquiries"),
      icon: ClipboardCheck,
    },
    {
      key: "students",
      label: "Student Directory",
      enabled: effective.modules.students,
      href: buildSchoolRoute(schoolSlug, "students/list"),
      icon: Users,
    },
    {
      key: "parents",
      label: "Parent Mapping",
      enabled: effective.modules.parents,
      href: buildSchoolRoute(schoolSlug, "parents"),
      icon: UserCheck,
    },
  ];

  return (
    <section
      aria-label="Starter Plan SIS Micro-Structure"
      className="rounded-2xl border border-[#E2E8F0]/90 bg-white/90 p-3.5 shadow-xs backdrop-blur-md dark:border-[#1E293B] dark:bg-[#0F172A]/90"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F6F2FF] px-2.5 py-1 text-[11px] font-extrabold text-[#4666E5] dark:bg-[#1D1538] dark:text-[#D8C8FE]">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>{effective.planName} Plan · Admissions & SIS</span>
          </span>

          {typeof totalStudentsCount === "number" && (
            <span className="inline-flex items-center gap-2 rounded-full border border-[#F7F9FC] bg-[#F6F2FF] px-2.5 py-1 text-[11px] font-bold text-[#475569] dark:border-[#1E293B] dark:bg-[#0B1222] dark:text-[#94A3B8]">
              <span>
                Seats: {usedSeats.toLocaleString("en-IN")} / {maxSeats.toLocaleString("en-IN")} (
                {quotaPct}%)
              </span>
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {nodes.map((node) => {
            const Icon = node.icon;
            if (!node.enabled) {
              return (
                <span
                  key={node.key}
                  title="Locked on current plan"
                  className="inline-flex items-center gap-1 rounded-xl border border-dashed border-[#E2E8F0] px-2.5 py-1 text-[11px] font-semibold text-[#9499BA] dark:border-[#334155] dark:text-[#687099]"
                >
                  <Icon className="h-3 w-3" />
                  <span>{node.label}</span>
                </span>
              );
            }
            const isHighlighted =
              (activeArea === "admissions" &&
                (node.key === "admissions" || node.key === "enquiries")) ||
              (activeArea === "students" && node.key === "students");
            return (
              <Link
                key={node.key}
                href={node.href}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-[11px] font-bold transition ${
                  isHighlighted
                    ? "border-[#7A38E5] bg-[#F6F2FF] text-[#4666E5] dark:border-[#7A38E5] dark:bg-[#1D1538] dark:text-[#E5DCFF]"
                    : "border-[#E2E8F0] bg-white text-[#475569] hover:border-[#7A38E5] hover:text-[#7A38E5] dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0] dark:hover:border-[#1FA2FF]"
                }`}
              >
                <Icon className="h-3 w-3" />
                <span>{node.label}</span>
              </Link>
            );
          })}

          {onSelectLifecycleStatus && (
            <>
              {(["ACTIVE", "WITHDRAWN", "ALUMNI"] as const).map((statusKey) => (
                <button
                  key={statusKey}
                  type="button"
                  onClick={() => onSelectLifecycleStatus(statusKey)}
                  className="inline-flex items-center gap-1 rounded-xl border border-[#E2E8F0] bg-[#F6F2FF] px-2.5 py-1 text-[11px] font-bold text-[#475569] hover:border-[#7A38E5] hover:text-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#E2E8F0]"
                >
                  <CheckCircle2 className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                  <span>{statusKey}</span>
                </button>
              ))}
            </>
          )}

          {onOpenBulkImport && (
            <button
              type="button"
              onClick={onOpenBulkImport}
              className="inline-flex items-center gap-1 rounded-xl border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-bold text-[#0F172A] hover:border-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
            >
              <FileSpreadsheet className="h-3 w-3 text-[#7A38E5] dark:text-[#C4B5FD]" />
              <span>CSV/Excel Import</span>
            </button>
          )}

          {onOpenIdCards && (
            <button
              type="button"
              onClick={onOpenIdCards}
              className="inline-flex items-center gap-1 rounded-xl border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-bold text-[#0F172A] hover:border-[#7A38E5] cursor-pointer dark:border-[#334155] dark:bg-[#0B1222] dark:text-[#F8FAFC]"
            >
              <IdCard className="h-3 w-3 text-[#7A38E5] dark:text-[#C4B5FD]" />
              <span>ID Cards PDF</span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
