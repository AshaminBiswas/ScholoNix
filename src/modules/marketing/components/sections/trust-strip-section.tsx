import React from "react";
import {
  BookOpen,
  Building2,
  Cpu,
  GraduationCap,
  HardDrive,
  Languages,
  Layers,
  PhoneCall,
  ShieldCheck,
  Smartphone,
} from "lucide-react";

const ECOSYSTEM_STRIP = [
  { label: "CBSE Curriculum", icon: GraduationCap },
  { label: "ICSE & ISC", icon: BookOpen },
  { label: "IB & Cambridge", icon: Building2 },
  { label: "State Boards", icon: Layers },
  { label: "PostgreSQL RLS", icon: ShieldCheck },
  { label: "Cloudflare R2", icon: HardDrive },
  { label: "RealtimeKit Calling", icon: PhoneCall },
  { label: "Android & iOS Apps", icon: Smartphone },
  { label: "EN · HI · BN · AR", icon: Languages },
  { label: "50k-Ready Edge", icon: Cpu },
];

export function TrustStripSection() {
  const repeatedItems = [...ECOSYSTEM_STRIP, ...ECOSYSTEM_STRIP];

  return (
    <section
      aria-label="Supported boards and platform architecture"
      className="border-b border-[#EEF0F7] bg-white py-14 dark:border-[#1E2440] dark:bg-[#07091A] sm:py-16"
    >
      <div className="snx-stagger-cinema mx-auto max-w-[1360px] px-4 text-center sm:px-6 lg:px-8">
        <h2 className="text-xl font-bold tracking-tight text-[#2f1c6a] dark:text-[#F8FAFF] sm:text-2xl">
          Built for Modern Education Boards &amp; Cloud Reliability
        </h2>
        <p className="mx-auto mt-2 max-w-xl text-sm text-[#555555] dark:text-[#A5B0C8]">
          One configurable platform ready for diverse grading schemes, languages, and
          multi-campus teams.
        </p>
      </div>

      {/* Infinite Smooth Monochrome Marquee */}
      <div className="ek-marquee-viewport relative mt-9 overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 z-10 w-16 bg-gradient-to-r from-white to-transparent dark:from-[#07091A] sm:w-28"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 z-10 w-16 bg-gradient-to-l from-white to-transparent dark:from-[#07091A] sm:w-28"
        />

        <div className="ek-marquee-track items-center gap-6 px-4">
          {repeatedItems.map((item, idx) => {
            const Icon = item.icon;
            return (
              <div
                key={`${item.label}-${idx}`}
                className="flex shrink-0 items-center gap-2.5 rounded-full border border-[#E5E7F2] bg-[#F9FAFB] px-5 py-2.5 text-sm font-semibold text-[#475569] grayscale transition-all duration-200 hover:border-[#673de6]/40 hover:text-[#2f1c6a] hover:grayscale-0 dark:border-[#29304D] dark:bg-[#11152D] dark:text-[#A5B0C8] dark:hover:border-[#8B5CF6] dark:hover:text-[#F8FAFF]"
              >
                <Icon className="h-4 w-4 text-[#673de6] dark:text-[#A78BFA]" aria-hidden="true" />
                <span className="whitespace-nowrap">{item.label}</span>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}