import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import {
  createPlatformPlanSchema,
  updatePlatformPlanSchema,
} from "@/modules/platform/schemas";
import { platformPlansService } from "@/server/platform/platform-plans-service";
import { entitlementService } from "@/server/authorization/entitlement-service";
import { platformCache } from "@/server/platform/platform-cache";
import { requirePlatformSuperAdmin } from "@/server/platform/require-platform-admin";
import { logAuditEvent } from "@/server/security/audit-logger";

export const dynamic = "force-dynamic";

function revalidateWebsitePricingRoutes() {
  try {
    revalidatePath("/");
    revalidatePath("/pricing");
    revalidatePath("/register");
  } catch {
    // Revalidate is a no-op outside Next.js server runtime (e.g., Vitest)
  }
}

export async function GET(req: NextRequest) {
  try {
    const auth = await requirePlatformSuperAdmin(req, "plans");
    if (!auth.authorized) return auth.response;

    const url = new URL(req.url);
    const includeInactive = url.searchParams.get("includeInactive") !== "false";
    const [plans, settings] = await Promise.all([
      platformPlansService.listPlans({ includeInactive }),
      platformPlansService.getPlanSettings(),
    ]);

    return NextResponse.json({ success: true, plans, settings });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requirePlatformSuperAdmin(req, "plans:create", {
      allowedRoles: ["SUPER_ADMIN", "OPERATIONS", "BILLING_MANAGER"],
    });
    if (!auth.authorized) return auth.response;

    const body = await req.json();
    const parsed = createPlatformPlanSchema.parse(body);

    const plan = await platformPlansService.createPlan(parsed);
    await Promise.all([
      entitlementService.invalidateEntitlementsForPlan({
        code: plan.code,
        basePlanTier: plan.basePlanTier,
      }),
      platformCache.bumpPlansVersion(),
    ]);
    revalidateWebsitePricingRoutes();

    await logAuditEvent({
      schoolId: "platform",
      actorId: auth.session.user.id,
      action: "PLATFORM_PLAN_CREATED",
      entityType: "PlatformPlan",
      entityId: plan.id,
      details: {
        code: plan.code,
        name: plan.name,
        monthlyPaise: plan.monthlyPaise,
        yearlyPaise: plan.yearlyPaise,
        showOnWebsite: plan.showOnWebsite,
      },
      ipAddress: auth.ipAddress,
      userAgent: auth.userAgent,
    });

    return NextResponse.json({ success: true, plan }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = await requirePlatformSuperAdmin(req, "plans:update", {
      allowedRoles: ["SUPER_ADMIN", "OPERATIONS", "BILLING_MANAGER"],
    });
    if (!auth.authorized) return auth.response;

    const body = await req.json();
    const parsed = updatePlatformPlanSchema.parse(body);

    const plan = await platformPlansService.updatePlan(parsed);
    await Promise.all([
      entitlementService.invalidateEntitlementsForPlan({
        code: plan.code,
        basePlanTier: plan.basePlanTier,
      }),
      platformCache.bumpGlobalVersion(),
    ]);
    revalidateWebsitePricingRoutes();

    await logAuditEvent({
      schoolId: "platform",
      actorId: auth.session.user.id,
      action: "PLATFORM_PLAN_UPDATED",
      entityType: "PlatformPlan",
      entityId: plan.id,
      details: {
        code: plan.code,
        name: plan.name,
        monthlyPaise: plan.monthlyPaise,
        yearlyPaise: plan.yearlyPaise,
        isActive: plan.isActive,
        showOnWebsite: plan.showOnWebsite,
      },
      ipAddress: auth.ipAddress,
      userAgent: auth.userAgent,
    });

    return NextResponse.json({ success: true, plan });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const auth = await requirePlatformSuperAdmin(req, "plans:delete", {
      allowedRoles: ["SUPER_ADMIN"],
    });
    if (!auth.authorized) return auth.response;

    const url = new URL(req.url);
    const id = url.searchParams.get("id")?.trim() || "";
    if (!id) {
      return NextResponse.json(
        { success: false, error: { code: "VALIDATION_ERROR", message: "Missing plan id." } },
        { status: 400 },
      );
    }

    await platformPlansService.deletePlan(id);
    await platformCache.bumpPlansVersion();
    revalidateWebsitePricingRoutes();

    await logAuditEvent({
      schoolId: "platform",
      actorId: auth.session.user.id,
      action: "PLATFORM_PLAN_DELETED",
      entityType: "PlatformPlan",
      entityId: id,
      ipAddress: auth.ipAddress,
      userAgent: auth.userAgent,
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    return toErrorResponse(error);
  }
}
