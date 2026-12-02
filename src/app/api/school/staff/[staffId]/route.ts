import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { staffService } from "@/server/school/staff-service";
import { updateStaffSchema } from "@/modules/staff/schemas";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ staffId: string }> },
) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      requiredModule: "staff",
      requiredPermission: "staff:read",
      allowedPortals: ["admin"],
    });
    if ("response" in resolved) return resolved.response;

    const { staffId } = await params;
    const staff = await staffService.getStaffDetail(resolved.ctx, staffId);
    return NextResponse.json({ success: true, staff });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ staffId: string }> },
) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      requiredModule: "staff",
      requiredPermission: "staff:write",
      allowedPortals: ["admin"],
    });
    if ("response" in resolved) return resolved.response;

    const { staffId } = await params;
    const body = await req.json();
    const parsed = updateStaffSchema.parse(body);
    const staff = await staffService.updateStaff(resolved.ctx, staffId, parsed);
    return NextResponse.json({ success: true, staff });
  } catch (error) {
    return toErrorResponse(error);
  }
}
