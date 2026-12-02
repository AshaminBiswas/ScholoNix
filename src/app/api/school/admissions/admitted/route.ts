import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { directAdmitStudentSchema } from "@/modules/school/admissions/schemas";
import { admissionsService } from "@/server/school/admissions-service";
import { studentService } from "@/server/school/student-service";
import { entitlementService } from "@/server/authorization/entitlement-service";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      requiredModule: "admittedStudents",
      requiredPermission: "admissions:write",
      allowedPortals: ["admin"],
    });
    if ("response" in resolved) return resolved.response;

    const existing = await studentService.getDashboardData(resolved.ctx);
    await entitlementService.assertQuotaAvailable(
      resolved.ctx.schoolId,
      "maxStudents",
      existing.snapshot.students.length,
      1,
      { userId: resolved.ctx.userId, role: resolved.ctx.role },
    );

    const body = await req.json();
    const parsed = directAdmitStudentSchema.parse(body);
    const student = await admissionsService.directAdmitStudent(resolved.ctx, parsed);

    return NextResponse.json({ success: true, student }, { status: 201 });
  } catch (err) {
    return toErrorResponse(err);
  }
}
