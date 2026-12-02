import { renderSchoolSettingsWorkspacePage } from "@/server/school/render-settings-workspace";

export const dynamic = "force-dynamic";

export default async function SchoolSettingsPage({
  params,
}: {
  params: Promise<{ schoolSlug: string }>;
}) {
  const { schoolSlug } = await params;
  return renderSchoolSettingsWorkspacePage({ schoolSlug });
}
