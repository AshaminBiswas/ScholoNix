import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolveCommsApiActor } from "@/server/school/resolve-comms-actor";
import { commsService } from "@/server/school/comms-service";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveCommsApiActor(req, { rateLimitBucket: "read" });
    if ("response" in resolved) return resolved.response;
    const sp = req.nextUrl.searchParams;
    const limitRaw = Number(sp.get("limit") || "50");
    const calls = await commsService.listCalls(resolved.ctx, {
      roomId: sp.get("roomId") || undefined,
      status: sp.get("status") || undefined,
      limit: Number.isFinite(limitRaw) ? limitRaw : 50,
    });
    return NextResponse.json({ success: true, calls });
  } catch (error) {
    return toErrorResponse(error);
  }
}
