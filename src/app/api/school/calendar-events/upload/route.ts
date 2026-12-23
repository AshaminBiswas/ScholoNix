import { NextRequest, NextResponse } from "next/server";
import { AuthorizationError, ValidationError, toErrorResponse } from "@/lib/errors";
import { canWriteCalendarEvents } from "@/server/school/calendar-events-service";
import { calendarEventsStorage } from "@/server/school/calendar-events-storage";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "write",
    });
    if ("response" in resolved) return resolved.response;

    if (!canWriteCalendarEvents(resolved.ctx.role)) {
      throw new AuthorizationError(
        "Forbidden: Only teachers and school administrators can upload event attachments.",
      );
    }

    const formData = await req.formData();
    const fileEntry = formData.get("file");
    const eventId = typeof formData.get("eventId") === "string"
      ? String(formData.get("eventId")).trim()
      : null;

    if (!fileEntry || typeof fileEntry === "string") {
      throw new ValidationError("Select a PDF, DOC, JPG, PNG, or TXT file to upload.");
    }

    const arrayBuf = await fileEntry.arrayBuffer();
    const asset = await calendarEventsStorage.uploadAttachment({
      schoolId: resolved.ctx.schoolId,
      eventId,
      fileName: fileEntry.name || "event-attachment",
      mimeType: fileEntry.type || "",
      buffer: Buffer.from(arrayBuf),
    });

    return NextResponse.json({ success: true, asset }, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
