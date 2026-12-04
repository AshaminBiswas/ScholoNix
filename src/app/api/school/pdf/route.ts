import { NextRequest, NextResponse } from "next/server";
import { ValidationError, toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { buildPdfHttpResponse } from "@/server/pdf/core";
import { centralPdfService } from "@/server/pdf/registry";
import {
  PDF_DOCUMENT_TYPES,
  pdfGenerateBodySchema,
  type PdfDisposition,
  type PdfDocumentType,
} from "@/server/pdf/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const VALID_TYPE_SET = new Set<string>(PDF_DOCUMENT_TYPES);

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "heavy",
    });
    if ("response" in resolved) return resolved.response;

    const url = new URL(req.url);
    if (url.searchParams.get("catalog") === "1" || !url.searchParams.has("type")) {
      const catalog = await centralPdfService.listAuthorizedCatalog(resolved.ctx);
      return NextResponse.json({
        success: true,
        schoolId: resolved.ctx.schoolId,
        schoolName: resolved.ctx.schoolName,
        catalog,
      });
    }

    const rawType = (url.searchParams.get("type") ?? "").trim().toUpperCase();
    if (!VALID_TYPE_SET.has(rawType)) {
      throw new ValidationError(
        `Unsupported PDF document type '${rawType}'. Valid types: ${PDF_DOCUMENT_TYPES.join(", ")}`,
      );
    }

    const disposition: PdfDisposition =
      url.searchParams.get("disposition") === "inline" ? "inline" : "attachment";

    const params: Record<string, unknown> = {};
    url.searchParams.forEach((value, key) => {
      if (key !== "type" && key !== "disposition" && key !== "schoolId" && key !== "schoolSlug") {
        params[key] = value;
      }
    });

    const result = await centralPdfService.generate(
      resolved.ctx,
      rawType as PdfDocumentType,
      params,
    );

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

export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "heavy",
    });
    if ("response" in resolved) return resolved.response;

    const body = await req.json();
    const parsed = pdfGenerateBodySchema.parse(body);

    const result = await centralPdfService.generate(
      resolved.ctx,
      parsed.type,
      parsed.params,
    );

    return buildPdfHttpResponse({
      buffer: result.buffer,
      filename: result.filename,
      pageCount: result.pageCount,
      documentType: result.documentType,
      disposition: parsed.disposition,
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
