import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolveCommsApiActor } from "@/server/school/resolve-comms-actor";
import { mintSocketTicket } from "@/server/school/comms-ticket";
import { resolveCommsRealtimeEndpoint } from "@/server/school/comms-internal-auth";
import { adaptRealtimeEndpointForRequest } from "@/lib/comms/adapt-realtime-endpoint";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveCommsApiActor(req, { rateLimitBucket: "write" });
    if ("response" in resolved) return resolved.response;

    const { ctx } = resolved;
    const ticket = await mintSocketTicket({
      userId: ctx.userId,
      sessionId: ctx.sessionId,
      surface: "school",
      schoolId: ctx.schoolId,
      schoolSlug: ctx.schoolSlug,
      role: ctx.role,
      portal: ctx.portal,
      displayName: ctx.userName,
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
      actor: {
        userId: ctx.userId,
        userName: ctx.userName,
        role: ctx.commsRole,
        schoolId: ctx.schoolId,
      },
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
