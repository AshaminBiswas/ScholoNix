import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolveCommsApiActor } from "@/server/school/resolve-comms-actor";
import { mintSocketTicket } from "@/server/school/comms-ticket";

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

    return NextResponse.json({
      success: true,
      ticket: ticket.token,
      expiresAt: ticket.expiresAt,
      ttlSeconds: ticket.ttlSeconds,
      realtimeUrl:
        process.env.NEXT_PUBLIC_REALTIME_URL ||
        process.env.REALTIME_SERVER_URL ||
        "http://localhost:4100",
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
