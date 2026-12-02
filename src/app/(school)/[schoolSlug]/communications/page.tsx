import { renderSchoolCommunicationsWorkspacePage } from "@/server/school/render-communications-workspace";

export const dynamic = "force-dynamic";

export default async function SchoolCommunicationsPage({
  params,
}: {
  params: Promise<{ schoolSlug: string }>;
}) {
  const { schoolSlug } = await params;
  return renderSchoolCommunicationsWorkspacePage({ schoolSlug });
}
