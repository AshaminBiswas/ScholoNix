import { NextRequest, NextResponse } from "next/server";
import { ValidationError, toErrorResponse } from "@/lib/errors";
import {
  createDutyAssignmentSchema,
  dutyRosterQuerySchema,
  updateDutyAssignmentSchema,
} from "@/modules/duty-roster/schemas";
import { dutyRosterService } from "@/server/school/duty-roster-service";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "read",
      allowedPortals: ["teacher", "admin"],
    });
    if ("response" in resolved) return resolved.response;

    const query = dutyRosterQuerySchema.parse(
      Object.fromEntries(new URL(req.url).searchParams.entries()),
    );
    const workspace = await dutyRosterService.getWorkspace(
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
    const parsed = createDutyAssignmentSchema.parse(body);
    const duty = await dutyRosterService.createDuty(
      {
        schoolId: resolved.ctx.schoolId,
        userId: resolved.ctx.userId,
        userName: resolved.ctx.userName,
        role: resolved.ctx.role,
      },
      parsed,
    );
    return NextResponse.json({ success: true, duty }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "write",
      allowedPortals: ["admin"],
    });
    if ("response" in resolved) return resolved.response;

    const body = await req.json();
    const { id, ...patch } = updateDutyAssignmentSchema.parse(body);
    const duty = await dutyRosterService.updateDuty(
      {
        schoolId: resolved.ctx.schoolId,
        userId: resolved.ctx.userId,
        role: resolved.ctx.role,
      },
      id,
      patch,
    );
    return NextResponse.json({ success: true, duty });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "write",
      allowedPortals: ["admin"],
    });
    if ("response" in resolved) return resolved.response;

    const id = new URL(req.url).searchParams.get("id")?.trim() || "";
    if (!id) throw new ValidationError("Missing duty assignment id.");

    await dutyRosterService.deleteDuty(
      {
        schoolId: resolved.ctx.schoolId,
        userId: resolved.ctx.userId,
        role: resolved.ctx.role,
      },
      id,
    );
    return NextResponse.json({ success: true });
  } catch (error) {
    return toErrorResponse(error);
  }
}
