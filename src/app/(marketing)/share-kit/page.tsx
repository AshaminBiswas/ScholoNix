import type { Metadata } from "next";
import { ShareKitPage } from "@/modules/marketing/components/share-kit-page";
import {
  SECTION_OG_IMAGES,
  buildStorefrontMetadata,
} from "@/modules/marketing/seo/social-metadata";

export const dynamic = "force-static";

export const metadata: Metadata = buildStorefrontMetadata({
  title: "WhatsApp & Social Media Share Kit | ScholoNix",
  description:
    "Download 1200×630 JPEG social banners and share formatted ScholoNix product links directly to WhatsApp, LinkedIn, X, Facebook, Telegram, and Email.",
  path: "/share-kit",
  imagePath: SECTION_OG_IMAGES.home,
  imageAlt: "ScholoNix WhatsApp & Social Media Share Kit",
});

export default function ShareKitRoutePage() {
  return <ShareKitPage />;
}
