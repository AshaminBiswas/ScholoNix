import type { Metadata } from "next";
import { FeaturesPage } from "@/modules/marketing/components/features-page";
import { SINGLE_STOP_FEATURES } from "@/modules/marketing/data/feature-details-data";
import {
  SECTION_OG_IMAGES,
  buildStorefrontMetadata,
} from "@/modules/marketing/seo/social-metadata";

export const metadata: Metadata = buildStorefrontMetadata({
  title: "All School Management Features | ScholoNix",
  description:
    "Explore all 17 Single Stop Solution modules in ScholoNix: admissions, attendance, exams, 12-theme report cards, fee receipts, timetables, question banks, and multilingual apps.",
  path: "/features",
  imagePath: SECTION_OG_IMAGES.features,
  imageAlt: "ScholoNix — All 17 School Management Features & Modules",
  keywords: [
    "school management features",
    "school software modules",
    "online attendance system",
    "school fee management software",
    "school examination management",
    "report card generator india",
  ],
  type: "website",
});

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
