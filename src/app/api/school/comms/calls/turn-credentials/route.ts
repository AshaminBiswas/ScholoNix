import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolveCommsApiActor } from "@/server/school/resolve-comms-actor";
import { resolveRtcProviderSession } from "@/server/school/turn-credentials";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const resolved = await resolveCommsApiActor(req, { rateLimitBucket: "write" });
    if ("response" in resolved) return resolved.response;

    return NextResponse.json({ success: true, ...resolveRtcProviderSession() });
  } catch (error) {
    return toErrorResponse(error);
  }
}
