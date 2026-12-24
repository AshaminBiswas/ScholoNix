import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { commsConversationPatchSchema } from "@scholonix/comms-contracts";
import { toErrorResponse } from "@/lib/errors";
import { resolveCommsApiActor } from "@/server/school/resolve-comms-actor";
import { commsService } from "@/server/school/comms-service";

export const dynamic = "force-dynamic";

const deleteModeSchema = z.enum(["me", "clear", "everyone"]).default("me");

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ roomId: string }> },
) {
  try {
    const resolved = await resolveCommsApiActor(req, { rateLimitBucket: "read" });
    if ("response" in resolved) return resolved.response;
    const { roomId } = await context.params;
    const detail = await commsService.getConversationDetail(resolved.ctx, roomId);
    return NextResponse.json({ success: true, ...detail });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ roomId: string }> },
) {
  try {
    const resolved = await resolveCommsApiActor(req, { rateLimitBucket: "write" });
    if ("response" in resolved) return resolved.response;
    const { roomId } = await context.params;
    const parsed = commsConversationPatchSchema.parse(await req.json());
    const result = await commsService.patchConversation(resolved.ctx, roomId, parsed);
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ roomId: string }> },
) {
  try {
    const resolved = await resolveCommsApiActor(req, { rateLimitBucket: "write" });
    if ("response" in resolved) return resolved.response;
    const { roomId } = await context.params;
    const rawMode = req.nextUrl.searchParams.get("mode") ?? "me";
    const mode = deleteModeSchema.parse(rawMode);
    const result = await commsService.deleteConversation(resolved.ctx, roomId, mode);
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    return toErrorResponse(error);
  }
}
