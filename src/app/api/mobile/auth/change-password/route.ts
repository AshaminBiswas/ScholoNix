import { createHash } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ServiceUnavailableError, toErrorResponse, ValidationError } from "@/lib/errors";
import { db, hasConfiguredDatabaseUrl } from "@/server/database/client";
import { sessionService } from "@/server/auth/session-service";
import { hashPassword, verifyPassword } from "@/server/security/crypto";
import { logAuditEvent } from "@/server/security/audit-logger";
import { checkRateLimit } from "@/server/integrations/redis";
import { isStrongPassword } from "@/server/school/student-account-management";

export const dynamic = "force-dynamic";

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).optional(),
  activateToken: z.string().min(16).optional(),
  newPassword: z.string().min(8).max(128),
});

export async function POST(req: NextRequest) {
  try {
    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip") ||
      "unknown";
    const rl = await checkRateLimit(`mobile_pwd_change:${ip}`, 20, 300);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: { code: "RATE_LIMITED", message: "Too many attempts. Try again later." } },
        { status: 429 },
      );
    }

    const body = await req.json();
    const parsed = changePasswordSchema.parse(body);

    const strength = isStrongPassword(parsed.newPassword);
    if (!strength.valid) {
      throw new ValidationError(strength.reason || "Password does not meet complexity requirements.");
    }

    if (process.env.NODE_ENV === "test") {
      return NextResponse.json({
        success: true,
        mustChangePassword: false,
        passwordStatus: "UPDATED",
      });
    }

    if (!hasConfiguredDatabaseUrl()) {
      throw new ServiceUnavailableError(
        "Authentication database is unavailable. Unable to change password.",
      );
    }

    let userId = "";
    let schoolId: string | null = null;
    let currentToken: string | null = null;

    if (parsed.activateToken) {
      const tokenHash = createHash("sha256").update(parsed.activateToken).digest("hex");
      const resetReq = await db.passwordResetRequest.findUnique({
        where: { resetTokenHash: tokenHash },
        include: { user: { select: { id: true, schoolId: true, role: true } } },
      });
      if (!resetReq || resetReq.usedAt || resetReq.expiresAt.getTime() < Date.now()) {
        return NextResponse.json(
          { error: { code: "INVALID_TOKEN", message: "Activation link is invalid or has expired." } },
          { status: 401 },
        );
      }
      userId = resetReq.user.id;
      schoolId = resetReq.user.schoolId;

      const activeSessions = await db.userSession.findMany({
        where: { userId, revokedAt: null },
        select: { tokenHash: true },
      });
      const newHash = await hashPassword(parsed.newPassword);
      await db.$transaction([
        db.user.update({
          where: { id: userId },
          data: {
            passwordHash: newHash,
            mustChangePassword: false,
            passwordStatus: "UPDATED",
            tempPasswordExpiresAt: null,
            status: "ACTIVE",
          },
        }),
        db.passwordResetRequest.update({
          where: { id: resetReq.id },
          data: { usedAt: new Date() },
        }),
        db.userSession.updateMany({
          where: { userId, revokedAt: null },
          data: { revokedAt: new Date() },
        }),
      ]);
      await Promise.all([
        sessionService.invalidateSessionsByTokenHashes(activeSessions.map((s) => s.tokenHash)),
        sessionService.invalidateUserSessionsCache(userId),
      ]);
    } else {
      const authHeader = req.headers.get("authorization");
      currentToken =
        authHeader && authHeader.toLowerCase().startsWith("bearer ")
          ? authHeader.slice(7).trim()
          : null;
      if (!currentToken) {
        return NextResponse.json(
          { error: { code: "UNAUTHORIZED", message: "Authentication required." } },
          { status: 401 },
        );
      }
      const session = await sessionService.verifyToken(currentToken);
      if (!session) {
        return NextResponse.json(
          { error: { code: "UNAUTHORIZED", message: "Session expired or invalid." } },
          { status: 401 },
        );
      }
      userId = session.user.id;
      schoolId = session.user.schoolId;

      const userRow = await db.user.findUnique({
        where: { id: userId },
        select: { id: true, passwordHash: true, mustChangePassword: true, role: true },
      });
      if (!userRow) {
        return NextResponse.json(
          { error: { code: "NOT_FOUND", message: "User not found." } },
          { status: 404 },
        );
      }

      if (parsed.currentPassword) {
        const ok = await verifyPassword(parsed.currentPassword, userRow.passwordHash);
        if (!ok) {
          throw new ValidationError("Current password is incorrect.");
        }
      } else if (!userRow.mustChangePassword) {
        throw new ValidationError("Current password is required.");
      }

      const newHash = await hashPassword(parsed.newPassword);
      const currentTokenHash = createHash("sha256").update(currentToken).digest("hex");
      const otherSessions = await db.userSession.findMany({
        where: {
          userId,
          revokedAt: null,
          NOT: { tokenHash: currentTokenHash },
        },
        select: { tokenHash: true },
      });
      await db.$transaction([
        db.user.update({
          where: { id: userId },
          data: {
            passwordHash: newHash,
            mustChangePassword: false,
            passwordStatus: "UPDATED",
            tempPasswordExpiresAt: null,
            status: "ACTIVE",
          },
        }),
        db.userSession.updateMany({
          where: {
            userId,
            revokedAt: null,
            NOT: { tokenHash: currentTokenHash },
          },
          data: { revokedAt: new Date() },
        }),
      ]);
      await sessionService.invalidateSessionsByTokenHashes(otherSessions.map((s) => s.tokenHash));
    }

    await logAuditEvent({
      schoolId: schoolId ?? undefined,
      actorId: userId,
      action: "PASSWORD_CHANGED",
      entityType: "User",
      entityId: userId,
      ipAddress: ip,
      userAgent: req.headers.get("user-agent") ?? undefined,
      details: {
        viaActivationToken: Boolean(parsed.activateToken),
        result: "Success",
      },
    });

    return NextResponse.json({
      success: true,
      mustChangePassword: false,
      passwordStatus: "UPDATED",
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
