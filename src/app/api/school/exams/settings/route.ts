import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { examsService } from "@/server/school/exams-service";
import { updateExamSettingsSchema } from "@/modules/exams/schemas";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      requiredModule: "examsResults",
      requiredPermission: "exams:read",
      allowedPortals: ["admin", "teacher"],
    });
    if ("response" in resolved) return resolved.response;

    const workspace = await examsService.getWorkspace(resolved.ctx);
    return NextResponse.json({
      success: true,
      settings: workspace.examSettings ?? null,
      examTypes: workspace.examTypes ?? [],
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

async function handleUpdateExamSettings(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      requiredModule: "examsResults",
      requiredPermission: "exams:write",
      allowedPortals: ["admin"],
    });
    if ("response" in resolved) return resolved.response;

    const body = (await req.json()) as Record<string, unknown>;
    const parsed = updateExamSettingsSchema.parse({
      ...body,
      action: "UPDATE_EXAM_SETTINGS",
    });
    const result = await examsService.applyAction(resolved.ctx, parsed);
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export const PUT = handleUpdateExamSettings;
export const PATCH = handleUpdateExamSettings;
export const POST = handleUpdateExamSettings;
