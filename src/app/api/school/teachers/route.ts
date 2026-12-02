import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { teacherService } from "@/server/school/teacher-service";
import { entitlementService } from "@/server/authorization/entitlement-service";
import { parseTeacherFiltersFromUrl } from "@/modules/teachers/analytics";
import { createTeacherSchema } from "@/modules/teachers/schemas";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      requiredModule: "teachers",
      requiredPermission: "teachers:read",
      allowedPortals: ["admin", "teacher"],
    });
    if ("response" in resolved) return resolved.response;

    const filters = parseTeacherFiltersFromUrl(new URL(req.url));
    const data = await teacherService.getDashboardData(resolved.ctx, filters);
    const page = filters.page ?? 1;
    const pageSize = filters.pageSize ?? 10;
    const total = data.filteredTeachers.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const safePage = Math.min(page, totalPages);
    const teachers = data.filteredTeachers.slice((safePage - 1) * pageSize, safePage * pageSize);

    return NextResponse.json({
      success: true,
      teachers,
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
    const resolved = await resolveApiTenantActor(req, {
      requiredModule: "teachers",
      requiredPermission: "teachers:write",
      allowedPortals: ["admin"],
    });
    if ("response" in resolved) return resolved.response;

    const existing = await teacherService.getDashboardData(resolved.ctx);
    await entitlementService.assertQuotaAvailable(
      resolved.ctx.schoolId,
      "maxTeachers",
      existing.snapshot.teachers.length,
      1,
      { userId: resolved.ctx.userId, role: resolved.ctx.role },
    );

    const body = await req.json();
    const parsed = createTeacherSchema.parse(body);
    const teacher = await teacherService.createTeacher(resolved.ctx, parsed);
    return NextResponse.json({ success: true, teacher }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
