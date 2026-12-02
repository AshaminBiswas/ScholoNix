import { renderSchoolTransportWorkspacePage } from "@/server/school/render-transport-workspace";

export const dynamic = "force-dynamic";

export default async function SchoolTransportPage({
  params,
}: {
  params: Promise<{ schoolSlug: string }>;
}) {
  const { schoolSlug } = await params;
  return renderSchoolTransportWorkspacePage({ schoolSlug });
}
