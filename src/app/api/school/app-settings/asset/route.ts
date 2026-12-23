import { NextRequest, NextResponse } from "next/server";
import { ValidationError, toErrorResponse } from "@/lib/errors";
import { appSettingsService } from "@/server/school/app-settings-service";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "read",
      allowedPortals: ["teacher", "student", "parent", "admin"],
    });
    if ("response" in resolved) return resolved.response;

    const { searchParams } = new URL(req.url);
    const key = searchParams.get("key")?.trim() || "";
    const provider = searchParams.get("provider")?.trim() || null;
    if (!key) throw new ValidationError("Missing asset storage key.");

    const found = await appSettingsService.readAsset(
      { schoolId: resolved.ctx.schoolId },
      { key, provider },
    );
    const safeName = (found.fileName || "avatar").replace(/["\\\r\n]/g, "_");
    return new NextResponse(new Uint8Array(found.buffer), {
      status: 200,
      headers: {
        "Content-Type": found.mimeType || "application/octet-stream",
        "Content-Disposition": `inline; filename="${safeName}"`,
        "Cache-Control": "private, max-age=300",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
