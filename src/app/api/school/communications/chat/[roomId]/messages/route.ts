import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { sessionService } from "@/server/auth/session-service";
import { chatVideoService } from "@/server/school/chat-video-service";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ roomId: string }> },
) {
  try {
    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "read",
      requiredModule: "communications",
      requiredPermission: "notices:read",
      allowedPortals: ["admin", "teacher", "student", "parent"],
    });
    if ("response" in resolved) return resolved.response;

    const { roomId } = await context.params;
    const { searchParams } = new URL(req.url);
    const before = searchParams.get("before");
    const after = searchParams.get("after");
    const limitParam = searchParams.get("limit");
    const limit = limitParam ? Number(limitParam) : 50;

    const session = await sessionService.getSessionFromRequest(req);
    const messages = await chatVideoService.listRoomMessages(
      {
        ...resolved.ctx,
        userEmail: session?.user?.email ?? null,
        userPhone: session?.user?.phone ?? null,
      },
      roomId,
      {
        before,
        after,
        limit: Number.isFinite(limit) ? limit : 50,
      },
    );
    return NextResponse.json({ success: true, messages });
  } catch (error) {
    return toErrorResponse(error);
  }
}
