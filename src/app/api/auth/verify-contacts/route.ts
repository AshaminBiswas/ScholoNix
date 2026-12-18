import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { RateLimitExceededError, toErrorResponse } from "@/lib/errors";
import { buildPortalPath, resolvePrimaryPortalForRole } from "@/modules/school/portals";
import { authRepository, type SchoolRecord, type UserRecord } from "@/server/auth/auth-repository";
import { contactVerificationService } from "@/server/auth/contact-verification-service";
import { sessionService } from "@/server/auth/session-service";
import {
  clearVerificationChallengeCookie,
  resolveVerificationChallengeFromRequest,
  type VerificationChallengePayload,
} from "@/server/auth/verification-challenge";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import { checkRateLimit } from "@/server/integrations/redis";
import { getPlatformAdminPath } from "@/server/platform/admin-route-config";
import { logAuditEvent } from "@/server/security/audit-logger";

export const dynamic = "force-dynamic";

const postSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("SEND_OTP"),
    channel: z.enum(["EMAIL", "SMS"]),
    targetValue: z.string().trim().max(255).optional().nullable(),
  }),
  z.object({
    action: z.literal("VERIFY_OTP"),
    channel: z.enum(["EMAIL", "SMS"]),
    code: z
      .string()
      .trim()
      .regex(/^\d{6}$/, "Please enter the 6-digit verification code."),
    targetValue: z.string().trim().max(255).optional().nullable(),
  }),
]);

type VerificationActor =
  | {
      mode: "SESSION";
      user: UserRecord;
      school: SchoolRecord | null;
    }
  | {
      mode: "CHALLENGE";
      user: UserRecord;
      school: SchoolRecord | null;
      payload: VerificationChallengePayload;
    };

async function resolveVerificationActor(req: NextRequest): Promise<VerificationActor | null> {
  const session = await sessionService.getSessionFromRequest(req);
  if (session) {
    return {
      mode: "SESSION",
      user: session.user,
      school: session.school,
    };
  }

  const challenge = await resolveVerificationChallengeFromRequest(req);
  if (challenge) {
    return {
      mode: "CHALLENGE",
      user: challenge.user,
      school: challenge.school,
      payload: challenge.payload,
    };
  }

  return null;
}

async function resolveSchoolForUser(
  user: UserRecord,
  knownSchool: SchoolRecord | null,
): Promise<SchoolRecord | null> {
  if (knownSchool) return knownSchool;
  if (user.school) return user.school;
  if (!user.schoolId) return null;
  return authRepository.findSchoolById(user.schoolId).catch(() => null);
}

function resolvePostVerifyRedirect(user: UserRecord, school: SchoolRecord | null): string {
  if (school?.slug) {
    return buildPortalPath(school.slug, resolvePrimaryPortalForRole(user.role));
  }
  if (user.role === "PLATFORM_SUPER_ADMIN") {
    return getPlatformAdminPath();
  }
  return "/dashboard";
}

function buildSchoolSummary(school: SchoolRecord | null) {
  if (!school) return null;
  return {
    id: school.id,
    name: school.name,
    slug: school.slug,
  };
}

export async function GET(req: NextRequest) {
  try {
    const actor = await resolveVerificationActor(req);
    if (!actor) {
      return NextResponse.json(
        { error: { code: "UNAUTHORIZED", message: "Authentication required." } },
        { status: 401 },
      );
    }

    const [state, school] = await Promise.all([
      contactVerificationService.resolveStateForUser(actor.user),
      resolveSchoolForUser(actor.user, actor.school),
    ]);

    return NextResponse.json({
      success: true,
      data: {
        ...state,
        school: buildSchoolSummary(school),
        hasFullSession: actor.mode === "SESSION",
        completed: !state.requiresVerification,
        redirectTo: resolvePostVerifyRedirect(actor.user, school),
      },
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const actor = await resolveVerificationActor(req);
    if (!actor) {
      return NextResponse.json(
        { error: { code: "UNAUTHORIZED", message: "Authentication required." } },
        { status: 401 },
      );
    }

    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip") ||
      "unknown";
    const userAgent = req.headers.get("user-agent") || undefined;

    const body = await req.json();
    const parsed = postSchema.parse(body);

    if (parsed.action === "SEND_OTP") {
      const rl = await checkRateLimit(`verify_contacts_send:${actor.user.id}`, 12, 300);
      if (!rl.allowed) {
        throw new RateLimitExceededError(
          `Too many verification code requests. Please wait ${rl.resetInSeconds}s and try again.`,
        );
      }

      const data = await contactVerificationService.sendVerificationOtp({
        user: actor.user,
        channel: parsed.channel,
        targetValue: parsed.targetValue,
        ipAddress: ip,
        userAgent,
      });
      return NextResponse.json({ success: true, data });
    }

    const rl = await checkRateLimit(`verify_contacts_check:${actor.user.id}`, 20, 300);
    if (!rl.allowed) {
      throw new RateLimitExceededError(
        "Too many verification attempts. Please wait a few minutes before trying again.",
      );
    }

    const verified = await contactVerificationService.verifyContactOtp({
      user: actor.user,
      channel: parsed.channel,
      code: parsed.code,
      targetValue: parsed.targetValue,
      ipAddress: ip,
      userAgent,
    });

    const freshUser = (await authRepository.findUserById(actor.user.id)) ?? actor.user;
    const school = await resolveSchoolForUser(freshUser, actor.school);
    const completed = !verified.state.requiresVerification;
    const redirectTo = resolvePostVerifyRedirect(freshUser, school);

    if (completed && actor.mode === "CHALLENGE") {
      if (actor.payload.acceptedTerms === true) {
        const termsVersion = actor.payload.termsVersion || "2026-12";
        await authRepository
          .recordTermsConsent({
            userId: freshUser.id,
            version: termsVersion,
            ipAddress: ip,
          })
          .catch(() => null);
        await logAuditEvent({
          schoolId: school?.id || freshUser.schoolId || "system",
          actorId: freshUser.id,
          action: "TERMS_CONSENT_ACCEPTED",
          entityType: "User",
          entityId: freshUser.id,
          details: { method: actor.payload.loginMethod, termsVersion },
          ipAddress: ip,
          userAgent,
        });
      }

      if (hasConfiguredDatabaseUrl()) {
        await db.user
          .update({
            where: { id: freshUser.id },
            data: { lastLoginAt: new Date() },
          })
          .catch(() => {});
      }

      const { token, expiresAt } = await sessionService.createSession(freshUser, {
        ipAddress: ip,
        userAgent,
      });

      await logAuditEvent({
        schoolId: school?.id || freshUser.schoolId || "system",
        actorId: freshUser.id,
        action: "LOGIN_SUCCESS",
        entityType: "User",
        entityId: freshUser.id,
        details: {
          method:
            actor.payload.loginMethod === "OTP" ? "OTP_VERIFIED" : "PASSWORD_VERIFIED",
        },
        ipAddress: ip,
        userAgent,
      });

      const response = NextResponse.json({
        success: true,
        data: {
          ...verified.state,
          school: buildSchoolSummary(school),
          hasFullSession: true,
          completed: true,
          redirectTo,
        },
      });
      sessionService.setSessionCookie(response, token, expiresAt);
      clearVerificationChallengeCookie(response);
      return response;
    }

    return NextResponse.json({
      success: true,
      data: {
        ...verified.state,
        school: buildSchoolSummary(school),
        hasFullSession: actor.mode === "SESSION",
        completed,
        redirectTo,
      },
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE() {
  const response = NextResponse.json({ success: true });
  clearVerificationChallengeCookie(response);
  return response;
}
