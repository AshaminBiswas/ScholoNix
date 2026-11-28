import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { authorize } from "@/server/authorization/permissions";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { staffService } from "@/server/school/staff-service";
import { createPayrollRunSchema } from "@/modules/staff/schemas";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req);
    if ("response" in resolved) return resolved.response;

    authorize(
      { id: resolved.ctx.userId, role: resolved.ctx.role, schoolId: resolved.ctx.schoolId },
      "staff:payroll:read",
    );

    const data = await staffService.getDashboardData(resolved.ctx);
    return NextResponse.json({
      success: true,
      payrollRuns: data.snapshot.payrollRuns,
      salaryStructures: data.snapshot.salaryStructures,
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
    const parsed = createPayrollRunSchema.parse(body);
    const payrollRun = await staffService.createPayrollRun(resolved.ctx, parsed);
    return NextResponse.json({ success: true, payrollRun }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
