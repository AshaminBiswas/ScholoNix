import { renderSchoolTransportWorkspacePage } from "@/server/school/render-transport-workspace";

export const dynamic = "force-dynamic";

export default async function SchoolTransportPage({
  params,
  searchParams,
}: {
  params: Promise<{ schoolSlug: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const { schoolSlug } = await params;
  const { tab } = await searchParams;
  return renderSchoolTransportWorkspacePage({ schoolSlug, initialTab: tab });
}
