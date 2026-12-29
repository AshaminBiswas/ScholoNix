import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { examsService } from "@/server/school/exams-service";
import { examActionSchema } from "@/modules/exams/schemas";

export const dynamic = "force-dynamic";

export async function POST(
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
    const body = (await req.json().catch(() => ({}))) as {
      action?: string;
      reopen?: boolean;
      reason?: string;
      scheduledPublishAt?: string | null;
    };

    const isReopen = body.action === "REOPEN_EXAM" || body.reopen === true;
    const parsed = examActionSchema.parse(
      isReopen
        ? {
            action: "REOPEN_EXAM",
            examId,
            reason: body.reason ?? "",
          }
        : {
            action: "PUBLISH_EXAM",
            examId,
            ...(body.scheduledPublishAt !== undefined
              ? { scheduledPublishAt: body.scheduledPublishAt }
              : {}),
          },
    );

    const result = await examsService.applyAction(resolved.ctx, parsed);
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    return toErrorResponse(error);
  }
}
