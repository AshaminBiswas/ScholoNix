import type { Metadata } from "next";
import Link from "next/link";
import { siteConfig } from "@/config/site";
import { MarketingHeader } from "@/modules/marketing/components/marketing-header";
import { MarketingFooter } from "@/modules/marketing/components/marketing-footer";

export const metadata: Metadata = {
  title: "Terms of Service",
  description:
    "Platform usage terms, institutional responsibilities, billing, and acceptable use policies for ScholoNix.",
  alternates: { canonical: `${siteConfig.url}/terms` },
};

const SECTIONS = [
  {
    title: "1. Institutional Accounts & Authorized Use",
    body: "ScholoNix provides multi-tenant school management software for authorized institutions, educators, guardians, students, and staff. Each institution is responsible for managing user access, role assignments, and accurate academic or fee configurations.",
  },
  {
    title: "2. Subscriptions & Billing",
    body: "Plans, student/staff quotas, billing cycles, and applicable taxes are displayed at subscription time or specified in a custom agreement. Plan upgrades and feature entitlements are governed by your active subscription tier.",
  },
  {
    title: "3. Data Responsibility & Acceptable Use",
    body: "Institutions remain responsible for obtaining required parent/guardian consents where applicable and complying with local education regulations. Uploading malicious files, attempting cross-tenant access, or abusing calling/messaging features is strictly prohibited.",
  },
  {
    title: "4. Service Availability & Updates",
    body: "We continuously maintain and update the web portals, mobile apps, and real-time calling infrastructure. Planned maintenance and major upgrades are managed to minimize disruption to school operations and examinations.",
  },
  {
    title: "5. Support & Inquiries",
    body: "Questions about contracts, service levels, or account changes may be submitted through the ScholoNix Contact page.",
  },
];

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#1E293B] dark:bg-[#0B0F24] dark:text-[#F8FAFC]">
      <MarketingHeader />
      <main className="mx-auto max-w-3xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
        <p className="text-xs font-bold uppercase tracking-wider text-[#6D28D9] dark:text-[#A78BFA]">
          Legal
        </p>
        <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-[#0F172A] dark:text-[#F8FAFC] sm:text-4xl">
          Terms of Service
        </h1>
        <p className="mt-3 rounded-[10px] border border-[#E2E8F0] bg-white px-4 py-3 text-xs leading-relaxed text-[#475569] dark:border-[#2E2A69] dark:bg-[#111827] dark:text-[#94A3B8]">
          Note: This summary outlines core ScholoNix service terms and should be reviewed by
          your legal counsel prior to formal commercial execution.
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
