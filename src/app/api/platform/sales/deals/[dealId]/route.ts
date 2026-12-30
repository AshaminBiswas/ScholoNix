import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { checkRateLimit } from "@/server/integrations/redis/rate-limit";
import { allowedRolesFor } from "@/modules/platform/rbac-matrix";
import { updateSalesDealSchema } from "@/modules/platform/sales-schemas";
import { requirePlatformSuperAdmin } from "@/server/platform/require-platform-admin";
import { platformSalesService } from "@/server/platform/platform-sales-service";

export const dynamic = "force-dynamic";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ dealId: string }> },
) {
  try {
    const auth = await requirePlatformSuperAdmin(req, "SCHOOL_UPDATE", {
      allowedRoles: allowedRolesFor("SCHOOL_UPDATE"),
    });
    if (!auth.authorized) return auth.response;

    const rl = await checkRateLimit(`platform-sales-deal-update:${auth.session.user.id}`, 30, 60);
    if (!rl.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "RATE_LIMITED",
            message: "Too many deal update requests. Please retry shortly.",
          },
        },
        { status: 429, headers: { "Retry-After": String(rl.resetInSeconds) } },
      );
    }

    const { dealId } = await context.params;
    const cleanId = dealId?.trim();
    if (!cleanId) {
      return NextResponse.json(
        {
          success: false,
          error: { code: "VALIDATION_ERROR", message: "Deal ID is required." },
        },
        { status: 400 },
      );
    }

    const body = await req.json();
    const parsed = updateSalesDealSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "VALIDATION_ERROR",
            message: "Invalid deal update payload.",
            details: parsed.error.flatten().fieldErrors,
          },
        },
        { status: 400 },
      );
    }

    const updated = await platformSalesService.updateDeal(
      {
        id: auth.session.user.id,
        name: auth.session.user.name,
        ipAddress: auth.ipAddress,
        userAgent: auth.userAgent,
      },
      cleanId,
      parsed.data,
    );

    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    return toErrorResponse(error);
  }
}
