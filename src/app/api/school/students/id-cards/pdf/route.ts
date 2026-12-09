import { NextRequest } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { buildPdfHttpResponse } from "@/server/pdf/core";
import { centralPdfService } from "@/server/pdf/registry";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface IdCardCustomizationParams {
  templateId?: string;
  primaryColor?: string;
  secondaryColor?: string;
  accentColor?: string;
  fontId?: string;
  layoutMode?: "cr80" | "a4";
  showLanyardSlot?: boolean;
  includeBleedMarks?: boolean;
}

async function handleIdCardPdfRequest(
  req: NextRequest,
  requestedIds: string[],
  customization: IdCardCustomizationParams = {},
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
    ...(customization.templateId ? { templateId: customization.templateId } : {}),
    ...(customization.primaryColor ? { primaryColor: customization.primaryColor } : {}),
    ...(customization.secondaryColor ? { secondaryColor: customization.secondaryColor } : {}),
    ...(customization.accentColor ? { accentColor: customization.accentColor } : {}),
    ...(customization.fontId ? { fontId: customization.fontId } : {}),
    ...(customization.layoutMode ? { layoutMode: customization.layoutMode } : {}),
    ...(customization.showLanyardSlot !== undefined
      ? { showLanyardSlot: customization.showLanyardSlot }
      : {}),
    ...(customization.includeBleedMarks !== undefined
      ? { includeBleedMarks: customization.includeBleedMarks }
      : {}),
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
    const ids = single ? [single, ...batch] : batch;
    const layoutParam = url.searchParams.get("layoutMode")?.trim();
    return await handleIdCardPdfRequest(req, ids, {
      templateId: url.searchParams.get("templateId")?.trim() || undefined,
      primaryColor: url.searchParams.get("primaryColor")?.trim() || undefined,
      secondaryColor: url.searchParams.get("secondaryColor")?.trim() || undefined,
      accentColor: url.searchParams.get("accentColor")?.trim() || undefined,
      fontId: url.searchParams.get("fontId")?.trim() || undefined,
      layoutMode: layoutParam === "a4" ? "a4" : "cr80",
      showLanyardSlot: url.searchParams.get("showLanyardSlot") !== "false",
      includeBleedMarks: url.searchParams.get("includeBleedMarks") === "true",
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as {
      studentIds?: string[];
      templateId?: string;
      primaryColor?: string;
      secondaryColor?: string;
      accentColor?: string;
      fontId?: string;
      layoutMode?: "cr80" | "a4";
      showLanyardSlot?: boolean;
      includeBleedMarks?: boolean;
    };
    const ids = Array.isArray(body.studentIds) ? body.studentIds.map(String) : [];
    return await handleIdCardPdfRequest(req, ids, {
      templateId: typeof body.templateId === "string" ? body.templateId.trim() || undefined : undefined,
      primaryColor: typeof body.primaryColor === "string" ? body.primaryColor.trim() || undefined : undefined,
      secondaryColor: typeof body.secondaryColor === "string" ? body.secondaryColor.trim() || undefined : undefined,
      accentColor: typeof body.accentColor === "string" ? body.accentColor.trim() || undefined : undefined,
      fontId: typeof body.fontId === "string" ? body.fontId.trim() || undefined : undefined,
      layoutMode: body.layoutMode === "a4" ? "a4" : "cr80",
      showLanyardSlot: typeof body.showLanyardSlot === "boolean" ? body.showLanyardSlot : true,
      includeBleedMarks: typeof body.includeBleedMarks === "boolean" ? body.includeBleedMarks : false,
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
