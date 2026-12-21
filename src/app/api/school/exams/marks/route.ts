import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { examsService } from "@/server/school/exams-service";
import { deleteSubjectMarkSchema, saveSubjectMarksSchema } from "@/modules/exams/schemas";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      requiredModule: "examsResults",
      requiredPermission: "exams:read",
      allowedPortals: ["admin", "teacher", "student", "parent"],
    });
    if ("response" in resolved) return resolved.response;

    const url = new URL(req.url);
    const examId = url.searchParams.get("examId")?.trim() || undefined;
    const paperId = url.searchParams.get("paperId")?.trim() || undefined;
    const studentId = url.searchParams.get("studentId")?.trim() || undefined;

    const workspace = await examsService.getWorkspace(resolved.ctx, { studentId });
    const marks = workspace.marks.filter((m) => {
      if (examId && m.examId !== examId) return false;
      if (paperId && m.paperId !== paperId) return false;
      if (studentId && m.studentId !== studentId) return false;
      return true;
    });

    return NextResponse.json({ success: true, marks });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      requiredModule: "examsResults",
      requiredPermission: "exams:write",
      allowedPortals: ["admin", "teacher"],
    });
    if ("response" in resolved) return resolved.response;

    const body = (await req.json()) as Record<string, unknown>;
    const parsed = saveSubjectMarksSchema.parse({
      ...body,
      action: "SAVE_SUBJECT_MARKS",
    });

    const result = await examsService.applyAction(resolved.ctx, parsed);
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      requiredModule: "examsResults",
      requiredPermission: "exams:write",
      allowedPortals: ["admin", "teacher"],
    });
    if ("response" in resolved) return resolved.response;

    const url = new URL(req.url);
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const parsed = deleteSubjectMarkSchema.parse({
      action: "DELETE_SUBJECT_MARK",
      examId: body.examId ?? url.searchParams.get("examId") ?? "",
      paperId: body.paperId ?? url.searchParams.get("paperId") ?? "",
      studentId: body.studentId ?? url.searchParams.get("studentId") ?? "",
      reason: body.reason ?? url.searchParams.get("reason") ?? null,
    });

    const result = await examsService.applyAction(resolved.ctx, parsed);
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    return toErrorResponse(error);
  }
}
