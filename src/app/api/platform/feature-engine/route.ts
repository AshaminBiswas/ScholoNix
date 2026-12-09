import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { toErrorResponse } from "@/lib/errors";
import {
  updatePlanFeatureEntitlementsSchema,
  updateSchoolFeatureEntitlementsSchema,
} from "@/modules/platform/schemas";
import { platformCache } from "@/server/platform/platform-cache";
import { platformPlansService } from "@/server/platform/platform-plans-service";
import { entitlementService } from "@/server/authorization/entitlement-service";
import { requirePlatformSuperAdmin } from "@/server/platform/require-platform-admin";
import { logAuditEvent } from "@/server/security/audit-logger";

export const dynamic = "force-dynamic";

const featureEnginePatchSchema = z.discriminatedUnion("action", [
  updatePlanFeatureEntitlementsSchema,
  updateSchoolFeatureEntitlementsSchema,
]);

function revalidateCatalog() {
  try {
    revalidatePath("/");
    revalidatePath("/pricing");
    revalidatePath("/register");
  } catch {
    // Revalidation is a no-op outside Next.js server runtime
  }
}

export async function GET(req: NextRequest) {
  try {
    const auth = await requirePlatformSuperAdmin(req, "feature-engine");
    if (!auth.authorized) return auth.response;

    const snapshot = await platformPlansService.getFeatureEngineSnapshot();
    return NextResponse.json({ success: true, ...snapshot });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = await requirePlatformSuperAdmin(req, "feature-engine:update", {
      allowedRoles: ["SUPER_ADMIN", "OPERATIONS", "BILLING_MANAGER"],
    });
    if (!auth.authorized) return auth.response;

    const body = await req.json();
    const parsed = featureEnginePatchSchema.parse(body);

    if (parsed.action === "update_plan_entitlements") {
      const plan = await platformPlansService.updatePlanEntitlements(parsed);
      await Promise.all([
        entitlementService.invalidateEntitlementsForPlan({
          code: plan.code,
          basePlanTier: plan.basePlanTier,
        }),
        platformCache.bumpGlobalVersion(),
      ]);
      revalidateCatalog();

      await logAuditEvent({
        schoolId: "platform",
        actorId: auth.session.user.id,
        action: "PLATFORM_PLAN_ENTITLEMENTS_UPDATED",
        entityType: "PlatformPlan",
        entityId: plan.id,
        details: {
          code: plan.code,
          basePlanTier: plan.basePlanTier,
          maxStudents: plan.maxStudents,
          maxStaff: plan.maxStaff,
          maxTeachers: plan.maxTeachers,
          maxBranches: plan.maxBranches,
          maxStorageMb: plan.maxStorageMb,
        },
        ipAddress: auth.ipAddress,
        userAgent: auth.userAgent,
      });

      return NextResponse.json({ success: true, plan });
    }

    await platformPlansService.updateSchoolEntitlements({
      ...parsed,
      adminId: auth.session.user.id,
    });
    await Promise.all([
      entitlementService.invalidateSchoolEntitlementsCache(parsed.schoolId),
      platformCache.invalidateSchool(parsed.schoolId),
    ]);

    await logAuditEvent({
      schoolId: parsed.schoolId,
      actorId: auth.session.user.id,
      action: "SCHOOL_FEATURE_ENTITLEMENTS_UPDATED",
      entityType: "School",
      entityId: parsed.schoolId,
      details: {
        plan: parsed.plan,
        planCode: parsed.planCode,
        maxStudentsLimit: parsed.maxStudentsLimit,
        maxStaffLimit: parsed.maxStaffLimit,
        maxTeachersLimit: parsed.maxTeachersLimit,
        maxBranchesLimit: parsed.maxBranchesLimit,
        overriddenModulesCount: Object.keys(parsed.featureOverrides).length,
      },
      ipAddress: auth.ipAddress,
      userAgent: auth.userAgent,
    });

    return NextResponse.json({ success: true, schoolId: parsed.schoolId });
  } catch (error) {
    return toErrorResponse(error);
  }
}
