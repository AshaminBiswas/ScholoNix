import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { logAuditEvent } from "@/server/security/audit-logger";

export const dynamic = "force-dynamic";

const acknowledgeSchema = z.object({
  noticeId: z.string().trim().min(1),
});

export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "write",
      requiredModule: "communications",
      allowedPortals: ["student", "parent", "teacher", "admin"],
    });
    if ("response" in resolved) return resolved.response;

    const body = await req.json();
    const parsed = acknowledgeSchema.parse(body);
    const acknowledgedAt = new Date().toISOString();

    await logAuditEvent({
      schoolId: resolved.ctx.schoolId,
      actorId: resolved.ctx.userId,
      action: "NOTICE_ACKNOWLEDGED_MOBILE",
      entityType: "CommunicationNotice",
      entityId: parsed.noticeId,
      details: {
        acknowledgedAt,
        role: resolved.ctx.role,
      },
    });

    return NextResponse.json({
      success: true,
      noticeId: parsed.noticeId,
      acknowledgedAt,
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
