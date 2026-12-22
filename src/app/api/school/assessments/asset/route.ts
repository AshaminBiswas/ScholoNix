import { NextRequest, NextResponse } from "next/server";
import { ValidationError, toErrorResponse } from "@/lib/errors";
import { assessmentsStorage } from "@/server/school/assessments-storage";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "read",
      requiredModule: "examsResults",
      requiredPermission: "exams:read",
      allowedPortals: ["admin", "teacher", "student", "parent"],
    });
    if ("response" in resolved) return resolved.response;

    const url = new URL(req.url);
    const key = url.searchParams.get("key")?.trim() || "";
    const provider = url.searchParams.get("provider")?.trim() || null;
    if (!key) {
      throw new ValidationError("Missing attachment key.");
    }

    const asset = await assessmentsStorage.readAttachment({
      schoolId: resolved.ctx.schoolId,
      storageKey: key,
      provider,
    });

    return new NextResponse(new Uint8Array(asset.buffer), {
      status: 200,
      headers: {
        "Content-Type": asset.mimeType || "application/octet-stream",
        "Content-Disposition": `inline; filename="${asset.fileName.replace(/["\\\r\n]/g, "_")}"`,
        "Cache-Control": "private, max-age=300",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
