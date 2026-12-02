import { renderSchoolExamsWorkspacePage } from "@/server/school/render-exams-workspace";

export const dynamic = "force-dynamic";

export default async function SchoolExamsPage({
  params,
}: {
  params: Promise<{ schoolSlug: string }>;
}) {
  const { schoolSlug } = await params;
  return renderSchoolExamsWorkspacePage({ schoolSlug });
}
