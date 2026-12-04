import { NextRequest } from "next/server";
import { ValidationError, toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { buildPdfHttpResponse } from "@/server/pdf/core";
import { centralPdfService } from "@/server/pdf/registry";
import type { PdfDocumentType } from "@/server/pdf/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SCOPE_TO_DOC_TYPE: Record<string, PdfDocumentType> = {
  class: "CLASS_TIMETABLE",
  teacher: "TEACHER_TIMETABLE",
  room: "ROOM_TIMETABLE",
  master: "MASTER_TIMETABLE",
  calendar: "ACADEMIC_CALENDAR",
};

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "heavy",
    });
    if ("response" in resolved) return resolved.response;

    const url = new URL(req.url);
    const scope = (url.searchParams.get("scope") ?? "class").trim().toLowerCase();
    const docType = SCOPE_TO_DOC_TYPE[scope];
    if (!docType) {
      throw new ValidationError(
        "Unsupported timetable PDF scope. Expected class, teacher, room, master, or calendar.",
      );
    }

    const disposition =
      url.searchParams.get("disposition") === "inline" ? "inline" : "attachment";

    const result = await centralPdfService.generate(resolved.ctx, docType, {
      className: url.searchParams.get("className")?.trim() || undefined,
      sectionName: url.searchParams.get("sectionName")?.trim() || undefined,
      teacherName: url.searchParams.get("teacherName")?.trim() || undefined,
      roomNumber: url.searchParams.get("roomNumber")?.trim() || undefined,
      academicYear: url.searchParams.get("academicYear")?.trim() || undefined,
    });

    return buildPdfHttpResponse({
      buffer: result.buffer,
      filename: result.filename,
      pageCount: result.pageCount,
      documentType: result.documentType,
      disposition,
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
