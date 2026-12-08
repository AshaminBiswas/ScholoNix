import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolveApiTenantActor } from "@/server/school/resolve-api-tenant";
import { sessionService } from "@/server/auth/session-service";
import { chatVideoService } from "@/server/school/chat-video-service";
import { videoActionSchema } from "@/modules/communication/chat-video-schemas";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = videoActionSchema.parse(body);

    const resolved = await resolveApiTenantActor(req, {
      rateLimitBucket: "write",
      requiredModule: "communications",
      requiredPermission: "notices:read",
      allowedPortals: ["admin", "teacher", "student"],
    });
    if ("response" in resolved) return resolved.response;

    const session = await sessionService.getSessionFromRequest(req);
    const result = await chatVideoService.applyVideoAction(
      {
        ...resolved.ctx,
        userEmail: session?.user?.email ?? null,
        userPhone: session?.user?.phone ?? null,
      },
      parsed,
    );
    const statusCode = parsed.action === "START_SESSION" ? 201 : 200;
    return NextResponse.json({ success: true, ...result }, { status: statusCode });
  } catch (error) {
    return toErrorResponse(error);
  }
}
