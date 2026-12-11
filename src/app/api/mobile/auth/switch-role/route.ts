import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { toErrorResponse } from "@/lib/errors";
import { sessionService } from "@/server/auth/session-service";
import { assertAuthorizedCampusRoleSwitch } from "@/server/auth/mobile-roles";
import { logAuditEvent } from "@/server/security/audit-logger";

export const dynamic = "force-dynamic";

const switchRoleSchema = z.object({
  role: z.enum(["STUDENT", "PARENT", "TEACHER"]),
});

export async function POST(req: NextRequest) {
  try {
    const session = await sessionService.getSessionFromRequest(req);
    if (!session || !session.school) {
      return NextResponse.json(
        { error: { code: "UNAUTHORIZED", message: "Valid mobile session required." } },
        { status: 401 },
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = switchRoleSchema.parse(body);

    const authorizedRoles = await assertAuthorizedCampusRoleSwitch({
      userId: session.user.id,
      schoolId: session.school.id,
      primaryRole: session.user.role,
      requestedRole: parsed.role,
    });

    await logAuditEvent({
      schoolId: session.school.id,
      actorId: session.user.id,
      action: "MOBILE_ROLE_SWITCHED",
      entityType: "Session",
      entityId: session.sessionId,
      details: { activeRole: parsed.role },
    });

    return NextResponse.json({
      success: true,
      activeRole: parsed.role,
      authorizedRoles,
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
