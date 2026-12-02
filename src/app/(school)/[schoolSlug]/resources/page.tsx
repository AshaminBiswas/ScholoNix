import { renderSchoolResourcesWorkspacePage } from "@/server/school/render-resources-workspace";

export const dynamic = "force-dynamic";

export default async function SchoolResourcesPage({
  params,
}: {
  params: Promise<{ schoolSlug: string }>;
}) {
  const { schoolSlug } = await params;
  return renderSchoolResourcesWorkspacePage({ schoolSlug });
}
