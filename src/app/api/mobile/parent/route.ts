import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { portalService } from "@/server/school/portal-service";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const perfT0 = performance.now();
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "read",
      requiredModule: "portalParent",
      allowedPortals: ["parent", "admin"],
    });
    if ("response" in resolved) return resolved.response;
    const perfActorMs = Math.round(performance.now() - perfT0);

    const url = new URL(req.url);
    const studentId = url.searchParams.get("studentId")?.trim() || undefined;
    const perfPortalT0 = performance.now();

    const data = await portalService.getParentPortalData(
      {
        userId: resolved.ctx.userId,
        userName: resolved.ctx.userName,
        role: resolved.ctx.role,
        email: resolved.ctx.userEmail ?? null,
        phone: resolved.ctx.userPhone ?? null,
        schoolId: resolved.ctx.schoolId,
        schoolSlug: resolved.ctx.schoolSlug,
        schoolName: resolved.ctx.schoolName,
      },
      studentId,
    );
    const perfPortalMs = Math.round(performance.now() - perfPortalT0);
    const perfTotalMs = Math.round(performance.now() - perfT0);
    if (perfTotalMs > 300 || process.env.SCHOLONIX_PERF_LOG === "1") {
      console.info(
        `[PERF] GET /api/mobile/parent: total=${perfTotalMs}ms actor=${perfActorMs}ms portal=${perfPortalMs}ms`,
      );
    }

    return NextResponse.json({
      success: true,
      data,
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
