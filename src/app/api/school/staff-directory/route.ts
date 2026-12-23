import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { staffDirectoryQuerySchema } from "@/modules/staff-directory/schemas";
import { staffDirectoryService } from "@/server/school/staff-directory-service";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";

export const dynamic = "force-dynamic";

/**
 * Staff Directory API (Read-Only for Teachers & School Leadership).
 * Strictly denies Students, Parents, and Drivers (403) to protect staff HR & PII.
 */
export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "read",
      allowedPortals: ["teacher", "admin"],
    });
    if ("response" in resolved) return resolved.response;

    const query = staffDirectoryQuerySchema.parse(
      Object.fromEntries(new URL(req.url).searchParams.entries()),
    );
    const workspace = await staffDirectoryService.getWorkspace(
      {
        schoolId: resolved.ctx.schoolId,
        userId: resolved.ctx.userId,
        role: resolved.ctx.role,
      },
      query,
    );
    return NextResponse.json({ success: true, ...workspace });
  } catch (error) {
    return toErrorResponse(error);
  }
}
