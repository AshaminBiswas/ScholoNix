import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import {
  libraryPortalAdminActionSchema,
  libraryPortalQuerySchema,
} from "@/modules/library-portal/schemas";
import { sessionService } from "@/server/auth/session-service";
import { libraryPortalService } from "@/server/school/library-portal-service";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";

export const dynamic = "force-dynamic";

/**
 * Unified Library Portal API (synced with School Admin /api/school/library).
 * - GET: Teacher (read-only), Student/Parent (read-only, own/ward loans), Admin/Principal/Staff.
 *        Drivers are strictly denied (403).
 * - POST: School Admin / Principal / Staff ONLY (403 for Teacher, Student, Parent, Driver).
 */
export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "read",
      allowedPortals: ["teacher", "student", "parent", "admin"],
    });
    if ("response" in resolved) return resolved.response;

    const session = await sessionService.getSessionFromRequest(req);
    const query = libraryPortalQuerySchema.parse(
      Object.fromEntries(new URL(req.url).searchParams.entries()),
    );
    const workspace = await libraryPortalService.getWorkspace(
      {
        schoolId: resolved.ctx.schoolId,
        userId: resolved.ctx.userId,
        userName: resolved.ctx.userName,
        userEmail: session?.user?.email ?? null,
        userPhone: session?.user?.phone ?? null,
        role: resolved.ctx.role,
      },
      query,
    );
    return NextResponse.json({ success: true, ...workspace });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "write",
      allowedPortals: ["admin"],
    });
    if ("response" in resolved) return resolved.response;

    const body = await req.json();
    const parsed = libraryPortalAdminActionSchema.parse(body);
    const result = await libraryPortalService.applyAdminAction(
      {
        schoolId: resolved.ctx.schoolId,
        userId: resolved.ctx.userId,
        userName: resolved.ctx.userName,
        role: resolved.ctx.role,
      },
      parsed,
    );
    return NextResponse.json({ success: true, ...result }, { status: 200 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
