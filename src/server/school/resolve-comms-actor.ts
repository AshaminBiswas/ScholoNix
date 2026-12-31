import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { authRepository } from "@/server/auth/auth-repository";
import { sessionService } from "@/server/auth/session-service";
import { entitlementService } from "@/server/authorization/entitlement-service";
import { checkRateLimit } from "@/server/integrations/redis/rate-limit";
import {
  buildIpBlockedResponse,
  getTrustedClientIp,
  isIpBlocked,
  recordSuspiciousIpEvent,
} from "@/server/security/traffic-guard";
import { normalizeToCommsRole } from "@/server/school/comms-ticket";
import type { CommsRole } from "@scholonix/comms-contracts";
import { resolvePrimaryPortalForRole } from "@/modules/school/portals";

export interface CommsActorContext {
  userId: string;
  sessionId: string;
  userName: string;
  userEmail: string | null;
  userPhone: string | null;
  role: string;
  commsRole: CommsRole;
  portal: string;
  schoolId: string;
  schoolSlug: string;
  schoolName: string;
  ipAddress: string;
  userAgent: string;
}

/**
 * Resolves an authenticated tenant actor for `/api/school/comms/*` endpoints.
 * Unlike `resolveApiTenantActor`, cleanly permits `DRIVER` users (who don't carry
 * admin `notices:read` permissions) while strictly enforcing session validity,
 * account status, tenant suspension, rate limits, and `communications` entitlement.
 */
export async function resolveCommsApiActor(
  req: NextRequest,
  options?: {
    rateLimitBucket?: "read" | "write" | "heavy";
    requireAdmin?: boolean;
    allowDriver?: boolean;
  },
): Promise<{ ctx: CommsActorContext } | { response: NextResponse }> {
  const session = await sessionService.getSessionFromRequest(req);
  if (!session || !session.user) {
    return {
      response: NextResponse.json(
        { error: { code: "UNAUTHENTICATED", message: "Unauthorized: Active session required." } },
        { status: 401 },
      ),
    };
  }

  if (session.user.status === "SUSPENDED" || session.user.status === "INACTIVE") {
    return {
      response: NextResponse.json(
        { error: { code: "ACCOUNT_SUSPENDED", message: "Account is suspended or inactive." } },
        { status: 403 },
      ),
    };
  }

  const ownSchoolId = session.school?.id || session.user.schoolId;
  const url = new URL(req.url);
  const requestedSchoolId = url.searchParams.get("schoolId")?.trim();
  const isSuper = session.user.role === "PLATFORM_SUPER_ADMIN";

  if (!isSuper && requestedSchoolId && requestedSchoolId !== ownSchoolId) {
    return {
      response: NextResponse.json(
        { error: { code: "TENANT_MISMATCH", message: "Forbidden: Cross-tenant access blocked." } },
        { status: 403 },
      ),
    };
  }

  const school =
    (isSuper && requestedSchoolId
      ? await authRepository.findSchoolById(requestedSchoolId)
      : session.school || (ownSchoolId ? await authRepository.findSchoolById(ownSchoolId) : null));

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

  if (isSuspended && !isSuper) {
    return {
      response: NextResponse.json(
        { error: { code: "SCHOOL_SUSPENDED", message: "School workspace is suspended." } },
        { status: 403 },
      ),
    };
  }

  const commsRole = normalizeToCommsRole(session.user.role);
  if (options?.requireAdmin) {
    const allowedAdmin =
      commsRole === "ADMIN" ||
      commsRole === "PRINCIPAL" ||
      commsRole === "PLATFORM_SUPER_ADMIN";
    if (!allowedAdmin) {
      return {
        response: NextResponse.json(
          { error: { code: "FORBIDDEN", message: "School Admin permission required." } },
          { status: 403 },
        ),
      };
    }
  }

  if (options?.allowDriver === false && commsRole === "DRIVER") {
    return {
      response: NextResponse.json(
        { error: { code: "FORBIDDEN", message: "Drivers cannot access this endpoint." } },
        { status: 403 },
      ),
    };
  }

  const ipAddress = getTrustedClientIp(req);
  const ipBlock = await isIpBlocked(ipAddress);
  if (ipBlock.blocked) {
    return { response: buildIpBlockedResponse(ipBlock.retryAfterSeconds) };
  }

  const bucket = options?.rateLimitBucket ?? (req.method === "GET" ? "read" : "write");
  const limit = bucket === "heavy" ? 40 : bucket === "write" ? 120 : 300;
  const [rl, entitlements] = await Promise.all([
    checkRateLimit(`comms:${school.id}:user:${session.user.id}:${bucket}`, limit, 60),
    isSuper
      ? Promise.resolve(null)
      : entitlementService.getEffectiveEntitlementsForSchool(school).catch(() => null),
  ]);

  if (!rl.allowed) {
    void recordSuspiciousIpEvent(ipAddress, "RATE_LIMIT_ABUSE");
    return {
      response: NextResponse.json(
        { error: { code: "RATE_LIMITED", message: "Too many requests. Please slow down." } },
        { status: 429, headers: { "Retry-After": String(rl.resetInSeconds) } },
      ),
    };
  }

  if (!isSuper && (!entitlements || !entitlements.modules.communications)) {
    return {
      response: NextResponse.json(
        {
          error: {
            code: "FEATURE_NOT_ENTITLED",
            moduleKey: "communications",
            message: "Communications module is not enabled on your school plan.",
          },
        },
        { status: 403 },
      ),
    };
  }

  return {
    ctx: {
      userId: session.user.id,
      sessionId: (session as { sessionId?: string }).sessionId || session.user.id,
      userName: session.user.name || "User",
      userEmail: session.user.email ?? null,
      userPhone: session.user.phone ?? null,
      role: session.user.role,
      commsRole,
      portal: commsRole === "DRIVER" ? "driver" : resolvePrimaryPortalForRole(session.user.role),
      schoolId: school.id,
      schoolSlug: school.slug,
      schoolName: school.name,
      ipAddress,
      userAgent: req.headers.get("user-agent") || "",
    },
  };
}
