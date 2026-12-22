import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse, ValidationError } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { buildPdfHttpResponse } from "@/server/pdf/core";
import {
  exportTeacherStudentsReportCsv,
  exportTeacherStudentsReportPdf,
  getTeacherStudentsReportSummary,
  type TeacherStudentReportType,
} from "@/server/school/teacher-student-reports";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_TYPES = new Set<TeacherStudentReportType>([
  "list",
  "attendance",
  "performance",
  "subjects",
]);

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "read",
      requiredModule: "students",
      requiredPermission: "students:read",
      allowedPortals: ["admin", "teacher"],
    });
    if ("response" in resolved) return resolved.response;

    const url = new URL(req.url);
    const className = url.searchParams.get("className")?.trim() || undefined;
    const sectionName = url.searchParams.get("sectionName")?.trim() || undefined;
    const date = url.searchParams.get("date")?.trim() || undefined;
    const examId = url.searchParams.get("examId")?.trim() || undefined;
    const academicYear = url.searchParams.get("academicYear")?.trim() || undefined;
    const format = url.searchParams.get("format")?.trim().toLowerCase() || "";
    const typeRaw = url.searchParams.get("type")?.trim().toLowerCase() || "";

    if (format === "csv" || format === "xls" || format === "pdf") {
      if (!ALLOWED_TYPES.has(typeRaw as TeacherStudentReportType)) {
        throw new ValidationError("Invalid report type. Use list, attendance, performance, or subjects.");
      }
      const reportType = typeRaw as TeacherStudentReportType;

      if (format === "pdf") {
        const result = await exportTeacherStudentsReportPdf({
          actor: resolved.ctx,
          reportType,
          className,
          sectionName,
          date,
          examId,
          academicYear,
        });
        return buildPdfHttpResponse({
          buffer: result.buffer,
          filename: result.filename,
          pageCount: result.pageCount,
          documentType: "ANALYTICS_REPORT",
          disposition: "attachment",
        });
      }

      const result = await exportTeacherStudentsReportCsv({
        actor: resolved.ctx,
        reportType,
        className,
        sectionName,
        date,
        examId,
        academicYear,
      });
      return new NextResponse(result.csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="${result.filename}"`,
          "Cache-Control": "private, no-store",
        },
      });
    }

    const summary = await getTeacherStudentsReportSummary({
      actor: resolved.ctx,
      className,
      sectionName,
      date,
      examId,
      academicYear,
    });
    return NextResponse.json({ success: true, ...summary });
  } catch (error) {
    return toErrorResponse(error);
  }
}
