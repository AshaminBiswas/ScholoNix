import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { staffService } from "@/server/school/staff-service";
import { createLeaveRequestSchema } from "@/modules/staff/schemas";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req);
    if ("response" in resolved) return resolved.response;

    const data = await staffService.getDashboardData(resolved.ctx);
    return NextResponse.json({
      success: true,
      leaveTypes: data.snapshot.leaveTypes,
      leaveBalances: data.snapshot.leaveBalances,
      leaveRequests: data.snapshot.leaveRequests,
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
    const parsed = createLeaveRequestSchema.parse(body);
    const leaveRequest = await staffService.createLeaveRequest(resolved.ctx, parsed);
    return NextResponse.json({ success: true, leaveRequest }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
