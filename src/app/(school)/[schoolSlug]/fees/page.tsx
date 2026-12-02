import { renderSchoolFeesWorkspacePage } from "@/server/school/render-fees-workspace";

export const dynamic = "force-dynamic";

export default async function SchoolFeesPage({
  params,
}: {
  params: Promise<{ schoolSlug: string }>;
}) {
  const { schoolSlug } = await params;
  return renderSchoolFeesWorkspacePage({ schoolSlug });
}
