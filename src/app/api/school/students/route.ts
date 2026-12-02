import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { studentService } from "@/server/school/student-service";
import { entitlementService } from "@/server/authorization/entitlement-service";
import { parseStudentFiltersFromUrl } from "@/modules/students/analytics";
import { createStudentSchema } from "@/modules/students/schemas";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      requiredModule: "students",
      requiredPermission: "students:read",
      allowedPortals: ["admin", "teacher"],
    });
    if ("response" in resolved) return resolved.response;

    const url = new URL(req.url);
    const filters = parseStudentFiltersFromUrl(url);
    const cursorId = url.searchParams.get("cursor")?.trim() || undefined;
    const directoryOnly =
      url.searchParams.get("mode") === "directory" ||
      url.searchParams.get("includeSnapshot") === "false" ||
      Boolean(cursorId);

    if (directoryOnly) {
      const paged = await studentService.getPaginatedDirectory(resolved.ctx, {
        ...filters,
        cursorId,
      });
      return NextResponse.json({
        success: true,
        ...paged,
      });
    }

    const data = await studentService.getDashboardData(resolved.ctx, filters);
    const page = filters.page ?? 1;
    const pageSize = filters.pageSize ?? 10;
    const total = data.filteredStudents.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const safePage = Math.min(page, totalPages);
    const students = data.filteredStudents.slice((safePage - 1) * pageSize, safePage * pageSize);

    return NextResponse.json({
      success: true,
      students,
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
      requiredModule: "students",
      requiredPermission: "students:write",
      allowedPortals: ["admin"],
    });
    if ("response" in resolved) return resolved.response;

    const existing = await studentService.getDashboardData(resolved.ctx);
    await entitlementService.assertQuotaAvailable(
      resolved.ctx.schoolId,
      "maxStudents",
      existing.snapshot.students.length,
      1,
      { userId: resolved.ctx.userId, role: resolved.ctx.role },
    );

    const body = await req.json();
    const parsed = createStudentSchema.parse(body);
    const student = await studentService.createStudent(resolved.ctx, parsed);
    return NextResponse.json({ success: true, student }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
