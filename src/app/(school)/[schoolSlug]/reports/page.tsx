import { renderSchoolReportsWorkspacePage } from "@/server/school/render-reports-workspace";

export const dynamic = "force-dynamic";

export default async function SchoolReportsPage({
  params,
}: {
  params: Promise<{ schoolSlug: string }>;
}) {
  const { schoolSlug } = await params;
  return renderSchoolReportsWorkspacePage({ schoolSlug });
}
