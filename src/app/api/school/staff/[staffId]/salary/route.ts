import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { staffService } from "@/server/school/staff-service";
import { upsertSalarySchema } from "@/modules/staff/schemas";

export const dynamic = "force-dynamic";

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ staffId: string }> },
) {
  try {
    const resolved = await resolveApiTenantActor(req);
    if ("response" in resolved) return resolved.response;

    const { staffId } = await params;
    const body = await req.json();
    const parsed = upsertSalarySchema.parse(body);
    const salary = await staffService.upsertSalaryStructure(resolved.ctx, staffId, parsed);
    return NextResponse.json({ success: true, salary });
  } catch (error) {
    return toErrorResponse(error);
  }
}
