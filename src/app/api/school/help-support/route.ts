import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import {
  helpSupportActionSchema,
  helpSupportQuerySchema,
} from "@/modules/help-support/schemas";
import { helpSupportService } from "@/server/school/help-support-service";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";

export const dynamic = "force-dynamic";

/**
 * Dedicated Help & Support Hub API (Teacher, Student, Parent, Admin).
 * Drivers are strictly denied (403).
 */
export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "read",
      allowedPortals: ["teacher", "student", "parent", "admin"],
    });
    if ("response" in resolved) return resolved.response;

    const query = helpSupportQuerySchema.parse(
      Object.fromEntries(new URL(req.url).searchParams.entries()),
    );
    const workspace = await helpSupportService.getWorkspace(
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
      allowedPortals: ["teacher", "student", "parent", "admin"],
    });
    if ("response" in resolved) return resolved.response;

    const body = await req.json();
    const parsed = helpSupportActionSchema.parse(body);
    const result = await helpSupportService.applyAction(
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
