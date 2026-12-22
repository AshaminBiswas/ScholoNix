import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { assessmentsActionSchema, assessmentsQuerySchema } from "@/modules/assessments/schemas";
import { sessionService } from "@/server/auth/session-service";
import { assessmentsService } from "@/server/school/assessments-service";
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
    const parsedQuery = assessmentsQuerySchema.parse(Object.fromEntries(url.searchParams.entries()));
    const session = await sessionService.getSessionFromRequest(req);
    const workspace = await assessmentsService.getWorkspace(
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
    const body = (await req.json()) as Record<string, unknown>;
    const isLearnerSubmit = body.action === "SUBMIT_STUDENT_WORK";
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "write",
      requiredModule: "examsResults",
      requiredPermission: isLearnerSubmit ? "exams:read" : "exams:write",
      allowedPortals: isLearnerSubmit
        ? ["student", "parent"]
        : ["admin", "teacher"],
    });
    if ("response" in resolved) return resolved.response;

    const parsed = assessmentsActionSchema.parse(body);
    const session = await sessionService.getSessionFromRequest(req);
    const result = await assessmentsService.applyAction(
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

export async function PATCH(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "write",
      requiredModule: "examsResults",
      requiredPermission: "exams:write",
      allowedPortals: ["admin", "teacher"],
    });
    if ("response" in resolved) return resolved.response;

    const body = (await req.json()) as Record<string, unknown>;
    const parsed = assessmentsActionSchema.parse(
      body.action ? body : { ...body, action: "ASSIGN_ASSESSMENT" },
    );
    const session = await sessionService.getSessionFromRequest(req);
    const result = await assessmentsService.applyAction(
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

export async function DELETE(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "write",
      requiredModule: "examsResults",
      requiredPermission: "exams:write",
      allowedPortals: ["admin", "teacher"],
    });
    if ("response" in resolved) return resolved.response;

    const url = new URL(req.url);
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const assessmentId =
      url.searchParams.get("assessmentId") ||
      (typeof body.assessmentId === "string" ? body.assessmentId : "");

    const parsed = assessmentsActionSchema.parse({
      action: "DELETE_ASSESSMENT",
      assessmentId,
    });
    const session = await sessionService.getSessionFromRequest(req);
    const result = await assessmentsService.applyAction(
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
