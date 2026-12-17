import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { sessionService } from "@/server/auth/session-service";
import { feesService } from "@/server/school/fees-service";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ orderId: string }> },
) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      requiredModule: "feeLedgers",
      allowedPortals: ["student", "parent", "admin"],
    });
    if ("response" in resolved) return resolved.response;

    const { orderId } = await context.params;
    const session = await sessionService.getSessionFromRequest(req);

    const out = await feesService.getPortalOrderStatus({
      actor: {
        userId: resolved.ctx.userId,
        userName: resolved.ctx.userName,
        userEmail: session?.user?.email ?? null,
        userPhone: session?.user?.phone ?? null,
        role: resolved.ctx.role,
        schoolId: resolved.ctx.schoolId,
        schoolSlug: resolved.ctx.schoolSlug,
        schoolName: resolved.ctx.schoolName,
        ipAddress: resolved.ctx.ipAddress,
        userAgent: resolved.ctx.userAgent,
      },
      orderId: decodeURIComponent(orderId),
    });

    return NextResponse.json({
      success: true,
      order: out.order,
      checkout: out.checkout ?? null,
      feeSummary: out.feeSummary,
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
