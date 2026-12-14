import { NextRequest, NextResponse } from "next/server";
import { sessionService } from "@/server/auth/session-service";
import { checkRateLimit } from "@/server/integrations/redis";
import { schoolDashboardService } from "@/server/school/school-dashboard-service";
import { toErrorResponse } from "@/lib/errors";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const session = await sessionService.getSessionFromRequest(req);
    if (!session || !session.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (session.user.status === "SUSPENDED" || session.user.status === "INACTIVE") {
      return NextResponse.json({ error: "Account is suspended or inactive." }, { status: 403 });
    }
    const rateCheck = await checkRateLimit(`school_list:${session.user.id}`, 120, 60);
    if (!rateCheck.allowed) {
      return NextResponse.json({ error: "Too many requests." }, { status: 429 });
    }

    const schools =
      session.user.role !== "PLATFORM_SUPER_ADMIN" && session.school
        ? [session.school]
        : await schoolDashboardService.getSchoolsForUser(session.user, session.school);

    return NextResponse.json({
      success: true,
      schools: schools.map((s) => ({
        id: s.id,
        name: s.name,
        slug: s.slug,
        uniqueId: s.uniqueId ?? null,
        code: s.code,
        city: s.city,
        state: s.state,
        affiliationBoard: s.affiliationBoard,
      })),
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
