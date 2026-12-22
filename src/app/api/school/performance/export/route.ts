import { NextRequest, NextResponse } from "next/server";
import { ValidationError, toErrorResponse } from "@/lib/errors";
import { sessionService } from "@/server/auth/session-service";
import { performanceService } from "@/server/school/performance-service";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "read",
      requiredModule: "examsResults",
      requiredPermission: "exams:read",
      allowedPortals: ["admin", "teacher"],
    });
    if ("response" in resolved) return resolved.response;

    const url = new URL(req.url);
    const artifactId = url.searchParams.get("artifactId")?.trim() || "";
    if (!artifactId) {
      throw new ValidationError("Missing artifactId.");
    }

    const session = await sessionService.getSessionFromRequest(req);
    const file = await performanceService.readExportDownload({
      actor: {
        ...resolved.ctx,
        userEmail: session?.user?.email ?? null,
        userPhone: session?.user?.phone ?? null,
      },
      artifactId,
    });

    return new NextResponse(new Uint8Array(file.buffer), {
      status: 200,
      headers: {
        "Content-Type": file.mimeType,
        "Content-Disposition": `attachment; filename="${file.fileName.replace(/["\\\r\n]/g, "_")}"`,
        "Cache-Control": "private, max-age=300",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
