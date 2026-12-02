import { renderSchoolDocumentsWorkspacePage } from "@/server/school/render-documents-workspace";

export const dynamic = "force-dynamic";

export default async function SchoolDocumentsPage({
  params,
}: {
  params: Promise<{ schoolSlug: string }>;
}) {
  const { schoolSlug } = await params;
  return renderSchoolDocumentsWorkspacePage({ schoolSlug });
}
