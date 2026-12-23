import { NextRequest, NextResponse } from "next/server";
import { AuthorizationError, ValidationError, toErrorResponse } from "@/lib/errors";
import { canReadDutyRoster } from "@/server/school/duty-roster-service";
import { dutyRosterStorage } from "@/server/school/duty-roster-storage";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "read",
      allowedPortals: ["teacher", "admin"],
    });
    if ("response" in resolved) return resolved.response;

    if (!canReadDutyRoster(resolved.ctx.role)) {
      throw new AuthorizationError(
        "Forbidden: Duty roster documents are restricted to teachers and school administrators.",
      );
    }

    const url = new URL(req.url);
    const key = url.searchParams.get("key")?.trim() || "";
    const provider = url.searchParams.get("provider")?.trim() || null;
    const isDownload = url.searchParams.get("download") === "1";
    if (!key) throw new ValidationError("Missing duty roster attachment key.");

    const file = await dutyRosterStorage.readAttachment({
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
