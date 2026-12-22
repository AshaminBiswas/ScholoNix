import { NextRequest, NextResponse } from "next/server";
import { ValidationError, toErrorResponse } from "@/lib/errors";
import { communicationHubRepository } from "@/server/school/communication-hub-repository";
import { communicationHubStorage } from "@/server/school/communication-hub-storage";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "read",
      requiredModule: "communications",
      requiredPermission: "notices:read",
      allowedPortals: ["admin", "teacher", "student", "parent"],
    });
    if ("response" in resolved) return resolved.response;

    const url = new URL(req.url);
    const key = url.searchParams.get("key")?.trim() || "";
    const provider = url.searchParams.get("provider")?.trim() || null;
    const isDownload = url.searchParams.get("download") === "1";
    if (!key) {
      throw new ValidationError("Missing attachment key.");
    }

    const file = await communicationHubStorage.readFile({
      schoolId: resolved.ctx.schoolId,
      storageKey: key,
      provider,
    });

    if (isDownload) {
      await communicationHubRepository
        .incrementCircularDownloadByKey(resolved.ctx.schoolId, key)
        .catch(() => undefined);
    }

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
