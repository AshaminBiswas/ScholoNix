import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { entitlementService } from "@/server/authorization/entitlement-service";
import { attendanceExtensionService } from "@/server/school/attendance-extension-service";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      requiredModule: "attendance",
      requiredPermission: "attendance:read",
      allowedPortals: ["admin", "teacher"],
    });
    if ("response" in resolved) return resolved.response;

    const url = new URL(req.url);
    const month = url.searchParams.get("month")?.trim() || new Date().toISOString().slice(0, 7);
    const className = url.searchParams.get("className")?.trim() || undefined;
    const sectionName = url.searchParams.get("sectionName")?.trim() || undefined;
    const format = url.searchParams.get("format")?.trim().toLowerCase();

    const report = await attendanceExtensionService.getMonthlyReport(resolved.ctx, {
      month,
      className,
      sectionName,
    });

    if (format === "csv") {
      await entitlementService.assertModuleEntitled(
        resolved.ctx.schoolId,
        "reportsExport",
        { userId: resolved.ctx.userId, role: resolved.ctx.role },
      );
      const csv = attendanceExtensionService.buildMonthlyCsv(report);
      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="attendance-report-${report.month}.csv"`,
          "Cache-Control": "no-store",
        },
      });
    }

    return NextResponse.json({ success: true, report });
  } catch (error) {
    return toErrorResponse(error);
  }
}
