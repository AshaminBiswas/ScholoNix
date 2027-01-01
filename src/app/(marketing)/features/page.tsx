import type { Metadata } from "next";
import { siteConfig } from "@/config/site";
import { FeaturesPage } from "@/modules/marketing/components/features-page";
import { SINGLE_STOP_FEATURES } from "@/modules/marketing/data/feature-details-data";

export const metadata: Metadata = {
  title: "All School Management Features | ScholoNix",
  description:
    "Explore all 17 Single Stop Solution modules in ScholoNix: admissions, attendance, exams, 12-theme report cards, fee receipts, timetables, question banks, and multilingual apps.",
  keywords: [
    "school management features",
    "school software modules",
    "online attendance system",
    "school fee management software",
    "school examination management",
    "report card generator india",
  ],
  openGraph: {
    title: "All School Management Features | ScholoNix",
    description:
      "Explore every Single Stop Solution module for admissions, attendance, exams, fees, payroll, timetables, and multilingual campus apps.",
    url: `${siteConfig.url}/features`,
    siteName: "ScholoNix",
    type: "website",
  },
  alternates: {
    canonical: `${siteConfig.url}/features`,
  },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "ScholoNix",
  applicationCategory: "EducationalApplication",
  operatingSystem: "Web",
  featureList: SINGLE_STOP_FEATURES.map((feat) => feat.title),
};

export default function FeaturesRoutePage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <FeaturesPage />
    </>
  );
}
