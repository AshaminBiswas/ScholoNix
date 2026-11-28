import { renderSchoolAcademicsHubPage } from "@/server/school/render-academics-hub";
import type { TeacherNavSection } from "@/modules/teachers/types";

export async function renderSchoolTeacherWorkspacePage({
  schoolSlug,
  section,
  teacherId = null,
}: {
  schoolSlug: string;
  section: TeacherNavSection;
  teacherId?: string | null;
}) {
  const subPath =
    section === "directory"
      ? "teachers"
      : section === "profile" && teacherId
        ? `teachers/${teacherId}`
        : `teachers/${section}`;

  return renderSchoolAcademicsHubPage({
    schoolSlug,
    initialModule: "teachers",
    routeSubPath: subPath,
    teacherSection: section,
    teacherId,
  });
}
