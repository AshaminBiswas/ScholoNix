import React from "react";
import {
  BadgeCheck,
  BarChart3,
  BookOpen,
  ClipboardCheck,
  CreditCard,
  Megaphone,
  UserPlus,
  Users,
} from "lucide-react";

const ECOSYSTEM_MODULES = [
  { label: "Academics", icon: BookOpen, accent: "text-[#22D3EE]" },
  { label: "Students", icon: BadgeCheck, accent: "text-[#22D3EE]" },
  { label: "Admissions", icon: UserPlus, accent: "text-[#B5A3FF]" },
  { label: "Finance", icon: CreditCard, accent: "text-[#B5A3FF]" },
  { label: "Attendance", icon: ClipboardCheck, accent: "text-[#22D3EE]" },
  { label: "Communication", icon: Megaphone, accent: "text-[#22D3EE]" },
  { label: "Reports", icon: BarChart3, accent: "text-[#B5A3FF]" },
  { label: "Staff", icon: Users, accent: "text-[#B5A3FF]" },
];

const BENEFITS = [
  {
    title: "Centralized Management",
    desc: "All modules connected in one cloud database.",
  },
  {
    title: "Simplified Workflows",
    desc: "Intuitive screens built for everyday school staff.",
  },
  {
    title: "Organized Records",
    desc: "Structured student, exam, and fee histories.",
  },
  {
    title: "Scalable Operations",
    desc: "Grows smoothly from single schools to multi-branch groups.",
  },
];

export function WhyScholoNixSection() {
  return (
    <section className="sx-dark-section relative overflow-hidden py-16 text-white sm:py-20 lg:py-24">
      <div aria-hidden="true" className="sx-dark-grid pointer-events-none absolute inset-0" />
      <div
        aria-hidden="true"
        className="animate-orb-a pointer-events-none absolute -top-24 left-[12%] h-72 w-72 rounded-full bg-[#8B5CF6]/20 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="animate-orb-b pointer-events-none absolute -bottom-24 right-[10%] h-72 w-72 rounded-full bg-[#22D3EE]/14 blur-3xl"
      />

      <div className="relative mx-auto grid max-w-7xl grid-cols-1 items-center gap-12 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
        <div className="flex flex-col gap-6 lg:col-span-6">
          <span className="self-start rounded-full border border-white/15 bg-white/[0.06] px-3.5 py-1 text-xs font-bold text-[#DDD6FE]">
            Connected Architecture
          </span>
          <h2 className="text-balance text-3xl font-extrabold tracking-[-0.025em] text-[#F8FAFF] sm:text-4xl lg:text-[48px] lg:leading-[1.12]">
            Built for Schools.
            <br />
            Ready for Growth.
          </h2>
          <p className="text-base leading-relaxed text-[#CBD5E1] sm:text-lg">
            Every department in your school shares one live source of truth—eliminating
            duplicate data entry across admissions, academics, and finance.
          </p>

          <div className="grid grid-cols-1 gap-4 pt-2 sm:grid-cols-2">
            {BENEFITS.map((item) => (
              <div
                key={item.title}
                className="rounded-[16px] border border-white/10 bg-white/[0.06] p-4 backdrop-blur-sm transition-colors hover:border-[#51458A] hover:bg-white/[0.08]"
              >
                <p className="text-[15px] font-bold text-[#F8FAFF]">{item.title}</p>
                <p className="mt-1 text-xs leading-relaxed text-[#A5B0C8] sm:text-[13px]">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Connected Ecosystem Hub Card */}
        <div className="flex items-center justify-center lg:col-span-6">
          <div className="w-full max-w-md rounded-[24px] border border-white/10 bg-white/[0.05] p-6 shadow-2xl backdrop-blur-md md:p-8">
            <div className="mb-6 flex flex-col items-center">
              <div className="sx-btn-gradient inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-lg font-extrabold text-white">
                <span
                  className="animate-dot-pulse h-2 w-2 rounded-full bg-[#22D3EE]"
                  aria-hidden="true"
                />
                <span>ScholoNix Core</span>
              </div>
              <div
                aria-hidden="true"
                className="mt-3 h-5 w-px bg-gradient-to-b from-[#8B5CF6] to-[#22D3EE]/50"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              {ECOSYSTEM_MODULES.map((mod) => {
                const Icon = mod.icon;
                return (
                  <div
                    key={mod.label}
                    className="flex items-center gap-2.5 rounded-[12px] border border-white/10 bg-[#0B0E23]/80 p-3.5 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#51458A]"
                  >
                    <Icon className={`h-4.5 w-4.5 shrink-0 ${mod.accent}`} aria-hidden="true" />
                    <span className="text-[13px] font-semibold text-[#F8FAFF]">{mod.label}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
