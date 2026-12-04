import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse, ValidationError } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { attendanceService } from "@/server/school/attendance-service";
import { academicStructureStore } from "@/server/school/academic-structure-store";
import {
  createCalendarEventSchema,
  updateCalendarEventSchema,
} from "@/modules/attendance/schemas";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      requiredModule: "attendance",
      requiredPermission: "attendance:read",
      allowedPortals: ["admin", "teacher"],
    });
    if ("response" in resolved) return resolved.response;

    const url = new URL(req.url);
    const selectedDate = url.searchParams.get("date")?.trim() || undefined;
    const [workspace, structure] = await Promise.all([
      attendanceService.getWorkspace(resolved.ctx, selectedDate),
      academicStructureStore.getState(resolved.ctx.schoolId),
    ]);

    return NextResponse.json({
      success: true,
      events: workspace.snapshot.calendarEvents,
      workingDaysConfig: structure.workingDaysConfig,
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      requiredModule: "attendance",
      requiredPermission: "attendance:calendar:write",
      allowedPortals: ["admin"],
    });
    if ("response" in resolved) return resolved.response;

    const body = await req.json();
    const parsed = createCalendarEventSchema.parse(body);
    const event = await attendanceService.createCalendarEvent(resolved.ctx, parsed);
    return NextResponse.json({ success: true, event }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      requiredModule: "attendance",
      requiredPermission: "attendance:calendar:write",
      allowedPortals: ["admin"],
    });
    if ("response" in resolved) return resolved.response;

    const body = await req.json();
    const parsed = updateCalendarEventSchema.parse(body);
    const event = await attendanceService.updateCalendarEvent(resolved.ctx, parsed);
    return NextResponse.json({ success: true, event }, { status: 200 });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      requiredModule: "attendance",
      requiredPermission: "attendance:calendar:write",
      allowedPortals: ["admin"],
    });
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
