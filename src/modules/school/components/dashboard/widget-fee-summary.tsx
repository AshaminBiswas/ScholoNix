"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, CreditCard } from "lucide-react";
import { buildSchoolRoute } from "@/modules/school/utils/shell-props";
import type { FeeCollectionData } from "@/modules/school/types";

interface WidgetFeeSummaryProps {
  schoolSlug: string;
  feeCollection: FeeCollectionData;
}

export function WidgetFeeSummary({ schoolSlug, feeCollection }: WidgetFeeSummaryProps) {
  return (
    <section
      aria-label="Fee collection and pending dues summary"
      className="rounded-[20px] border border-[#D6DBF0]/90 bg-gradient-to-br from-white/95 via-[#FAF8FF]/90 to-[#F1F5FF]/85 backdrop-blur-md p-5 shadow-[0_8px_24px_rgba(24,18,77,0.06)] dark:border-[#2C3159]/90 dark:from-[#141731]/95 dark:via-[#171A38]/90 dark:to-[#121734]/85 dark:shadow-[0_10px_28px_rgba(3,5,18,0.45)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div className="flex items-center gap-2">
          <CreditCard className="h-4 w-4 text-[#663CF6] dark:text-[#A78BFA]" />
          <h3 className="text-sm font-extrabold text-[#08093B] dark:text-[#F3F5FF]">
            Fee Collection &amp; Pending Dues
          </h3>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:border-emerald-800/70 dark:text-emerald-300">
            {feeCollection.collectionRate}% Collected
          </span>
          <Link
            href={buildSchoolRoute(schoolSlug, "admissions?tab=admitted")}
            className="inline-flex items-center gap-1 rounded-full border border-[#D6DBF0] bg-white px-2.5 py-1 text-[11px] font-bold text-[#4F27E8] hover:border-[#663CF6] dark:border-[#343B6B] dark:bg-[#10142C] dark:text-[#C4B5FD]"
          >
            <span>Open Ledgers</span>
            <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-[#E5E8F5] bg-white/80 p-3 dark:border-[#272B4D] dark:bg-[#10132C]">
          <p className="text-[10px] font-bold uppercase text-[#76799C] dark:text-[#9DA6CC]">
            Collected
          </p>
          <p className="mt-1 text-base font-black text-emerald-700 dark:text-emerald-300">
            ₹{feeCollection.collectedAmount.toLocaleString("en-IN")}
          </p>
        </div>
        <div className="rounded-xl border border-[#E5E8F5] bg-white/80 p-3 dark:border-[#272B4D] dark:bg-[#10132C]">
          <p className="text-[10px] font-bold uppercase text-[#76799C] dark:text-[#9DA6CC]">
            Net Billed
          </p>
          <p className="mt-1 text-base font-black text-[#08093B] dark:text-[#F3F5FF]">
            ₹{feeCollection.totalFee.toLocaleString("en-IN")}
          </p>
        </div>
        <div className="rounded-xl border border-[#E5E8F5] bg-white/80 p-3 dark:border-[#272B4D] dark:bg-[#10132C]">
          <p className="text-[10px] font-bold uppercase text-[#76799C] dark:text-[#9DA6CC]">
            Pending Dues
          </p>
          <p className="mt-1 text-base font-black text-amber-600 dark:text-amber-400">
            ₹{feeCollection.pendingFee.toLocaleString("en-IN")}
          </p>
        </div>
        <div className="rounded-xl border border-[#E5E8F5] bg-white/80 p-3 dark:border-[#272B4D] dark:bg-[#10132C]">
          <p className="text-[10px] font-bold uppercase text-[#76799C] dark:text-[#9DA6CC]">
            Overdue
          </p>
          <p className="mt-1 text-base font-black text-rose-600 dark:text-rose-400">
            ₹{feeCollection.overdueFee.toLocaleString("en-IN")}
          </p>
        </div>
      </div>

      {/* Progress Meter */}
      <div className="mt-4">
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#ECEFFB] dark:bg-[#232746]">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#663CF6] to-emerald-500 transition-all"
            style={{ width: `${Math.min(100, Math.max(0, feeCollection.collectionRate))}%` }}
          />
        </div>
      </div>
    </section>
  );
}
