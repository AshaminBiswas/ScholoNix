import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { studentService } from "@/server/school/student-service";
import { entitlementService } from "@/server/authorization/entitlement-service";
import { importStudentsSchema } from "@/modules/students/schemas";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      requiredModule: "students",
      requiredPermission: "students:write",
      allowedPortals: ["admin"],
    });
    if ("response" in resolved) return resolved.response;

    const body = await req.json();
    const parsed = importStudentsSchema.parse(body);

    const existing = await studentService.getDashboardData(resolved.ctx);
    await entitlementService.assertQuotaAvailable(
      resolved.ctx.schoolId,
      "maxStudents",
      existing.snapshot.students.length,
      parsed.rows.length,
      { userId: resolved.ctx.userId, role: resolved.ctx.role },
    );

    const result = await studentService.importStudents(resolved.ctx, parsed.rows);
    return NextResponse.json({ success: true, ...result }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
