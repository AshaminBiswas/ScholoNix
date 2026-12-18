import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit } from "@/server/integrations/redis";
import { toErrorResponse, RateLimitExceededError } from "@/lib/errors";
import { getPlatformAdminPath } from "@/server/platform/admin-route-config";
import { authRepository } from "@/server/auth/auth-repository";
import { getDummyPasswordHash, verifyPassword } from "@/server/security/crypto";
import { sessionService } from "@/server/auth/session-service";
import { otpService, OtpChannel } from "@/server/auth/otp-service";
import { logAuditEvent } from "@/server/security/audit-logger";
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

// Process-ephemeral bcrypt hash helper used to keep missing-user timing consistent
// without storing any hardcoded hash literal in source control.

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1";
    const userAgent = req.headers.get("user-agent") || undefined;

    // Rate limit: max 15 login attempts per IP per 10 minutes
    const rateCheck = await checkRateLimit(`login:${ip}`, 15, 600);
    if (!rateCheck.allowed) {
      throw new RateLimitExceededError(
        "Too many login attempts. Please wait a few minutes before trying again.",
      );
    }

    const body = await req.json();
    const parsed = loginSchema.parse(body);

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

      // Check account status
      if (user.status !== "ACTIVE") {
        return NextResponse.json(
          {
            success: false,
            error: { message: "Account is not active or verification is pending." },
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

      // Create session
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
          details: { method: "OTP", termsVersion },
          ipAddress: ip,
          userAgent,
        });
      }

      const redirectTo = activeSchool?.slug
        ? buildPortalPath(activeSchool.slug, resolvePrimaryPortalForRole(user.role))
        : user.role === "PLATFORM_SUPER_ADMIN"
          ? getPlatformAdminPath()
          : "/dashboard";

      const response = NextResponse.json({
        success: true,
        message: "Login successful via OTP",
        data: {
          user: {
            id: user.id,
            name: user.name,
            phone: user.phone,
            email: user.email,
            emailVerified: Boolean(user.emailVerified),
            phoneVerified: Boolean(user.phoneVerified),
            role: user.role,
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

    // Check account status and verification
    // School-provisioned accounts with an assigned loginId and ACTIVE status can sign in directly
    // (they are prompted to update their temporary password on first login).
    const isSchoolProvisionedActive = user.status === "ACTIVE" && Boolean(user.loginId);
    if (
      user.status === "PENDING_VERIFICATION" ||
      (!isSchoolProvisionedActive && !user.emailVerified && !user.phoneVerified)
    ) {
      return NextResponse.json(
        {
          success: false,
          error: {
            message:
              "Account verification is pending. Both email and mobile verification must be completed.",
          },
        },
        { status: 403 },
      );
    }

    if (user.status !== "ACTIVE") {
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
