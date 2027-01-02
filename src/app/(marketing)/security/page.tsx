import type { Metadata } from "next";
import { CheckCircle2, FileLock2, KeyRound, Layers, ShieldCheck } from "lucide-react";
import { MarketingHeader } from "@/modules/marketing/components/marketing-header";
import { MarketingFooter } from "@/modules/marketing/components/marketing-footer";
import { MarketingPageHero } from "@/modules/marketing/components/marketing-page-hero";
import { FinalCtaSection } from "@/modules/marketing/components/sections/final-cta-section";
import { ScrollReveal } from "@/modules/marketing/components/scroll-reveal";
import { SECURITY_PILLARS } from "@/modules/marketing/data/landing-data";
import { buildStorefrontMetadata } from "@/modules/marketing/seo/social-metadata";

export const metadata: Metadata = buildStorefrontMetadata({
  title: "Security & Multi-Tenant Architecture | ScholoNix",
  description:
    "Learn how ScholoNix protects school records, fee ledgers, report cards, and chat attachments with PostgreSQL Row-Level Security, RBAC, and private Cloudflare R2 storage.",
  path: "/security",
});

const PILLAR_ICONS = [Layers, FileLock2, KeyRound, ShieldCheck];

const ADDITIONAL_CONTROLS = [
  "Signed, time-limited access URLs for all private student documents, fee receipts, and report card PDFs.",
  "Server-side file validation (MIME + magic bytes) up to 100 MB to prevent disguised executable uploads.",
  "Transactional, idempotent fee ledger operations using exact minor-unit arithmetic.",
  "Strict separation between Company Admin governance routes and individual school tenant workspaces.",
  "No hardcoded credentials or student PII permitted in source control or test fixtures.",
  "Real-time WebRTC P2P calling and teacher-only group call moderation controls.",
];

export default function SecurityPage() {
  return (
    <div className="min-h-screen overflow-x-clip bg-white text-[#2f1c6a] dark:bg-[#07091A] dark:text-[#F8FAFF]">
      <MarketingHeader activePath="/security" />
      <main id="main-content">
        <MarketingPageHero
          badge="Security Architecture"
          title="Multi-Tenant Security Engineered"
          highlight="at Every Layer."
          description="Schools trust ScholoNix with sensitive student, guardian, academic, and financial records. Isolation and auditability are built directly into our database, storage, and API layers."
          align="center"
          compact
        />

        <section className="bg-[#f4f5ff] py-16 dark:bg-[#0B0E23] sm:py-20">
          <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
              {SECURITY_PILLARS.map((pillar, idx) => {
                const Icon = PILLAR_ICONS[idx] ?? ShieldCheck;
                return (
                  <article
                    key={pillar.id}
                    className="snx-card-interactive rounded-[24px] border border-[#e2e0ef] bg-white p-7 shadow-sm dark:border-[#29304D] dark:bg-[#11152D]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex h-12 w-12 items-center justify-center rounded-[16px] bg-[#eaeaff] text-[#5025d1] dark:bg-[#1D183D] dark:text-[#C4B5FD]">
                        <Icon className="h-6 w-6" aria-hidden="true" />
                      </span>
                      <span className="rounded-full bg-[#EFEAFE] px-3 py-1 text-[11px] font-bold text-[#653EE6] dark:bg-[#1D183D] dark:text-[#C4B5FD]">
                        {pillar.badge}
                      </span>
                    </div>
                    <h2 className="mt-5 text-lg font-bold text-[#24184d] dark:text-[#F8FAFF]">
                      {pillar.title}
                    </h2>
                    <p className="mt-2 text-sm leading-relaxed text-[#475569] dark:text-[#A5B0C8]">
                      {pillar.description}
                    </p>
                  </article>
                );
              })}
            </div>

            <div className="mt-10 rounded-[28px] border border-[#e2e0ef] bg-white p-7 shadow-sm dark:border-[#29304D] dark:bg-[#11152D] sm:p-10">
              <h2 className="text-xl font-bold text-[#24184d] dark:text-[#F8FAFF]">
                Additional Platform Safeguards
              </h2>
              <ul className="mt-5 grid grid-cols-1 gap-3.5 md:grid-cols-2">
                {ADDITIONAL_CONTROLS.map((ctrl) => (
                  <li
                    key={ctrl}
                    className="flex items-start gap-2.5 text-sm leading-relaxed text-[#475569] dark:text-[#CBD5E1]"
                  >
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#673de6] dark:text-[#A78BFA]" aria-hidden="true" />
                    <span>{ctrl}</span>
                  </li>
                ))}
              </ul>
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
