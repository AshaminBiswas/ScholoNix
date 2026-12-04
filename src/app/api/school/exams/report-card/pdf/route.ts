import { NextRequest } from "next/server";
import { ValidationError, toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { buildPdfHttpResponse } from "@/server/pdf/core";
import { centralPdfService } from "@/server/pdf/registry";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "heavy",
      requiredModule: "examsResults",
      requiredPermission: "exams:read",
      allowedPortals: ["admin", "teacher", "student", "parent"],
    });
    if ("response" in resolved) return resolved.response;

    const url = new URL(req.url);
    const studentId = url.searchParams.get("studentId")?.trim();
    const examId = url.searchParams.get("examId")?.trim() || null;
    const term = url.searchParams.get("term")?.trim() || null;
    const preview = url.searchParams.get("preview")?.trim() || null;

    if (!studentId) {
      throw new ValidationError("studentId query parameter is required.");
    }

    const disposition =
      url.searchParams.get("disposition") === "inline" ? "inline" : "attachment";

    const result = await centralPdfService.generate(resolved.ctx, "REPORT_CARD", {
      studentId,
      examId,
      term,
      preview,
    });

    return buildPdfHttpResponse({
      buffer: result.buffer,
      filename: result.filename,
      pageCount: result.pageCount,
      documentType: result.documentType,
      disposition,
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
