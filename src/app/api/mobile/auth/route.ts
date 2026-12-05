import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authRepository } from "@/server/auth/auth-repository";
import { sessionService } from "@/server/auth/session-service";
import { entitlementService } from "@/server/authorization/entitlement-service";
import { checkRateLimit } from "@/server/integrations/redis";
import { logAuditEvent } from "@/server/security/audit-logger";
import { getDummyPasswordHash, verifyPassword } from "@/server/security/crypto";
import { RateLimitExceededError, toErrorResponse } from "@/lib/errors";

export const dynamic = "force-dynamic";

const mobileLoginSchema = z.object({
  identifier: z.string().trim().min(3, "Email, mobile number, or Login ID is required"),
  password: z.string().min(6, "Password is required"),
  schoolSlug: z.string().trim().min(2).max(100).optional(),
  appSurface: z.enum(["campus", "driver"]).default("campus"),
});

export async function POST(req: NextRequest) {
  try {
    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip") ||
      "unknown";

    const rl = await checkRateLimit(`mobile_login:${ip}`, 30, 300);
    if (!rl.allowed) {
      throw new RateLimitExceededError(
        "Too many mobile login attempts. Please try again later.",
      );
    }

    const body = await req.json();
    const parsed = mobileLoginSchema.parse(body);

    const user = await authRepository.findUserByIdentifier(parsed.identifier);
    if (!user) {
      await verifyPassword(parsed.password, await getDummyPasswordHash());
      return NextResponse.json(
        { error: { code: "INVALID_CREDENTIALS", message: "Invalid credentials." } },
        { status: 401 },
      );
    }

    const valid = await verifyPassword(parsed.password, user.passwordHash);
    if (!valid) {
      return NextResponse.json(
        { error: { code: "INVALID_CREDENTIALS", message: "Invalid credentials." } },
        { status: 401 },
      );
    }

    if (user.status === "SUSPENDED" || user.status === "INACTIVE") {
      return NextResponse.json(
        { error: { code: "ACCOUNT_SUSPENDED", message: "User account is suspended." } },
        { status: 403 },
      );
    }

    const school = user.school ?? (await authRepository.findSchoolById(user.schoolId));
    if (!school) {
      return NextResponse.json(
        { error: { code: "TENANT_NOT_FOUND", message: "School tenant not found." } },
        { status: 404 },
      );
    }

    if (
      parsed.schoolSlug &&
      school.slug.toLowerCase() !== parsed.schoolSlug.trim().toLowerCase()
    ) {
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
      user.role !== "SCHOOL_ADMIN"
    ) {
      return NextResponse.json(
        {
          error: {
            code: "PORTAL_ACCESS_DENIED",
            message: "Only authorized drivers and transport staff can sign into the Driver App.",
          },
        },
        { status: 403 },
      );
    }

    const session = await sessionService.createSession(
      { ...user, school },
      { ipAddress: ip, userAgent: req.headers.get("user-agent") || "mobile-app" },
    );

    const entitlements = await entitlementService.getEffectiveEntitlementsForSchool(school);
    const lifecycle = entitlementService.getSubscriptionLifecycle(school);

    await logAuditEvent({
      schoolId: school.id,
      actorId: user.id,
      action: "MOBILE_LOGIN_SUCCEEDED",
      entityType: "Session",
      entityId: user.id,
      ipAddress: ip,
      details: { appSurface: parsed.appSurface, role: user.role },
    });

    return NextResponse.json({
      success: true,
      token: session.token,
      expiresAt: session.expiresAt.toISOString(),
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        schoolId: school.id,
      },
      school: {
        id: school.id,
        name: school.name,
        slug: school.slug,
        country: school.country,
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
