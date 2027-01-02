"use client";

import React from "react";
import {
  Check,
  FileText,
  GraduationCap,
  Mic,
  PhoneCall,
  Receipt,
  ShieldCheck,
  User,
  Video,
} from "lucide-react";
import type { StudioWorkflowId } from "./studio-data";
import styles from "./studio.module.css";

interface StudioIllustrationProps {
  workflowId: StudioWorkflowId;
  completionLabel: string;
}

export function StudioIllustration({
  workflowId,
  completionLabel,
}: StudioIllustrationProps) {
  return (
    <div className={`${styles.illustrationFloat} relative mx-auto flex h-[176px] w-[156px] shrink-0 items-center justify-center sm:h-[188px] sm:w-[168px]`}>
      {/* Subtle tilted stacked backdrop card */}
      <div
        aria-hidden="true"
        className="absolute inset-x-3 top-2 bottom-2 rotate-[6deg] rounded-[18px] bg-[#DCD4FC] dark:bg-[#291F57]"
      />

      {/* Foreground Dynamic Illustration Card */}
      {workflowId === "report-cards" && (
        <div className="relative z-10 flex h-[160px] w-[134px] -rotate-[2deg] flex-col overflow-hidden rounded-[16px] border border-[#E4E1F3] bg-white p-2.5 shadow-[0_14px_30px_rgba(39,31,80,0.14)] dark:border-[#39416B] dark:bg-[#171B36] sm:h-[168px] sm:w-[144px]">
          <div className="flex items-center gap-1.5 rounded-[8px] bg-gradient-to-r from-[#5025d1] to-[#653EE6] px-2 py-1.5 text-white">
            <GraduationCap className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate text-[9px] font-bold">Report card</span>
          </div>
          <div className="mt-2.5 flex items-center gap-2">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#EFEAFE] text-[#653EE6] dark:bg-[#2A2055] dark:text-[#C4B5FD]">
              <User className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            <div className="flex-1 space-y-1">
              <div className="h-1.5 w-4/5 rounded-full bg-[#94A3B8]/80 dark:bg-[#64748B]" />
              <div className="h-1 w-1/2 rounded-full bg-[#CBD5E1] dark:bg-[#334155]" />
            </div>
          </div>
          <div className="mt-auto space-y-2 pb-1">
            {[
              { w: "86%", bar: "bg-[#653EE6]" },
              { w: "74%", bar: "bg-[#09AD91]" },
              { w: "92%", bar: "bg-[#7952FF]" },
            ].map((row, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <div className="h-1.5 w-8 rounded-full bg-[#E2E8F0] dark:bg-[#334155]" />
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#F1F0FA] dark:bg-[#252C49]">
                  <div className={`h-full rounded-full ${row.bar}`} style={{ width: row.w }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {workflowId === "fee-receipts" && (
        <div className="relative z-10 flex h-[160px] w-[134px] -rotate-[2deg] flex-col overflow-hidden rounded-[16px] border border-[#E4E1F3] bg-white p-2.5 shadow-[0_14px_30px_rgba(39,31,80,0.14)] dark:border-[#39416B] dark:bg-[#171B36] sm:h-[168px] sm:w-[144px]">
          <div className="flex items-center justify-between rounded-[8px] bg-[#EFEAFE] px-2 py-1.5 dark:bg-[#2A2055]">
            <span className="flex items-center gap-1 text-[9px] font-bold text-[#653EE6] dark:text-[#C4B5FD]">
              <Receipt className="h-3 w-3" aria-hidden="true" />
              #SN-2041
            </span>
            <span className="rounded bg-[#09AD91] px-1.5 py-0.5 text-[7px] font-extrabold text-white">
              PAID
            </span>
          </div>
          <div className="mt-3 text-center">
            <p className="text-[8px] font-semibold uppercase tracking-wide text-[#605E77] dark:text-[#94A3B8]">
              Amount Received
            </p>
            <p className="mt-0.5 text-lg font-extrabold text-[#271F50] tabular-nums dark:text-[#F8FAFF]">
              ₹18,500
            </p>
          </div>
          <div className="mt-auto space-y-1.5 border-t border-dashed border-[#E4E1F3] pt-2 dark:border-[#334155]">
            <div className="flex justify-between text-[8px] text-[#605E77] dark:text-[#A5B0C8]">
              <span>Tuition Fee</span>
              <span className="font-bold tabular-nums">₹15,500</span>
            </div>
            <div className="flex justify-between text-[8px] text-[#605E77] dark:text-[#A5B0C8]">
              <span>Lab &amp; Lib</span>
              <span className="font-bold tabular-nums">₹3,000</span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-[#EFEAFE] dark:bg-[#252C49]" />
          </div>
        </div>
      )}

      {workflowId === "class-calls" && (
        <div className="relative z-10 flex h-[160px] w-[134px] -rotate-[2deg] flex-col overflow-hidden rounded-[16px] border border-[#39416B] bg-[#1D163D] p-2.5 text-white shadow-[0_14px_30px_rgba(39,31,80,0.28)] sm:h-[168px] sm:w-[144px]">
          <div className="flex items-center justify-between text-[8px] font-bold text-[#DDD6FE]">
            <span className="inline-flex items-center gap-1">
              <span className="h-1.5 w-1.5 rounded-full bg-[#09AD91]" />
              Class 8-B
            </span>
            <span>HD</span>
          </div>
          <div className="mt-2 grid flex-1 grid-cols-2 gap-1.5">
            {["T", "A", "R", "M"].map((initial, i) => (
              <div
                key={initial}
                className={`flex items-center justify-center rounded-[8px] text-xs font-extrabold ${
                  i === 0
                    ? "bg-[#653EE6] text-white ring-1 ring-white/40"
                    : "bg-white/12 text-[#DDD6FE]"
                }`}
              >
                {initial}
              </div>
            ))}
          </div>
          <div className="mt-2 flex items-center justify-center gap-2 rounded-[10px] bg-white/10 py-1.5">
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white/18">
              <Mic className="h-2.5 w-2.5" aria-hidden="true" />
            </span>
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white/18">
              <Video className="h-2.5 w-2.5" aria-hidden="true" />
            </span>
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#09AD91]">
              <PhoneCall className="h-2.5 w-2.5" aria-hidden="true" />
            </span>
          </div>
        </div>
      )}

      {workflowId === "file-sharing" && (
        <div className="relative z-10 flex h-[160px] w-[134px] -rotate-[2deg] flex-col overflow-hidden rounded-[16px] border border-[#E4E1F3] bg-white p-2.5 shadow-[0_14px_30px_rgba(39,31,80,0.14)] dark:border-[#39416B] dark:bg-[#171B36] sm:h-[168px] sm:w-[144px]">
          <div className="flex items-center justify-between rounded-[8px] bg-[#EFEAFE] px-2 py-1.5 dark:bg-[#2A2055]">
            <span className="flex items-center gap-1 text-[9px] font-bold text-[#653EE6] dark:text-[#C4B5FD]">
              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
              R2 Vault
            </span>
            <span className="text-[7px] font-bold text-[#653EE6] dark:text-[#C4B5FD]">
              100 MB
            </span>
          </div>
          <div className="my-auto flex flex-col items-center py-2 text-center">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-[#653EE6] to-[#7952FF] text-white shadow-md">
              <FileText className="h-5 w-5" aria-hidden="true" />
            </span>
            <p className="mt-2 text-[9px] font-bold text-[#271F50] dark:text-[#F8FAFF]">
              Notes_Pack.zip
            </p>
            <p className="text-[8px] font-medium text-[#605E77] dark:text-[#94A3B8]">
              18.4 MB · Scanned
            </p>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EFEAFE] dark:bg-[#252C49]">
            <div className="h-full w-full rounded-full bg-[#09AD91]" />
          </div>
        </div>
      )}

      {/* Green Completion Checkmark Badge (#09AD91) */}
      <span
        role="img"
        aria-label={completionLabel}
        className={`${styles.checkPop} absolute bottom-1 right-1 z-20 flex h-10 w-10 items-center justify-center rounded-full border-[3px] border-white bg-[#09AD91] text-white shadow-[0_8px_18px_rgba(9,173,145,0.38)] dark:border-[#11152D]`}
      >
        <Check className="h-5 w-5" strokeWidth={3} aria-hidden="true" />
      </span>
    </div>
  );
}
