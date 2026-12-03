"use client";

import React from "react";
import Link from "next/link";
import { Coins, Clock, ArrowRight } from "lucide-react";
import type { FeeCollectionData } from "@/modules/school/types";
import { buildSchoolRoute } from "../school-workspace-shell";

interface WidgetFeeSummaryProps {
  schoolSlug: string;
  feeCollection: FeeCollectionData;
}

export function WidgetFeeSummary({ schoolSlug, feeCollection }: WidgetFeeSummaryProps) {
  const collectedPct = Math.max(0, Math.min(100, feeCollection.collectionRate));
  const pendingPct =
    feeCollection.totalFee > 0 ? Math.max(0, 100 - collectedPct) : 0;

  return (
    <section
      aria-label="Fee collection and pending dues summary"
      className="rounded-[14px] border border-[#E3E6F4] bg-white/95 p-3 sm:p-3.5 shadow-[0_4px_16px_rgba(15, 23, 42,0.04)] dark:border-[#1E293B] dark:bg-[#0F172A]/95 dark:shadow-[0_6px_22px_rgba(2, 6, 23,0.45)]"
    >
      <div className="flex items-center justify-between gap-2 pb-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#F6F2FF] text-[#7A38E5] dark:bg-[#1D1538] dark:text-[#C4B5FD]">
            <Coins className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <h2 className="truncate text-xs sm:text-[13px] font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            Fee Collection
          </h2>
          <span className="hidden sm:inline text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
            &amp; Pending Dues
          </span>
        </div>

        <Link
          href={buildSchoolRoute(schoolSlug, "fees")}
          className="inline-flex shrink-0 items-center gap-1 text-[11px] font-bold text-[#7A38E5] hover:text-[#4666E5] dark:text-[#29D8F5] dark:hover:text-[#C4B5FD]"
        >
          <span>View Details</span>
          <ArrowRight className="h-3 w-3" aria-hidden="true" />
        </Link>
      </div>

      <div className="flex flex-col lg:flex-row lg:items-center gap-2.5 sm:gap-3.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 lg:w-[430px] shrink-0">
          {/* Collected Tile */}
          <div className="flex items-center gap-2.5 rounded-xl border border-[#BBF7D0] bg-[#EAFBF0] px-3 py-2 dark:border-[#1E5438] dark:bg-[#0F291B]">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#DCFCE7] text-[#16A34A] dark:bg-[#183E2B] dark:text-[#4ADE80]">
              <Coins className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm sm:text-[15px] font-extrabold leading-tight text-[#16A34A] tabular-nums dark:text-[#4ADE80]">
                &#8377; {feeCollection.collectedAmount.toLocaleString("en-IN")}
              </p>
              <p className="text-[10.5px] font-semibold text-[#15803D] dark:text-[#86EFAC]">
                Collected ({collectedPct.toFixed(1)}%)
              </p>
            </div>
          </div>

          {/* Pending Tile */}
          <div className="flex items-center gap-2.5 rounded-xl border border-[#FECDD3] bg-[#FFF0F2] px-3 py-2 dark:border-[#632030] dark:bg-[#2E1118]">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#FFE4E6] text-[#E11D48] dark:bg-[#4C1724] dark:text-[#FB7185]">
              <Clock className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm sm:text-[15px] font-extrabold leading-tight text-[#E11D48] tabular-nums dark:text-[#FB7185]">
                &#8377; {feeCollection.pendingFee.toLocaleString("en-IN")}
              </p>
              <p className="text-[10.5px] font-semibold text-[#BE123C] dark:text-[#FDA4AF]">
                Pending ({pendingPct.toFixed(1)}%)
              </p>
            </div>
          </div>
        </div>

        {/* Full Progress Bar + Completion Rate */}
        <div className="flex-1 flex flex-col justify-center gap-1">
          <div className="flex items-center gap-2.5">
            <div className="h-3 flex-1 rounded-full bg-[#ECEFFB] overflow-hidden dark:bg-[#1E2346]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#22C55E] to-[#16A34A] transition-all duration-500"
                style={{ width: `${collectedPct}%` }}
              />
            </div>
            <span className="shrink-0 text-xs sm:text-sm font-extrabold text-[#0F172A] tabular-nums dark:text-[#F8FAFC]">
              {collectedPct.toFixed(1)}%
            </span>
          </div>

          {feeCollection.overdueFee > 0 && (
            <p className="text-[10.5px] font-medium text-[#BE123C] dark:text-[#FDA4AF]">
              Overdue arrears: &#8377;{feeCollection.overdueFee.toLocaleString("en-IN")}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
