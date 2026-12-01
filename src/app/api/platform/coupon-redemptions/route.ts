import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { updatePlatformRedemptionSchema } from "@/modules/platform/schemas";
import { platformPlansService } from "@/server/platform/platform-plans-service";
import { requirePlatformSuperAdmin } from "@/server/platform/require-platform-admin";
import { logAuditEvent } from "@/server/security/audit-logger";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const auth = await requirePlatformSuperAdmin(req, "coupon-redemptions");
    if (!auth.authorized) return auth.response;

    const redemptions = await platformPlansService.listRedemptions();
    return NextResponse.json({ success: true, redemptions });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = await requirePlatformSuperAdmin(req, "coupon-redemptions:update", {
      allowedRoles: ["SUPER_ADMIN", "BILLING_MANAGER"],
    });
    if (!auth.authorized) return auth.response;

    const body = await req.json();
    const parsed = updatePlatformRedemptionSchema.parse(body);
    const redemption = await platformPlansService.updateRedemptionStatus(parsed);

    await logAuditEvent({
      schoolId: redemption.schoolId || "platform",
      actorId: auth.session.user.id,
      action: "PLATFORM_REDEMPTION_UPDATED",
      entityType: "PlatformCouponRedemption",
      entityId: redemption.id,
      details: { redemptionCode: redemption.redemptionCode, status: redemption.status },
      ipAddress: auth.ipAddress,
      userAgent: auth.userAgent,
    });

    return NextResponse.json({ success: true, redemption });
  } catch (error) {
    return toErrorResponse(error);
  }
}
