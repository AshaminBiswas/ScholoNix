import "server-only";
import type { NextRequest, NextResponse } from "next/server";
import { authRepository, type SchoolRecord, type UserRecord } from "@/server/auth/auth-repository";
import { signTokenPayload, verifyTokenSignature } from "@/server/security/crypto";

const VERIFY_CHALLENGE_TTL_MS = 15 * 60 * 1000; // 15 minutes

export interface VerificationChallengePayload {
  purpose: "CONTACT_VERIFICATION";
  userId: string;
  schoolId: string | null;
  schoolSlug: string | null;
  loginMethod: "PASSWORD" | "OTP";
  acceptedTerms?: boolean;
  termsVersion?: string;
  exp: number;
}

export function getVerifyChallengeCookieName(): string {
  if (process.env.NODE_ENV === "production") {
    return "__Host-scholonix_verify";
  }
  return "scholonix_verify";
}

/**
 * Creates an HMAC-signed, short-lived verification challenge token scoped strictly
 * to completing email and mobile verification prior to issuing a full session.
 */
export function createVerificationChallengeToken(params: {
  userId: string;
  schoolId?: string | null;
  schoolSlug?: string | null;
  loginMethod: "PASSWORD" | "OTP";
  acceptedTerms?: boolean;
  termsVersion?: string;
}): { token: string; expiresAt: Date } {
  const expiresAt = new Date(Date.now() + VERIFY_CHALLENGE_TTL_MS);
  const payload: VerificationChallengePayload = {
    purpose: "CONTACT_VERIFICATION",
    userId: params.userId,
    schoolId: params.schoolId ?? null,
    schoolSlug: params.schoolSlug ?? null,
    loginMethod: params.loginMethod,
    acceptedTerms: params.acceptedTerms,
    termsVersion: params.termsVersion,
    exp: expiresAt.getTime(),
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const signature = signTokenPayload(encoded);
  return {
    token: `${encoded}.${signature}`,
    expiresAt,
  };
}

/**
 * Verifies an HMAC-signed verification challenge token and ensures it has not expired.
 */
export function verifyVerificationChallengeToken(
  rawToken: string | undefined | null,
): VerificationChallengePayload | null {
  if (!rawToken || typeof rawToken !== "string") return null;
  const parts = rawToken.split(".");
  if (parts.length !== 2) return null;
  const [encoded, signature] = parts;
  if (!encoded || !signature) return null;

  if (!verifyTokenSignature(encoded, signature)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8"),
    ) as Partial<VerificationChallengePayload>;
    if (
      parsed.purpose !== "CONTACT_VERIFICATION" ||
      typeof parsed.userId !== "string" ||
      !parsed.userId ||
      typeof parsed.exp !== "number" ||
      parsed.exp <= Date.now()
    ) {
      return null;
    }
    return {
      purpose: "CONTACT_VERIFICATION",
      userId: parsed.userId,
      schoolId: typeof parsed.schoolId === "string" ? parsed.schoolId : null,
      schoolSlug: typeof parsed.schoolSlug === "string" ? parsed.schoolSlug : null,
      loginMethod: parsed.loginMethod === "OTP" ? "OTP" : "PASSWORD",
      acceptedTerms: Boolean(parsed.acceptedTerms),
      termsVersion: typeof parsed.termsVersion === "string" ? parsed.termsVersion : undefined,
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

export function setVerificationChallengeCookie(
  response: NextResponse,
  token: string,
  expiresAt: Date,
): void {
  const cookieName = getVerifyChallengeCookieName();
  response.cookies.set(cookieName, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
    maxAge: Math.floor(VERIFY_CHALLENGE_TTL_MS / 1000),
  });
}

export function clearVerificationChallengeCookie(response: NextResponse): void {
  const cookieName = getVerifyChallengeCookieName();
  response.cookies.set(cookieName, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
    expires: new Date(0),
  });
}

/**
 * Resolves the user and school context from a verification challenge cookie on an incoming request.
 */
export async function resolveVerificationChallengeFromRequest(req: NextRequest): Promise<{
  payload: VerificationChallengePayload;
  user: UserRecord;
  school: SchoolRecord | null;
} | null> {
  const raw = req.cookies.get(getVerifyChallengeCookieName())?.value;
  const payload = verifyVerificationChallengeToken(raw);
  if (!payload) return null;

  const user = await authRepository.findUserById(payload.userId);
  if (!user) return null;

  const statusUpper = String(user.status || "").toUpperCase();
  if (statusUpper === "SUSPENDED" || statusUpper === "INACTIVE") {
    return null;
  }

  const school =
    user.school ??
    (payload.schoolId
      ? await authRepository.findSchoolById(payload.schoolId).catch(() => null)
      : user.schoolId
        ? await authRepository.findSchoolById(user.schoolId).catch(() => null)
        : null);

  if (
    user.role !== "PLATFORM_SUPER_ADMIN" &&
    school &&
    (school.status === "SUSPENDED" || school.status === "INACTIVE")
  ) {
    return null;
  }

  return { payload, user, school };
}
