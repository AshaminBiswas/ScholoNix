import { renderSchoolAcademicsHubPage } from "@/server/school/render-academics-hub";
import type { StudentNavSection } from "@/modules/students/types";

export async function renderSchoolStudentWorkspacePage({
  schoolSlug,
  section,
  studentId = null,
}: {
  schoolSlug: string;
  section: StudentNavSection;
  studentId?: string | null;
}) {
  const subPath =
    section === "dashboard"
      ? "students"
      : section === "profile" && studentId
        ? `students/profile/${studentId}`
        : `students/${section}`;

  return renderSchoolAcademicsHubPage({
    schoolSlug,
    initialModule: "students",
    routeSubPath: subPath,
    studentSection: section,
    studentId,
  });
}
