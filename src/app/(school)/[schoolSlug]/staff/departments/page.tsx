import type { Metadata } from "next";
import { renderSchoolStaffWorkspacePage } from "@/server/school/render-staff-workspace";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Staff Departments & Shifts | ScholoNix",
  robots: { index: false, follow: false },
};

export default async function SchoolStaffDepartmentsPage({
  params,
}: {
  params: Promise<{ schoolSlug: string }>;
}) {
  const { schoolSlug } = await params;
  return renderSchoolStaffWorkspacePage({ schoolSlug, section: "departments" });
}
