import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { authRepository } from "@/server/auth/auth-repository";
import { entitlementService } from "@/server/authorization/entitlement-service";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "read",
    });
    if ("response" in resolved) return resolved.response;

    const school = await authRepository.findSchoolById(resolved.ctx.schoolId);
    if (!school) {
      return NextResponse.json(
        { error: { code: "TENANT_NOT_FOUND", message: "School tenant not found." } },
        { status: 404 },
      );
    }

    const entitlements = await entitlementService.getEffectiveEntitlementsForSchool(school);
    const lifecycle = entitlementService.getSubscriptionLifecycle(school);

    return NextResponse.json({
      success: true,
      schoolId: school.id,
      schoolSlug: school.slug,
      entitlements,
      lifecycle,
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
