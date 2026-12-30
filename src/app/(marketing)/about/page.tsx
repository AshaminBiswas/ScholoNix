import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Globe2, ShieldCheck, Sparkles } from "lucide-react";
import { siteConfig } from "@/config/site";
import { MarketingHeader } from "@/modules/marketing/components/marketing-header";
import { MarketingFooter } from "@/modules/marketing/components/marketing-footer";

export const metadata: Metadata = {
  title: "About ScholoNix",
  description:
    "Learn about the mission and product principles behind ScholoNix, a connected operating system built for modern K-12 schools.",
  alternates: { canonical: `${siteConfig.url}/about` },
};

const PRINCIPLES = [
  {
    icon: Sparkles,
    title: "Calm Software for Busy Campuses",
    description:
      "School teams already juggle hundreds of daily decisions. Every portal is structured around clear, low-friction workflows rather than bloated menus.",
  },
  {
    icon: Globe2,
    title: "Inclusive by Language & Device",
    description:
      "With built-in English, Hindi, Bengali, and Arabic (RTL) mobile experiences plus Light/Dark themes, families stay connected without language barriers.",
  },
  {
    icon: ShieldCheck,
    title: "Trustworthy Engineering First",
    description:
      "Exact financial arithmetic, strict tenant isolation, private document storage, and auditable approvals come before flashy marketing promises.",
  },
];

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#1E293B] dark:bg-[#0B0F24] dark:text-[#F8FAFC]">
      <MarketingHeader activePath="/about" />
      <main className="mx-auto max-w-5xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
        <div className="max-w-3xl">
          <p className="text-xs font-bold uppercase tracking-wider text-[#6D28D9] dark:text-[#A78BFA]">
            About ScholoNix
          </p>
          <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-[#0F172A] dark:text-[#F8FAFC] sm:text-5xl">
            Building One Dependable Operating System for Schools
          </h1>
          <p className="mt-4 text-base leading-relaxed text-[#475569] dark:text-[#CBD5E1] sm:text-lg">
            ScholoNix replaces fragmented spreadsheets, manual receipt books, and unmoderated
            messaging apps with a unified cloud workspace spanning administrators, teachers,
            parents, students, and transport teams.
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-5 md:grid-cols-3">
          {PRINCIPLES.map((item) => {
            const Icon = item.icon;
            return (
              <section
                key={item.title}
                className="rounded-[16px] border border-[#E2E8F0] bg-white p-6 shadow-xs dark:border-[#2E2A69] dark:bg-[#111827]"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#F3E8FF] text-[#6D28D9] dark:bg-[#2E1065] dark:text-[#C4B5FD]">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </div>
                <h2 className="mt-4 text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {item.title}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[#475569] dark:text-[#CBD5E1]">
                  {item.description}
                </p>
              </section>
            );
          })}
        </div>

        <section className="mt-12 flex flex-col items-start justify-between gap-6 rounded-[16px] border border-[#E2E8F0] bg-white p-6 sm:flex-row sm:items-center sm:p-8 dark:border-[#2E2A69] dark:bg-[#111827]">
          <div>
            <h2 className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Want a guided walkthrough for your institution?
            </h2>
            <p className="mt-1 text-sm text-[#475569] dark:text-[#CBD5E1]">
              Reach out to discuss campus onboarding, data migration, or custom branch plans.
            </p>
          </div>
          <Link
            href="/contact?intent=demo"
            className="inline-flex shrink-0 items-center gap-2 rounded-[10px] bg-gradient-to-r from-[#7C3AED] to-[#3B82F6] px-5 py-2.5 text-sm font-bold text-white"
          >
            <span>Contact Us</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </section>
      </main>
      <MarketingFooter />
    </div>
  );
}
