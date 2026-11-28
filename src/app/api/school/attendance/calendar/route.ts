import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse, ValidationError } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { attendanceService } from "@/server/school/attendance-service";
import { createCalendarEventSchema } from "@/modules/attendance/schemas";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req);
    if ("response" in resolved) return resolved.response;

    const body = await req.json();
    const parsed = createCalendarEventSchema.parse(body);
    const event = await attendanceService.createCalendarEvent(resolved.ctx, parsed);
    return NextResponse.json({ success: true, event }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req);
    if ("response" in resolved) return resolved.response;

    const url = new URL(req.url);
    const eventId = url.searchParams.get("id");
    if (!eventId) throw new ValidationError("Query parameter 'id' is required.");

    await attendanceService.deleteCalendarEvent(resolved.ctx, eventId);
    return NextResponse.json({ success: true });
  } catch (error) {
    return toErrorResponse(error);
  }
}
