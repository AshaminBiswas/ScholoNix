import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { gradeResultsActionSchema, gradeResultsQuerySchema } from "@/modules/grade-results/schemas";
import { gradeResultsService } from "@/server/school/grade-results-service";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "read",
      requiredModule: "examsResults",
      requiredPermission: "exams:read",
      allowedPortals: ["admin", "teacher", "student", "parent"],
    });
    if ("response" in resolved) return resolved.response;

    const url = new URL(req.url);
    const parsedQuery = gradeResultsQuerySchema.parse(
      Object.fromEntries(url.searchParams.entries()),
    );
    const workspace = await gradeResultsService.getWorkspace(resolved.ctx, parsedQuery);
    return NextResponse.json({ success: true, ...workspace });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "write",
      requiredModule: "examsResults",
      requiredPermission: "exams:write",
      allowedPortals: ["admin", "teacher"],
    });
    if ("response" in resolved) return resolved.response;

    const body = await req.json();
    const parsed = gradeResultsActionSchema.parse(body);
    const result = await gradeResultsService.applyAction(resolved.ctx, parsed);
    const { statusCode, ...payload } = result;
    return NextResponse.json({ success: true, ...payload }, { status: statusCode });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(req: NextRequest) {
  return POST(req);
}
