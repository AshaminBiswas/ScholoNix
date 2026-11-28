import { renderSchoolAcademicsHubPage } from "@/server/school/render-academics-hub";
import type { ParentNavSection } from "@/modules/parents/types";

export async function renderSchoolParentWorkspacePage({
  schoolSlug,
  section,
  guardianId = null,
}: {
  schoolSlug: string;
  section: ParentNavSection;
  guardianId?: string | null;
}) {
  const subPath =
    section === "directory"
      ? "parents"
      : section === "profile" && guardianId
        ? `parents/${guardianId}`
        : `parents/${section}`;

  return renderSchoolAcademicsHubPage({
    schoolSlug,
    initialModule: "parents",
    routeSubPath: subPath,
    parentSection: section,
    guardianId,
  });
}
