import { renderSchoolLeaderboardWorkspacePage } from "@/server/school/render-leaderboard-workspace";

export const dynamic = "force-dynamic";

export default async function SchoolLeaderboardPage({
  params,
  searchParams,
}: {
  params: Promise<{ schoolSlug: string }>;
  searchParams: Promise<{ className?: string }>;
}) {
  const { schoolSlug } = await params;
  const { className } = await searchParams;
  return renderSchoolLeaderboardWorkspacePage({
    schoolSlug,
    requestedClassName: className ?? null,
  });
}
