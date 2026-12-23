import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { updateTeacherProfileSchema } from "@/modules/teacher-profile/schemas";
import { sessionService } from "@/server/auth/session-service";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { teacherProfileService } from "@/server/school/teacher-profile-service";

export const dynamic = "force-dynamic";

/**
 * Dedicated Edit Teacher Profile API (self-scoped personal/contact updates; employment fields read-only).
 */
export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "read",
      allowedPortals: ["teacher", "student", "parent", "admin"],
    });
    if ("response" in resolved) return resolved.response;

    const session = await sessionService.getSessionFromRequest(req);
    const profile = await teacherProfileService.getProfile({
      schoolId: resolved.ctx.schoolId,
      schoolSlug: resolved.ctx.schoolSlug,
      userId: resolved.ctx.userId,
      role: resolved.ctx.role,
      name: session?.user?.name ?? null,
      email: session?.user?.email ?? null,
      phone: session?.user?.phone ?? null,
    });
    return NextResponse.json({ success: true, ...profile });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "write",
      allowedPortals: ["teacher", "student", "parent", "admin"],
    });
    if ("response" in resolved) return resolved.response;

    const body = await req.json();
    const parsed = updateTeacherProfileSchema.parse(body);
    const session = await sessionService.getSessionFromRequest(req);
    const profile = await teacherProfileService.updateProfile(
      {
        schoolId: resolved.ctx.schoolId,
        schoolSlug: resolved.ctx.schoolSlug,
        userId: resolved.ctx.userId,
        role: resolved.ctx.role,
        name: session?.user?.name ?? null,
        email: session?.user?.email ?? null,
        phone: session?.user?.phone ?? null,
      },
      parsed,
    );
    return NextResponse.json({ success: true, ...profile });
  } catch (error) {
    return toErrorResponse(error);
  }
}
