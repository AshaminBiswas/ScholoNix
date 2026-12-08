import { renderSchoolCommunicationsWorkspacePage } from "@/server/school/render-communications-workspace";

export const dynamic = "force-dynamic";

export default async function SchoolCommunicationsPage({
  params,
  searchParams,
}: {
  params: Promise<{ schoolSlug: string }>;
  searchParams?: Promise<{ tab?: string }>;
}) {
  const { schoolSlug } = await params;
  const sp = searchParams ? await searchParams : undefined;
  return renderSchoolCommunicationsWorkspacePage({
    schoolSlug,
    initialTab: sp?.tab,
  });
}
