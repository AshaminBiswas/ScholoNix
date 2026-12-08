import { renderSchoolLibraryWorkspacePage } from "@/server/school/render-library-workspace";

export const dynamic = "force-dynamic";

export default async function SchoolLibraryPage({
  params,
  searchParams,
}: {
  params: Promise<{ schoolSlug: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const { schoolSlug } = await params;
  const { tab } = await searchParams;
  return renderSchoolLibraryWorkspacePage({ schoolSlug, initialTab: tab });
}
