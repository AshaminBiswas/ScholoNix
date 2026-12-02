import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { staffService } from "@/server/school/staff-service";
import { entitlementService } from "@/server/authorization/entitlement-service";
import { parseStaffFiltersFromUrl } from "@/modules/staff/analytics";
import { createStaffSchema } from "@/modules/staff/schemas";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      requiredModule: "staff",
      requiredPermission: "staff:read",
      allowedPortals: ["admin"],
    });
    if ("response" in resolved) return resolved.response;

    const url = new URL(req.url);
    const filters = parseStaffFiltersFromUrl(url);
    const attendanceDate = url.searchParams.get("attendanceDate") || undefined;

    const data = await staffService.getDashboardData(resolved.ctx, filters, { attendanceDate });

    return NextResponse.json({
      success: true,
      staff: data.filteredStaff,
      total: data.pagination.total,
      page: data.pagination.page,
      pageSize: data.pagination.pageSize,
      totalPages: data.pagination.totalPages,
      analytics: data.analytics,
      snapshot: data.snapshot,
    });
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

    const existing = await staffService.getDashboardData(resolved.ctx);
    await entitlementService.assertQuotaAvailable(
      resolved.ctx.schoolId,
      "maxStaff",
      existing.snapshot.staff.length,
      1,
      { userId: resolved.ctx.userId, role: resolved.ctx.role },
    );

    const body = await req.json();
    const parsed = createStaffSchema.parse(body);
    const staff = await staffService.createStaff(resolved.ctx, parsed);
    return NextResponse.json({ success: true, staff }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
