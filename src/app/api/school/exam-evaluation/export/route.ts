import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { sessionService } from "@/server/auth/session-service";
import { examEvaluationService } from "@/server/school/exam-evaluation-service";
import { evaluationExportFormatSchema } from "@/modules/exam-evaluation/schemas";
import { examSubmissionSourceSchema } from "@/modules/exam-submissions/schemas";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "heavy",
      requiredModule: "portalTeacher",
      allowedPortals: ["teacher", "admin"],
    });
    if ("response" in resolved) return resolved.response;

    const url = new URL(req.url);
    const format = evaluationExportFormatSchema.parse(
      url.searchParams.get("format") ?? "excel",
    );
    const rawSource = url.searchParams.get("examSource");
    const examSource = rawSource ? examSubmissionSourceSchema.parse(rawSource) : undefined;
    const examId = url.searchParams.get("examId")?.trim() || undefined;
    const mode = url.searchParams.get("mode")?.trim() ?? "download";

    const session = await sessionService.getSessionFromRequest(req);
    const exported = await examEvaluationService.buildExport(
      {
        ...resolved.ctx,
        email: session?.user.email ?? null,
        phone: session?.user.phone ?? null,
      },
      { examId, examSource, format },
    );

    if (mode === "json") {
      return NextResponse.json({ success: true, ...exported });
    }

    return new NextResponse(exported.content, {
      status: 200,
      headers: {
        "Content-Type": exported.mimeType,
        "Content-Disposition": `attachment; filename="${exported.filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
