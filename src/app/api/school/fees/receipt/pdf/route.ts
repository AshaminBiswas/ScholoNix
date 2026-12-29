import { NextRequest, NextResponse } from "next/server";
import { ValidationError, toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { feesService } from "@/server/school/fees-service";
import { buildFeeReceiptPdf } from "@/server/pdf/builders/finance-pdf";
import { resolveSchoolBrand } from "@/server/pdf/core";
import {
  buildPdfArtifactHttpResponse,
  pdfArtifactStore,
} from "@/server/pdf/artifact-store";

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
    const format = url.searchParams.get("format")?.trim().toLowerCase() || "";
    const preferRedirect = url.searchParams.get("redirect") === "1";

    // Always authorize tenant + student/parent ownership BEFORE serving cached/signed PDF
    const data = await feesService.getReceiptForPdf({
      actor: resolved.ctx,
      receiptNumber,
      paymentId,
    });

    const versionTag = data.payment.isReversed ? "reversed" : "v1";
    const artifact = await pdfArtifactStore.getOrCreateArtifact({
      schoolId: resolved.ctx.schoolId,
      documentType: "FEE_RECEIPT",
      entityKey: data.payment.receiptNumber,
      versionTag,
      disposition,
      includeBuffer: format !== "json" && !(preferRedirect && false),
      generate: async () => {
        const schoolBrand = await resolveSchoolBrand({
          schoolId: resolved.ctx.schoolId,
          fallbackName: data.schoolName || resolved.ctx.schoolName,
          fallbackSlug: resolved.ctx.schoolSlug,
        });
        return buildFeeReceiptPdf({
          schoolId: resolved.ctx.schoolId,
          schoolName: data.schoolName,
          schoolSlug: resolved.ctx.schoolSlug,
          schoolBrand,
          payment: data.payment,
          ledger: data.ledger,
        });
      },
    });

    if (format === "json") {
      return NextResponse.json({
        success: true,
        receiptNumber: data.payment.receiptNumber,
        versionTag: artifact.versionTag,
        provider: artifact.provider,
        cacheStatus: artifact.cacheStatus,
        filename: artifact.filename,
        pageCount: artifact.pageCount,
        sizeBytes: artifact.sizeBytes,
        sha256: artifact.sha256,
        generatedAt: artifact.generatedAt,
        // Short-lived private R2 signed URL (when R2 active) or authenticated API fallback
        signedUrl: artifact.signedUrl ?? null,
        downloadUrl: `/api/school/fees/receipt/pdf?receiptNumber=${encodeURIComponent(data.payment.receiptNumber)}&disposition=${disposition}`,
      });
    }

    return buildPdfArtifactHttpResponse({
      artifact,
      disposition,
      preferRedirect,
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
