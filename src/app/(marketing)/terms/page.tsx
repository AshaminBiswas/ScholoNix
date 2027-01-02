import type { Metadata } from "next";
import Link from "next/link";
import { MarketingHeader } from "@/modules/marketing/components/marketing-header";
import { MarketingFooter } from "@/modules/marketing/components/marketing-footer";
import { MarketingPageHero } from "@/modules/marketing/components/marketing-page-hero";
import { buildStorefrontMetadata } from "@/modules/marketing/seo/social-metadata";

export const metadata: Metadata = buildStorefrontMetadata({
  title: "Terms of Service | ScholoNix",
  description:
    "Platform usage terms, institutional responsibilities, billing, and acceptable use policies for ScholoNix.",
  path: "/terms",
});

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
    <div className="min-h-screen overflow-x-clip bg-white text-[#2f1c6a] dark:bg-[#07091A] dark:text-[#F8FAFF]">
      <MarketingHeader />
      <main id="main-content">
        <MarketingPageHero
          badge="Legal"
          title="Terms of Service"
          description="Usage guidelines, subscription terms, and responsibilities for institutions using ScholoNix."
          compact
        />
        <section className="bg-[#f4f5ff] py-14 dark:bg-[#0B0E23] sm:py-20">
          <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
            <div className="rounded-[24px] border border-[#e2e0ef] bg-white p-6 shadow-sm dark:border-[#29304D] dark:bg-[#11152D] sm:p-10">
              <p className="rounded-[12px] border border-[#DDD6FE] bg-[#F5F2FF] px-4 py-3 text-xs leading-relaxed text-[#475569] dark:border-[#3D3170] dark:bg-[#1D183D] dark:text-[#CBD5E1]">
                Note: This summary outlines core ScholoNix service terms and should be reviewed
                by your legal counsel prior to formal commercial execution.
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
                  Contact ScholoNix regarding terms &rarr;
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
