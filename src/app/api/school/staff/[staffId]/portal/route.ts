import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { staffService } from "@/server/school/staff-service";
import { staffPortalActionSchema } from "@/modules/staff/schemas";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ staffId: string }> },
) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      requiredModule: "staff",
      requiredPermission: "staff:portal",
      allowedPortals: ["admin"],
    });
    if ("response" in resolved) return resolved.response;

    const { staffId } = await params;
    const body = await req.json();
    const parsed = staffPortalActionSchema.parse(body);
    const staff = await staffService.updatePortalAccess(resolved.ctx, staffId, parsed);
    return NextResponse.json({ success: true, staff });
  } catch (error) {
    return toErrorResponse(error);
  }
}
