import type { Metadata } from "next";
import { renderSchoolTeacherWorkspacePage } from "@/server/school/render-teacher-workspace";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Teacher Assignments | ScholoNix",
  robots: { index: false, follow: false },
};

export default async function SchoolTeacherAssignmentsPage({
  params,
}: {
  params: Promise<{ schoolSlug: string }>;
}) {
  const { schoolSlug } = await params;
  return renderSchoolTeacherWorkspacePage({ schoolSlug, section: "assignments" });
}
