import type { Metadata } from "next";
import { renderSchoolAttendanceWorkspacePage } from "@/server/school/render-attendance-workspace";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Attendance | ScholoNix",
  robots: { index: false, follow: false },
};

export default async function SchoolAttendancePage({
  params,
  searchParams,
}: {
  params: Promise<{ schoolSlug: string }>;
  searchParams?: Promise<{ date?: string; className?: string; sectionName?: string }>;
}) {
  const [{ schoolSlug }, query] = await Promise.all([
    params,
    searchParams ?? Promise.resolve({} as { date?: string; className?: string; sectionName?: string }),
  ]);
  return renderSchoolAttendanceWorkspacePage({
    schoolSlug,
    section: query?.className ? "mark" : "dashboard",
    initialDate: query?.date,
    initialClassName: query?.className,
    initialSectionName: query?.sectionName,
  });
}
