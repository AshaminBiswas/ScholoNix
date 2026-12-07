import { renderSchoolFeesWorkspacePage } from "@/server/school/render-fees-workspace";

export const dynamic = "force-dynamic";

export default async function SchoolFeesPage({
  params,
  searchParams,
}: {
  params: Promise<{ schoolSlug: string }>;
  searchParams?: Promise<{ tab?: string }>;
}) {
  const { schoolSlug } = await params;
  const resolvedSearch = searchParams ? await searchParams : {};
  return renderSchoolFeesWorkspacePage({ schoolSlug, initialTab: resolvedSearch?.tab });
}
