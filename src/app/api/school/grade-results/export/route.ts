import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { gradeResultsService } from "@/server/school/grade-results-service";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "heavy",
      requiredModule: "examsResults",
      requiredPermission: "exams:read",
      allowedPortals: ["admin", "teacher"],
    });
    if ("response" in resolved) return resolved.response;

    const url = new URL(req.url);
    const artifactId = url.searchParams.get("artifactId")?.trim() || undefined;
    const examId = url.searchParams.get("examId")?.trim() || undefined;
    const className = url.searchParams.get("className")?.trim() || undefined;
    const sectionName = url.searchParams.get("sectionName")?.trim() || undefined;
    const fmtParam = (url.searchParams.get("format") || "CSV").toUpperCase();
    const format: "PDF" | "CSV" = fmtParam === "PDF" ? "PDF" : "CSV";

    const download = await gradeResultsService.readExportDownload({
      actor: resolved.ctx,
      artifactId,
      examId,
      className,
      sectionName,
      format,
    });

    return new NextResponse(new Uint8Array(download.buffer), {
      status: 200,
      headers: {
        "Content-Type": download.mimeType,
        "Content-Disposition": `attachment; filename="${download.fileName.replace(/["\\\r\n]/g, "_")}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "X-Storage-Provider": download.provider,
      },
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
