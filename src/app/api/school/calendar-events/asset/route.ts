import { NextRequest, NextResponse } from "next/server";
import { ValidationError, toErrorResponse } from "@/lib/errors";
import { calendarEventsStorage } from "@/server/school/calendar-events-storage";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    // Readable by all authenticated school roles (Teacher, Admin, Student, Parent, Driver).
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "read",
    });
    if ("response" in resolved) return resolved.response;

    const url = new URL(req.url);
    const key = url.searchParams.get("key")?.trim() || "";
    const provider = url.searchParams.get("provider")?.trim() || null;
    const isDownload = url.searchParams.get("download") === "1";
    if (!key) {
      throw new ValidationError("Missing event attachment key.");
    }

    const file = await calendarEventsStorage.readAttachment({
      schoolId: resolved.ctx.schoolId,
      storageKey: key,
      provider,
    });

    return new NextResponse(new Uint8Array(file.buffer), {
      status: 200,
      headers: {
        "Content-Type": file.mimeType || "application/octet-stream",
        "Content-Disposition": `${isDownload ? "attachment" : "inline"}; filename="${file.fileName.replace(/["\\\r\n]/g, "_")}"`,
        "Cache-Control": "private, max-age=300",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
