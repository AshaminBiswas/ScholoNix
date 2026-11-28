import type { Metadata } from "next";
import { renderSchoolAttendanceWorkspacePage } from "@/server/school/render-attendance-workspace";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Attendance Policy Settings | ScholoNix",
  robots: { index: false, follow: false },
};

export default async function SchoolAttendanceSettingsPage({
  params,
}: {
  params: Promise<{ schoolSlug: string }>;
}) {
  const { schoolSlug } = await params;
  return renderSchoolAttendanceWorkspacePage({ schoolSlug, section: "settings" });
}
