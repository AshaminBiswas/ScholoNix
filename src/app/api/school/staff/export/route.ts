import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { authorize } from "@/server/authorization/permissions";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { staffService } from "@/server/school/staff-service";
import { parseStaffFiltersFromUrl, sanitizeStaffCsvCell } from "@/modules/staff/analytics";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      requiredModule: "staff",
      requiredPermission: "staff:export",
      allowedPortals: ["admin"],
    });
    if ("response" in resolved) return resolved.response;

    authorize(
      { id: resolved.ctx.userId, role: resolved.ctx.role, schoolId: resolved.ctx.schoolId },
      "staff:export",
    );

    const filters = parseStaffFiltersFromUrl(new URL(req.url));
    const data = await staffService.getDashboardData(resolved.ctx, filters);

    const header = [
      "Employee Code",
      "Full Name",
      "Category",
      "Department",
      "Designation",
      "Employment Type",
      "Phone",
      "Email",
      "Shift",
      "Status",
      "Portal Status",
      "Joining Date",
    ]
      .map(sanitizeStaffCsvCell)
      .join(",");

    const rows = data.filteredStaff.map((s) =>
      [
        s.employeeCode,
        s.fullName,
        s.staffCategory,
        s.department,
        s.designation,
        s.employmentType,
        s.phone,
        s.email ?? "",
        s.shiftName ?? "",
        s.status,
        s.portalStatus,
        s.joiningDate ?? "",
      ]
        .map(sanitizeStaffCsvCell)
        .join(","),
    );

    const csv = [header, ...rows].join("\r\n");

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="staff-${resolved.ctx.schoolSlug}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
