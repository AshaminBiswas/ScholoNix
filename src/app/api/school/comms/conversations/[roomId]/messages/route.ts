import { NextRequest, NextResponse } from "next/server";
import { commsMessageCreateSchema } from "@scholonix/comms-contracts";
import { toErrorResponse } from "@/lib/errors";
import { resolveCommsApiActor } from "@/server/school/resolve-comms-actor";
import { commsService } from "@/server/school/comms-service";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ roomId: string }> },
) {
  try {
    const resolved = await resolveCommsApiActor(req, { rateLimitBucket: "read" });
    if ("response" in resolved) return resolved.response;
    const { roomId } = await context.params;
    const sp = req.nextUrl.searchParams;
    const limitRaw = Number(sp.get("limit") || "40");
    const result = await commsService.listMessages(resolved.ctx, roomId, {
      limit: Number.isFinite(limitRaw) ? limitRaw : 40,
      before: sp.get("before"),
      after: sp.get("after"),
    });
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ roomId: string }> },
) {
  try {
    const resolved = await resolveCommsApiActor(req, { rateLimitBucket: "write" });
    if ("response" in resolved) return resolved.response;
    const { roomId } = await context.params;
    const parsed = commsMessageCreateSchema.parse(await req.json());
    const result = await commsService.sendMessage(resolved.ctx, roomId, parsed);
    return NextResponse.json({ success: true, ...result }, { status: result.duplicate ? 200 : 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
