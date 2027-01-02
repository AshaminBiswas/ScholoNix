import type { Metadata } from "next";
import { ForSchoolsPage } from "@/modules/marketing/components/for-schools-page";
import {
  SECTION_OG_IMAGES,
  buildStorefrontMetadata,
} from "@/modules/marketing/seo/social-metadata";

export const metadata: Metadata = buildStorefrontMetadata({
  title: "Built for Schools, Trusted by Educators | ScholoNix",
  description:
    "A complete school management platform that helps schools streamline operations, improve collaboration and deliver a better learning experience for K-12, CBSE, ICSE, State Board and International schools.",
  path: "/for-schools",
  imagePath: SECTION_OG_IMAGES.home,
  imageAlt: "ScholoNix — Built for Schools, Principals, Teachers & Parents",
  keywords: [
    "school management platform",
    "software for schools",
    "cbse school erp",
    "icse school management system",
    "k-12 school software india",
    "school administration software",
  ],
  type: "website",
});

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "ScholoNix - For Schools",
  applicationCategory: "EducationalApplication",
  operatingSystem: "Web",
  audience: {
    "@type": "EducationalAudience",
    educationalRole: ["School Administrator", "Principal", "Teacher", "Educator"],
  },
  offers: {
    "@type": "AggregateOffer",
    priceCurrency: "INR",
    lowPrice: "1999",
  },
};

export default function ForSchoolsRoutePage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <ForSchoolsPage />
    </>
  );
}
