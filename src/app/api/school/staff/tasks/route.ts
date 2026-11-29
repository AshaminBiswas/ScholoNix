import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { staffService } from "@/server/school/staff-service";
import { createTaskSchema } from "@/modules/staff/schemas";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req);
    if ("response" in resolved) return resolved.response;

    const body = await req.json();
    const parsed = createTaskSchema.parse(body);
    const task = await staffService.createTask(resolved.ctx, parsed);
    return NextResponse.json({ success: true, task }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
