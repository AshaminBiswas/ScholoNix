import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { sessionService } from "@/server/auth/session-service";
import { logAuditEvent } from "@/server/security/audit-logger";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const session = await sessionService.getSessionFromRequest(req);
    const authHeader = req.headers.get("authorization");
    const token =
      authHeader && authHeader.toLowerCase().startsWith("bearer ")
        ? authHeader.slice(7).trim()
        : null;

    if (token) {
      await sessionService.revokeSession(token);
    }

    if (session?.user) {
      await logAuditEvent({
        schoolId: session.school?.id,
        actorId: session.user.id,
        action: "MOBILE_LOGOUT",
        entityType: "Session",
        entityId: session.sessionId,
      });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    return toErrorResponse(error);
  }
}
