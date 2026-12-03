import { renderSchoolAcademicsHubPage } from "@/server/school/render-academics-hub";
import type { AcademicNavSection } from "@/modules/academics/types";

export async function renderSchoolAcademicsWorkspacePage({
  schoolSlug,
  section,
}: {
  schoolSlug: string;
  section: AcademicNavSection;
}) {
  const subPath =
    section === "overview" || section === "explorer" ? "academics" : `academics/${section}`;
  return renderSchoolAcademicsHubPage({
    schoolSlug,
    initialModule: "academics",
    routeSubPath: subPath,
    academicSection: section,
  });
}
