import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import {
  createPlatformCouponSchema,
  updatePlatformCouponSchema,
} from "@/modules/platform/schemas";
import { platformPlansService } from "@/server/platform/platform-plans-service";
import { requirePlatformSuperAdmin } from "@/server/platform/require-platform-admin";
import { logAuditEvent } from "@/server/security/audit-logger";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const auth = await requirePlatformSuperAdmin(req, "coupons");
    if (!auth.authorized) return auth.response;

    const coupons = await platformPlansService.listCoupons();
    return NextResponse.json({ success: true, coupons });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requirePlatformSuperAdmin(req, "coupons:create", {
      allowedRoles: ["SUPER_ADMIN", "OPERATIONS", "BILLING_MANAGER"],
    });
    if (!auth.authorized) return auth.response;

    const body = await req.json();
    const parsed = createPlatformCouponSchema.parse(body);

    const coupon = await platformPlansService.createCoupon(parsed);
    try {
      revalidatePath("/");
      revalidatePath("/pricing");
      revalidatePath("/register");
    } catch {}

    await logAuditEvent({
      schoolId: "platform",
      actorId: auth.session.user.id,
      action: "PLATFORM_COUPON_CREATED",
      entityType: "PlatformCoupon",
      entityId: coupon.id,
      details: {
        code: coupon.code,
        discountType: coupon.discountType,
        discountValue: coupon.discountValue,
      },
      ipAddress: auth.ipAddress,
      userAgent: auth.userAgent,
    });

    return NextResponse.json({ success: true, coupon }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = await requirePlatformSuperAdmin(req, "coupons:update", {
      allowedRoles: ["SUPER_ADMIN", "OPERATIONS", "BILLING_MANAGER"],
    });
    if (!auth.authorized) return auth.response;

    const body = await req.json();
    const parsed = updatePlatformCouponSchema.parse(body);

    const coupon = await platformPlansService.updateCoupon(parsed);
    try {
      revalidatePath("/");
      revalidatePath("/pricing");
      revalidatePath("/register");
    } catch {}

    await logAuditEvent({
      schoolId: "platform",
      actorId: auth.session.user.id,
      action: "PLATFORM_COUPON_UPDATED",
      entityType: "PlatformCoupon",
      entityId: coupon.id,
      details: { code: coupon.code, isActive: coupon.isActive },
      ipAddress: auth.ipAddress,
      userAgent: auth.userAgent,
    });

    return NextResponse.json({ success: true, coupon });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const auth = await requirePlatformSuperAdmin(req, "coupons:delete", {
      allowedRoles: ["SUPER_ADMIN"],
    });
    if (!auth.authorized) return auth.response;

    const url = new URL(req.url);
    const id = url.searchParams.get("id")?.trim() || "";
    if (!id) {
      return NextResponse.json(
        { success: false, error: { code: "VALIDATION_ERROR", message: "Missing coupon id." } },
        { status: 400 },
      );
    }

    await platformPlansService.deleteCoupon(id);

    await logAuditEvent({
      schoolId: "platform",
      actorId: auth.session.user.id,
      action: "PLATFORM_COUPON_DELETED",
      entityType: "PlatformCoupon",
      entityId: id,
      ipAddress: auth.ipAddress,
      userAgent: auth.userAgent,
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    return toErrorResponse(error);
  }
}
