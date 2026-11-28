import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { attendanceService } from "@/server/school/attendance-service";
import { updateAttendanceSettingSchema } from "@/modules/attendance/schemas";

export const dynamic = "force-dynamic";

export async function PUT(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req);
    if ("response" in resolved) return resolved.response;

    const body = await req.json();
    const parsed = updateAttendanceSettingSchema.parse(body);
    const setting = await attendanceService.updateSettings(resolved.ctx, parsed);
    return NextResponse.json({ success: true, setting });
  } catch (error) {
    return toErrorResponse(error);
  }
}
