import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { sessionService } from "@/server/auth/session-service";
import { chatVideoService } from "@/server/school/chat-video-service";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ sessionId: string }> },
) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "read",
      requiredModule: "communications",
      requiredPermission: "notices:read",
      allowedPortals: ["admin", "teacher", "student"],
    });
    if ("response" in resolved) return resolved.response;

    const { sessionId } = await context.params;
    const session = await sessionService.getSessionFromRequest(req);
    const data = await chatVideoService.pollVideoSession(
      {
        ...resolved.ctx,
        userEmail: session?.user?.email ?? null,
        userPhone: session?.user?.phone ?? null,
      },
      sessionId,
    );
    return NextResponse.json({ success: true, ...data });
  } catch (error) {
    return toErrorResponse(error);
  }
}
