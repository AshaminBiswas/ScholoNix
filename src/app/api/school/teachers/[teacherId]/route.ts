import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { teacherService } from "@/server/school/teacher-service";
import { updateTeacherSchema } from "@/modules/teachers/schemas";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ teacherId: string }> },
) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      requiredModule: "teachers",
      requiredPermission: "teachers:read",
      allowedPortals: ["admin", "teacher"],
    });
    if ("response" in resolved) return resolved.response;

    const { teacherId } = await context.params;
    const teacher = await teacherService.getTeacherDetail(resolved.ctx, teacherId);
    return NextResponse.json({ success: true, teacher });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ teacherId: string }> },
) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      requiredModule: "teachers",
      requiredPermission: "teachers:write",
      allowedPortals: ["admin"],
    });
    if ("response" in resolved) return resolved.response;

    const { teacherId } = await context.params;
    const body = await req.json();
    const parsed = updateTeacherSchema.parse(body);
    const teacher = await teacherService.updateTeacher(resolved.ctx, teacherId, parsed);
    return NextResponse.json({ success: true, teacher });
  } catch (error) {
    return toErrorResponse(error);
  }
}
