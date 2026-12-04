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
      requiredModule: "feeLedgers",
      requiredPermission: "fees:read",
      allowedPortals: ["admin", "student", "parent"],
    });
    if ("response" in resolved) return resolved.response;

    const url = new URL(req.url);
    const receiptNumber = url.searchParams.get("receiptNumber")?.trim() || null;
    const paymentId = url.searchParams.get("paymentId")?.trim() || null;
    if (!receiptNumber && !paymentId) {
      throw new ValidationError("receiptNumber or paymentId query parameter is required.");
    }

    const disposition =
      url.searchParams.get("disposition") === "inline" ? "inline" : "attachment";

    const result = await centralPdfService.generate(resolved.ctx, "FEE_RECEIPT", {
      receiptNumber,
      paymentId,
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
