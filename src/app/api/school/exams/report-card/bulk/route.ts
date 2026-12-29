import { NextRequest, NextResponse } from "next/server";
import { ValidationError, toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { examsService } from "@/server/school/exams-service";
import { buildBulkClassReportCardsPdf } from "@/server/pdf/builders/student-pdf";
import { resolveSchoolBrand } from "@/server/pdf/core";
import {
  buildPdfArtifactHttpResponse,
  pdfArtifactStore,
} from "@/server/pdf/artifact-store";
import { computeReportCardRevisionHash } from "@/modules/exams/report-card-themes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function handleBulkExport(
  req: NextRequest,
  params: {
    examId: string;
    className: string;
    sectionName: string;
    preview: string | null;
    disposition: "attachment" | "inline";
    format: string;
    preferRedirect: boolean;
  },
) {
  const resolved = await resolveApiTenantActor(req, {
    rateLimitBucket: "heavy",
    requiredModule: "examsResults",
    requiredPermission: "exams:read",
    allowedPortals: ["admin", "teacher"],
  });
  if ("response" in resolved) return resolved.response;

  if (!params.examId || !params.className) {
    throw new ValidationError("examId and className are required for bulk class PDF download.");
  }

  const bulkData = await examsService.getClassReportCardsForBulkPdf({
    actor: resolved.ctx,
    examId: params.examId,
    className: params.className,
    sectionName: params.sectionName,
    allowDraftPreview: params.preview === "draft",
  });

  const revisionHash = computeReportCardRevisionHash({
    status: bulkData.exam.status,
    updatedAt: bulkData.exam.updatedAt,
    students: bulkData.results.map((r) => [r.studentId, r.totalObtainedMarks, r.grade]),
    themeRevision: bulkData.themeRevision,
    themeId: bulkData.themeConfig.themeId,
    themePrimary: bulkData.themeConfig.primaryHex,
  });
  const versionTag = `${bulkData.exam.status.toLowerCase()}-${revisionHash}`;
  const classKey = `bulk_${bulkData.exam.id}_${bulkData.className}_${bulkData.sectionName}`;

  const artifact = await pdfArtifactStore.getOrCreateArtifact({
    schoolId: resolved.ctx.schoolId,
    documentType: "REPORT_CARD",
    entityKey: classKey,
    versionTag,
    disposition: params.disposition,
    includeBuffer: params.format !== "json",
    generate: async () => {
      const schoolBrand = await resolveSchoolBrand({
        schoolId: resolved.ctx.schoolId,
        fallbackName: bulkData.schoolName || resolved.ctx.schoolName,
        fallbackSlug: resolved.ctx.schoolSlug,
      });
      return buildBulkClassReportCardsPdf({
        schoolId: resolved.ctx.schoolId,
        schoolName: bulkData.schoolName,
        schoolSlug: resolved.ctx.schoolSlug,
        schoolBrand,
        exam: bulkData.exam,
        className: bulkData.className,
        sectionName: bulkData.sectionName,
        results: bulkData.results,
        gradingScale: bulkData.gradingScale,
        themeConfig: bulkData.themeConfig,
        classAveragePct: bulkData.classAveragePct,
      });
    },
  });

  if (params.format === "json") {
    return NextResponse.json({
      success: true,
      examId: bulkData.exam.id,
      className: bulkData.className,
      sectionName: bulkData.sectionName,
      studentCount: bulkData.results.length,
      themeId: bulkData.themeConfig.themeId,
      versionTag: artifact.versionTag,
      provider: artifact.provider,
      cacheStatus: artifact.cacheStatus,
      filename: artifact.filename,
      pageCount: artifact.pageCount,
      sizeBytes: artifact.sizeBytes,
      sha256: artifact.sha256,
      generatedAt: artifact.generatedAt,
      signedUrl: artifact.signedUrl ?? null,
      downloadUrl: `/api/school/exams/report-card/bulk?examId=${encodeURIComponent(bulkData.exam.id)}&className=${encodeURIComponent(bulkData.className)}&sectionName=${encodeURIComponent(bulkData.sectionName)}&disposition=${params.disposition}${params.preview === "draft" ? "&preview=draft" : ""}`,
    });
  }

  return buildPdfArtifactHttpResponse({
    artifact,
    disposition: params.disposition,
    preferRedirect: params.preferRedirect,
  });
}

export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url);
    return await handleBulkExport(req, {
      examId: url.searchParams.get("examId")?.trim() || "",
      className: url.searchParams.get("className")?.trim() || "",
      sectionName: url.searchParams.get("sectionName")?.trim() || "ALL",
      preview: url.searchParams.get("preview")?.trim() || null,
      disposition: url.searchParams.get("disposition") === "inline" ? "inline" : "attachment",
      format: url.searchParams.get("format")?.trim().toLowerCase() || "",
      preferRedirect: url.searchParams.get("redirect") === "1",
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    return await handleBulkExport(req, {
      examId: String(body.examId ?? "").trim(),
      className: String(body.className ?? "").trim(),
      sectionName: String(body.sectionName ?? "ALL").trim() || "ALL",
      preview: body.preview === "draft" ? "draft" : null,
      disposition: body.disposition === "inline" ? "inline" : "attachment",
      format: String(body.format ?? "json").trim().toLowerCase(),
      preferRedirect: body.redirect === true,
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
