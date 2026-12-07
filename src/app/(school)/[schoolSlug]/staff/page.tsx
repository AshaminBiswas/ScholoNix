import type { Metadata } from "next";
import { renderSchoolStaffWorkspacePage } from "@/server/school/render-staff-workspace";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Teachers & Staff | ScholoNix",
  robots: { index: false, follow: false },
};

export default async function SchoolStaffDirectoryPage({
  params,
  searchParams,
}: {
  params: Promise<{ schoolSlug: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const [{ schoolSlug }, { tab }] = await Promise.all([params, searchParams]);
  return renderSchoolStaffWorkspacePage({
    schoolSlug,
    section: "directory",
    initialTab: tab,
  });
}
