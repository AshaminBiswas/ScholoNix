import { NextRequest, NextResponse } from "next/server";
import { ValidationError, toErrorResponse } from "@/lib/errors";
import { documentsPortalService } from "@/server/school/documents-portal-service";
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
    const download = searchParams.get("download") === "1";

    if (!key) {
      throw new ValidationError("Missing document storage key.");
    }

    const found = await documentsPortalService.readAsset(
      { schoolId: resolved.ctx.schoolId, role: resolved.ctx.role },
      { key, provider },
    );

    const safeName = (found.fileName || "school-document").replace(/["\\\r\n]/g, "_");
    return new NextResponse(new Uint8Array(found.buffer), {
      status: 200,
      headers: {
        "Content-Type": found.mimeType || "application/octet-stream",
        "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${safeName}"`,
        "Cache-Control": "private, max-age=300",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
