import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { staffService } from "@/server/school/staff-service";
import { updateTaskStatusSchema } from "@/modules/staff/schemas";

export const dynamic = "force-dynamic";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ taskId: string }> },
) {
  try {
    const resolved = await resolveApiTenantActor(req);
    if ("response" in resolved) return resolved.response;

    const { taskId } = await params;
    const body = await req.json();
    const parsed = updateTaskStatusSchema.parse(body);
    const task = await staffService.updateTaskStatus(resolved.ctx, taskId, parsed.status);
    return NextResponse.json({ success: true, task });
  } catch (error) {
    return toErrorResponse(error);
  }
}
