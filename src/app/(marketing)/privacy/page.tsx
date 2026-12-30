import type { Metadata } from "next";
import Link from "next/link";
import { siteConfig } from "@/config/site";
import { MarketingHeader } from "@/modules/marketing/components/marketing-header";
import { MarketingFooter } from "@/modules/marketing/components/marketing-footer";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description:
    "How ScholoNix handles school, student, guardian, staff, and communication data with tenant isolation and private storage.",
  alternates: { canonical: `${siteConfig.url}/privacy` },
};

const SECTIONS = [
  {
    title: "1. Tenant Ownership & Scope",
    body: "Each school using ScholoNix owns and controls its institutional records (students, guardians, attendance, marks, fee ledgers, and communications). ScholoNix isolates every tenant strictly via school_id scoping and PostgreSQL Row-Level Security (RLS).",
  },
  {
    title: "2. Information Processed",
    body: "Depending on the modules enabled by a school, the platform processes staff and user account profiles, student enrollment details, attendance records, examination marks, fee transactions, uploaded documents, voice notes, and calling signaling metadata.",
  },
  {
    title: "3. Private File Storage",
    body: "Generated fee receipts, report card PDFs, chat attachments, and voice notes are stored in private Cloudflare R2 buckets. Access requires authenticated authorization and signed, time-limited delivery URLs. Uploads are verified against allowed file types and size caps (up to 100 MB).",
  },
  {
    title: "4. Permissions & Role Controls",
    body: "Access to student and financial records is governed by role-based permissions configured by each school and platform administration. Sensitive actions such as fee updates, result publication, and role overrides are logged for auditability.",
  },
  {
    title: "5. Questions & Data Requests",
    body: "For school data exports, correction requests, or privacy inquiries, parents and students should contact their school administrator directly. School administrators may contact the ScholoNix team through our Contact page.",
  },
];

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#1E293B] dark:bg-[#0B0F24] dark:text-[#F8FAFC]">
      <MarketingHeader />
      <main className="mx-auto max-w-3xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
        <p className="text-xs font-bold uppercase tracking-wider text-[#6D28D9] dark:text-[#A78BFA]">
          Legal
        </p>
        <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-[#0F172A] dark:text-[#F8FAFC] sm:text-4xl">
          Privacy Policy
        </h1>
        <p className="mt-3 rounded-[10px] border border-[#E2E8F0] bg-white px-4 py-3 text-xs leading-relaxed text-[#475569] dark:border-[#2E2A69] dark:bg-[#111827] dark:text-[#94A3B8]">
          Note: This summary describes ScholoNix platform data practices and should be reviewed
          by your organization&apos;s legal counsel before formal statutory publication.
        </p>

        <div className="mt-10 space-y-8">
          {SECTIONS.map((section) => (
            <section key={section.title}>
              <h2 className="text-lg font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                {section.title}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#475569] dark:text-[#CBD5E1]">
                {section.body}
              </p>
            </section>
          ))}
        </div>

        <div className="mt-12 border-t border-[#E2E8F0] pt-6 text-sm dark:border-[#2E2A69]">
          <Link
            href="/contact"
            className="font-bold text-[#6D28D9] hover:underline dark:text-[#A78BFA]"
          >
            Contact our team &rarr;
          </Link>
        </div>
      </main>
      <MarketingFooter />
    </div>
  );
}
