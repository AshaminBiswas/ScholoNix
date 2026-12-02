import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { portalService } from "@/server/school/portal-service";
import { entitlementService } from "@/server/authorization/entitlement-service";
import { sessionService } from "@/server/auth/session-service";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ portal: string }> },
) {
  try {
    const { portal } = await context.params;
    const normalized = portal.trim().toLowerCase();

    if (normalized === "entitlements") {
      const resolved = await resolveApiTenantActor(req, {
        rateLimitBucket: "read",
      });
      if ("response" in resolved) return resolved.response;
      const entitlements = await entitlementService.getEffectiveEntitlementsForSchool(
        resolved.ctx.schoolId,
      );
      return NextResponse.json({ success: true, entitlements });
    }

    if (normalized === "student") {
      const resolved = await resolveApiTenantActor(req, {
        rateLimitBucket: "read",
        requiredModule: "portalStudent",
        allowedPortals: ["student", "admin"],
      });
      if ("response" in resolved) return resolved.response;

      const session = await sessionService.getSessionFromRequest(req);
      const url = new URL(req.url);
      const studentId = url.searchParams.get("studentId");

      const data = await portalService.getStudentPortalData(
        {
          ...resolved.ctx,
          email: session?.user?.email ?? null,
          phone: session?.user?.phone ?? null,
        },
        studentId,
      );
      return NextResponse.json({ success: true, data });
    }

    if (normalized === "parent") {
      const resolved = await resolveApiTenantActor(req, {
        rateLimitBucket: "read",
        requiredModule: "portalParent",
        allowedPortals: ["parent", "admin"],
      });
      if ("response" in resolved) return resolved.response;

      const session = await sessionService.getSessionFromRequest(req);
      const url = new URL(req.url);
      const studentId = url.searchParams.get("studentId");

      const data = await portalService.getParentPortalData(
        {
          ...resolved.ctx,
          email: session?.user?.email ?? null,
          phone: session?.user?.phone ?? null,
        },
        studentId,
      );
      return NextResponse.json({ success: true, data });
    }

    if (normalized === "teacher") {
      const resolved = await resolveApiTenantActor(req, {
        rateLimitBucket: "read",
        requiredModule: "portalTeacher",
        allowedPortals: ["teacher", "admin"],
      });
      if ("response" in resolved) return resolved.response;

      const session = await sessionService.getSessionFromRequest(req);
      const url = new URL(req.url);
      const teacherId = url.searchParams.get("teacherId");

      const data = await portalService.getTeacherPortalData(
        {
          ...resolved.ctx,
          email: session?.user?.email ?? null,
          phone: session?.user?.phone ?? null,
        },
        teacherId,
      );
      return NextResponse.json({ success: true, data });
    }

    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: `Unknown portal '${portal}'.` } },
      { status: 404 },
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}
