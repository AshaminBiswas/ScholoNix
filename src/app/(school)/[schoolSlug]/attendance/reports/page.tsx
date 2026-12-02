import { renderSchoolAttendanceWorkspacePage } from "@/server/school/render-attendance-workspace";

export const dynamic = "force-dynamic";

export default async function SchoolAttendanceReportsPage({
  params,
}: {
  params: Promise<{ schoolSlug: string }>;
}) {
  const { schoolSlug } = await params;
  return renderSchoolAttendanceWorkspacePage({
    schoolSlug: decodeURIComponent(schoolSlug),
    section: "reports",
  });
}
