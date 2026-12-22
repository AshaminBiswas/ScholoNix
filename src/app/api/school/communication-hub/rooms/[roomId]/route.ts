import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { sessionService } from "@/server/auth/session-service";
import { communicationHubService } from "@/server/school/communication-hub-service";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";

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
    const session = await sessionService.getSessionFromRequest(req);
    const detail = await communicationHubService.getRoomDetail(
      {
        ...resolved.ctx,
        userEmail: session?.user?.email ?? null,
        userPhone: session?.user?.phone ?? null,
      },
      roomId,
    );
    return NextResponse.json({ success: true, ...detail });
  } catch (error) {
    return toErrorResponse(error);
  }
}
