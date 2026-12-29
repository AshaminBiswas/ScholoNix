import { NextRequest, NextResponse } from "next/server";
import { AuthorizationError, ValidationError, toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { examsService } from "@/server/school/exams-service";
import {
  buildDemoReportCardPdf,
  buildReportCardPdf,
} from "@/server/pdf/builders/student-pdf";
import { buildPdfHttpResponse, resolveSchoolBrand } from "@/server/pdf/core";
import {
  buildPdfArtifactHttpResponse,
  pdfArtifactStore,
} from "@/server/pdf/artifact-store";
import {
  computeReportCardRevisionHash,
  resolveEffectiveReportCardTheme,
} from "@/modules/exams/report-card-themes";
import { reportCardCustomizationSchema } from "@/modules/exams/schemas";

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
    const isDemo = url.searchParams.get("demo") === "1";
    const studentId = url.searchParams.get("studentId")?.trim();
    const examId = url.searchParams.get("examId")?.trim() || null;
    const term = url.searchParams.get("term")?.trim() || null;
    const preview = url.searchParams.get("preview")?.trim() || null;
    const themeIdParam = url.searchParams.get("themeId")?.trim() || null;
    const rawConfigParam = url.searchParams.get("config")?.trim() || null;
    const disposition =
      url.searchParams.get("disposition") === "inline" ? "inline" : "attachment";
    const format = url.searchParams.get("format")?.trim().toLowerCase() || "";
    const preferRedirect = url.searchParams.get("redirect") === "1";

    const roleUpper = resolved.ctx.role.toUpperCase();
    const isStaffOrAdmin =
      roleUpper === "TEACHER" ||
      roleUpper === "SCHOOL_ADMIN" ||
      roleUpper === "PRINCIPAL" ||
      roleUpper === "PLATFORM_SUPER_ADMIN" ||
      roleUpper === "SUPER_ADMIN";

    // Demo card preview (Teacher/Admin only — never cached into student artifacts)
    if (isDemo) {
      if (!isStaffOrAdmin) {
        throw new AuthorizationError("Only teachers and school administrators can preview demo report card themes.");
      }
      const studio = await examsService.getReportCardThemeStudio(resolved.ctx);
      let overrideTheme = studio.activeTheme;
      if (rawConfigParam) {
        try {
          const parsedCfg = reportCardCustomizationSchema.parse(JSON.parse(rawConfigParam));
          overrideTheme = resolveEffectiveReportCardTheme(parsedCfg);
        } catch {
          throw new ValidationError("Invalid report card theme configuration JSON.");
        }
      } else if (themeIdParam) {
        overrideTheme = resolveEffectiveReportCardTheme(studio.activeTheme, {
          themeId: themeIdParam as typeof studio.activeTheme.themeId,
        });
      }

      const schoolBrand = await resolveSchoolBrand({
        schoolId: resolved.ctx.schoolId,
        fallbackName: resolved.ctx.schoolName,
        fallbackSlug: resolved.ctx.schoolSlug,
      });
      const demoResult = await buildDemoReportCardPdf({
        schoolId: resolved.ctx.schoolId,
        schoolName: resolved.ctx.schoolName,
        schoolSlug: resolved.ctx.schoolSlug,
        schoolBrand,
        gradingScale: studio.gradingScale,
        themeConfig: overrideTheme,
      });
      return buildPdfHttpResponse({
        buffer: demoResult.buffer,
        filename: demoResult.filename,
        pageCount: demoResult.pageCount,
        documentType: demoResult.documentType,
        disposition,
      });
    }

    if (!studentId) {
      throw new ValidationError("studentId query parameter is required.");
    }

    // Enforce tenant isolation, ownership, and published/scheduledPublishAt gate FIRST
    const data = await examsService.getReportCardData({
      actor: resolved.ctx,
      studentId,
      examId,
      term,
      allowDraftPreview: preview === "draft" && isStaffOrAdmin,
    });

    const effectiveTheme =
      isStaffOrAdmin && themeIdParam
        ? resolveEffectiveReportCardTheme(data.themeConfig, {
            themeId: themeIdParam as typeof data.themeConfig.themeId,
          })
        : data.themeConfig;

    const revisionHash = computeReportCardRevisionHash({
      status: data.exam.status,
      updatedAt: data.exam.updatedAt,
      marks: data.result.subjects.map((s) => [s.paperId, s.marksObtained, s.isAbsent, s.grade]),
      themeRevision: data.themeRevision,
      themeId: effectiveTheme.themeId,
      themePrimary: effectiveTheme.primaryHex,
    });
    const versionTag = `${data.exam.status.toLowerCase()}-${revisionHash}`;

    const artifact = await pdfArtifactStore.getOrCreateArtifact({
      schoolId: resolved.ctx.schoolId,
      documentType: "REPORT_CARD",
      entityKey: `${data.exam.id}_${data.result.studentId}`,
      versionTag,
      disposition,
      includeBuffer: format !== "json",
      generate: async () => {
        const schoolBrand = await resolveSchoolBrand({
          schoolId: resolved.ctx.schoolId,
          fallbackName: data.schoolName || resolved.ctx.schoolName,
          fallbackSlug: resolved.ctx.schoolSlug,
        });
        return buildReportCardPdf({
          schoolId: resolved.ctx.schoolId,
          schoolName: data.schoolName,
          schoolSlug: resolved.ctx.schoolSlug,
          schoolBrand,
          exam: data.exam,
          result: data.result,
          gradingScale: data.gradingScale,
          themeConfig: effectiveTheme,
          classAveragePct: data.classAveragePct,
        });
      },
    });

    if (format === "json") {
      return NextResponse.json({
        success: true,
        examId: data.exam.id,
        studentId: data.result.studentId,
        themeId: effectiveTheme.themeId,
        versionTag: artifact.versionTag,
        provider: artifact.provider,
        cacheStatus: artifact.cacheStatus,
        filename: artifact.filename,
        pageCount: artifact.pageCount,
        sizeBytes: artifact.sizeBytes,
        sha256: artifact.sha256,
        generatedAt: artifact.generatedAt,
        signedUrl: artifact.signedUrl ?? null,
        downloadUrl: `/api/school/exams/report-card/pdf?examId=${encodeURIComponent(data.exam.id)}&studentId=${encodeURIComponent(data.result.studentId)}&disposition=${disposition}`,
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
