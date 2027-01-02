import type { Metadata } from "next";
import { siteConfig } from "@/config/site";
import { FeedbackPage } from "@/modules/marketing/components/feedback-page";
import { buildStorefrontMetadata } from "@/modules/marketing/seo/social-metadata";

export const metadata: Metadata = buildStorefrontMetadata({
  title: "Give Feedback & Suggest Features | ScholoNix",
  description:
    "Help us shape the future of ScholoNix. Share your user experience, request new features, or report bugs to our engineering and product design team.",
  path: "/feedback",
  keywords: [
    "scholonix feedback",
    "school erp feature request",
    "school software suggestions",
    "report bug scholonix",
    "edtech feedback india",
  ],
});

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "WebPage",
  name: "ScholoNix Feedback & Community Suggestions",
  description:
    "Submit feedback, feature requests, and usability reviews for the ScholoNix school management platform.",
  publisher: {
    "@type": "Organization",
    name: "ScholoNix",
    url: siteConfig.url,
  },
};

export default function FeedbackRoutePage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <FeedbackPage />
    </>
  );
}
