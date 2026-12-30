import React from "react";
import { GraduationCap, Network, ShieldCheck, Smartphone } from "lucide-react";

const CREDIBILITY_ITEMS = [
  {
    icon: GraduationCap,
    title: "Multi-Board Ready",
    desc: "CBSE, ICSE, State & IB workflows",
    tone: "text-[#7200FF] dark:text-[#C4A7FF]",
  },
  {
    icon: Network,
    title: "Unified ERP Modules",
    desc: "Admissions, fees, academics & staff",
    tone: "text-[#2400FF] dark:text-[#60A5FA]",
  },
  {
    icon: Smartphone,
    title: "Cloud Accessibility",
    desc: "Access on desktop, tablet & mobile",
    tone: "text-[#7200FF] dark:text-[#C4A7FF]",
  },
  {
    icon: ShieldCheck,
    title: "Role-Based Control",
    desc: "Dedicated portals for every role",
    tone: "text-[#2400FF] dark:text-[#60A5FA]",
  },
];

export function TrustStripSection() {
  return (
    <section
      aria-label="Platform readiness and capabilities"
      className="border-y border-[#E5E7F2] bg-[#F8F9FF] py-14 dark:border-[#29304D] dark:bg-[#0B0E23]"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <p className="mb-8 text-center text-xs font-bold uppercase tracking-[0.14em] text-[#475569] dark:text-[#A5B0C8]">
          Built for the Way Schools Work
        </p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:gap-6">
          {CREDIBILITY_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="sx-card-shadow group flex flex-col items-center rounded-[18px] border border-[#E5E7F2] bg-white p-5 text-center transition-all duration-200 hover:-translate-y-1 hover:border-[#A78BFA] dark:border-[#252C49] dark:bg-[#11152D] dark:hover:border-[#51458A] dark:hover:bg-[#181D3A]"
              >
                <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-[14px] bg-[#F0EDFF] transition-transform duration-200 group-hover:scale-110 dark:bg-[#151933]">
                  <Icon className={`h-6 w-6 ${item.tone}`} aria-hidden="true" />
                </div>
                <p className="text-[17px] font-bold text-[#0B1035] dark:text-[#F8FAFF]">
                  {item.title}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[#475569] dark:text-[#A5B0C8]">
                  {item.desc}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
