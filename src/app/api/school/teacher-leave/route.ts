import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import {
  mutateTeacherLeaveSchema,
  submitTeacherLeaveSchema,
  teacherLeaveQuerySchema,
} from "@/modules/teacher-leave/schemas";
import { sessionService } from "@/server/auth/session-service";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { teacherLeaveService } from "@/server/school/teacher-leave-service";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "read",
      allowedPortals: ["admin", "teacher"],
    });
    if ("response" in resolved) return resolved.response;

    const query = teacherLeaveQuerySchema.parse(
      Object.fromEntries(new URL(req.url).searchParams.entries()),
    );
    const session = await sessionService.getSessionFromRequest(req);
    const workspace = await teacherLeaveService.getWorkspace(
      {
        schoolId: resolved.ctx.schoolId,
        schoolSlug: resolved.ctx.schoolSlug,
        schoolName: resolved.ctx.schoolName,
        userId: resolved.ctx.userId,
        userName: resolved.ctx.userName,
        role: resolved.ctx.role,
        email: session?.user?.email ?? null,
        phone: session?.user?.phone ?? null,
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
      allowedPortals: ["admin", "teacher"],
    });
    if ("response" in resolved) return resolved.response;

    const body = await req.json();
    const parsed = submitTeacherLeaveSchema.parse(body);
    const session = await sessionService.getSessionFromRequest(req);

    const leaveRequest = await teacherLeaveService.submitLeave(
      {
        schoolId: resolved.ctx.schoolId,
        schoolSlug: resolved.ctx.schoolSlug,
        schoolName: resolved.ctx.schoolName,
        userId: resolved.ctx.userId,
        userName: resolved.ctx.userName,
        role: resolved.ctx.role,
        email: session?.user?.email ?? null,
        phone: session?.user?.phone ?? null,
      },
      parsed,
    );

    return NextResponse.json(
      { success: true, leaveRequest },
      { status: parsed.requestId ? 200 : 201 },
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "write",
      allowedPortals: ["admin", "teacher"],
    });
    if ("response" in resolved) return resolved.response;

    const body = await req.json();
    const parsed = mutateTeacherLeaveSchema.parse(body);
    const session = await sessionService.getSessionFromRequest(req);

    const leaveRequest = await teacherLeaveService.mutateLeave(
      {
        schoolId: resolved.ctx.schoolId,
        schoolSlug: resolved.ctx.schoolSlug,
        schoolName: resolved.ctx.schoolName,
        userId: resolved.ctx.userId,
        userName: resolved.ctx.userName,
        role: resolved.ctx.role,
        email: session?.user?.email ?? null,
        phone: session?.user?.phone ?? null,
      },
      parsed,
    );

    return NextResponse.json({ success: true, leaveRequest });
  } catch (error) {
    return toErrorResponse(error);
  }
}
