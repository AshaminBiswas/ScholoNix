import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { staffService } from "@/server/school/staff-service";
import { bulkAttendanceSchema } from "@/modules/staff/schemas";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req);
    if ("response" in resolved) return resolved.response;

    const url = new URL(req.url);
    const attendanceDate = url.searchParams.get("attendanceDate") || undefined;
    const data = await staffService.getDashboardData(resolved.ctx, undefined, { attendanceDate });

    return NextResponse.json({
      success: true,
      attendanceDate: data.snapshot.attendanceDate,
      entries: data.snapshot.todayAttendance,
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req);
    if ("response" in resolved) return resolved.response;

    const body = await req.json();
    const parsed = bulkAttendanceSchema.parse(body);
    const entries = await staffService.saveBulkAttendance(resolved.ctx, parsed);
    return NextResponse.json({ success: true, entries });
  } catch (error) {
    return toErrorResponse(error);
  }
}
