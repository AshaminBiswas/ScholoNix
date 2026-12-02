import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { toErrorResponse, AuthenticationError, ValidationError } from "@/lib/errors";
import { sessionService } from "@/server/auth/session-service";
import { authRepository } from "@/server/auth/auth-repository";
import { hashPassword, verifyPassword } from "@/server/security/crypto";
import { logAuditEvent } from "@/server/security/audit-logger";
import { checkRateLimit } from "@/server/integrations/redis";

export const dynamic = "force-dynamic";

const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Current password is required."),
    newPassword: z
      .string()
      .min(8, "New password must be at least 8 characters.")
      .regex(/[A-Z]/, "Must contain at least one uppercase letter.")
      .regex(/[a-z]/, "Must contain at least one lowercase letter.")
      .regex(/[0-9]/, "Must contain at least one number."),
    confirmPassword: z.string(),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: "New password and confirmation do not match.",
    path: ["confirmPassword"],
  });

export async function POST(req: NextRequest) {
  try {
    const session = await sessionService.getSessionFromRequest(req);
    if (!session || !session.user) {
      throw new AuthenticationError("Unauthorized: Active session required.");
    }

    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1";
    const rate = await checkRateLimit(`change-pw:${session.user.id}:${ip}`, 8, 300);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: { code: "RATE_LIMIT_EXCEEDED", message: "Too many password change attempts." } },
        { status: 429 },
      );
    }

    const body = await req.json();
    const parsed = changePasswordSchema.parse(body);

    const userRecord = await authRepository.findUserById(session.user.id);
    if (!userRecord || userRecord.status === "SUSPENDED" || userRecord.status === "INACTIVE") {
      throw new AuthenticationError("Account is unavailable or suspended.");
    }

    const validCurrent = await verifyPassword(parsed.currentPassword, userRecord.passwordHash);
    if (!validCurrent) {
      throw new ValidationError("Current password is incorrect.");
    }

    if (parsed.currentPassword === parsed.newPassword) {
      throw new ValidationError("New password must differ from current password.");
    }

    const nextHash = await hashPassword(parsed.newPassword);
    await authRepository.updateUserPassword(userRecord.id, nextHash);

    // Revoke all old sessions, invalidate cache, and issue fresh rotated session
    const revokedTokenHashes = await authRepository.revokeAllUserSessions(userRecord.id);
    await sessionService.invalidateSessionsByTokenHashes(revokedTokenHashes);

    const nextSession = await sessionService.createSession(
      { ...userRecord, passwordHash: nextHash },
      { ipAddress: ip, userAgent: req.headers.get("user-agent") || undefined },
    );

    await logAuditEvent({
      schoolId: userRecord.schoolId,
      actorId: userRecord.id,
      action: "USER_PASSWORD_CHANGED",
      entityType: "User",
      entityId: userRecord.id,
      ipAddress: ip,
      userAgent: req.headers.get("user-agent") || undefined,
      details: { selfService: true, sessionsRotated: revokedTokenHashes.length },
    });

    const response = NextResponse.json({
      success: true,
      message: "Password updated and all prior sessions rotated.",
    });
    sessionService.setSessionCookie(response, nextSession.token, nextSession.expiresAt);
    return response;
  } catch (error) {
    return toErrorResponse(error);
  }
}
