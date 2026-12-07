import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { teacherService } from "@/server/school/teacher-service";
import { teacherPortalActionSchema } from "@/modules/teachers/schemas";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ teacherId: string }> },
) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      requiredModule: "teachers",
      requiredPermission: "teachers:portal",
      allowedPortals: ["admin"],
    });
    if ("response" in resolved) return resolved.response;

    const { teacherId } = await context.params;
    const body = await req.json().catch(() => ({}));
    const parsed = teacherPortalActionSchema.parse(body);
    const teacher = await teacherService.updatePortalAccess(
      resolved.ctx,
      teacherId,
      parsed.action,
      parsed.password,
    );
    return NextResponse.json({ success: true, teacher });
  } catch (error) {
    return toErrorResponse(error);
  }
}
