import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authRepository } from "@/server/auth/auth-repository";
import { MOBILE_SESSION_TTL_SECONDS, sessionService } from "@/server/auth/session-service";
import { otpService } from "@/server/auth/otp-service";
import { entitlementService } from "@/server/authorization/entitlement-service";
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
import { resolveAuthorizedCampusRoles } from "@/server/auth/mobile-roles";
import {
  getDummyPasswordHash,
  hashToken,
  normalizePhone,
  verifyPassword,
} from "@/server/security/crypto";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import {
  isStudentPortalRestricted,
  MINOR_PORTAL_RESTRICTION_MESSAGE,
} from "@/modules/students/minor-policy";
import { RateLimitExceededError, toErrorResponse } from "@/lib/errors";

export const dynamic = "force-dynamic";

const mobileLoginSchema = z
  .object({
    identifier: z.string().trim().min(3, "Email, mobile number, or Login ID is required"),
    password: z.string().min(6, "Password is required").optional(),
    verificationToken: z.string().min(16).optional(),
    channel: z.enum(["EMAIL", "SMS"]).optional(),
    schoolSlug: z.string().trim().min(2).max(100).optional(),
    appSurface: z.enum(["campus", "driver"]).default("campus"),
    acceptedTerms: z.boolean().optional(),
    termsVersion: z.string().trim().min(1).max(40).optional(),
  })
  .refine((data) => Boolean(data.password || data.verificationToken), {
    message: "Either password or verificationToken is required",
  });

export async function POST(req: NextRequest) {
  const perfT0 = performance.now();
  try {
    const ip = getTrustedClientIp(req);

    const ipBlock = await isIpBlocked(ip);
    if (ipBlock.blocked) {
      return buildIpBlockedResponse(ipBlock.retryAfterSeconds);
    }

    // Shared-IP burst shield: accommodates morning school-WiFi / bus-stop login rushes on NAT IPs.
    const ipBurst = await checkRateLimit(`mobile_login_ip_burst:${ip}`, 500, 300);
    if (!ipBurst.allowed) {
      void recordSuspiciousIpEvent(ip, "RATE_LIMIT_ABUSE");
      throw new RateLimitExceededError(
        "Too many mobile login attempts from this network. Please try again later.",
        ipBurst.resetInSeconds,
      );
    }

    const body = await req.json();
    const parsed = mobileLoginSchema.parse(body);

    const acctThrottle = await checkAccountThrottle(parsed.identifier);
    if (!acctThrottle.allowed) {
      return buildAccountThrottleResponse(acctThrottle.retryAfterSeconds);
    }

    const idHash = hashToken(parsed.identifier.trim().toLowerCase()).slice(0, 24);
    const [ipAccountRl, accountRl] = await Promise.all([
      checkRateLimit(`mobile_login:${ip}:${idHash}`, 15, 300),
      checkRateLimit(`mobile_login_acct:${idHash}`, 40, 300),
    ]);
    const perfRlMs = Math.round(performance.now() - perfT0);
    if (!ipAccountRl.allowed || !accountRl.allowed) {
      throw new RateLimitExceededError(
        "Too many mobile login attempts for this account. Please try again later.",
        Math.max(ipAccountRl.resetInSeconds, accountRl.resetInSeconds),
      );
    }

    if (parsed.acceptedTerms === false) {
      return NextResponse.json(
        {
          error: {
            code: "TERMS_NOT_ACCEPTED",
            message: "You must accept the Terms & Conditions to sign in.",
          },
        },
        { status: 400 },
      );
    }

    const perfUserT0 = performance.now();
    const user = await authRepository.findUserByIdentifier(parsed.identifier);
    const perfUserMs = Math.round(performance.now() - perfUserT0);
    if (!user) {
      if (parsed.password) {
        await verifyPassword(parsed.password, await getDummyPasswordHash());
      }
      void Promise.all([
        recordAccountAuthFailure(parsed.identifier),
        recordSuspiciousIpEvent(ip, "AUTH_FAILURE"),
      ]).catch(() => {});
      return NextResponse.json(
        { error: { code: "INVALID_CREDENTIALS", message: "Invalid credentials." } },
        { status: 401 },
      );
    }

    if (parsed.verificationToken) {
      const otpChannel =
        parsed.channel || (parsed.identifier.includes("@") ? "EMAIL" : "SMS");
      const tokenCheck = await otpService.validateVerificationToken(
        parsed.verificationToken,
        otpChannel,
        "LOGIN",
      );
      if (!tokenCheck.valid || !tokenCheck.identifier) {
        return NextResponse.json(
          { error: { code: "INVALID_OTP", message: "OTP verification expired or invalid." } },
          { status: 401 },
        );
      }

      const normalizeOtpId = (val: string) =>
        otpChannel === "SMS" ? normalizePhone(val) : val.trim().toLowerCase();
      const verifiedIdentifier = normalizeOtpId(tokenCheck.identifier);
      const userCandidates = [
        otpChannel === "SMS" ? user.phone : user.email,
        parsed.identifier.includes("@") || otpChannel === "EMAIL" || /^[+\d\s().-]+$/.test(parsed.identifier)
          ? parsed.identifier
          : null,
      ]
        .filter((v): v is string => Boolean(v && v.trim()))
        .map(normalizeOtpId);

      const matchesRequested =
        otpChannel === "EMAIL"
          ? Boolean(user.email && normalizeOtpId(user.email) === verifiedIdentifier) &&
            (!parsed.identifier.includes("@") || normalizeOtpId(parsed.identifier) === verifiedIdentifier)
          : Boolean(user.phone && normalizeOtpId(user.phone) === verifiedIdentifier) &&
            (!/^[+\d\s().-]+$/.test(parsed.identifier.trim()) ||
              normalizeOtpId(parsed.identifier) === verifiedIdentifier);

      if (!matchesRequested || !userCandidates.includes(verifiedIdentifier)) {
        return NextResponse.json(
          {
            error: {
              code: "OTP_IDENTITY_MISMATCH",
              message: "Verification token does not match the requested user account.",
            },
          },
          { status: 401 },
        );
      }

      const consumed = await otpService.consumeVerificationToken(parsed.verificationToken);
      if (!consumed) {
        return NextResponse.json(
          { error: { code: "INVALID_OTP", message: "OTP verification expired or already used." } },
          { status: 401 },
        );
      }
    } else {
      const valid = await verifyPassword(parsed.password || "", user.passwordHash);
      if (!valid) {
        void Promise.all([
          recordAccountAuthFailure(parsed.identifier),
          recordSuspiciousIpEvent(ip, "AUTH_FAILURE"),
        ]).catch(() => {});
        return NextResponse.json(
          { error: { code: "INVALID_CREDENTIALS", message: "Invalid credentials." } },
          { status: 401 },
        );
      }
    }

    if (user.status === "SUSPENDED" || user.status === "INACTIVE") {
      return NextResponse.json(
        { error: { code: "ACCOUNT_SUSPENDED", message: "User account is suspended." } },
        { status: 403 },
      );
    }

    if (
      !parsed.verificationToken &&
      user.mustChangePassword &&
      user.passwordStatus === "TEMPORARY" &&
      user.tempPasswordExpiresAt &&
      new Date(user.tempPasswordExpiresAt).getTime() < Date.now()
    ) {
      return NextResponse.json(
        {
          error: {
            code: "TEMP_PASSWORD_EXPIRED",
            message: "Your temporary password has expired. Please request a new activation link from your school.",
          },
        },
        { status: 401 },
      );
    }

    const school = user.school ?? (await authRepository.findSchoolById(user.schoolId));
    if (!school) {
      return NextResponse.json(
        { error: { code: "TENANT_NOT_FOUND", message: "School tenant not found." } },
        { status: 404 },
      );
    }

    const requestedCode = parsed.schoolSlug?.trim().toLowerCase();
    const slugMatch = school.slug.toLowerCase() === requestedCode;
    const uniqueIdMatch = (school.uniqueId || "").trim().toLowerCase() === requestedCode;
    if (requestedCode && !slugMatch && !uniqueIdMatch) {
      return NextResponse.json(
        {
          error: {
            code: "TENANT_MISMATCH",
            message: "Account does not belong to the requested school workspace.",
          },
        },
        { status: 403 },
      );
    }

    if (
      parsed.appSurface === "driver" &&
      user.role !== "DRIVER" &&
      user.role !== "STAFF" &&
      user.role !== "TEACHER" &&
      user.role !== "PRINCIPAL" &&
      user.role !== "SCHOOL_ADMIN" &&
      user.role !== "PLATFORM_SUPER_ADMIN"
    ) {
      return NextResponse.json(
        {
          error: {
            code: "PORTAL_ACCESS_DENIED",
            message:
              "Only authorized teachers, drivers, and school transport staff can sign into the Teacher & Driver App.",
          },
        },
        { status: 403 },
      );
    }

    const campusRoles =
      parsed.appSurface === "campus"
        ? (
            await resolveAuthorizedCampusRoles({
              userId: user.id,
              schoolId: school.id,
              primaryRole: user.role,
            })
          ).filter((role) => role === "STUDENT" || role === "PARENT")
        : [];

    if (parsed.appSurface === "campus" && campusRoles.length === 0) {
      return NextResponse.json(
        {
          error: {
            code: "PORTAL_ACCESS_DENIED",
            message:
              "The Student & Parent App is reserved for students and parents. Teachers and drivers should sign into the ScholoNix Teacher & Driver App.",
          },
        },
        { status: 403 },
      );
    }

    if (
      user.role === "STUDENT" &&
      process.env.NODE_ENV !== "test" &&
      hasConfiguredDatabaseUrl()
    ) {
      const cleanPhone = user.phone?.trim() || "";
      const cleanEmail = user.email?.trim().toLowerCase() || "";
      const linkedStudent = await db
        .$transaction(async (tx) => {
          await tx.$queryRaw`SELECT set_config('app.current_school_id', ${school.id}, true)`;
          return tx.student.findFirst({
            where: {
              schoolId: school.id,
              OR: [
                { userId: user.id },
                ...(cleanPhone ? [{ phone: cleanPhone }] : []),
                ...(cleanEmail ? [{ email: cleanEmail }] : []),
              ],
            },
            select: { dateOfBirth: true, currentGrade: true },
          });
        })
        .catch(() => null);

      if (
        linkedStudent &&
        isStudentPortalRestricted({
          dateOfBirth: linkedStudent.dateOfBirth,
          grade: linkedStudent.currentGrade,
        })
      ) {
        return NextResponse.json(
          {
            error: {
              code: "MINOR_PORTAL_RESTRICTED",
              message: MINOR_PORTAL_RESTRICTION_MESSAGE,
            },
          },
          { status: 403 },
        );
      }
    }

    const perfSessionT0 = performance.now();
    const lifecycle = entitlementService.getSubscriptionLifecycle(school);
    const [session, entitlements, authorizedRoles] = await Promise.all([
      sessionService.createSession(
        { ...user, school },
        {
          ipAddress: ip,
          userAgent: req.headers.get("user-agent") || "mobile-app",
          ttlSeconds: MOBILE_SESSION_TTL_SECONDS,
        },
      ),
      entitlementService.getEffectiveEntitlementsForSchool(school),
      Promise.resolve(parsed.appSurface === "campus" ? campusRoles : [user.role]),
    ]);
    const perfSessionMs = Math.round(performance.now() - perfSessionT0);

    let consentUpdatedUser = user;
    const nowLogin = new Date();
    const postAuthBlockingOps: Array<Promise<unknown>> = [];

    if (parsed.acceptedTerms === true) {
      const termsVersion = parsed.termsVersion || "2026-12";
      postAuthBlockingOps.push(
        authRepository
          .recordTermsConsent({
            userId: user.id,
            version: termsVersion,
            ipAddress: ip,
            lastLoginAt: nowLogin,
          })
          .then((res) => {
            if (res) consentUpdatedUser = res;
          }),
      );
      void logAuditEvent({
        schoolId: school.id,
        actorId: user.id,
        action: "TERMS_CONSENT_ACCEPTED",
        entityType: "User",
        entityId: user.id,
        ipAddress: ip,
        details: { appSurface: parsed.appSurface, termsVersion },
      }).catch(() => {});
    } else if (hasConfiguredDatabaseUrl() && process.env.NODE_ENV !== "test") {
      void db.user
        .update({
          where: { id: user.id },
          data: { lastLoginAt: nowLogin },
        })
        .catch(() => {});
    }

    void clearAccountAuthFailures(parsed.identifier).catch(() => {});
    void logAuditEvent({
      schoolId: school.id,
      actorId: user.id,
      action: "MOBILE_LOGIN_SUCCEEDED",
      entityType: "Session",
      entityId: user.id,
      ipAddress: ip,
      details: { appSurface: parsed.appSurface, role: user.role },
    }).catch(() => {});

    const perfPostT0 = performance.now();
    if (postAuthBlockingOps.length > 0) {
      await Promise.all(postAuthBlockingOps);
    }
    const perfPostMs = Math.round(performance.now() - perfPostT0);
    const perfTotalMs = Math.round(performance.now() - perfT0);
    if (perfTotalMs > 300 || process.env.SCHOLONIX_PERF_LOG === "1") {
      console.info(
        `[PERF] POST /api/mobile/auth: total=${perfTotalMs}ms rl=${perfRlMs}ms user=${perfUserMs}ms sessionRoles=${perfSessionMs}ms postOps=${perfPostMs}ms`,
      );
    }

    return NextResponse.json({
      success: true,
      token: session.token,
      expiresAt: session.expiresAt.toISOString(),
      user: {
        id: user.id,
        loginId: user.loginId ?? null,
        name: user.name,
        email: user.email,
        phone: user.phone,
        emailVerified: Boolean(user.emailVerified),
        phoneVerified: Boolean(user.phoneVerified),
        role: user.role,
        authorizedRoles,
        schoolId: school.id,
        mustChangePassword: Boolean(user.mustChangePassword),
        passwordStatus: user.passwordStatus || "UPDATED",
        termsAcceptedAt: consentUpdatedUser.termsAcceptedAt
          ? new Date(consentUpdatedUser.termsAcceptedAt).toISOString()
          : null,
        termsAcceptedVersion: consentUpdatedUser.termsAcceptedVersion ?? null,
      },
      school: {
        id: school.id,
        name: school.name,
        slug: school.slug,
        country: school.country,
        logoUrl: school.logoUrl ?? null,
      },
      entitlements,
      lifecycle,
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const authHeader = req.headers.get("authorization");
    const token =
      authHeader && authHeader.toLowerCase().startsWith("bearer ")
        ? authHeader.slice(7).trim()
        : null;
    if (token) {
      await sessionService.revokeSession(token);
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    return toErrorResponse(error);
  }
}
