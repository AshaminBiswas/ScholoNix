import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { examsService } from "@/server/school/exams-service";
import { examActionSchema } from "@/modules/exams/schemas";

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
    const studentId = url.searchParams.get("studentId")?.trim() || undefined;
    const workspace = await examsService.getWorkspace(resolved.ctx, { studentId });
    return NextResponse.json({ success: true, workspace });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = examActionSchema.parse(body);

    // Teachers may save or delete unpublished marks; exam creation, grading scale config, and publishing require admin/principal
    const allowedPortals =
      parsed.action === "SAVE_SUBJECT_MARKS" || parsed.action === "DELETE_SUBJECT_MARK"
        ? (["admin", "teacher"] as const)
        : (["admin"] as const);

    const resolved = await resolveApiTenantActor(req, {
      requiredModule: "examsResults",
      requiredPermission: "exams:write",
      allowedPortals: [...allowedPortals],
    });
    if ("response" in resolved) return resolved.response;

    const result = await examsService.applyAction(resolved.ctx, parsed);
    const statusCode = parsed.action === "CREATE_EXAM" ? 201 : 200;
    return NextResponse.json({ success: true, ...result }, { status: statusCode });
  } catch (error) {
    return toErrorResponse(error);
  }
}
