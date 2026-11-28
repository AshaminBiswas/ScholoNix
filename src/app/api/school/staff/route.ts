import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { staffService } from "@/server/school/staff-service";
import { parseStaffFiltersFromUrl } from "@/modules/staff/analytics";
import { createStaffSchema } from "@/modules/staff/schemas";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req);
    if ("response" in resolved) return resolved.response;

    const url = new URL(req.url);
    const filters = parseStaffFiltersFromUrl(url);
    const attendanceDate = url.searchParams.get("attendanceDate") || undefined;

    const data = await staffService.getDashboardData(resolved.ctx, filters, { attendanceDate });
    const page = filters.page ?? 1;
    const pageSize = filters.pageSize ?? 12;
    const total = data.filteredStaff.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const safePage = Math.min(page, totalPages);
    const staff = data.filteredStaff.slice((safePage - 1) * pageSize, safePage * pageSize);

    return NextResponse.json({
      success: true,
      staff,
      total,
      page: safePage,
      pageSize,
      totalPages,
      analytics: data.analytics,
      snapshot: data.snapshot,
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req);
    if ("response" in resolved) return resolved.response;

    const body = await req.json();
    const parsed = createStaffSchema.parse(body);
    const staff = await staffService.createStaff(resolved.ctx, parsed);
    return NextResponse.json({ success: true, staff }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
