import type { Metadata } from "next";
import Link from "next/link";
import { MarketingHeader } from "@/modules/marketing/components/marketing-header";
import { MarketingFooter } from "@/modules/marketing/components/marketing-footer";
import { MarketingPageHero } from "@/modules/marketing/components/marketing-page-hero";
import { buildStorefrontMetadata } from "@/modules/marketing/seo/social-metadata";

export const metadata: Metadata = buildStorefrontMetadata({
  title: "Privacy Policy | ScholoNix",
  description:
    "How ScholoNix handles school, student, guardian, staff, and communication data with tenant isolation and private storage.",
  path: "/privacy",
});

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
    <div className="min-h-screen overflow-x-clip bg-white text-[#2f1c6a] dark:bg-[#07091A] dark:text-[#F8FAFF]">
      <MarketingHeader />
      <main id="main-content">
        <MarketingPageHero
          badge="Legal"
          title="Privacy Policy"
          description="How ScholoNix protects institutional records, student profiles, fee ledgers, and private communications."
          compact
        />
        <section className="bg-[#f4f5ff] py-14 dark:bg-[#0B0E23] sm:py-20">
          <div className="mx-auto max-w-3xl space-y-6 px-4 sm:px-6 lg:px-8">
            <div className="rounded-[24px] border border-[#e2e0ef] bg-white p-6 shadow-sm dark:border-[#29304D] dark:bg-[#11152D] sm:p-10">
              <p className="rounded-[12px] border border-[#DDD6FE] bg-[#F5F2FF] px-4 py-3 text-xs leading-relaxed text-[#475569] dark:border-[#3D3170] dark:bg-[#1D183D] dark:text-[#CBD5E1]">
                Note: This summary describes ScholoNix platform data practices and should be
                reviewed by your organization&apos;s legal counsel before formal statutory
                publication.
              </p>

              <div className="mt-8 space-y-7">
                {SECTIONS.map((section) => (
                  <section key={section.title}>
                    <h2 className="text-lg font-bold text-[#24184d] dark:text-[#F8FAFF]">
                      {section.title}
                    </h2>
                    <p className="mt-2 text-sm leading-[1.75] text-[#475569] dark:text-[#CBD5E1]">
                      {section.body}
                    </p>
                  </section>
                ))}
              </div>

              <div className="mt-8 border-t border-[#EEF0F7] pt-6 text-sm dark:border-[#222845]">
                <Link href="/contact" className="font-bold text-[#673de6] hover:underline dark:text-[#A78BFA]">
                  Contact ScholoNix about privacy &rarr;
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>
      <MarketingFooter />
    </div>
  );
}
