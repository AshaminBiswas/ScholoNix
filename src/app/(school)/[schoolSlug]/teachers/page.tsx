import type { Metadata } from "next";
import { renderSchoolStaffWorkspacePage } from "@/server/school/render-staff-workspace";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Teachers & Staff | ScholoNix",
  robots: { index: false, follow: false },
};

export default async function SchoolTeachersPage({
  params,
}: {
  params: Promise<{ schoolSlug: string }>;
}) {
  const { schoolSlug } = await params;
  return renderSchoolStaffWorkspacePage({
    schoolSlug,
    section: "directory",
    initialTab: "teachers",
  });
}
