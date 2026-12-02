import { renderSchoolLibraryWorkspacePage } from "@/server/school/render-library-workspace";

export const dynamic = "force-dynamic";

export default async function SchoolLibraryPage({
  params,
}: {
  params: Promise<{ schoolSlug: string }>;
}) {
  const { schoolSlug } = await params;
  return renderSchoolLibraryWorkspacePage({ schoolSlug });
}
