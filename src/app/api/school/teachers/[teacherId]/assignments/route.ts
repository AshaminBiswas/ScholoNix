import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { teacherService } from "@/server/school/teacher-service";
import { assignTeacherAllocationsSchema } from "@/modules/teachers/schemas";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ teacherId: string }> },
) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      requiredModule: "teachers",
      requiredPermission: "teachers:assign",
      allowedPortals: ["admin"],
    });
    if ("response" in resolved) return resolved.response;

    const { teacherId } = await context.params;
    const body = await req.json();
    const parsed = assignTeacherAllocationsSchema.parse(body);
    const teacher = await teacherService.assignAllocations(resolved.ctx, teacherId, parsed);
    return NextResponse.json({ success: true, teacher });
  } catch (error) {
    return toErrorResponse(error);
  }
}
