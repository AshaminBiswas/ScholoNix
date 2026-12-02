import { NextRequest, NextResponse } from "next/server";
import { ValidationError, toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { reportsService } from "@/server/school/reports-service";
import type { ReportDomain, ReportExportFormat } from "@/modules/reports/types";

export const dynamic = "force-dynamic";

const VALID_DOMAINS = new Set<string>([
  "STUDENTS",
  "ATTENDANCE",
  "EXAMINATIONS",
  "FEES",
  "STAFF",
]);
const VALID_FORMATS = new Set<string>(["pdf", "excel", "csv"]);

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "heavy",
      requiredModule: "reportsExport",
      requiredPermission: "reports:view",
      allowedPortals: ["admin", "teacher"],
    });
    if ("response" in resolved) return resolved.response;

    const url = new URL(req.url);
    const rawDomain = (url.searchParams.get("domain") || "STUDENTS").trim().toUpperCase();
    const rawFormat = (url.searchParams.get("format") || "pdf").trim().toLowerCase();
    const month = url.searchParams.get("month")?.trim() || undefined;

    if (!VALID_DOMAINS.has(rawDomain)) {
      throw new ValidationError("Unsupported report domain.");
    }
    if (!VALID_FORMATS.has(rawFormat)) {
      throw new ValidationError("Unsupported export format. Choose pdf, excel, or csv.");
    }

    const exported = await reportsService.exportReport(resolved.ctx, {
      domain: rawDomain as ReportDomain,
      format: rawFormat as ReportExportFormat,
      month,
    });

    const payload =
      exported.body instanceof Uint8Array
        ? new Uint8Array(exported.body)
        : Buffer.from(exported.body, "utf8");

    return new NextResponse(payload, {
      status: 200,
      headers: {
        "Content-Type": exported.contentType,
        "Content-Disposition": `attachment; filename="${exported.fileName}"`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
