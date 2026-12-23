import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import {
  calendarEventsQuerySchema,
  upsertCalendarEventSchema,
} from "@/modules/calendar-events/schemas";
import { calendarEventsService } from "@/server/school/calendar-events-service";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    // Readable by all authenticated school roles: Teacher, Admin, Principal, Student, Parent, Driver.
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "read",
    });
    if ("response" in resolved) return resolved.response;

    const query = calendarEventsQuerySchema.parse(
      Object.fromEntries(new URL(req.url).searchParams.entries()),
    );

    const workspace = await calendarEventsService.getWorkspace(
      {
        schoolId: resolved.ctx.schoolId,
        userId: resolved.ctx.userId,
        role: resolved.ctx.role,
      },
      query,
    );

    return NextResponse.json({ success: true, ...workspace });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "write",
    });
    if ("response" in resolved) return resolved.response;

    const body = await req.json();
    const parsed = upsertCalendarEventSchema.parse(body);

    const event = await calendarEventsService.upsertEvent(
      {
        schoolId: resolved.ctx.schoolId,
        userId: resolved.ctx.userId,
        userName: resolved.ctx.userName,
        role: resolved.ctx.role,
        ipAddress: resolved.ctx.ipAddress,
        userAgent: resolved.ctx.userAgent,
      },
      parsed,
    );

    return NextResponse.json(
      { success: true, event },
      { status: parsed.id ? 200 : 201 },
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "write",
    });
    if ("response" in resolved) return resolved.response;

    const body = await req.json();
    const parsed = upsertCalendarEventSchema.parse(body);

    const event = await calendarEventsService.upsertEvent(
      {
        schoolId: resolved.ctx.schoolId,
        userId: resolved.ctx.userId,
        userName: resolved.ctx.userName,
        role: resolved.ctx.role,
        ipAddress: resolved.ctx.ipAddress,
        userAgent: resolved.ctx.userAgent,
      },
      parsed,
    );

    return NextResponse.json({ success: true, event });
  } catch (error) {
    return toErrorResponse(error);
  }
}
