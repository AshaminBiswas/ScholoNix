import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { teacherService } from "@/server/school/teacher-service";
import {
  parseTeacherFiltersFromUrl,
  sanitizeTeacherCsvCell,
} from "@/modules/teachers/analytics";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      requiredModule: "teachers",
      requiredPermission: "teachers:export",
      allowedPortals: ["admin"],
    });
    if ("response" in resolved) return resolved.response;

    const filters = parseTeacherFiltersFromUrl(new URL(req.url));
    const data = await teacherService.getDashboardData(resolved.ctx, filters);
    await teacherService.assertExportAuthorized(resolved.ctx, data.filteredTeachers.length);

    const headers = [
      "Employee Code",
      "Full Name",
      "Phone",
      "Email",
      "Department",
      "Designation",
      "Qualification",
      "Experience (Yrs)",
      "Subjects",
      "Class Allocations",
      "Weekly Periods",
      "Portal Status",
      "Status",
    ];
    const lines = [
      headers.map(sanitizeTeacherCsvCell).join(","),
      ...data.filteredTeachers.map((t) =>
        [
          t.employeeCode,
          t.fullName,
          t.phone,
          t.email ?? "",
          t.department,
          t.designation,
          t.qualification ?? "",
          t.experienceYears,
          t.subjects.join("; "),
          t.allocations
            .map(
              (a) =>
                `${a.className}-${a.sectionName}${a.isClassTeacher ? " (Class Teacher)" : ""}${a.subjectName ? ` [${a.subjectName}]` : ""}`,
            )
            .join("; "),
          t.weeklyLoadPeriods,
          t.portalStatus,
          t.status,
        ]
          .map(sanitizeTeacherCsvCell)
          .join(","),
      ),
    ];

    return new NextResponse(lines.join("\r\n"), {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${resolved.ctx.schoolSlug}-teachers.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
