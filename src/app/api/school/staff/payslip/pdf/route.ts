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
    });
    if ("response" in resolved) return resolved.response;

    const url = new URL(req.url);
    const payslipId = url.searchParams.get("payslipId")?.trim();
    if (!payslipId) {
      throw new ValidationError("payslipId query parameter is required.");
    }
    const disposition =
      url.searchParams.get("disposition") === "inline" ? "inline" : "attachment";

    const result = await centralPdfService.generate(resolved.ctx, "STAFF_PAYSLIP", {
      payslipId,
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
