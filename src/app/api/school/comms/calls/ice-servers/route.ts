import { NextRequest, NextResponse } from "next/server";
import { resolveCommsIceServers } from "@scholonix/comms-contracts";
import { toErrorResponse } from "@/lib/errors";
import { resolveCommsApiActor } from "@/server/school/resolve-comms-actor";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveCommsApiActor(req, { rateLimitBucket: "read" });
    if ("response" in resolved) return resolved.response;

    const ice = await resolveCommsIceServers({
      userId: resolved.ctx.userId,
      ttlSeconds: 3600,
    });

    return NextResponse.json(
      {
        success: true,
        iceServers: ice.iceServers,
        hasTurn: ice.hasTurn,
        turnProvider: ice.turnProvider,
        ttlSeconds: ice.ttlSeconds,
      },
      {
        headers: {
          "Cache-Control": "private, no-store",
        },
      },
    );
  } catch (error) {
    return toErrorResponse(error);
  }
}
