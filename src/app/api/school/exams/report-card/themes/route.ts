import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { examsService } from "@/server/school/exams-service";
import { resolveSchoolBrand } from "@/server/pdf/core";
import { reportCardThemeMutationSchema } from "@/modules/exams/schemas";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      requiredModule: "examsResults",
      requiredPermission: "exams:read",
      allowedPortals: ["admin", "teacher"],
    });
    if ("response" in resolved) return resolved.response;

    const [studio, schoolBrand] = await Promise.all([
      examsService.getReportCardThemeStudio(resolved.ctx),
      resolveSchoolBrand({
        schoolId: resolved.ctx.schoolId,
        fallbackName: resolved.ctx.schoolName,
        fallbackSlug: resolved.ctx.schoolSlug,
      }),
    ]);

    return NextResponse.json({
      success: true,
      ...studio,
      schoolBrand,
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      requiredModule: "examsResults",
      requiredPermission: "exams:write",
      allowedPortals: ["admin", "teacher"],
    });
    if ("response" in resolved) return resolved.response;

    const body = await req.json();
    const parsed = reportCardThemeMutationSchema.parse(body);

    const saved = await examsService.saveReportCardTheme(resolved.ctx, parsed);
    return NextResponse.json({ success: true, ...saved });
  } catch (error) {
    return toErrorResponse(error);
  }
}
