import type { Metadata } from "next";
import { MobileAppsPage } from "@/modules/marketing/components/mobile-apps-page";
import {
  SECTION_OG_IMAGES,
  buildStorefrontMetadata,
} from "@/modules/marketing/seo/social-metadata";

export const metadata: Metadata = buildStorefrontMetadata({
  title: "School Mobile Apps (Campus & Driver) | ScholoNix",
  description:
    "Explore the ScholoNix Campus App (Parent, Student, Teacher) and Driver Route App with attendance, fees, 12-theme report cards, calling, and 4 languages (EN, HI, BN, AR).",
  path: "/features/mobile",
  imagePath: SECTION_OG_IMAGES.mobileApps,
  imageAlt: "ScholoNix Campus & Driver Mobile Apps in 4 Languages",
  keywords: [
    "school mobile app india",
    "parent teacher school app",
    "school bus driver tracking app",
    "multilingual school app",
    "scholonix campus app",
  ],
  type: "website",
});

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "ScholoNix Campus & Driver Apps",
  applicationCategory: "EducationalApplication",
  operatingSystem: "Android, iOS",
  inLanguage: ["en", "hi", "bn", "ar"],
  featureList: [
    "Parent & Student Home Dashboard",
    "Teacher 1-Tap Attendance & Marks Entry",
    "12-Theme Report Cards & PDF Fee Receipts",
    "Driver Route Tracking & Boarding Manifest",
    "Voice & Video Calling with Bluetooth Audio",
    "Multilingual Interface with Arabic RTL Support",
  ],
};

export default function FeaturesMobileRoutePage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <MobileAppsPage />
    </>
  );
}
