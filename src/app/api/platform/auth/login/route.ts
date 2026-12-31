import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse, RateLimitExceededError } from "@/lib/errors";
import { checkRateLimit } from "@/server/integrations/redis";
import { logAuditEvent } from "@/server/security/audit-logger";
import {
  buildAccountThrottleResponse,
  buildIpBlockedResponse,
  checkAccountThrottle,
  clearAccountAuthFailures,
  getTrustedClientIp,
  isIpBlocked,
  recordAccountAuthFailure,
  recordSuspiciousIpEvent,
} from "@/server/security/traffic-guard";
import { platformAdminLoginSchema } from "@/modules/platform/schemas";
import { platformAdminAuthService } from "@/server/platform/platform-admin-auth";
import { getPlatformAdminPath } from "@/server/platform/admin-route-config";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const ipAddress = getTrustedClientIp(req);
    const userAgent = req.headers.get("user-agent") || undefined;

    const ipBlock = await isIpBlocked(ipAddress);
    if (ipBlock.blocked) {
      return buildIpBlockedResponse(ipBlock.retryAfterSeconds);
    }

    const rateCheck = await checkRateLimit(`platform-login:${ipAddress}`, 10, 600);
    if (!rateCheck.allowed) {
      void recordSuspiciousIpEvent(ipAddress, "RATE_LIMIT_ABUSE");
      throw new RateLimitExceededError(
        "Too many company admin login attempts. Please wait a few minutes.",
        rateCheck.resetInSeconds,
      );
    }

    const body = await req.json();
    const parsed = platformAdminLoginSchema.parse(body);

    const acctThrottle = await checkAccountThrottle(parsed.email);
    if (!acctThrottle.allowed) {
      return buildAccountThrottleResponse(acctThrottle.retryAfterSeconds);
    }

    const authResult = await platformAdminAuthService.authenticateAndCreateSession(
      parsed.email,
      parsed.password,
      { ipAddress, userAgent },
    );

    if (!authResult) {
      await Promise.all([
        recordAccountAuthFailure(parsed.email),
        recordSuspiciousIpEvent(ipAddress, "AUTH_FAILURE"),
      ]).catch(() => {});
      await logAuditEvent({
        schoolId: "platform",
        action: "PLATFORM_ADMIN_LOGIN_FAILED",
        entityType: "PlatformAdmin",
        entityId: parsed.email.toLowerCase(),
        ipAddress,
        userAgent,
      });
      return NextResponse.json(
        {
          success: false,
          error: { message: "Invalid company admin email or password." },
        },
        { status: 401 },
      );
    }

    void clearAccountAuthFailures(parsed.email).catch(() => {});
    await logAuditEvent({
      schoolId: "platform",
      actorId: authResult.admin.id,
      action: "PLATFORM_ADMIN_LOGIN_SUCCESS",
      entityType: "PlatformAdmin",
      entityId: authResult.admin.id,
      details: {
        role: authResult.admin.role,
        mustChangePassword: authResult.admin.mustChangePassword,
        twoFactorEnabled: authResult.admin.twoFactorEnabled,
      },
      ipAddress,
      userAgent,
    });

    const hasAnyMfa =
      authResult.admin.twoFactorEnabled || (authResult.admin.passkeyCount ?? 0) > 0;
    const requiresPasswordChange = authResult.admin.mustChangePassword;
    const requiresContactVerification =
      !requiresPasswordChange &&
      (!authResult.admin.emailVerifiedAt || !authResult.admin.phoneVerifiedAt);
    const requiresMfaSetup =
      !requiresPasswordChange && !requiresContactVerification && !hasAnyMfa;
    const requiresMfaChallenge =
      !requiresPasswordChange && !requiresContactVerification && hasAnyMfa;

    const response = NextResponse.json({
      success: true,
      admin: authResult.admin,
      requiresPasswordChange,
      requiresContactVerification,
      requiresMfaSetup,
      requiresMfaChallenge,
      availableMfaMethods: {
        totp: authResult.admin.twoFactorEnabled,
        passkey: (authResult.admin.passkeyCount ?? 0) > 0,
      },
      redirectTo: getPlatformAdminPath(),
    });
    platformAdminAuthService.setSessionCookie(response, authResult.token, authResult.expiresAt);
    return response;
  } catch (error) {
    return toErrorResponse(error);
  }
}
