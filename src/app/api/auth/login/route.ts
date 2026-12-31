import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit } from "@/server/integrations/redis";
import { toErrorResponse, RateLimitExceededError } from "@/lib/errors";
import { getPlatformAdminPath } from "@/server/platform/admin-route-config";
import { authRepository, type SchoolRecord, type UserRecord } from "@/server/auth/auth-repository";
import {
  getDummyPasswordHash,
  hashToken,
  normalizePhone,
  verifyPassword,
} from "@/server/security/crypto";
import { sessionService } from "@/server/auth/session-service";
import { otpService, OtpChannel } from "@/server/auth/otp-service";
import {
  createVerificationChallengeToken,
  setVerificationChallengeCookie,
} from "@/server/auth/verification-challenge";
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
import { buildPortalPath, resolvePrimaryPortalForRole } from "@/modules/school/portals";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";

export const dynamic = "force-dynamic";

const loginSchema = z.discriminatedUnion("method", [
  z.object({
    method: z.literal("otp"),
    phone: z.string().optional(),
    email: z.string().optional(),
    otpCode: z.string().min(6, "6-digit OTP code required"),
    schoolSlug: z.string().trim().min(2).max(100).optional(),
    acceptedTerms: z.boolean().optional(),
    termsVersion: z.string().trim().min(1).max(40).optional(),
  }),
  z.object({
    method: z.literal("password"),
    identifier: z.string().min(3, "Email address, mobile number or Login ID is required"),
    password: z.string().min(6, "Password is required"),
    schoolSlug: z.string().trim().min(2).max(100).optional(),
    acceptedTerms: z.boolean().optional(),
    termsVersion: z.string().trim().min(1).max(40).optional(),
  }),
]);

async function enforceUniqueUrlAccess(params: {
  user: Awaited<ReturnType<typeof authRepository.findUserByIdentifier>>;
  requestedSchoolSlug?: string;
  ip: string;
  userAgent?: string;
}): Promise<
  | { allowed: true; school: NonNullable<Awaited<ReturnType<typeof authRepository.findUserByIdentifier>>>["school"] }
  | { allowed: false; response: NextResponse }
> {
  const { user, requestedSchoolSlug, ip, userAgent } = params;
  if (!user) {
    return { allowed: true, school: null };
  }

  const normalizedSlug = requestedSchoolSlug?.trim().toLowerCase();
  if (!normalizedSlug) {
    return { allowed: true, school: user.school ?? null };
  }

  const targetSchool = await authRepository.findSchoolBySlug(normalizedSlug);
  const isSuperAdmin = user.role === "PLATFORM_SUPER_ADMIN";
  const belongsToTarget = Boolean(targetSchool && user.schoolId === targetSchool.id);

  if (!targetSchool || (!isSuperAdmin && !belongsToTarget)) {
    await logAuditEvent({
      schoolId: user.schoolId || "system",
      actorId: user.id,
      action: "LOGIN_TENANT_MISMATCH",
      entityType: "SchoolRoute",
      entityId: normalizedSlug,
      details: {
        requestedSchoolSlug: normalizedSlug,
        userSchoolId: user.schoolId,
      },
      ipAddress: ip,
      userAgent,
    });

    return {
      allowed: false,
      response: NextResponse.json(
        {
          success: false,
          error: {
            code: "LOGIN_TENANT_MISMATCH",
            message:
              "Access denied: you are not authorized to sign in using this school's unique login URL.",
          },
        },
        { status: 403 },
      ),
    };
  }

  return { allowed: true, school: targetSchool };
}

function isAccountVerificationPending(user: UserRecord): boolean {
  const statusUpper = String(user.status || "").toUpperCase();
  const isSchoolProvisionedActive = statusUpper === "ACTIVE" && Boolean(user.loginId);
  if (statusUpper === "PENDING_VERIFICATION" || statusUpper === "INVITED") {
    return true;
  }
  if (!isSchoolProvisionedActive && !user.emailVerified && !user.phoneVerified) {
    return true;
  }
  if (
    user.role.toUpperCase() === "TEACHER" &&
    !isSchoolProvisionedActive &&
    (!user.emailVerified || !user.phoneVerified)
  ) {
    return true;
  }
  return false;
}

async function buildVerificationPendingResponse(params: {
  user: UserRecord;
  activeSchool: SchoolRecord | null;
  requestedSchoolSlug?: string;
  loginMethod: "PASSWORD" | "OTP";
  acceptedTerms?: boolean;
  termsVersion?: string;
  ip: string;
  userAgent?: string;
}): Promise<NextResponse> {
  const verifyPath = params.requestedSchoolSlug?.trim()
    ? `/${params.requestedSchoolSlug.trim().toLowerCase()}/verify-account`
    : "/verify-account";

  const { token, expiresAt } = createVerificationChallengeToken({
    userId: params.user.id,
    schoolId: params.activeSchool?.id ?? params.user.schoolId ?? null,
    schoolSlug: params.activeSchool?.slug ?? null,
    loginMethod: params.loginMethod,
    acceptedTerms: params.acceptedTerms,
    termsVersion: params.termsVersion,
  });

  await logAuditEvent({
    schoolId: params.activeSchool?.id || params.user.schoolId || "system",
    actorId: params.user.id,
    action: "LOGIN_VERIFICATION_REQUIRED",
    entityType: "User",
    entityId: params.user.id,
    details: {
      loginMethod: params.loginMethod,
      role: params.user.role,
      emailVerified: Boolean(params.user.emailVerified),
      phoneVerified: Boolean(params.user.phoneVerified),
    },
    ipAddress: params.ip,
    userAgent: params.userAgent,
  });

  const response = NextResponse.json(
    {
      success: false,
      error: {
        code: "ACCOUNT_VERIFICATION_PENDING",
        message:
          "Account verification is pending. Both email and mobile verification must be completed.",
        redirectTo: verifyPath,
      },
      data: {
        requiresVerification: true,
        redirectTo: verifyPath,
        school: params.activeSchool
          ? {
              id: params.activeSchool.id,
              name: params.activeSchool.name,
              slug: params.activeSchool.slug,
            }
          : null,
      },
    },
    { status: 403 },
  );

  setVerificationChallengeCookie(response, token, expiresAt);
  return response;
}

// Process-ephemeral bcrypt hash helper used to keep missing-user timing consistent
// without storing any hardcoded hash literal in source control.

export async function POST(req: NextRequest) {
  try {
    const ip = getTrustedClientIp(req);
    const userAgent = req.headers.get("user-agent") || undefined;

    const ipBlock = await isIpBlocked(ip);
    if (ipBlock.blocked) {
      return buildIpBlockedResponse(ipBlock.retryAfterSeconds);
    }

    // Shared-IP burst shield: allows school labs / office NAT WiFi while blocking raw floods.
    const ipBurstCheck = await checkRateLimit(`login_ip_burst:${ip}`, 300, 600);
    if (!ipBurstCheck.allowed) {
      void recordSuspiciousIpEvent(ip, "RATE_LIMIT_ABUSE");
      throw new RateLimitExceededError(
        "Too many login attempts from this network. Please wait a few minutes before trying again.",
        ipBurstCheck.resetInSeconds,
      );
    }

    const body = await req.json();
    const parsed = loginSchema.parse(body);

    // Account-scoped dual rate limits: strict per-IP+account and distributed per-account.
    const rawIdentifier =
      parsed.method === "otp"
        ? (parsed.email || parsed.phone || "").trim().toLowerCase()
        : parsed.identifier.trim().toLowerCase();
    if (rawIdentifier) {
      const acctThrottle = await checkAccountThrottle(rawIdentifier);
      if (!acctThrottle.allowed) {
        return buildAccountThrottleResponse(acctThrottle.retryAfterSeconds);
      }
      const idHash = hashToken(rawIdentifier).slice(0, 24);
      const [ipAccountCheck, accountCheck] = await Promise.all([
        checkRateLimit(`login:${ip}:${idHash}`, 15, 600),
        checkRateLimit(`login_acct:${idHash}`, 40, 600),
      ]);
      if (!ipAccountCheck.allowed || !accountCheck.allowed) {
        throw new RateLimitExceededError(
          "Too many login attempts for this account. Please wait a few minutes before trying again.",
          Math.max(ipAccountCheck.resetInSeconds, accountCheck.resetInSeconds),
        );
      }
    }

    if (parsed.acceptedTerms === false) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "TERMS_NOT_ACCEPTED",
            message: "You must accept the Terms & Conditions to sign in.",
          },
        },
        { status: 400 },
      );
    }

    if (parsed.method === "otp") {
      const channel: OtpChannel = parsed.email ? "EMAIL" : "SMS";
      const identifier = parsed.email || parsed.phone;

      if (!identifier) {
        return NextResponse.json(
          {
            success: false,
            error: { message: "Either mobile number or email address is required for OTP login" },
          },
          { status: 400 },
        );
      }

      // Verify OTP code
      const verifyResult = await otpService.verifyOtp({
        identifier,
        channel,
        purpose: "LOGIN",
        code: parsed.otpCode,
        ipAddress: ip,
        userAgent,
      });

      if (!verifyResult.verified) {
        return NextResponse.json(
          {
            success: false,
            error: {
              message: verifyResult.message,
              remainingAttempts: verifyResult.remainingAttempts,
            },
          },
          { status: 400 },
        );
      }

      // Find user account
      const user = await authRepository.findUserByIdentifier(identifier);
      if (!user) {
        return NextResponse.json(
          {
            success: false,
            error: { message: "No registered account found with this credential." },
          },
          { status: 404 },
        );
      }

      const userStatusUpper = String(user.status || "").toUpperCase();
      if (userStatusUpper === "SUSPENDED" || userStatusUpper === "INACTIVE") {
        return NextResponse.json(
          {
            success: false,
            error: { message: "Your account is currently suspended or inactive. Please contact support." },
          },
          { status: 403 },
        );
      }

      // Enforce unique-URL school authorization when logging in via /{schoolSlug}/login
      const accessCheck = await enforceUniqueUrlAccess({
        user,
        requestedSchoolSlug: parsed.schoolSlug,
        ip,
        userAgent,
      });
      if (!accessCheck.allowed) {
        return accessCheck.response;
      }

      const activeSchool = accessCheck.school ?? user.school ?? null;
      if (
        user.role !== "PLATFORM_SUPER_ADMIN" &&
        activeSchool &&
        (activeSchool.status === "SUSPENDED" || activeSchool.status === "INACTIVE")
      ) {
        return NextResponse.json(
          {
            success: false,
            error: {
              code: "SCHOOL_SUSPENDED",
              message:
                "This school workspace is currently suspended or inactive. Please contact ScholoNix support.",
            },
          },
          { status: 403 },
        );
      }

      // Mark the contact used for login OTP as verified when it matches the user's contact
      let resolvedOtpUser = user;
      if (
        channel === "EMAIL" &&
        user.email &&
        user.email.trim().toLowerCase() === identifier.trim().toLowerCase() &&
        !user.emailVerified
      ) {
        resolvedOtpUser =
          (await authRepository.updateUserEmailVerification(user.id, user.email)) ?? resolvedOtpUser;
      } else if (
        channel === "SMS" &&
        user.phone &&
        normalizePhone(user.phone) === normalizePhone(identifier) &&
        !user.phoneVerified
      ) {
        resolvedOtpUser =
          (await authRepository.updateUserPhoneVerification(user.id, user.phone, "SMS_OTP")) ??
          resolvedOtpUser;
      }

      if (isAccountVerificationPending(resolvedOtpUser)) {
        return buildVerificationPendingResponse({
          user: resolvedOtpUser,
          activeSchool,
          requestedSchoolSlug: parsed.schoolSlug,
          loginMethod: "OTP",
          acceptedTerms: parsed.acceptedTerms,
          termsVersion: parsed.termsVersion,
          ip,
          userAgent,
        });
      }

      if (String(resolvedOtpUser.status || "").toUpperCase() !== "ACTIVE") {
        return NextResponse.json(
          {
            success: false,
            error: { message: "Account is not active or verification is pending." },
          },
          { status: 403 },
        );
      }

      // Create session
      const { token, expiresAt } = await sessionService.createSession(resolvedOtpUser, {
        ipAddress: ip,
        userAgent,
      });

      let consentUpdatedUser = resolvedOtpUser;
      if (parsed.acceptedTerms === true) {
        const termsVersion = parsed.termsVersion || "2026-12";
        consentUpdatedUser =
          (await authRepository.recordTermsConsent({
            userId: resolvedOtpUser.id,
            version: termsVersion,
            ipAddress: ip,
          })) ?? resolvedOtpUser;
        await logAuditEvent({
          schoolId: activeSchool?.id || resolvedOtpUser.schoolId || "system",
          actorId: resolvedOtpUser.id,
          action: "TERMS_CONSENT_ACCEPTED",
          entityType: "User",
          entityId: resolvedOtpUser.id,
          details: { method: "OTP", termsVersion },
          ipAddress: ip,
          userAgent,
        });
      }

      const redirectTo = activeSchool?.slug
        ? buildPortalPath(activeSchool.slug, resolvePrimaryPortalForRole(resolvedOtpUser.role))
        : resolvedOtpUser.role === "PLATFORM_SUPER_ADMIN"
          ? getPlatformAdminPath()
          : "/dashboard";

      const response = NextResponse.json({
        success: true,
        message: "Login successful via OTP",
        data: {
          user: {
            id: resolvedOtpUser.id,
            name: resolvedOtpUser.name,
            phone: resolvedOtpUser.phone,
            email: resolvedOtpUser.email,
            emailVerified: Boolean(resolvedOtpUser.emailVerified),
            phoneVerified: Boolean(resolvedOtpUser.phoneVerified),
            role: resolvedOtpUser.role,
            termsAcceptedAt: consentUpdatedUser.termsAcceptedAt
              ? new Date(consentUpdatedUser.termsAcceptedAt).toISOString()
              : null,
            termsAcceptedVersion: consentUpdatedUser.termsAcceptedVersion ?? null,
          },
          school: activeSchool
            ? {
                id: activeSchool.id,
                name: activeSchool.name,
                slug: activeSchool.slug,
                uniqueId: activeSchool.uniqueId ?? null,
                code: activeSchool.code,
              }
            : null,
          redirectTo,
        },
      });

      sessionService.setSessionCookie(response, token, expiresAt);
      return response;
    }

    // Password authentication
    const cleanIdentifier = parsed.identifier.trim();
    const user = await authRepository.findUserByIdentifier(cleanIdentifier);

    if (!user) {
      // Run dummy compare to mitigate timing enumeration attacks
      await verifyPassword(parsed.password, await getDummyPasswordHash());
      void Promise.all([
        recordAccountAuthFailure(cleanIdentifier),
        recordSuspiciousIpEvent(ip, "AUTH_FAILURE"),
      ]).catch(() => {});
      return NextResponse.json(
        {
          success: false,
          error: { message: "Invalid credentials. Please verify your mobile/email and password." },
        },
        { status: 401 },
      );
    }

    const isValidPassword = await verifyPassword(parsed.password, user.passwordHash);
    if (!isValidPassword) {
      await Promise.all([
        recordAccountAuthFailure(cleanIdentifier),
        recordSuspiciousIpEvent(ip, "AUTH_FAILURE"),
      ]).catch(() => {});
      await logAuditEvent({
        action: "LOGIN_FAILED",
        entityType: "User",
        entityId: user.id,
        details: { identifier: cleanIdentifier, reason: "INVALID_PASSWORD" },
        ipAddress: ip,
        userAgent,
      });

      return NextResponse.json(
        {
          success: false,
          error: { message: "Invalid credentials. Please verify your mobile/email and password." },
        },
        { status: 401 },
      );
    }

    const userStatusUpper = String(user.status || "").toUpperCase();
    if (userStatusUpper === "SUSPENDED" || userStatusUpper === "INACTIVE") {
      return NextResponse.json(
        {
          success: false,
          error: { message: "Your account is currently suspended or inactive. Please contact support." },
        },
        { status: 403 },
      );
    }

    if (
      user.mustChangePassword &&
      user.passwordStatus === "TEMPORARY" &&
      user.tempPasswordExpiresAt &&
      new Date(user.tempPasswordExpiresAt).getTime() < Date.now()
    ) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "TEMP_PASSWORD_EXPIRED",
            message:
              "Your temporary password has expired. Please request a new activation link from your school.",
          },
        },
        { status: 401 },
      );
    }

    // Enforce unique-URL school authorization when logging in via /{schoolSlug}/login
    const accessCheck = await enforceUniqueUrlAccess({
      user,
      requestedSchoolSlug: parsed.schoolSlug,
      ip,
      userAgent,
    });
    if (!accessCheck.allowed) {
      return accessCheck.response;
    }

    const activeSchool = accessCheck.school ?? user.school ?? null;
    if (
      user.role !== "PLATFORM_SUPER_ADMIN" &&
      activeSchool &&
      (activeSchool.status === "SUSPENDED" || activeSchool.status === "INACTIVE")
    ) {
      await logAuditEvent({
        schoolId: activeSchool.id,
        actorId: user.id,
        action: "LOGIN_BLOCKED_SCHOOL_SUSPENDED",
        entityType: "School",
        entityId: activeSchool.id,
        details: { schoolStatus: activeSchool.status },
        ipAddress: ip,
        userAgent,
      });

      return NextResponse.json(
        {
          success: false,
          error: {
            code: "SCHOOL_SUSPENDED",
            message:
              "This school workspace is currently suspended or inactive. Please contact ScholoNix support.",
          },
        },
        { status: 403 },
      );
    }

    if (isAccountVerificationPending(user)) {
      return buildVerificationPendingResponse({
        user,
        activeSchool,
        requestedSchoolSlug: parsed.schoolSlug,
        loginMethod: "PASSWORD",
        acceptedTerms: parsed.acceptedTerms,
        termsVersion: parsed.termsVersion,
        ip,
        userAgent,
      });
    }

    if (userStatusUpper !== "ACTIVE") {
      return NextResponse.json(
        {
          success: false,
          error: { message: "Your account is currently suspended or inactive. Please contact support." },
        },
        { status: 403 },
      );
    }

    // Create persistent session
    const { token, expiresAt } = await sessionService.createSession(user, {
      ipAddress: ip,
      userAgent,
    });

    let consentUpdatedUser = user;
    if (parsed.acceptedTerms === true) {
      const termsVersion = parsed.termsVersion || "2026-12";
      consentUpdatedUser =
        (await authRepository.recordTermsConsent({
          userId: user.id,
          version: termsVersion,
          ipAddress: ip,
        })) ?? user;
      await logAuditEvent({
        schoolId: activeSchool?.id || user.schoolId || "system",
        actorId: user.id,
        action: "TERMS_CONSENT_ACCEPTED",
        entityType: "User",
        entityId: user.id,
        details: { method: "PASSWORD", termsVersion },
        ipAddress: ip,
        userAgent,
      });
    }

    if (hasConfiguredDatabaseUrl()) {
      await db.user
        .update({
          where: { id: user.id },
          data: { lastLoginAt: new Date() },
        })
        .catch(() => {});
    }

    void clearAccountAuthFailures(cleanIdentifier).catch(() => {});
    await logAuditEvent({
      action: "LOGIN_SUCCESS",
      entityType: "User",
      entityId: user.id,
      details: { identifier: cleanIdentifier, method: "PASSWORD" },
      ipAddress: ip,
      userAgent,
    });

    const redirectTo = activeSchool?.slug
      ? buildPortalPath(activeSchool.slug, resolvePrimaryPortalForRole(user.role))
      : user.role === "PLATFORM_SUPER_ADMIN"
        ? getPlatformAdminPath()
        : "/dashboard";

    const response = NextResponse.json({
      success: true,
      message: "Login successful",
      data: {
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          phone: user.phone,
          emailVerified: Boolean(user.emailVerified),
          phoneVerified: Boolean(user.phoneVerified),
          loginId: user.loginId ?? null,
          role: user.role,
          mustChangePassword: Boolean(user.mustChangePassword),
          termsAcceptedAt: consentUpdatedUser.termsAcceptedAt
            ? new Date(consentUpdatedUser.termsAcceptedAt).toISOString()
            : null,
          termsAcceptedVersion: consentUpdatedUser.termsAcceptedVersion ?? null,
        },
        school: activeSchool
          ? {
              id: activeSchool.id,
              name: activeSchool.name,
              slug: activeSchool.slug,
              uniqueId: activeSchool.uniqueId ?? null,
              code: activeSchool.code,
            }
          : null,
        redirectTo,
      },
    });

    sessionService.setSessionCookie(response, token, expiresAt);
    return response;
  } catch (error) {
    return toErrorResponse(error);
  }
}
