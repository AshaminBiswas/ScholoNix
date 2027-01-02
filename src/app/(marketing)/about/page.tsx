import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Globe2, ShieldCheck, Sparkles } from "lucide-react";
import { MarketingHeader } from "@/modules/marketing/components/marketing-header";
import { MarketingFooter } from "@/modules/marketing/components/marketing-footer";
import { MarketingPageHero } from "@/modules/marketing/components/marketing-page-hero";
import { FinalCtaSection } from "@/modules/marketing/components/sections/final-cta-section";
import { ScrollReveal } from "@/modules/marketing/components/scroll-reveal";
import { buildStorefrontMetadata } from "@/modules/marketing/seo/social-metadata";

export const metadata: Metadata = buildStorefrontMetadata({
  title: "About ScholoNix | Connected School Operating System",
  description:
    "Learn about the mission and product principles behind ScholoNix, a connected operating system built for modern K-12 schools.",
  path: "/about",
});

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
    <div className="min-h-screen overflow-x-clip bg-white text-[#2f1c6a] dark:bg-[#07091A] dark:text-[#F8FAFF]">
      <MarketingHeader activePath="/about" />
      <main id="main-content">
        <MarketingPageHero
          badge="About ScholoNix"
          title="Building One Dependable Operating System"
          highlight="for Schools."
          description="ScholoNix replaces fragmented spreadsheets, manual receipt books, and unmoderated messaging apps with a unified cloud workspace spanning administrators, teachers, parents, students, and transport teams."
          align="center"
          compact
        />

        <section className="bg-[#f4f5ff] py-16 dark:bg-[#0B0E23] sm:py-20">
          <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
              {PRINCIPLES.map((item) => {
                const Icon = item.icon;
                return (
                  <article
                    key={item.title}
                    className="snx-card-interactive rounded-[24px] border border-[#e2e0ef] bg-white p-7 shadow-sm dark:border-[#29304D] dark:bg-[#11152D]"
                  >
                    <span className="flex h-12 w-12 items-center justify-center rounded-[16px] bg-[#eaeaff] text-[#5025d1] dark:bg-[#1D183D] dark:text-[#C4B5FD]">
                      <Icon className="h-6 w-6" aria-hidden="true" />
                    </span>
                    <h2 className="mt-5 text-lg font-bold text-[#24184d] dark:text-[#F8FAFF]">
                      {item.title}
                    </h2>
                    <p className="mt-2 text-sm leading-relaxed text-[#475569] dark:text-[#A5B0C8]">
                      {item.description}
                    </p>
                  </article>
                );
              })}
            </div>

            <div className="mt-12 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/features"
                className="snx-btn-shine inline-flex h-11 items-center gap-2 rounded-full bg-[#673de6] px-6 text-sm font-bold text-white hover:bg-[#5025d1]"
              >
                <span>Explore All 17 Features</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="/features/mobile"
                className="snx-tap inline-flex h-11 items-center rounded-full border border-[#e2e0ef] bg-white px-6 text-sm font-bold text-[#24184d] hover:bg-[#EFEAFE] dark:border-[#29304D] dark:bg-[#11152D] dark:text-[#F8FAFF]"
              >
                View Mobile Apps
              </Link>
            </div>
          </div>
        </section>

        <ScrollReveal direction="scale">
          <FinalCtaSection />
        </ScrollReveal>
      </main>
      <MarketingFooter />
    </div>
  );
}
