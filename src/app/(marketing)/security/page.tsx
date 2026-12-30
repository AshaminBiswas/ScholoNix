import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CheckCircle2, FileLock2, KeyRound, Layers, ShieldCheck } from "lucide-react";
import { siteConfig } from "@/config/site";
import { MarketingHeader } from "@/modules/marketing/components/marketing-header";
import { MarketingFooter } from "@/modules/marketing/components/marketing-footer";
import { SECURITY_PILLARS } from "@/modules/marketing/data/landing-data";

export const metadata: Metadata = {
  title: "Security & Multi-Tenant Architecture",
  description:
    "Learn how ScholoNix protects school records, fee ledgers, report cards, and chat attachments with PostgreSQL Row-Level Security, RBAC, and private Cloudflare R2 storage.",
  alternates: { canonical: `${siteConfig.url}/security` },
};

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
    <div className="min-h-screen bg-[#F8FAFC] text-[#1E293B] dark:bg-[#0B0F24] dark:text-[#F8FAFC]">
      <MarketingHeader activePath="/security" />
      <main className="mx-auto max-w-5xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
        <div className="max-w-3xl">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-white px-3 py-1 text-xs font-bold text-[#6D28D9] dark:border-[#2E2A69] dark:bg-[#111827] dark:text-[#A78BFA]">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Security Architecture
          </span>
          <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-[#0F172A] dark:text-[#F8FAFC] sm:text-5xl">
            Multi-Tenant Security Engineered at Every Layer
          </h1>
          <p className="mt-4 text-base leading-relaxed text-[#475569] dark:text-[#CBD5E1] sm:text-lg">
            Schools trust ScholoNix with sensitive student, guardian, academic, and financial
            records. Isolation and auditability are built directly into our database, storage,
            and API layers.
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-5 sm:grid-cols-2">
          {SECURITY_PILLARS.map((pillar, idx) => {
            const Icon = PILLAR_ICONS[idx] ?? ShieldCheck;
            return (
              <section
                key={pillar.id}
                className="rounded-[16px] border border-[#E2E8F0] bg-white p-6 shadow-xs dark:border-[#2E2A69] dark:bg-[#111827]"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#F3E8FF] text-[#6D28D9] dark:bg-[#2E1065] dark:text-[#C4B5FD]">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <span className="rounded-full bg-[#F1F5F9] px-2.5 py-0.5 text-[11px] font-bold text-[#334155] dark:bg-[#1E1B4B] dark:text-[#CBD5E1]">
                    {pillar.badge}
                  </span>
                </div>
                <h2 className="mt-4 text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  {pillar.title}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[#475569] dark:text-[#CBD5E1]">
                  {pillar.description}
                </p>
              </section>
            );
          })}
        </div>

        <section className="mt-12 rounded-[16px] border border-[#E2E8F0] bg-white p-6 sm:p-8 dark:border-[#2E2A69] dark:bg-[#111827]">
          <h2 className="text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            Operational Safeguards
          </h2>
          <ul className="mt-5 space-y-3">
            {ADDITIONAL_CONTROLS.map((item) => (
              <li
                key={item}
                className="flex items-start gap-2.5 text-sm leading-relaxed text-[#334155] dark:text-[#CBD5E1]"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#10B981]" aria-hidden="true" />
                <span>{item}</span>
              </li>
            ))}
          </ul>

          <div className="mt-8 flex flex-wrap gap-3 border-t border-[#E2E8F0] pt-6 dark:border-[#2E2A69]">
            <Link
              href="/contact?intent=security"
              className="inline-flex items-center gap-2 rounded-[10px] bg-gradient-to-r from-[#7C3AED] to-[#3B82F6] px-5 py-2.5 text-sm font-bold text-white"
            >
              <span>Request a Security Review</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/privacy"
              className="inline-flex items-center justify-center rounded-[10px] border border-[#CBD5E1] bg-white px-5 py-2.5 text-sm font-semibold text-[#0F172A] hover:bg-[#F8FAFC] dark:border-[#2E2A69] dark:bg-[#0B0F24] dark:text-[#F8FAFC]"
            >
              Privacy Policy
            </Link>
          </div>
        </section>
      </main>
      <MarketingFooter />
    </div>
  );
}
