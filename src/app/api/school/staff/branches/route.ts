import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { staffService } from "@/server/school/staff-service";
import { upsertBranchSchema } from "@/modules/staff/schemas";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req);
    if ("response" in resolved) return resolved.response;

    const body = await req.json();
    const parsed = upsertBranchSchema.parse(body);
    const branch = await staffService.upsertBranch(resolved.ctx, parsed);
    return NextResponse.json({ success: true, branch }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
