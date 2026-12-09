import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { sessionService } from "@/server/auth/session-service";
import { portalService } from "@/server/school/portal-service";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "read",
      requiredModule: "portalParent",
      allowedPortals: ["parent", "admin"],
    });
    if ("response" in resolved) return resolved.response;

    const url = new URL(req.url);
    const studentId = url.searchParams.get("studentId")?.trim() || undefined;
    const session = await sessionService.getSessionFromRequest(req);

    const data = await portalService.getParentPortalData(
      {
        userId: resolved.ctx.userId,
        userName: resolved.ctx.userName,
        role: resolved.ctx.role,
        email: session?.user.email ?? null,
        phone: session?.user.phone ?? null,
        schoolId: resolved.ctx.schoolId,
        schoolSlug: resolved.ctx.schoolSlug,
        schoolName: resolved.ctx.schoolName,
      },
      studentId,
    );

    return NextResponse.json({
      success: true,
      data,
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
