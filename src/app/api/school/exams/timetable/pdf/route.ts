import { NextRequest } from "next/server";
import { NotFoundError, ValidationError, toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { examsService } from "@/server/school/exams-service";
import { buildPdfHttpResponse } from "@/server/pdf/core";
import { buildExamTimetablePdf } from "@/server/pdf/builders/exam-pdf";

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
    const examId = url.searchParams.get("examId")?.trim();
    const className = url.searchParams.get("className")?.trim() || undefined;
    const sectionName = url.searchParams.get("sectionName")?.trim() || undefined;
    const disposition =
      url.searchParams.get("disposition") === "inline" ? "inline" : "attachment";

    const workspace = await examsService.getWorkspace(resolved.ctx);
    const exam = examId ? workspace.exams.find((e) => e.id === examId) : workspace.exams[0];
    if (!exam) {
      throw examId ? new NotFoundError("Exam") : new ValidationError("No exam available.");
    }

    const papers = workspace.papers.filter((p) => {
      if (p.examId !== exam.id) return false;
      if (className && p.className !== "ALL" && p.className !== className) return false;
      if (
        sectionName &&
        sectionName !== "ALL" &&
        p.sectionName !== "ALL" &&
        p.sectionName !== sectionName
      ) {
        return false;
      }
      return true;
    });

    const result = await buildExamTimetablePdf({
      schoolId: resolved.ctx.schoolId,
      schoolName: resolved.ctx.schoolName,
      schoolSlug: resolved.ctx.schoolSlug,
      exam,
      papers,
      className,
      sectionName,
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
