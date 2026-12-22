import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { performanceActionSchema, performanceQuerySchema } from "@/modules/performance/schemas";
import { sessionService } from "@/server/auth/session-service";
import { performanceService } from "@/server/school/performance-service";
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
    const parsedQuery = performanceQuerySchema.parse(Object.fromEntries(url.searchParams.entries()));
    const session = await sessionService.getSessionFromRequest(req);
    const workspace = await performanceService.getWorkspace(
      {
        ...resolved.ctx,
        userEmail: session?.user?.email ?? null,
        userPhone: session?.user?.phone ?? null,
      },
      parsedQuery,
    );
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
      requiredPermission: "exams:read",
      allowedPortals: ["admin", "teacher"],
    });
    if ("response" in resolved) return resolved.response;

    const body = await req.json();
    const parsed = performanceActionSchema.parse(body);
    const session = await sessionService.getSessionFromRequest(req);
    const result = await performanceService.exportReport(
      {
        ...resolved.ctx,
        userEmail: session?.user?.email ?? null,
        userPhone: session?.user?.phone ?? null,
      },
      parsed,
    );
    const { statusCode, ...payload } = result;
    return NextResponse.json({ success: true, ...payload }, { status: statusCode });
  } catch (error) {
    return toErrorResponse(error);
  }
}
