import { NextRequest, NextResponse } from "next/server";
import { toErrorResponse } from "@/lib/errors";
import { resolveCommsApiActor } from "@/server/school/resolve-comms-actor";
import { commsService } from "@/server/school/comms-service";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const resolved = await resolveCommsApiActor(req, {
      rateLimitBucket: "read",
      requireAdmin: true,
    });
    if ("response" in resolved) return resolved.response;
    const sp = req.nextUrl.searchParams;
    const limitRaw = Number(sp.get("limit") || "100");
    const oversight = await commsService.getOversightLogs(resolved.ctx, {
      status: sp.get("status") || undefined,
      limit: Number.isFinite(limitRaw) ? limitRaw : 100,
    });
    return NextResponse.json({ success: true, ...oversight });
  } catch (error) {
    return toErrorResponse(error);
  }
}
