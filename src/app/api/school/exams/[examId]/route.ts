import { NextRequest, NextResponse } from "next/server";
import { NotFoundError, toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { examsService } from "@/server/school/exams-service";
import { examActionSchema } from "@/modules/exams/schemas";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ examId: string }> },
) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      requiredModule: "examsResults",
      requiredPermission: "exams:read",
      allowedPortals: ["admin", "teacher", "student", "parent"],
    });
    if ("response" in resolved) return resolved.response;

    const { examId } = await context.params;
    const url = new URL(req.url);
    const studentId = url.searchParams.get("studentId")?.trim() || undefined;
    const workspace = await examsService.getWorkspace(resolved.ctx, { studentId });

    const exam = workspace.exams.find((e) => e.id === examId);
    if (!exam) {
      throw new NotFoundError("Exam");
    }

    const papers = workspace.papers.filter((p) => p.examId === examId);
    const results = workspace.calculatedResultsByExam[examId] ?? [];

    return NextResponse.json({
      success: true,
      exam,
      papers,
      results,
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ examId: string }> },
) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      requiredModule: "examsResults",
      requiredPermission: "exams:write",
      allowedPortals: ["admin"],
    });
    if ("response" in resolved) return resolved.response;

    const { examId } = await context.params;
    const body = (await req.json()) as Record<string, unknown>;
    const workspace = await examsService.getWorkspace(resolved.ctx);
    const existing = workspace.exams.find((e) => e.id === examId);
    if (!existing) {
      throw new NotFoundError("Exam");
    }

    const parsed = examActionSchema.parse({
      action: "UPDATE_EXAM",
      examId,
      title: body.title ?? existing.title,
      examType: body.examType ?? existing.examType ?? "TERM_EXAM",
      academicYear: body.academicYear ?? existing.academicYear,
      term: body.term ?? existing.term,
      classScope: body.classScope ?? existing.classScope,
      startDate: body.startDate ?? existing.startDate,
      endDate: body.endDate ?? existing.endDate,
      description: body.description !== undefined ? body.description : existing.description,
    });

    const result = await examsService.applyAction(resolved.ctx, parsed);
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ examId: string }> },
) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      requiredModule: "examsResults",
      requiredPermission: "exams:write",
      allowedPortals: ["admin"],
    });
    if ("response" in resolved) return resolved.response;

    const { examId } = await context.params;
    const parsed = examActionSchema.parse({
      action: "DELETE_EXAM",
      examId,
    });
    const result = await examsService.applyAction(resolved.ctx, parsed);
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    return toErrorResponse(error);
  }
}
