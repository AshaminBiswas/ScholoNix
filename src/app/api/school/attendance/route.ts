import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { attendanceService } from "@/server/school/attendance-service";
import { saveAttendanceSessionSchema } from "@/modules/attendance/schemas";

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
    const date = url.searchParams.get("date") || undefined;
    const className = url.searchParams.get("className")?.trim() || undefined;
    const sectionName = url.searchParams.get("sectionName")?.trim() || undefined;
    const data = await attendanceService.getWorkspace(resolved.ctx, date, {
      className,
      sectionName,
    });
    return NextResponse.json({ success: true, ...data });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      requiredModule: "attendance",
      requiredPermission: "attendance:write",
      allowedPortals: ["admin", "teacher"],
    });
    if ("response" in resolved) return resolved.response;

    const body = await req.json();
    const parsed = saveAttendanceSessionSchema.parse(body);
    const result = await attendanceService.saveSession(resolved.ctx, parsed);
    return NextResponse.json({ success: true, ...result }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
