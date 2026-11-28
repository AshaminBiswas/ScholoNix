import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { staffService } from "@/server/school/staff-service";
import { payrollActionSchema } from "@/modules/staff/schemas";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ runId: string }> },
) {
  try {
    const resolved = await resolveApiTenantActor(req);
    if ("response" in resolved) return resolved.response;

    const { runId } = await params;
    const body = await req.json();
    const parsed = payrollActionSchema.parse(body);
    const payrollRun = await staffService.performPayrollAction(resolved.ctx, runId, parsed);
    return NextResponse.json({ success: true, payrollRun });
  } catch (error) {
    return toErrorResponse(error);
  }
}
