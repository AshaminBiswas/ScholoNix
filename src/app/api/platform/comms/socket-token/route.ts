import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { requirePlatformSuperAdmin } from "@/server/platform/require-platform-admin";
import { mintSocketTicket } from "@/server/school/comms-ticket";
import { resolveCommsRealtimeEndpoint } from "@/server/school/comms-internal-auth";
import { adaptRealtimeEndpointForRequest } from "@/lib/comms/adapt-realtime-endpoint";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const auth = await requirePlatformSuperAdmin(req, "support");
    if (!auth.authorized) return auth.response;

    const ticket = await mintSocketTicket({
      userId: auth.session.user.id,
      sessionId: auth.session.user.id,
      surface: "platform",
      schoolId: null,
      schoolSlug: null,
      role: auth.session.user.role,
      portal: "platform",
      displayName: auth.session.user.name || "Company Admin",
    });
    const endpoint = resolveCommsRealtimeEndpoint();
    const clientEndpoint = adaptRealtimeEndpointForRequest(endpoint, req.headers);

    return NextResponse.json({
      success: true,
      ticket: ticket.token,
      expiresAt: ticket.expiresAt,
      ttlSeconds: ticket.ttlSeconds,
      realtimeUrl: clientEndpoint.realtimeUrl,
      transport: clientEndpoint.transport,
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
