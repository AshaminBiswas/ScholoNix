import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolvePrimaryPortalForRole } from "@/modules/school/portals";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { schoolEventsService } from "@/server/school/school-events-service";
import { schoolEventMutationSchema } from "@/modules/school-events/schemas";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "read",
      allowedPortals: ["student", "teacher", "parent", "admin"],
    });
    if ("response" in resolved) return resolved.response;

    const url = new URL(req.url);
    const academicYear = url.searchParams.get("academicYear")?.trim() || undefined;
    const primaryPortal = resolvePrimaryPortalForRole(resolved.ctx.role);
    const portal =
      primaryPortal === "parent" || primaryPortal === "student"
        ? "parent"
        : primaryPortal === "teacher"
          ? "teacher"
          : "admin";

    const snapshot = await schoolEventsService.getMobileWorkspace(
      resolved.ctx,
      portal,
      academicYear,
    );
    return NextResponse.json({ success: true, snapshot, portal });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "write",
      allowedPortals: ["teacher", "admin"],
    });
    if ("response" in resolved) return resolved.response;

    const body = await req.json();
    const parsed = schoolEventMutationSchema.parse(body);
    const url = new URL(req.url);
    const academicYear = url.searchParams.get("academicYear")?.trim() || undefined;
    const primaryPortal = resolvePrimaryPortalForRole(resolved.ctx.role);
    const portal = primaryPortal === "teacher" ? "teacher" : "admin";

    const snapshot = await schoolEventsService.mutateFromMobile(
      resolved.ctx,
      portal,
      parsed,
      academicYear,
    );
    return NextResponse.json({ success: true, snapshot });
  } catch (error) {
    return toErrorResponse(error);
  }
}
