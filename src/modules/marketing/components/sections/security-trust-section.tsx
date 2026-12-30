import React from "react";
import Link from "next/link";
import { ArrowRight, Building2, Cloud, Lock, ShieldCheck } from "lucide-react";
import { SECURITY_PILLARS } from "../../data/landing-data";

const ICONS = [ShieldCheck, Lock, Building2, Cloud];

export function SecurityTrustSection() {
  return (
    <section
      id="security"
      className="border-y border-[#E5E7F2] bg-[#F2F6FF] py-16 dark:border-[#29304D] dark:bg-[#0B0E23] sm:py-20 lg:py-24"
    >
      <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
        <div className="lg:col-span-5">
          <h2 className="text-3xl font-extrabold tracking-[-0.025em] text-[#0B1035] dark:text-[#F8FAFF] sm:text-4xl lg:text-[48px] lg:leading-[1.12]">
            Your School Data Deserves Protection
          </h2>
          <p className="mt-4 text-base leading-relaxed text-[#475569] dark:text-[#CBD5E1]">
            Built with structured access controls and isolated school workspaces so student
            records, fee ledgers, and staff files stay organized and protected.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-5">
            <Link
              href="/privacy"
              className="group inline-flex items-center gap-1.5 text-sm font-bold text-[#1700BC] transition-colors hover:text-[#7200FF] dark:text-[#B5A3FF] dark:hover:text-[#DDD6FE]"
            >
              <span>Read our Privacy Policy</span>
              <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
            </Link>
            <Link
              href="/security"
              className="inline-flex items-center gap-1 text-sm font-semibold text-[#475569] hover:text-[#0B1035] dark:text-[#A5B0C8] dark:hover:text-[#F8FAFF]"
            >
              Security Overview
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-7">
          {SECURITY_PILLARS.map((pillar, idx) => {
            const Icon = ICONS[idx] ?? ShieldCheck;
            const iconTone =
              idx % 2 === 0
                ? "text-[#7200FF] dark:text-[#A78BFA]"
                : "text-[#2400FF] dark:text-[#60A5FA]";
            return (
              <div
                key={pillar.id}
                className="rounded-[20px] border border-[#E5E7F2] bg-white p-5 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-[#DDD6FE] dark:border-[#252C49] dark:bg-[#11152D] dark:hover:border-[#51458A] dark:hover:bg-[#181D3A]"
              >
                <div className="mb-3 flex items-center justify-between gap-2">
                  <Icon className={`h-6 w-6 ${iconTone}`} aria-hidden="true" />
                  <span className="rounded-full bg-[#F5F3FF] px-2.5 py-0.5 text-[10px] font-bold text-[#1700BC] dark:bg-[#151933] dark:text-[#B5A3FF]">
                    {pillar.badge}
                  </span>
                </div>
                <h3 className="text-[18px] font-bold text-[#0B1035] dark:text-[#F8FAFF]">
                  {pillar.title}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[#475569] dark:text-[#CBD5E1]">
                  {pillar.description}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
