import React from "react";
import { Check, X } from "lucide-react";
import { OLD_VS_NEW_POINTS } from "../../data/landing-data";

export function ProblemSolutionSection() {
  return (
    <section className="py-16 sm:py-20 lg:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-bold uppercase tracking-wider text-[#6D28D9] dark:text-[#A78BFA]">
            Why Schools Switch
          </p>
          <h2 className="mt-2.5 text-3xl font-extrabold tracking-tight text-[#0F172A] dark:text-[#F8FAFC] sm:text-4xl">
            Replace 5 Disconnected Apps With One Unified System
          </h2>
          <p className="mt-3 text-base leading-relaxed text-[#475569] dark:text-[#CBD5E1]">
            Stop stitching together spreadsheets, chat groups, fee registers, and PDF editors
            that break every exam season.
          </p>
        </div>

        <div className="mt-12 overflow-hidden rounded-[16px] border border-[#E2E8F0] bg-white shadow-xs dark:border-[#2E2A69] dark:bg-[#111827]">
          <div className="grid grid-cols-1 border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-bold uppercase tracking-wider dark:border-[#2E2A69] dark:bg-[#0B0F24] md:grid-cols-2">
            <div className="px-6 py-4 text-[#475569] dark:text-[#94A3B8]">
              The Disconnected Way
            </div>
            <div className="border-t border-[#E2E8F0] px-6 py-4 text-[#6D28D9] dark:border-[#2E2A69] dark:text-[#A78BFA] md:border-t-0 md:border-l">
              The ScholoNix Operating System
            </div>
          </div>

          <ul className="divide-y divide-[#E2E8F0] dark:divide-[#2E2A69]">
            {OLD_VS_NEW_POINTS.map((item) => (
              <li
                key={item.oldWay}
                className="group grid grid-cols-1 transition-colors duration-200 hover:bg-[#F5F3FF]/60 dark:hover:bg-[#1E1B4B]/40 md:grid-cols-2"
              >
                <div className="flex items-start gap-3 px-6 py-5 text-sm leading-relaxed text-[#475569] dark:text-[#94A3B8]">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#F1F5F9] text-[#64748B] transition-transform duration-200 group-hover:scale-105 dark:bg-[#1E293B] dark:text-[#94A3B8]">
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                  <span>{item.oldWay}</span>
                </div>
                <div className="flex items-start gap-3 border-t border-[#E2E8F0] bg-[#F8FAFC]/60 px-6 py-5 text-sm font-medium leading-relaxed text-[#0F172A] transition-colors duration-200 group-hover:bg-[#F3E8FF]/45 dark:border-[#2E2A69] dark:bg-[#1E1B4B]/25 dark:text-[#F8FAFC] dark:group-hover:bg-[#2E1065]/40 md:border-t-0 md:border-l">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#DCFCE7] text-[#15803D] transition-transform duration-200 group-hover:scale-110 dark:bg-[#064E3B] dark:text-[#34D399]">
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                  <span>{item.scholoNixWay}</span>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
