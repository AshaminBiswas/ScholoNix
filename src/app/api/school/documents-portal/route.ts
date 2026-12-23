import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import {
  documentsPortalAdminActionSchema,
  documentsPortalQuerySchema,
} from "@/modules/documents-portal/schemas";
import { documentsPortalService } from "@/server/school/documents-portal-service";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";

export const dynamic = "force-dynamic";

/**
 * Unified Documents Portal API (synced with School Admin /api/school/documents).
 * - GET: Teacher, Student, Parent (read-only), Admin/Principal/Staff. Drivers denied (403).
 * - POST: School Admin / Principal / Staff ONLY (403 for Teacher, Student, Parent, Driver).
 */
export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "read",
      allowedPortals: ["teacher", "student", "parent", "admin"],
    });
    if ("response" in resolved) return resolved.response;

    const query = documentsPortalQuerySchema.parse(
      Object.fromEntries(new URL(req.url).searchParams.entries()),
    );
    const workspace = await documentsPortalService.getWorkspace(
      {
        schoolId: resolved.ctx.schoolId,
        userId: resolved.ctx.userId,
        userName: resolved.ctx.userName,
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
    const parsed = documentsPortalAdminActionSchema.parse(body);
    const result = await documentsPortalService.applyAdminAction(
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
