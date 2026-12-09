import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { examsService } from "@/server/school/exams-service";
import { deleteTimetablePaperSchema, examActionSchema } from "@/modules/exams/schemas";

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
    const className = url.searchParams.get("className")?.trim() || undefined;
    const sectionName = url.searchParams.get("sectionName")?.trim() || undefined;

    const workspace = await examsService.getWorkspace(resolved.ctx);
    const papers = workspace.papers.filter((p) => {
      if (examId && p.examId !== examId) return false;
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

    return NextResponse.json({ success: true, papers });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      requiredModule: "examsResults",
      requiredPermission: "exams:write",
      allowedPortals: ["admin"],
    });
    if ("response" in resolved) return resolved.response;

    const body = (await req.json()) as Record<string, unknown>;
    const action =
      body.action === "PUBLISH_TIMETABLE" || body.action === "COPY_TIMETABLE"
        ? body.action
        : "UPSERT_TIMETABLE_PAPER";

    const parsed = examActionSchema.parse({
      ...body,
      action,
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
      allowedPortals: ["admin"],
    });
    if ("response" in resolved) return resolved.response;

    const url = new URL(req.url);
    const body = (await req.json().catch(() => ({}))) as {
      examId?: string;
      paperId?: string;
    };

    const parsed = deleteTimetablePaperSchema.parse({
      action: "DELETE_TIMETABLE_PAPER",
      examId: url.searchParams.get("examId")?.trim() || body.examId || "",
      paperId: url.searchParams.get("paperId")?.trim() || body.paperId || "",
    });
    const result = await examsService.applyAction(resolved.ctx, parsed);
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    return toErrorResponse(error);
  }
}
