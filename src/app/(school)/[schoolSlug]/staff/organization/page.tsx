import type { Metadata } from "next";
import { renderSchoolStaffWorkspacePage } from "@/server/school/render-staff-workspace";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Branches & Organization Structure | ScholoNix",
  robots: { index: false, follow: false },
};

export default async function SchoolStaffOrganizationPage({
  params,
}: {
  params: Promise<{ schoolSlug: string }>;
}) {
  const { schoolSlug } = await params;
  return renderSchoolStaffWorkspacePage({ schoolSlug, section: "organization" });
}
