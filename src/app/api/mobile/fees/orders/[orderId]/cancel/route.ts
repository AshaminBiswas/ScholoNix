import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { sessionService } from "@/server/auth/session-service";
import { feesService } from "@/server/school/fees-service";

export const dynamic = "force-dynamic";

const cancelSchema = z
  .object({
    reason: z.string().trim().max(200).optional(),
  })
  .optional();

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ orderId: string }> },
) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "write",
      requiredModule: "feeLedgers",
      allowedPortals: ["student", "parent", "admin"],
    });
    if ("response" in resolved) return resolved.response;

    const { orderId } = await context.params;
    const rawBody = await req.json().catch(() => ({}));
    const parsed = cancelSchema.parse(rawBody);
    const session = await sessionService.getSessionFromRequest(req);

    const out = await feesService.cancelPortalOrder({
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
      reason: parsed?.reason,
    });

    return NextResponse.json({
      success: true,
      order: out.order,
      feeSummary: out.feeSummary,
      message: "Payment order cancelled.",
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
