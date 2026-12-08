import { renderSchoolResourcesWorkspacePage } from "@/server/school/render-resources-workspace";

export const dynamic = "force-dynamic";

export default async function SchoolResourcesPage({
  params,
  searchParams,
}: {
  params: Promise<{ schoolSlug: string }>;
  searchParams?: Promise<{ tab?: string }>;
}) {
  const { schoolSlug } = await params;
  const sp = searchParams ? await searchParams : undefined;
  return renderSchoolResourcesWorkspacePage({
    schoolSlug,
    initialTab: sp?.tab ?? "materials",
  });
}
