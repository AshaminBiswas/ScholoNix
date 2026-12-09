import { NextRequest } from "next/server";
import { NotFoundError, ValidationError, toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { examsService } from "@/server/school/exams-service";
import { buildPdfHttpResponse } from "@/server/pdf/core";
import { buildExamAdmitCardsPdf } from "@/server/pdf/builders/exam-pdf";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function handleAdmitCardsRequest(params: {
  req: NextRequest;
  examId?: string;
  studentIds: string[];
  className?: string;
  sectionName?: string;
  disposition: "inline" | "attachment";
}) {
  const { req, examId, studentIds, className, sectionName, disposition } = params;
  const resolved = await resolveApiTenantActor(req, {
    rateLimitBucket: "heavy",
    requiredModule: "examsResults",
    requiredPermission: "exams:read",
    allowedPortals: ["admin", "teacher", "student", "parent"],
  });
  if ("response" in resolved) return resolved.response;

  const workspace = await examsService.getWorkspace(resolved.ctx);
  const exam = examId ? workspace.exams.find((e) => e.id === examId) : workspace.exams[0];
  if (!exam) {
    throw examId ? new NotFoundError("Exam") : new ValidationError("No exam available.");
  }

  let students = workspace.students.filter((s) => {
    if (exam.classScope !== "ALL" && s.className !== exam.classScope) return false;
    if (className && s.className !== className) return false;
    if (sectionName && sectionName !== "ALL" && s.sectionName !== sectionName) return false;
    return true;
  });

  if (studentIds.length > 0) {
    const idSet = new Set(studentIds);
    students = students.filter((s) => idSet.has(s.id) || idSet.has(s.admissionNumber));
  }

  if (students.length === 0) {
    throw new ValidationError("No eligible students found for admit card generation.");
  }

  const result = await buildExamAdmitCardsPdf({
    schoolName: resolved.ctx.schoolName,
    exam,
    students: students.slice(0, 60),
    papers: workspace.papers,
  });

  return buildPdfHttpResponse({
    buffer: result.buffer,
    filename: result.filename,
    pageCount: result.pageCount,
    documentType: result.documentType,
    disposition,
  });
}

export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url);
    const examId = url.searchParams.get("examId")?.trim() || undefined;
    const single = url.searchParams.get("studentId")?.trim();
    const batch =
      url.searchParams
        .get("studentIds")
        ?.split(",")
        .map((id) => id.trim())
        .filter(Boolean) ?? [];
    const studentIds = single ? [single, ...batch] : batch;
    const className = url.searchParams.get("className")?.trim() || undefined;
    const sectionName = url.searchParams.get("sectionName")?.trim() || undefined;
    const disposition =
      url.searchParams.get("disposition") === "inline" ? "inline" : "attachment";

    return await handleAdmitCardsRequest({
      req,
      examId,
      studentIds,
      className,
      sectionName,
      disposition,
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const url = new URL(req.url);
    const body = (await req.json().catch(() => ({}))) as {
      examId?: string;
      studentIds?: string[];
      className?: string;
      sectionName?: string;
    };
    const disposition =
      url.searchParams.get("disposition") === "inline" ? "inline" : "attachment";

    return await handleAdmitCardsRequest({
      req,
      examId: body.examId?.trim() || undefined,
      studentIds: Array.isArray(body.studentIds) ? body.studentIds.map(String) : [],
      className: body.className?.trim() || undefined,
      sectionName: body.sectionName?.trim() || undefined,
      disposition,
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
