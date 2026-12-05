import { renderSchoolExamsWorkspacePage } from "@/server/school/render-exams-workspace";

export const dynamic = "force-dynamic";

export default async function SchoolExamsPage({
  params,
  searchParams,
}: {
  params: Promise<{ schoolSlug: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const [{ schoolSlug }, { tab }] = await Promise.all([params, searchParams]);
  return renderSchoolExamsWorkspacePage({ schoolSlug, initialTab: tab });
}
