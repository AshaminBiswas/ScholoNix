import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { authRepository } from "@/server/auth/auth-repository";
import { sessionService } from "@/server/auth/session-service";
import { checkRateLimit } from "@/server/integrations/redis/rate-limit";
import {
  buildIpBlockedResponse,
  getTrustedClientIp,
  isIpBlocked,
  recordSuspiciousIpEvent,
} from "@/server/security/traffic-guard";
import type { AdmissionsActorContext } from "@/server/school/admissions-service";
import { entitlementService } from "@/server/authorization/entitlement-service";
import { hasPermission, type Permission } from "@/server/authorization/permissions";
import { rolePermissionsStore } from "@/server/authorization/role-permissions-store";
import type { FeatureModuleKey } from "@/modules/platform/feature-engine";
import {
  resolvePrimaryPortalForRole,
  type SchoolPortalId,
} from "@/modules/school/portals";
import type {
  AdmissionApplicationStatusType,
  AdmissionsDatePreset,
  AdmissionsOverviewFilters,
  AdmissionsTrendGranularity,
  DocumentVerificationStatusType,
} from "@/modules/school/admissions/types";

export interface ResolveApiTenantOptions {
  rateLimitBucket?: "read" | "write" | "heavy";
  rateLimit?: number;
  windowSeconds?: number;
  requiredModule?: FeatureModuleKey;
  requiredPermission?: Permission;
  allowedPortals?: SchoolPortalId[];
  allowWhenSuspended?: boolean;
}

function inferRateLimitPolicy(
  req: NextRequest,
  pathname: string,
  options?: ResolveApiTenantOptions,
): { bucket: "read" | "write" | "heavy"; limit: number; windowSeconds: number } {
  const isHeavyPath =
    pathname.endsWith("/export") ||
    pathname.endsWith("/import") ||
    pathname.endsWith("/pdf") ||
    pathname.includes("/bulk");

  const bucket: "read" | "write" | "heavy" =
    options?.rateLimitBucket ??
    (isHeavyPath ? "heavy" : req.method === "GET" || req.method === "HEAD" ? "read" : "write");

  const defaultLimit = bucket === "heavy" ? 40 : bucket === "write" ? 120 : 300;
  return {
    bucket,
    limit: options?.rateLimit ?? defaultLimit,
    windowSeconds: options?.windowSeconds ?? 60,
  };
}

export async function resolveApiTenantActor(
  req: NextRequest,
  options?: ResolveApiTenantOptions,
): Promise<{ ctx: AdmissionsActorContext } | { response: NextResponse }> {
  const perfT0 = performance.now();
  const clientIp = getTrustedClientIp(req);
  const ipBlock = await isIpBlocked(clientIp);
  if (ipBlock.blocked) {
    return { response: buildIpBlockedResponse(ipBlock.retryAfterSeconds) };
  }

  const session = await sessionService.getSessionFromRequest(req);
  const perfSessionMs = Math.round(performance.now() - perfT0);
  if (!session || !session.user) {
    return {
      response: NextResponse.json(
        {
          authenticated: false,
          error: {
            code: "UNAUTHENTICATED",
            message: "Unauthorized: Active school session required.",
          },
        },
        { status: 401 },
      ),
    };
  }

  if (session.user.status === "SUSPENDED" || session.user.status === "INACTIVE") {
    return {
      response: NextResponse.json(
        {
          authenticated: false,
          error: {
            code: "ACCOUNT_SUSPENDED",
            message: "Access denied: Your user account is currently suspended or inactive.",
          },
        },
        { status: 403 },
      ),
    };
  }

  const url = new URL(req.url);
  const requestedSchoolId = url.searchParams.get("schoolId")?.trim();
  const requestedSlug = url.searchParams.get("schoolSlug")?.trim().toLowerCase();
  const ownSchoolId = session.school?.id || session.user.schoolId;
  const isSuperAdmin = session.user.role === "PLATFORM_SUPER_ADMIN";

  if (!isSuperAdmin) {
    if (
      (requestedSchoolId && requestedSchoolId !== ownSchoolId) ||
      (requestedSlug && session.school && requestedSlug !== session.school.slug.toLowerCase())
    ) {
      return {
        response: NextResponse.json(
          {
            authenticated: true,
            error: {
              code: "TENANT_MISMATCH",
              message: "Forbidden: Cross-tenant school access is prohibited.",
            },
          },
          { status: 403 },
        ),
      };
    }

    const school =
      session.school ||
      (ownSchoolId ? await authRepository.findSchoolById(ownSchoolId) : null);
    if (!school) {
      return {
        response: NextResponse.json(
          { error: { code: "TENANT_NOT_FOUND", message: "No school found for session." } },
          { status: 404 },
        ),
      };
    }

    const subUpper = (school.subscriptionStatus || "").trim().toUpperCase();
    const isSuspended =
      school.status === "SUSPENDED" ||
      school.status === "INACTIVE" ||
      subUpper === "SUSPENDED" ||
      subUpper === "CANCELLED" ||
      subUpper === "CANCELED";

    if (isSuspended) {
      const isExportRead =
        (req.method === "GET" || req.method === "HEAD") &&
        (url.pathname.endsWith("/export") || url.pathname.includes("/export/"));
      const isBillingOrEntitlementBypass =
        options?.allowWhenSuspended === true ||
        url.pathname === "/api/school/billing" ||
        url.pathname === "/api/school/entitlements";

      if (!isExportRead && !isBillingOrEntitlementBypass) {
        return {
          response: NextResponse.json(
            {
              error: {
                code: "SCHOOL_SUSPENDED",
                exportAllowed: true,
                billingPath: "/api/school/billing",
                message:
                  "School workspace is currently suspended. Read-only data exports and subscription invoice settlement remain available.",
              },
            },
            { status: 403 },
          ),
        };
      }
    }

    // Layer 3: Role Permission & Portal Scope
    if (options?.allowedPortals && options.allowedPortals.length > 0) {
      const userPortal = resolvePrimaryPortalForRole(session.user.role);
      const isSchoolLeadership =
        session.user.role === "SCHOOL_ADMIN" || session.user.role === "PRINCIPAL";
      if (!isSchoolLeadership && !options.allowedPortals.includes(userPortal)) {
        return {
          response: NextResponse.json(
            {
              error: {
                code: "PORTAL_ACCESS_DENIED",
                message: `Your role (${session.user.role}) cannot access this portal endpoint.`,
              },
            },
            { status: 403 },
          ),
        };
      }
    }

    const perfChecksT0 = performance.now();
    const policy = inferRateLimitPolicy(req, url.pathname, options);
    const [, preloadedEntitlements, rl] = await Promise.all([
      rolePermissionsStore.ensureLoaded(school.id),
      options?.requiredModule
        ? entitlementService
            .getEffectiveEntitlementsForSchool(school)
            .catch(() => null)
        : Promise.resolve(null),
      checkRateLimit(
        `school:${school.id}:user:${session.user.id}:${policy.bucket}`,
        policy.limit,
        policy.windowSeconds,
      ),
    ]);
    const perfChecksMs = Math.round(performance.now() - perfChecksT0);

    if (
      options?.requiredPermission &&
      !hasPermission(
        { id: session.user.id, role: session.user.role, schoolId: school.id },
        options.requiredPermission,
      )
    ) {
      return {
        response: NextResponse.json(
          {
            error: {
              code: "FORBIDDEN",
              message: `Action requires '${options.requiredPermission}' permission.`,
            },
          },
          { status: 403 },
        ),
      };
    }

    // Layer 2: Feature Entitlement Verification
    if (options?.requiredModule) {
      if (!preloadedEntitlements || !preloadedEntitlements.modules[options.requiredModule]) {
        try {
          await entitlementService.assertModuleEntitled(school, options.requiredModule, {
            userId: session.user.id,
            role: session.user.role,
          });
        } catch (entErr: unknown) {
          const message =
            entErr instanceof Error
              ? entErr.message
              : "This module is not enabled in your school subscription plan.";
          return {
            response: NextResponse.json(
              {
                error: {
                  code: "FEATURE_NOT_ENTITLED",
                  moduleKey: options.requiredModule,
                  message,
                },
              },
              { status: 403 },
            ),
          };
        }
      }
    }

    if (!rl.allowed) {
      void recordSuspiciousIpEvent(clientIp, "RATE_LIMIT_ABUSE");
      return {
        response: NextResponse.json(
          {
            error: {
              code: "RATE_LIMITED",
              message: "Too many requests for this workspace. Please slow down and retry shortly.",
            },
          },
          {
            status: 429,
            headers: {
              "Retry-After": String(rl.resetInSeconds),
              "X-RateLimit-Limit": String(rl.limit),
              "X-RateLimit-Remaining": "0",
              "X-RateLimit-Reset": String(rl.resetInSeconds),
            },
          },
        ),
      };
    }

    const perfTotalMs = Math.round(performance.now() - perfT0);
    if (perfTotalMs > 300 || process.env.SCHOLONIX_PERF_LOG === "1") {
      console.info(
        `[PERF] resolveApiTenantActor ${url.pathname}: total=${perfTotalMs}ms session=${perfSessionMs}ms checks=${perfChecksMs}ms`,
      );
    }

    return {
      ctx: {
        userId: session.user.id,
        userName: session.user.name,
        userEmail: session.user.email ?? null,
        userPhone: session.user.phone ?? null,
        role: session.user.role,
        schoolId: school.id,
        schoolSlug: school.slug,
        schoolName: school.name,
        ipAddress: req.headers.get("x-forwarded-for") || undefined,
        userAgent: req.headers.get("user-agent") || undefined,
      },
    };
  }

  // Platform super-admin resolution
  const targetSchool = requestedSlug
    ? await authRepository.findSchoolBySlug(requestedSlug)
    : requestedSchoolId
      ? await authRepository.findSchoolById(requestedSchoolId)
      : session.school ||
        (ownSchoolId ? await authRepository.findSchoolById(ownSchoolId) : null);

  if (!targetSchool) {
    return {
      response: NextResponse.json(
        { error: { code: "TENANT_NOT_FOUND", message: "Target school tenant not found." } },
        { status: 404 },
      ),
    };
  }

  return {
    ctx: {
      userId: session.user.id,
      userName: session.user.name,
      userEmail: session.user.email ?? null,
      userPhone: session.user.phone ?? null,
      role: session.user.role,
      schoolId: targetSchool.id,
      schoolSlug: targetSchool.slug,
      schoolName: targetSchool.name,
      ipAddress: req.headers.get("x-forwarded-for") || undefined,
      userAgent: req.headers.get("user-agent") || undefined,
    },
  };
}

const VALID_STATUSES = new Set<string>([
  "all",
  "UNDER_REVIEW",
  "DOCUMENTS_PENDING",
  "SHORTLISTED",
  "ADMITTED",
  "REJECTED",
]);

const VALID_VERIFICATIONS = new Set<string>(["all", "PENDING", "VERIFIED", "REJECTED"]);
const VALID_DATE_PRESETS = new Set<string>(["all", "year", "30d", "90d", "custom"]);

export function parseAdmissionsOverviewFiltersFromSearchParams(
  searchParams: URLSearchParams,
): Partial<AdmissionsOverviewFilters> {
  const filters: Partial<AdmissionsOverviewFilters> = {};

  const ay = searchParams.get("academicYear")?.trim();
  if (ay) filters.academicYear = ay;

  const grade = searchParams.get("grade")?.trim();
  if (grade) filters.grade = grade;

  const status = searchParams.get("status")?.trim();
  if (status && VALID_STATUSES.has(status)) {
    filters.status = status as AdmissionApplicationStatusType | "all";
  }

  const verificationStatus = searchParams.get("verificationStatus")?.trim();
  if (verificationStatus && VALID_VERIFICATIONS.has(verificationStatus)) {
    filters.verificationStatus = verificationStatus as DocumentVerificationStatusType | "all";
  }

  const datePreset = searchParams.get("datePreset")?.trim();
  if (datePreset && VALID_DATE_PRESETS.has(datePreset)) {
    filters.datePreset = datePreset as AdmissionsDatePreset;
  }

  const from = searchParams.get("from")?.trim();
  if (from && /^\d{4}-\d{2}-\d{2}$/.test(from)) filters.from = from;

  const to = searchParams.get("to")?.trim();
  if (to && /^\d{4}-\d{2}-\d{2}$/.test(to)) filters.to = to;

  const granularity = searchParams.get("granularity")?.trim();
  if (granularity === "month" || granularity === "week") {
    filters.granularity = granularity as AdmissionsTrendGranularity;
  }

  const search = searchParams.get("search")?.trim();
  if (search !== undefined) filters.search = search.slice(0, 120);

  const pageRaw = Number(searchParams.get("page"));
  if (Number.isFinite(pageRaw) && pageRaw >= 1) {
    filters.page = Math.floor(pageRaw);
  }

  const pageSizeRaw = Number(searchParams.get("pageSize"));
  if (Number.isFinite(pageSizeRaw) && pageSizeRaw >= 1) {
    filters.pageSize = Math.min(50, Math.floor(pageSizeRaw));
  }

  return filters;
}
