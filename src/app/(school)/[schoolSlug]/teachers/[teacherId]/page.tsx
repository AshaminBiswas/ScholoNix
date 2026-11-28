import type { Metadata } from "next";
import { renderSchoolTeacherWorkspacePage } from "@/server/school/render-teacher-workspace";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Teacher Profile | ScholoNix",
  robots: { index: false, follow: false },
};

export default async function SchoolTeacherProfilePage({
  params,
}: {
  params: Promise<{ schoolSlug: string; teacherId: string }>;
}) {
  const { schoolSlug, teacherId } = await params;
  return renderSchoolTeacherWorkspacePage({
    schoolSlug,
    section: "profile",
    teacherId,
  });
}
