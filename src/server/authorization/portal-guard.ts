import "server-only";
import { redirect } from "next/navigation";
import { resolveTenantRouteAccess } from "@/server/school/resolve-tenant-route";
import { entitlementService } from "@/server/authorization/entitlement-service";
import type { SchoolRecord } from "@/server/auth/auth-repository";
import type { SessionContext } from "@/server/auth/session-service";
import type {
  EffectiveTenantEntitlements,
  FeatureModuleKey,
} from "@/modules/platform/feature-engine";
import {
  SCHOOL_PORTAL_DEFINITIONS,
  buildPortalPath,
  canRoleAccessPortal,
  resolvePrimaryPortalForRole,
  type SchoolPortalId,
} from "@/modules/school/portals";
import { logAuditEvent } from "@/server/security/audit-logger";

export type PortalRouteAccessResult =
  | {
      authorized: true;
      session: SessionContext;
      school: SchoolRecord;
      entitlements: EffectiveTenantEntitlements;
      portal: SchoolPortalId;
    }
  | {
      authorized: false;
      reason: "TENANT_MISMATCH";
      ownSchool: SchoolRecord;
    }
  | {
      authorized: false;
      reason: "SERVICE_UNAVAILABLE";
      message: string;
    }
  | {
      authorized: false;
      reason: "FEATURE_NOT_ENTITLED";
      school: SchoolRecord;
      entitlements: EffectiveTenantEntitlements;
      moduleKey: FeatureModuleKey;
      moduleLabel: string;
      portal: SchoolPortalId;
      userRole: string;
    };

/**
 * Unified 3-Layer Backend Security Guard for School Tenant Pages:
 *   Layer 1 -> Tenant Isolation (`resolveTenantRouteAccess`)
 *   Layer 2 -> Feature Entitlement (Portal + Module entitlement checks)
 *   Layer 3 -> Role Permission & Portal Boundary (redirects mismatched roles to their portal)
 */
export async function resolvePortalRouteAccess(params: {
  schoolSlug: string;
  portal: SchoolPortalId;
  callbackPath: string;
  requiredModule?: FeatureModuleKey;
}): Promise<PortalRouteAccessResult> {
  // Layer 1: Tenant Isolation
  const tenantAccess = await resolveTenantRouteAccess(params.schoolSlug, params.callbackPath);
  if (!tenantAccess.authorized) {
    return tenantAccess;
  }

  const { session, school } = tenantAccess;
  const userRole = session.user.role;

  // Layer 3 (Role -> Portal Isolation): if role cannot access this portal, route cleanly to their own portal
  if (!canRoleAccessPortal(userRole, params.portal)) {
    const primaryPortal = resolvePrimaryPortalForRole(userRole);
    await logAuditEvent({
      schoolId: school.id,
      actorId: session.user.id,
      action: "PORTAL_ROUTE_REDIRECTED",
      entityType: "SchoolPortal",
      entityId: params.portal,
      details: {
        role: userRole,
        attemptedPortal: params.portal,
        redirectedPortal: primaryPortal,
        callbackPath: params.callbackPath,
      },
    });
    redirect(buildPortalPath(school.slug, primaryPortal));
  }

  // Layer 2: Feature Entitlement (Portal enablement + Optional module enablement)
  let entitlements: EffectiveTenantEntitlements;
  try {
    entitlements = await entitlementService.getEffectiveEntitlementsForSchool(school);
  } catch (err: unknown) {
    return {
      authorized: false,
      reason: "SERVICE_UNAVAILABLE",
      message:
        err instanceof Error
          ? err.message
          : "Entitlement service is temporarily unavailable. Please try again in a moment.",
    };
  }
  const portalDef = SCHOOL_PORTAL_DEFINITIONS[params.portal];
  const isSuperAdmin = userRole === "PLATFORM_SUPER_ADMIN";

  if (!isSuperAdmin && !entitlements.modules[portalDef.moduleKey]) {
    return {
      authorized: false,
      reason: "FEATURE_NOT_ENTITLED",
      school,
      entitlements,
      moduleKey: portalDef.moduleKey,
      moduleLabel: portalDef.name,
      portal: params.portal,
      userRole,
    };
  }

  if (params.requiredModule && !isSuperAdmin && !entitlements.modules[params.requiredModule]) {
    return {
      authorized: false,
      reason: "FEATURE_NOT_ENTITLED",
      school,
      entitlements,
      moduleKey: params.requiredModule,
      moduleLabel: params.requiredModule,
      portal: params.portal,
      userRole,
    };
  }

  return {
    authorized: true,
    session,
    school,
    entitlements,
    portal: params.portal,
  };
}
