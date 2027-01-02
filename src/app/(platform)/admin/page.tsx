import type { Metadata } from "next";
import { PRIVATE_NOINDEX_ROBOTS } from "@/modules/marketing/seo/social-metadata";
import { renderCompanyAdminPage } from "@/server/platform/render-company-admin";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Company Admin Panel | ScholoNix",
  robots: PRIVATE_NOINDEX_ROBOTS,
};

export default async function CompanyAdminPage() {
  return renderCompanyAdminPage("admin");
}
