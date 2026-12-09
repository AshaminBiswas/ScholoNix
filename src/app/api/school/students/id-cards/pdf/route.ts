import { NextRequest } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { buildPdfHttpResponse } from "@/server/pdf/core";
import { centralPdfService } from "@/server/pdf/registry";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function handleIdCardPdfRequest(
  req: NextRequest,
  requestedIds: string[],
  templateId?: string,
) {
  const resolved = await resolveApiTenantActor(req, {
    rateLimitBucket: "heavy",
    requiredModule: "students",
    requiredPermission: "students:read",
    allowedPortals: ["admin", "teacher"],
  });
  if ("response" in resolved) return resolved.response;

  const url = new URL(req.url);
  const disposition =
    url.searchParams.get("disposition") === "inline" ? "inline" : "attachment";

  const result = await centralPdfService.generate(resolved.ctx, "STUDENT_ID_CARD", {
    studentIds: requestedIds.filter(Boolean),
    ...(templateId ? { templateId } : {}),
  });

  return buildPdfHttpResponse({
    buffer: result.buffer,
    filename: result.filename,
    pageCount: result.pageCount,
    documentType: result.documentType,
    disposition,
  });
}

export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url);
    const single = url.searchParams.get("studentId")?.trim();
    const batch =
      url.searchParams
        .get("studentIds")
        ?.split(",")
        .map((id) => id.trim())
        .filter(Boolean) ?? [];
    const templateId = url.searchParams.get("templateId")?.trim() || undefined;
    const ids = single ? [single, ...batch] : batch;
    return await handleIdCardPdfRequest(req, ids, templateId);
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as {
      studentIds?: string[];
      templateId?: string;
    };
    const ids = Array.isArray(body.studentIds) ? body.studentIds.map(String) : [];
    const templateId =
      typeof body.templateId === "string" ? body.templateId.trim() || undefined : undefined;
    return await handleIdCardPdfRequest(req, ids, templateId);
  } catch (error) {
    return toErrorResponse(error);
  }
}
