import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { appSettingsActionSchema } from "@/modules/app-settings/schemas";
import { sessionService } from "@/server/auth/session-service";
import { appSettingsService } from "@/server/school/app-settings-service";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";

export const dynamic = "force-dynamic";

/**
 * Dedicated App Settings API (self-scoped to authenticated user across Teacher, Student, Parent, Admin, Driver).
 */
export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "read",
      allowedPortals: ["teacher", "student", "parent", "admin"],
    });
    if ("response" in resolved) return resolved.response;

    const session = await sessionService.getSessionFromRequest(req);
    const workspace = await appSettingsService.getWorkspace({
      schoolId: resolved.ctx.schoolId,
      userId: resolved.ctx.userId,
      role: resolved.ctx.role,
      emailVerified: Boolean(session?.user?.emailVerified ?? true),
      phoneVerified: Boolean(session?.user?.phoneVerified ?? true),
    });
    return NextResponse.json({ success: true, ...workspace });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "write",
      allowedPortals: ["teacher", "student", "parent", "admin"],
    });
    if ("response" in resolved) return resolved.response;

    const body = await req.json();
    const parsed = appSettingsActionSchema.parse(body);
    const session = await sessionService.getSessionFromRequest(req);
    const result = await appSettingsService.applyAction(
      {
        schoolId: resolved.ctx.schoolId,
        userId: resolved.ctx.userId,
        role: resolved.ctx.role,
        emailVerified: Boolean(session?.user?.emailVerified ?? true),
        phoneVerified: Boolean(session?.user?.phoneVerified ?? true),
      },
      parsed,
    );
    return NextResponse.json({ success: true, ...result }, { status: 200 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
