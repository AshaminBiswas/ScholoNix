import { NextRequest, NextResponse } from "next/server";
import { ValidationError, toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { staffService } from "@/server/school/staff-service";
import { upsertDepartmentRecordSchema } from "@/modules/staff/schemas";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      requiredModule: "staff",
      requiredPermission: "staff:read",
      allowedPortals: ["admin"],
    });
    if ("response" in resolved) return resolved.response;

    const departments = await staffService.listDepartments(resolved.ctx);
    return NextResponse.json({ success: true, departments });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      requiredModule: "staff",
      requiredPermission: "staff:write",
      allowedPortals: ["admin"],
    });
    if ("response" in resolved) return resolved.response;

    const body = await req.json();
    const parsed = upsertDepartmentRecordSchema.parse(body);
    const department = await staffService.upsertDepartmentRecord(resolved.ctx, parsed);
    return NextResponse.json({ success: true, department }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      requiredModule: "staff",
      requiredPermission: "staff:write",
      allowedPortals: ["admin"],
    });
    if ("response" in resolved) return resolved.response;

    const id = new URL(req.url).searchParams.get("id")?.trim();
    if (!id) {
      throw new ValidationError("id query parameter is required.");
    }
    await staffService.deleteDepartmentRecord(resolved.ctx, id);
    return NextResponse.json({ success: true });
  } catch (error) {
    return toErrorResponse(error);
  }
}
