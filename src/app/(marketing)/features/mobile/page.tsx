import type { Metadata } from "next";
import { siteConfig } from "@/config/site";
import { MobileAppsPage } from "@/modules/marketing/components/mobile-apps-page";

export const metadata: Metadata = {
  title: "School Mobile Apps (Campus & Driver) | ScholoNix",
  description:
    "Explore the ScholoNix Campus App (Parent, Student, Teacher) and Driver Route App with attendance, fees, 12-theme report cards, calling, and 4 languages (EN, HI, BN, AR).",
  keywords: [
    "school mobile app india",
    "parent teacher school app",
    "school bus driver tracking app",
    "multilingual school app",
    "scholonix campus app",
  ],
  openGraph: {
    title: "School Mobile Apps (Campus & Driver) | ScholoNix",
    description:
      "Attendance, results, fee receipts, live calls, bus route tracking, and circulars inside two fast, multilingual school mobile apps.",
    url: `${siteConfig.url}/features/mobile`,
    siteName: "ScholoNix",
    type: "website",
  },
  alternates: {
    canonical: `${siteConfig.url}/features/mobile`,
  },
};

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
