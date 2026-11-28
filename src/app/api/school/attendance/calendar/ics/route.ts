import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse, ValidationError } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { attendanceService } from "@/server/school/attendance-service";
import { attendanceRepository } from "@/server/school/attendance-repository";
import { generateIcsFeed } from "@/modules/attendance/calendar-utils";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url);
    const schoolSlug = url.searchParams.get("schoolSlug")?.trim();
    const token = url.searchParams.get("token")?.trim();

    if (schoolSlug && token) {
      const feed = await attendanceRepository.loadCalendarFeedBySlugToken(schoolSlug, token);
      const ics = generateIcsFeed(feed);
      return new NextResponse(ics, {
        status: 200,
        headers: {
          "Content-Type": "text/calendar; charset=utf-8",
          "Content-Disposition": `inline; filename="${feed.schoolSlug}-calendar.ics"`,
          "Cache-Control": "public, max-age=300",
        },
      });
    }

    // Fallback to authenticated school download
    const resolved = await resolveApiTenantActor(req);
    if ("response" in resolved) return resolved.response;

    if (schoolSlug && schoolSlug !== resolved.ctx.schoolSlug) {
      throw new ValidationError("School slug mismatch.");
    }

    const { snapshot } = await attendanceService.getWorkspace(resolved.ctx);
    const ics = generateIcsFeed({
      schoolName: snapshot.schoolName,
      schoolSlug: snapshot.schoolSlug,
      timezone: snapshot.setting.schoolTimezone,
      events: snapshot.calendarEvents,
      sessions: snapshot.recentSessions,
    });

    return new NextResponse(ics, {
      status: 200,
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        "Content-Disposition": `attachment; filename="${snapshot.schoolSlug}-calendar.ics"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
