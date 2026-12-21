import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { sessionService } from "@/server/auth/session-service";
import { examEvaluationService } from "@/server/school/exam-evaluation-service";
import {
  evaluationMutationSchema,
  evaluationQuerySchema,
} from "@/modules/exam-evaluation/schemas";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "read",
      requiredModule: "portalTeacher",
      allowedPortals: ["teacher", "admin"],
    });
    if ("response" in resolved) return resolved.response;

    const url = new URL(req.url);
    const parsedQuery = evaluationQuerySchema.parse({
      examId: url.searchParams.get("examId") ?? undefined,
      examSource: url.searchParams.get("examSource") ?? undefined,
      search: url.searchParams.get("search") ?? undefined,
      status: url.searchParams.get("status") ?? "all",
      result: url.searchParams.get("result") ?? "all",
      className: url.searchParams.get("className") ?? undefined,
      sectionName: url.searchParams.get("sectionName") ?? undefined,
      sortBy: url.searchParams.get("sortBy") ?? "roll",
      page: url.searchParams.get("page") ?? "1",
      pageSize: url.searchParams.get("pageSize") ?? "10",
    });

    const session = await sessionService.getSessionFromRequest(req);
    const data = await examEvaluationService.getWorkspace(
      {
        ...resolved.ctx,
        email: session?.user.email ?? null,
        phone: session?.user.phone ?? null,
      },
      parsedQuery,
    );

    return NextResponse.json({ success: true, data });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "write",
      requiredModule: "portalTeacher",
      allowedPortals: ["teacher", "admin"],
    });
    if ("response" in resolved) return resolved.response;

    const body = await req.json();
    const parsed = evaluationMutationSchema.parse(body);
    const session = await sessionService.getSessionFromRequest(req);
    const actor = {
      ...resolved.ctx,
      email: session?.user.email ?? null,
      phone: session?.user.phone ?? null,
    };

    if (parsed.action === "SAVE_EVALUATION_DRAFT") {
      const res = await examEvaluationService.saveEvaluation(actor, {
        ...parsed,
        isDraft: true,
      });
      return NextResponse.json({ success: true, ...res });
    }

    if (parsed.action === "SUBMIT_EVALUATION") {
      const res = await examEvaluationService.saveEvaluation(actor, {
        ...parsed,
        isDraft: false,
      });
      return NextResponse.json({ success: true, ...res });
    }

    if (parsed.action === "BULK_MARK_REVIEWED") {
      const res = await examEvaluationService.bulkMarkReviewed(actor, parsed);
      return NextResponse.json({ success: true, ...res });
    }

    const res = await examEvaluationService.publishResults(actor, parsed);
    return NextResponse.json({ success: true, ...res });
  } catch (error) {
    return toErrorResponse(error);
  }
}
