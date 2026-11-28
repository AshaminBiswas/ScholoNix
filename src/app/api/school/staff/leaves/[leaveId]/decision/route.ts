import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { staffService } from "@/server/school/staff-service";
import { leaveDecisionSchema } from "@/modules/staff/schemas";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ leaveId: string }> },
) {
  try {
    const resolved = await resolveApiTenantActor(req);
    if ("response" in resolved) return resolved.response;

    const { leaveId } = await params;
    const body = await req.json();
    const parsed = leaveDecisionSchema.parse(body);
    const leaveRequest = await staffService.decideLeaveRequest(resolved.ctx, leaveId, parsed);
    return NextResponse.json({ success: true, leaveRequest });
  } catch (error) {
    return toErrorResponse(error);
  }
}
