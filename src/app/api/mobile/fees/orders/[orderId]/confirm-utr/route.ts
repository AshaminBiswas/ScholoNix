import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { sessionService } from "@/server/auth/session-service";
import { feesService } from "@/server/school/fees-service";

export const dynamic = "force-dynamic";

const confirmUtrSchema = z.object({
  utr: z.string().trim().min(6).max(64),
});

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
    const body = await req.json();
    const parsed = confirmUtrSchema.parse(body);
    const session = await sessionService.getSessionFromRequest(req);

    const out = await feesService.submitPortalOrderUtr({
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
      utr: parsed.utr,
    });

    return NextResponse.json({
      success: true,
      settled: out.settled,
      order: out.order,
      receipt: out.receipt,
      feeSummary: out.feeSummary,
      message: out.settled
        ? `Payment verified! Receipt ${out.order.receiptNumber || ""} issued.`
        : `UTR ${out.order.submittedUtr} submitted. Waiting for school accountant verification.`,
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
