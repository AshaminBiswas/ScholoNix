import "server-only";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import { authRepository, type SchoolRecord } from "@/server/auth/auth-repository";
import { platformPlansService } from "@/server/platform/platform-plans-service";
import { billingLifecycleRepository } from "@/server/platform/billing-lifecycle-repository";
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
import {
  singleFlightCache,
  systemCache,
  tenantCache,
  withCacheTtlJitter,
} from "@/server/integrations/redis";

const ENTITLEMENT_CACHE_KEY = "entitlements:snapshot:v2";
const ENTITLEMENT_CACHE_TTL_SECONDS = 300;
const PLAN_VERSION_TTL_SECONDS = 86_400;

interface VersionedEntitlementEnvelope {
  snapshot: EffectiveTenantEntitlements;
  planCodeVer: number;
  planTierVer: number;
}

function planCodeVerKey(code: string): string {
  return `entitlements:plan:ver:code:${code.trim().toLowerCase()}`;
}

function planTierVerKey(tier: string): string {
  return `entitlements:plan:ver:tier:${tier.trim().toUpperCase()}`;
}

async function readPlanVersionToken(key: string): Promise<number> {
  try {
    const val = await systemCache.get<number>(key);
    return typeof val === "number" && Number.isFinite(val) && val > 0 ? val : 1;
  } catch {
    return 1;
  }
}

export type SubscriptionLifecycleState =
  | "TRIALING"
  | "ACTIVE"
  | "GRACE_PERIOD"
  | "PAST_DUE"
  | "SUSPENDED"
  | "CANCELLED";

export interface SubscriptionLifecycleSummary {
  state: SubscriptionLifecycleState;
  isOperationalAllowed: boolean;
  isExportAllowed: boolean;
  isGracePeriod: boolean;
  isSuspended: boolean;
  trialEndsAt: string | null;
  gracePeriodEndsAt: string | null;
}

export function resolveSubscriptionLifecycle(
  school: Pick<
    SchoolRecord,
    "status" | "subscriptionStatus" | "trialEndsAt" | "gracePeriodEndsAt"
  >,
): SubscriptionLifecycleSummary {
  const rawSub = (school.subscriptionStatus || "").trim().toUpperCase();
  const rawStatus = (school.status || "").trim().toUpperCase();
  const trialIso = school.trialEndsAt
    ? new Date(school.trialEndsAt).toISOString()
    : null;
  const graceIso = school.gracePeriodEndsAt
    ? new Date(school.gracePeriodEndsAt).toISOString()
    : null;

  let state: SubscriptionLifecycleState = "ACTIVE";
  if (rawStatus === "SUSPENDED" || rawSub === "SUSPENDED") {
    state = "SUSPENDED";
  } else if (rawSub === "CANCELLED" || rawSub === "CANCELED" || rawStatus === "INACTIVE") {
    state = "CANCELLED";
  } else if (rawSub === "GRACE_PERIOD") {
    state = "GRACE_PERIOD";
  } else if (rawSub === "PAST_DUE") {
    state = "PAST_DUE";
  } else if (rawSub === "TRIALING" || rawSub === "TRIAL") {
    state = "TRIALING";
  }

  return {
    state,
    isOperationalAllowed: state !== "SUSPENDED" && state !== "CANCELLED",
    isExportAllowed: true,
    isGracePeriod: state === "GRACE_PERIOD",
    isSuspended: state === "SUSPENDED" || state === "CANCELLED",
    trialEndsAt: trialIso,
    gracePeriodEndsAt: graceIso,
  };
}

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

    const schoolPlanCode = (school.planCode || school.plan || "essential").trim().toLowerCase();
    const schoolPlanTier = (school.plan || "ESSENTIAL").trim().toUpperCase();
    const [cachedEnvelope, currentCodeVer, currentTierVer] = await Promise.all([
      tenantCache.get<VersionedEntitlementEnvelope | EffectiveTenantEntitlements>(
        school.id,
        ENTITLEMENT_CACHE_KEY,
      ),
      readPlanVersionToken(planCodeVerKey(schoolPlanCode)),
      readPlanVersionToken(planTierVerKey(schoolPlanTier)),
    ]);

    if (cachedEnvelope) {
      if (
        "snapshot" in cachedEnvelope &&
        cachedEnvelope.snapshot?.modules &&
        cachedEnvelope.snapshot?.limits &&
        cachedEnvelope.planCodeVer === currentCodeVer &&
        cachedEnvelope.planTierVer === currentTierVer
      ) {
        return cachedEnvelope.snapshot;
      }
    }

    return singleFlightCache(`entitlements:${school.id}`, async () => {
      const [plans, entitlementRows, activeAddons] = await Promise.all([
        platformPlansService.listPlans({ includeInactive: true }),
        loadSchoolEntitlementRowsFromDb(school.id),
        billingLifecycleRepository.listSchoolAddons(school.id).catch(() => []),
      ]);

      const cleanPlanCode = (school.planCode || "").trim().toLowerCase();
      const matchedPlan =
        plans.find((p) => cleanPlanCode && p.code.toLowerCase() === cleanPlanCode) ??
        plans.find((p) => p.basePlanTier === (school.plan || "ESSENTIAL").toUpperCase()) ??
        null;

      const resolved = resolveEffectiveTenantEntitlements({
        planTier: school.plan || matchedPlan?.basePlanTier || "ESSENTIAL",
        planCode: school.planCode || matchedPlan?.code,
        planName: matchedPlan?.name,
        planModuleEntitlements: matchedPlan?.moduleEntitlements ?? null,
        planPortalEntitlements:
          (matchedPlan?.portalEntitlements as unknown as Record<string, unknown>) ?? null,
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

      const nowMs = Date.now();
      for (const addon of activeAddons) {
        if (addon.status !== "ACTIVE") continue;
        if (addon.expiresAt && new Date(addon.expiresAt).getTime() <= nowMs) continue;
        if (addon.addonType === "FEATURE") {
          const key = addon.targetKey as FeatureModuleKey;
          if (key in resolved.modules) {
            resolved.modules[key] = true;
          }
        } else if (addon.addonType === "QUOTA") {
          const qKey = addon.targetKey as TenantQuotaKey;
          if (typeof resolved.limits[qKey] === "number") {
            resolved.limits[qKey] += addon.quotaDelta * addon.quantity;
          }
        }
      }

      const envelope: VersionedEntitlementEnvelope = {
        snapshot: resolved,
        planCodeVer: currentCodeVer,
        planTierVer: currentTierVer,
      };
      await tenantCache.set(
        school.id,
        ENTITLEMENT_CACHE_KEY,
        envelope,
        withCacheTtlJitter(ENTITLEMENT_CACHE_TTL_SECONDS),
      );
      return resolved;
    });
  },

  async invalidateSchoolEntitlements(schoolId: string): Promise<void> {
    await tenantCache.del(schoolId, ENTITLEMENT_CACHE_KEY);
  },

  getSubscriptionLifecycle(
    school: Pick<SchoolRecord, "status" | "subscriptionStatus" | "trialEndsAt">,
  ): SubscriptionLifecycleSummary {
    return resolveSubscriptionLifecycle(school);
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

  async invalidateSchoolEntitlementsCache(schoolId: string): Promise<void> {
    await tenantCache.del(schoolId, ENTITLEMENT_CACHE_KEY).catch(() => {});
  },

  /**
   * O(1) Plan Entitlement Invalidation using Redis version tokens.
   * Avoids scanning `db.school.findMany()` across thousands of tenants on plan edits.
   */
  async invalidateEntitlementsForPlan(plan: {
    code?: string | null;
    basePlanTier?: string | null;
  }): Promise<void> {
    const tasks: Promise<unknown>[] = [];
    const targetCode = (plan.code || "").trim().toLowerCase();
    const targetTier = (plan.basePlanTier || "").trim().toUpperCase();
    if (targetCode) {
      tasks.push(
        systemCache.incrVersion(planCodeVerKey(targetCode), PLAN_VERSION_TTL_SECONDS).catch(() => {}),
      );
    }
    if (targetTier) {
      tasks.push(
        systemCache.incrVersion(planTierVerKey(targetTier), PLAN_VERSION_TTL_SECONDS).catch(() => {}),
      );
    }
    await Promise.all(tasks);
  },
};
