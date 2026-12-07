"use client";

import React from "react";
import {
  BarChart3,
  CreditCard,
  FileSpreadsheet,
  HandCoins,
  Layers,
  Receipt,
} from "lucide-react";
import { formatInrFromPaise } from "@/modules/fees/calculator";

export type FeesWorkspaceTab =
  | "dashboard"
  | "heads"
  | "categories"
  | "structures"
  | "assignment"
  | "assign"
  | "collect"
  | "receipts"
  | "dues"
  | "concessions"
  | "ledgers"
  | "activity"
  | "reports"
  | "settings";

interface FeesPlanMicroStripProps {
  planTier: string;
  todayCollectedPaise: number;
  outstandingPaise: number;
  receiptsCount: number;
  nextReceiptPreview: string;
  onSelectTab: (tab: FeesWorkspaceTab) => void;
}

export function FeesPlanMicroStrip({
  planTier,
  todayCollectedPaise,
  outstandingPaise,
  receiptsCount,
  nextReceiptPreview,
  onSelectTab,
}: FeesPlanMicroStripProps) {
  const pills = [
    {
      id: "structures" as const,
      icon: Layers,
      title: "Heads & Structures",
      meta: "Categories & class plans",
    },
    {
      id: "assign" as const,
      icon: FileSpreadsheet,
      title: "Assign & Concessions",
      meta: "Class/student billing & waivers",
    },
    {
      id: "collect" as const,
      icon: HandCoins,
      title: "Counter Collection",
      meta: `Next: ${nextReceiptPreview}`,
    },
    {
      id: "ledgers" as const,
      icon: Receipt,
      title: "Ledgers & Receipts",
      meta: `${receiptsCount} receipts · Dues ${formatInrFromPaise(outstandingPaise)}`,
    },
    {
      id: "reports" as const,
      icon: BarChart3,
      title: "Daily & Fee Reports",
      meta: `Today: ${formatInrFromPaise(todayCollectedPaise)}`,
    },
  ];

  return (
    <section
      aria-label="Starter Plan Fee Management Core Capabilities"
      className="rounded-[20px] border border-[#DCE0F4] bg-gradient-to-r from-white via-[#F6F2FF] to-[#F3F6FF] p-4 shadow-xs dark:border-[#1E293B] dark:from-[#0F172A] dark:via-[#0F172A] dark:to-[#121631]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#F7F9FC] dark:border-[#242848]">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-xl bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
            <CreditCard className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Fee Management &ndash; Core
            </p>
            <p className="text-[11px] font-medium text-[#475569] dark:text-[#94A3B8]">
              {planTier} Plan Module &middot; Structures, Class/Student Billing, Counter Receipts, Concessions &amp; Dues
            </p>
          </div>
        </div>
        <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
          Integer Minor-Unit Ledger
        </span>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
        {pills.map((p) => {
          const Icon = p.icon;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => onSelectTab(p.id)}
              className="flex items-center gap-2.5 rounded-xl border border-[#F7F9FC] bg-white/90 px-3 py-2 text-left transition hover:border-[#7A38E5]/50 hover:bg-[#F6F2FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A38E5] dark:border-[#1E293B] dark:bg-[#0B1222] dark:hover:border-[#1FA2FF]/60 dark:hover:bg-[#1A1D3D]"
            >
              <Icon className="h-4 w-4 shrink-0 text-[#7A38E5] dark:text-[#29D8F5]" aria-hidden="true" />
              <div className="min-w-0">
                <p className="truncate text-[11px] font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {p.title}
                </p>
                <p className="truncate text-[10px] font-medium text-[#475569] dark:text-[#94A3B8]">
                  {p.meta}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
