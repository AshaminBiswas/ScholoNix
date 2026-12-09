import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { authorize } from "@/server/authorization/permissions";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { provisionAllExistingStudentsPortals } from "@/server/school/student-portal-provisioning";
import { logAuditEvent } from "@/server/security/audit-logger";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      requiredModule: "students",
      rateLimitBucket: "write",
    });
    if ("response" in resolved) return resolved.response;

    authorize(
      {
        id: resolved.ctx.userId,
        role: resolved.ctx.role,
        schoolId: resolved.ctx.schoolId,
      },
      "users:write",
    );

    const summary = await provisionAllExistingStudentsPortals(resolved.ctx.schoolId);

    await logAuditEvent({
      schoolId: resolved.ctx.schoolId,
      actorId: resolved.ctx.userId,
      action: "STUDENTS_BULK_PORTAL_PROVISIONED",
      entityType: "School",
      entityId: resolved.ctx.schoolId,
      ipAddress: resolved.ctx.ipAddress,
      userAgent: resolved.ctx.userAgent,
      details: summary,
    });

    return NextResponse.json({ success: true, ...summary });
  } catch (error) {
    return toErrorResponse(error);
  }
}
