import "server-only";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import { authRepository, type SchoolRecord } from "@/server/auth/auth-repository";
import { platformPlansService } from "@/server/platform/platform-plans-service";
import {
  FEATURE_MODULE_DEFINITIONS,
  resolveEffectiveTenantEntitlements,
  type EffectiveTenantEntitlements,
  type FeatureModuleKey,
  type TenantQuotaKey,
} from "@/modules/platform/feature-engine";
import {
  FeatureNotEntitledError,
  QuotaExceededError,
  TenantNotFoundError,
} from "@/lib/errors";
import { logAuditEvent } from "@/server/security/audit-logger";

async function loadSchoolEntitlementRowsFromDb(schoolId: string): Promise<
  Array<{
    moduleKey: string;
    enabled: boolean;
    overrideLimitsJson?: Record<string, unknown> | null;
  }>
> {
  if (process.env.NODE_ENV === "test" || !hasConfiguredDatabaseUrl()) {
    return [];
  }
  try {
    const rows = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT set_config('app.current_school_id', ${schoolId}, true)`;
      if (!tx.schoolFeatureEntitlement) return [];
      return tx.schoolFeatureEntitlement.findMany({
        where: { schoolId },
        select: {
          moduleKey: true,
          enabled: true,
          overrideLimitsJson: true,
        },
      });
    });
    return rows.map((r) => ({
      moduleKey: r.moduleKey,
      enabled: r.enabled,
      overrideLimitsJson:
        r.overrideLimitsJson && typeof r.overrideLimitsJson === "object"
          ? (r.overrideLimitsJson as Record<string, unknown>)
          : null,
    }));
  } catch {
    return [];
  }
}

export const entitlementService = {
  /**
   * Layer 2 Security Resolver:
   * Resolves effective module entitlements, portal flags, and quantitative limits
   * for a School Tenant by merging Plan Engine defaults + Plan overrides + School overrides.
   */
  async getEffectiveEntitlementsForSchool(
    schoolOrId: SchoolRecord | string,
  ): Promise<EffectiveTenantEntitlements> {
    const school =
      typeof schoolOrId === "string"
        ? await authRepository.findSchoolById(schoolOrId)
        : schoolOrId;

    if (!school) {
      throw new TenantNotFoundError("School tenant not found");
    }

    const plans = await platformPlansService.listPlans({ includeInactive: true });
    const cleanPlanCode = (school.planCode || "").trim().toLowerCase();
    const matchedPlan =
      plans.find((p) => cleanPlanCode && p.code.toLowerCase() === cleanPlanCode) ??
      plans.find((p) => p.basePlanTier === (school.plan || "ESSENTIAL").toUpperCase()) ??
      null;

    const entitlementRows = await loadSchoolEntitlementRowsFromDb(school.id);

    return resolveEffectiveTenantEntitlements({
      planTier: school.plan || matchedPlan?.basePlanTier || "ESSENTIAL",
      planCode: school.planCode || matchedPlan?.code,
      planName: matchedPlan?.name,
      planModuleEntitlements: matchedPlan?.moduleEntitlements ?? null,
      planPortalEntitlements: (matchedPlan?.portalEntitlements as unknown as Record<string, unknown>) ?? null,
      planLimits: matchedPlan
        ? {
            maxStudents: matchedPlan.maxStudents,
            maxStaff: matchedPlan.maxStaff,
            maxTeachers: matchedPlan.maxTeachers,
            maxBranches: matchedPlan.maxBranches,
            maxStorageMb: matchedPlan.maxStorageMb,
          }
        : null,
      schoolLimits: {
        maxStudents: school.maxStudentsLimit,
        maxStaff: school.maxStaffLimit,
        maxTeachers: school.maxTeachersLimit,
        maxBranches: school.maxBranchesLimit,
        maxStorageMb: school.maxStorageMb,
      },
      schoolEnabledModules: school.enabledModules ?? null,
      schoolFeatureOverrides: school.featureOverrides ?? null,
      schoolEntitlementRows: entitlementRows,
    });
  },

  /**
   * Asserts a School Tenant is entitled to use the specified module.
   * Throws FeatureNotEntitledError (HTTP 403) when disabled.
   */
  async assertModuleEntitled(
    schoolOrId: SchoolRecord | string,
    moduleKey: FeatureModuleKey,
    actor?: { userId?: string; role?: string },
  ): Promise<EffectiveTenantEntitlements> {
    const entitlements = await this.getEffectiveEntitlementsForSchool(schoolOrId);
    const schoolId = typeof schoolOrId === "string" ? schoolOrId : schoolOrId.id;

    // Platform Super Admins can inspect/support any tenant workspace
    if (actor?.role === "PLATFORM_SUPER_ADMIN") {
      return entitlements;
    }

    if (!entitlements.modules[moduleKey]) {
      const def = FEATURE_MODULE_DEFINITIONS.find((m) => m.key === moduleKey);
      if (actor?.userId) {
        await logAuditEvent({
          schoolId,
          actorId: actor.userId,
          action: "FEATURE_ENTITLEMENT_DENIED",
          entityType: "FeatureModule",
          entityId: moduleKey,
          details: {
            moduleKey,
            moduleName: def?.name || moduleKey,
            planTier: entitlements.planTier,
            planCode: entitlements.planCode,
          },
        });
      }
      throw new FeatureNotEntitledError(
        moduleKey,
        entitlements.planName,
        `${def?.name || moduleKey} is not enabled for your school's ${entitlements.planName} plan. Please ask your administrator or upgrade your plan.`,
      );
    }

    return entitlements;
  },

  /**
   * Enforces tenant capacity limits (maxStudents, maxStaff, maxTeachers, maxBranches, maxStorageMb).
   */
  async assertQuotaAvailable(
    schoolOrId: SchoolRecord | string,
    limitKey: TenantQuotaKey,
    currentCount: number,
    delta: number = 1,
    actor?: { userId?: string; role?: string },
  ): Promise<EffectiveTenantEntitlements> {
    const entitlements = await this.getEffectiveEntitlementsForSchool(schoolOrId);
    if (actor?.role === "PLATFORM_SUPER_ADMIN") {
      return entitlements;
    }

    const maxAllowed = entitlements.limits[limitKey];
    if (Number.isFinite(maxAllowed) && maxAllowed > 0 && currentCount + delta > maxAllowed) {
      const schoolId = typeof schoolOrId === "string" ? schoolOrId : schoolOrId.id;
      if (actor?.userId) {
        await logAuditEvent({
          schoolId,
          actorId: actor.userId,
          action: "TENANT_QUOTA_EXCEEDED",
          entityType: "TenantLimit",
          entityId: limitKey,
          details: {
            limitKey,
            currentCount,
            delta,
            maxAllowed,
            planTier: entitlements.planTier,
          },
        });
      }
      throw new QuotaExceededError(limitKey, currentCount, maxAllowed, entitlements.planName);
    }

    return entitlements;
  },
};
