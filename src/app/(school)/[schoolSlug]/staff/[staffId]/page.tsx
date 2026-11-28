import type { Metadata } from "next";
import { renderSchoolStaffWorkspacePage } from "@/server/school/render-staff-workspace";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Staff 360° Profile | ScholoNix",
  robots: { index: false, follow: false },
};

export default async function SchoolStaffProfilePage({
  params,
}: {
  params: Promise<{ schoolSlug: string; staffId: string }>;
}) {
  const { schoolSlug, staffId } = await params;
  return renderSchoolStaffWorkspacePage({ schoolSlug, section: "profile", staffId });
}
